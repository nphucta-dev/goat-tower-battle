import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { setImmediate as yieldImmediate } from 'node:timers/promises';
import type { SQLInputValue, SQLOutputValue } from 'node:sqlite';
import { DatabaseSync } from 'node:sqlite';
import type { Defaults, Round } from '@goat/shared';
import { GameEngine } from '../../apps/server/src/core/engine.ts';
import type { EventResult } from '../../apps/server/src/core/engine.ts';
import type { GameStore } from '../../apps/server/src/db/store.ts';
import { TikfinityProvider } from '../../apps/server/src/providers/tikfinity.ts';
import { benchmarkDefaults, createTemporaryStore, instrumentStore, Measurements, writeResult } from './backend.ts';
import type { BenchmarkOptions } from './backend.ts';

function fileBytes(path: string) { try { return statSync(path).size; } catch { return null; } }
function seed(store: GameStore, defaults: Defaults, round: Round, count: number, providerSessionId: string) {
  const insert = store.db.prepare('INSERT INTO event_ledger(source,event_id,round_id,status,data) VALUES(?,?,?,?,?)');
  const insertStreak = store.db.prepare('INSERT INTO streak_state VALUES(?,?,?,?,?,?,?)');
  const insertAudit = store.db.prepare('INSERT INTO audit_log(timestamp,action,data) VALUES(?,?,?)');
  const start = performance.now(); const cpuStart = process.cpuUsage();
  const totals = { mock: { quantity: 0, applied: 0 }, tikfinity: { quantity: 0, applied: 0 } };
  for (let offset = 0; offset < count; offset += 10000) {
    assert.ok(performance.now() - start < 120000, 'Database seed timeout (120s).');
    store.transaction(() => {
      for (let index = offset; index < Math.min(offset + 10000, count); index++) {
        const source = index % 2 ? 'mock' as const : 'tikfinity' as const;
        const unmapped = index % 10 === 0; const ignored = index % 10 === 1;
        const rule = defaults.rules[index % defaults.rules.length]!;
        const status = unmapped ? 'unmapped' : ignored ? 'ignored' : 'applied';
        const result: EventResult = { event: { source, id: `seed-${index}`, userId: `synthetic-${index % 100}`,
          giftId: unmapped ? String(9900000 + index % 20) : rule.giftId,
          timestamp: round.startedAt, quantity: 1, coinValue: 1, providerSessionId,
          ...(source === 'mock' ? { ruleId: rule.id } : {}) }, roundId: round.id, status,
          reason: unmapped ? 'unknown_gift' : ignored ? 'source_mismatch' : 'applied', quantityDelta: 1,
          brickDelta: status === 'applied' ? rule.amount * (rule.action === 'build' ? 1 : -1) : 0,
          rule: unmapped ? null : rule, receivedAt: round.startedAt };
        insert.run(source, result.event.id, round.id, status, JSON.stringify(result));
        totals[source].quantity++; if (status === 'applied') totals[source].applied++;
        if (index % 5 === 0) insertStreak.run(source, result.event.userId, `seed-streak-${index}`, round.id,
          JSON.stringify([result.event.giftId, result.event.ruleId ?? null]), 5, 1);
        if (index % 20 === 0) insertAudit.run(round.startedAt, 'benchmark.synthetic-seed', JSON.stringify({ synthetic: true, index }));
      }
    });
  }
  store.transaction(() => {
    for (const source of ['mock', 'tikfinity'] as const) store.writeStats(source, { giftQuantity: totals[source].quantity,
      appliedQuantity: totals[source].applied, knownCoinTotal: source === 'tikfinity' ? totals[source].quantity : 0,
      unknownCoinQuantity: source === 'mock' ? totals[source].quantity : 0, wins: { messi: 0, ronaldo: 0 } });
  });
  return { elapsedMs: performance.now() - start, cpu: process.cpuUsage(cpuStart), rows: count,
    method: 'Prepared direct inserts in 10000-row transactions; production schema/JSON EventResult shape. No engine replay; seed excluded from every latency statistic.',
    distribution: '50% source mock/50% tikfinity; 80% applied/10% ignored/10% unmapped overall; 100 synthetic users; streak row per 5 messages; audit row per 20 messages; 10 real default rule shapes; synthetic session metadata.',
    limitations: 'One current synthetic round; historical scores are not replayed. Source and status correlated intentionally. Fixed gift/rule catalog; not representative of every live-room distribution. Seed-only ledger/streak/audit/statistics writes do not model per-event COMMIT cost.' };
}

function captureQueries(store: GameStore, work: () => unknown) {
  const queries = new Set<string>(); const original = store.db.prepare;
  store.db.prepare = function(sql: string) { if (/^\s*SELECT/i.test(sql)) queries.add(sql); return original.call(store.db, sql); };
  try { work(); } finally { store.db.prepare = original; }
  return [...queries];
}
function queryPlans(store: GameStore, name: string, work: () => unknown) {
  return captureQueries(store, work).map((sql) => {
    // EXPLAIN needs bindings but does not execute these representative reads.
    const params: SQLInputValue[] = Array.from({ length: (sql.match(/\?/g) ?? []).length }, () => name === 'providerStats' ? 'synthetic-session' : 50);
    const plan = store.db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params);
    const details = plan.map((row) => String(row['detail']));
    return { operation: name, sql, plan, fullScans: details.filter((detail) => /\bSCAN\b/.test(detail) && !/USING (?:COVERING )?INDEX/.test(detail)),
      indexUsage: details.filter((detail) => /USING.*INDEX/.test(detail)), tempBTree: details.filter((detail) => /TEMP B-TREE/.test(detail)),
      jsonExtraction: /json_(extract|type)/i.test(sql) };
  });
}

function coldConnectionReads(store: GameStore, operations: Record<string, () => unknown>, sessionId: string, full: boolean) {
  if (store.path === ':memory:') return { status: 'unavailable', reason: 'A new private memory connection would be a different database' };
  const measurements = new Measurements(); const checks: Record<string, number> = {};
  for (const [name, marker, params] of [
    ['providerStats', 'FROM provider_session_totals', [sessionId]],
    ['unmapped', 'FROM provider_gift_totals', [50, 0]],
    ['historySource', 'FROM event_ledger', ['tikfinity', 50, 0]],
  ] as [string, string, SQLInputValue[]][]) {
    const sql = captureQueries(store, operations[name]!).find((query) => query.includes(marker));
    assert.ok(sql, `Production SQL must exist for ${name}`);
    const expected = store.db.prepare(sql).all(...params); assert.ok(expected.length > 0);
    checks[name] = expected.length;
    for (let index = 0; index < (full ? 30 : 5); index++) {
      const db = measurements.measure(`${name}.open`, () => new DatabaseSync(store.path, { readOnly: true, timeout: 1000 }));
      try {
        const cold: Record<string, SQLOutputValue>[] = measurements.measure(`${name}.sqliteConnectionCold`, () => db.prepare(sql).all(...params));
        const warm: Record<string, SQLOutputValue>[] = measurements.measure(`${name}.warmSameConnection`, () => db.prepare(sql).all(...params));
        assert.deepEqual(cold, expected); assert.deepEqual(warm, expected);
      } finally { db.close(); }
    }
  }
  return { status: 'measured', scope: 'Primary production SQL only; no HTTP or provider JS wrapper',
    cache: 'New private SQLite connection for each cold read; same-connection warm read immediately follows. OS file cache is uncontrolled, not OS-cold disk.',
    nonemptyRows: checks, timings: measurements.result() };
}

async function databaseRun(size: number, memory: boolean, full: boolean) {
  const defaults = benchmarkDefaults(); const temp = createTemporaryStore(defaults, memory); const { store } = temp;
  let restore: (() => void) | undefined;
  try {
    const engine = new GameEngine(store, defaults); const round = engine.start();
    const provider = new TikfinityProvider(engine); // No connect(), socket, listener or timer is created.
    const seedResult = seed(store, defaults, round, size, provider.state().sessionId);
    assert.equal(store.db.prepare('PRAGMA synchronous').get()?.['synchronous'], 2);
    assert.equal(store.db.prepare('PRAGMA journal_mode').get()?.['journal_mode'], memory ? 'memory' : 'wal');
    assert.equal(Number(store.db.prepare('SELECT COUNT(*) AS n FROM event_ledger').get()?.['n']), size);
    assert.equal(provider.stats().total.gifts, size / 2, 'Seed must populate the committed provider read model');
    assert.ok(provider.unmapped().length > 0, 'Catalog seed cannot be empty');
    const count = full ? 30 : 5; const timings = new Measurements();
    const operations: Record<string, () => unknown> = {
      historyLatest: () => store.history('event_ledger', { limit: 50, offset: 0 }),
      historySource: () => store.history('event_ledger', { limit: 50, offset: 0, source: 'tikfinity' }),
      historyDeepOffset: () => store.history('event_ledger', { limit: 50, offset: Math.max(0, size - 50), source: 'tikfinity' }),
      historySourceMiddle: () => store.history('event_ledger', { limit: 50, offset: Math.floor(size / 4), source: 'tikfinity' }),
      historySourceDeepNonempty: () => store.history('event_ledger', { limit: 50, offset: size / 2 - 50, source: 'tikfinity' }),
      roundHistory: () => store.history('rounds', { limit: 50, offset: 0, source: 'tikfinity' }),
      auditHistory: () => store.history('audit_log', { limit: 50, offset: 0 }),
      unmapped: () => provider.unmapped(50, 0), providerStats: () => provider.stats(),
      rules: () => store.rules(), settings: () => store.settings(),
      duplicateLookup: () => store.json('SELECT data FROM event_ledger WHERE source=? AND event_id=?', 'tikfinity', 'seed-0'),
      streakLookup: () => store.db.prepare('SELECT * FROM streak_state WHERE source=? AND user_id=? AND streak_key=?').get('tikfinity', 'synthetic-0', 'seed-streak-0'),
    };
    const plans = Object.entries(operations).flatMap(([name, operation]) => queryPlans(store, name, operation));
    assert.equal((operations['historySourceMiddle']!() as unknown[]).length, 50);
    assert.equal((operations['historySourceDeepNonempty']!() as unknown[]).length, 50);
    const firstReads = new Measurements();
    for (const [name, operation] of Object.entries(operations)) firstReads.measure(name, operation);
    // Explicit unmeasured query warmup, then fixed count with no parallel readers.
    for (const operation of Object.values(operations)) for (let index = 0; index < 2; index++) operation();
    const queryStart = performance.now();
    for (let repetition = 0; repetition < count; repetition++) {
      for (const [name, operation] of Object.entries(operations)) {
        assert.ok(performance.now() - queryStart < 120000, 'Database query timeout (120s).');
        timings.measure(name, operation);
      }
      await yieldImmediate();
    }
    // Isolated prepare cost; no statement cache is installed in production or runner.
    const sql = 'SELECT data FROM event_ledger WHERE source=? AND event_id=?';
    for (let index = 0; index < (full ? 1000 : 100); index++) timings.measure('prepareOnlyDuplicateLookup', () => store.db.prepare(sql));
    const prepared = store.db.prepare(sql);
    for (let index = 0; index < (full ? 1000 : 100); index++) timings.measure('executeOnlyDuplicateLookup', () => prepared.get('tikfinity', 'seed-0'));
    const ingestTimings = new Measurements(); restore = instrumentStore(store, ingestTimings);
    const beforeStats = store.stats('tikfinity'); const beforeRevision = store.revision();
    const samples = full ? 300 : 32; const ingestStart = performance.now(); const cpuStart = process.cpuUsage();
    const postWriteReads = new Measurements();
    const memoryStart = process.memoryUsage();
    for (let index = 0; index < samples; index++) {
      const comboIndex = Math.floor(index / 4); const quantity = [1, 2, 5, 5][index % 4]!;
      const event = { source: 'tikfinity', id: `measured-${index}`, userId: 'synthetic-measured', giftId: defaults.rules[0]!.giftId,
        timestamp: new Date().toISOString(), quantity, coinValue: 1, providerSessionId: provider.state().sessionId,
        streak: { key: `measured-streak-${comboIndex}`, cumulative: quantity, final: index % 4 === 3 } };
      const result = ingestTimings.measure('engineIngest', () => engine.ingest(event));
      assert.equal(result.quantityDelta, [1, 1, 3, 0][index % 4]);
      assert.equal(result.status, index % 4 === 3 ? 'ignored' : 'applied');
      if (index === 0) { postWriteReads.measure('providerStats', () => provider.stats()); postWriteReads.measure('unmapped', () => provider.unmapped()); }
      if (index % 20 === 0) await yieldImmediate();
      assert.ok(performance.now() - ingestStart < 30000, 'Database ingest timeout (30s).');
    }
    // An actual audited transaction, timed separately from gift-ingest.
    ingestTimings.measure('auditedTransaction', () => store.transaction(() => store.audit('benchmark.measured', { synthetic: true }, new Date().toISOString())));
    const ingestElapsedMs = performance.now() - ingestStart; const cpu = process.cpuUsage(cpuStart);
    restore(); restore = undefined;
    const expectedQuantity = samples / 4 * 5; const stats = store.stats('tikfinity'); const actualRound = store.currentRound();
    assert.equal(stats.giftQuantity - beforeStats.giftQuantity, expectedQuantity);
    assert.equal(stats.appliedQuantity - beforeStats.appliedQuantity, expectedQuantity);
    assert.equal(actualRound?.bricks.messi, 1000 + expectedQuantity);
    assert.equal(actualRound?.bricks.ronaldo, 1000); assert.equal(actualRound?.status, 'RUNNING'); assert.equal(actualRound.winner, null);
    assert.equal(store.revision() - beforeRevision, samples);
    assert.equal(Number(store.db.prepare('SELECT COUNT(*) AS n FROM event_ledger').get()?.['n']), size + samples);
    assert.equal(provider.stats().total.gifts, size / 2 + expectedQuantity);
    assert.equal(store.db.prepare('PRAGMA integrity_check').get()?.['integrity_check'], 'ok');
    const memoryEnd = process.memoryUsage();
    const cacheReads = coldConnectionReads(store, operations, provider.state().sessionId, full);
    return { size, mode: memory ? 'memory-control' : 'disk-WAL-FULL', seed: seedResult,
      pragmas: { journalMode: store.db.prepare('PRAGMA journal_mode').get(), synchronous: store.db.prepare('PRAGMA synchronous').get(),
        pageSize: store.db.prepare('PRAGMA page_size').get(), pageCount: store.db.prepare('PRAGMA page_count').get(),
        walAutocheckpoint: store.db.prepare('PRAGMA wal_autocheckpoint').get(), schemaVersion: store.db.prepare('PRAGMA user_version').get() },
      databaseBytes: memory ? null : fileBytes(store.path), walBytes: memory ? null : fileBytes(`${store.path}-wal`),
      memoryDatabaseLogicalBytes: memory ? Number(store.db.prepare('PRAGMA page_size').get()?.['page_size']) * Number(store.db.prepare('PRAGMA page_count').get()?.['page_count']) : null,
      queries: timings.result(), cacheReads, firstObservedReads: { note: 'After setup/plan checks; not guaranteed OS-cold cache', timings: firstReads.result() },
      firstPostCommitReads: postWriteReads.result(), queryPlans: plans, ingest: { count: samples, elapsedMs: ingestElapsedMs, timings: ingestTimings.result(),
        cpu: { userMs: cpu.user / 1000, systemMs: cpu.system / 1000 }, memory: { scope: 'benchmark Node process, bytes', start: memoryStart, end: memoryEnd } },
      correctness: { pass: true, integrity: 'ok', expectedQuantity, actualQuantity: stats.giftQuantity - beforeStats.giftQuantity,
        expectedBricks: { messi: 1000 + expectedQuantity, ronaldo: 1000 }, actualBricks: actualRound.bricks,
        expectedLedger: size + samples, actualLedger: size + samples, expectedRevisionDelta: samples, actualRevisionDelta: store.revision() - beforeRevision } };
  } finally { restore?.(); temp.cleanup(); }
}

export async function runDatabase(options: BenchmarkOptions) {
  const startedAt = new Date().toISOString(); const runs = [];
  for (const memory of [false, true]) for (const size of [1000, 10000, 100000]) runs.push(await databaseRun(size, memory, options.full));
  const result = { status: 'measured', startedAt, finishedAt: new Date().toISOString(), full: options.full,
    scope: 'Production GameStore migrations, WAL+synchronous FULL; memory control retains synchronous FULL (SQLite memory journal cannot be WAL). QA database only.',
    notes: ['No schema/index/migration/durability/polling changes. 1M optional omitted to bound resources.',
      'Query plans captured from actual GameStore/TikfinityProvider read methods, not independently rewritten SQL. EXPLAIN parameter values are placeholders; plans are not timed.',
      'Two unmeasured warmup calls per query; full 30/quick 5 query samples per size; full 300/quick 32 measured combo ingest messages. Seed and setup are excluded.',
      'History deep offset may return no rows because source-filtered history has only half the seeded rows; it measures scanning/skipping at that offset.',
      'Transaction timing includes nested SQL prepare/execution/COMMIT; component durations overlap. Read queries include actual prepare, JSON parse and validation.',
      'Each run uses a newly created temporary DB, closed and deleted in finally. No provider connection is started. Disk/WAL size captured before close/checkpoint.'],
    unavailable: { oneMillionEvents: 'Not tested: optional; bounded baseline stops at 100k.',
      missingIndexes: 'No index recommendation inferred from a plan alone; compare measured query scaling and actual scan/temp B-tree evidence.' }, runs };
  writeResult(options.output, 'database-results.json', result); return result;
}
