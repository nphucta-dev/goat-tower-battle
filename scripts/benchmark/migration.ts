import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, statfsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { performance } from 'node:perf_hooks';
import { defaultsSchema } from '@goat/shared';
import type { Defaults, NormalizedEvent, Round } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { migrations } from '../../apps/server/src/db/migrations.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';
import { createRound } from '../../apps/server/src/core/round.ts';
import { TikfinityProvider } from '../../apps/server/src/providers/tikfinity.ts';
import { legacyCatalog, legacyProviderRows } from '../../tests/fixtures/provider-oracle.ts';
import { Measurements, Samples, writeResult } from './backend.ts';

export interface MigrationOptions { full: boolean; output: string; includeMillion?: boolean; sizes?: number[] }
const timestamp = '2026-12-01T00:00:00.000Z';
const oldTables: Record<string, string> = { settings: 'id', core_meta: 'id', gift_rules: 'id', rounds: 'id',
  event_ledger: 'sequence', streak_state: 'source,user_id,streak_key', pending_streaks: 'source,user_id,gift_identity',
  session_stats: 'source', audit_log: 'sequence' };
type Query = { name: string; work: () => unknown };

function defaultsForMigration(): Defaults {
  const defaults = defaultsSchema.parse(JSON.parse(readFileSync(new URL('../../config/defaults.json', import.meta.url), 'utf8')));
  return { ...defaults, provider: 'tikfinity', autoNext: false, targetBricks: 1000000, initialBricks: 1000,
    rules: defaults.rules.map((rule, index) => ({ ...rule, giftId: String(870000 + index), enabled: index !== 1 })) };
}
function removeTemporary(directory: string) {
  const target = resolve(directory); const root = resolve(tmpdir());
  assert.ok(target.startsWith(`${root}${sep}`) && basename(target).startsWith('goat-migration-'), 'Only owned QA temporary directories may be removed.');
  rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
function bytes(path: string) { try { return statSync(path).size; } catch { return null; } }
function diskState(path: string, db: DatabaseSync) {
  return { databaseBytes: bytes(path), walBytes: bytes(`${path}-wal`), journalMode: db.prepare('PRAGMA journal_mode').get()?.['journal_mode'],
    synchronous: db.prepare('PRAGMA synchronous').get()?.['synchronous'], pageCount: db.prepare('PRAGMA page_count').get()?.['page_count'],
    pageSize: db.prepare('PRAGMA page_size').get()?.['page_size'], schemaVersion: db.prepare('PRAGMA user_version').get()?.['user_version'] };
}
function digest(db: DatabaseSync, includeProjections = false) {
  const tables = { ...oldTables, ...(includeProjections ? { provider_session_totals: 'session_id,team', provider_gift_totals: 'gift_id' } : {}) };
  return Object.fromEntries(Object.entries(tables).map(([table, order]) => {
    const hash = createHash('sha256'); let count = 0;
    for (const item of db.prepare(`SELECT * FROM ${table} ORDER BY ${order}`).iterate()) {
      hash.update(JSON.stringify(item)); hash.update('\n'); count++;
    }
    return [table, { count, sha256: hash.digest('hex') }];
  }));
}

function seedLegacy(path: string, defaults: Defaults, count: number) {
  const start = performance.now(); const db = new DatabaseSync(path, { enableForeignKeyConstraints: true, timeout: 1000 });
  try {
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; BEGIN IMMEDIATE;');
    for (const migration of migrations.filter((item) => item.version <= 2)) {
      db.exec(migration.sql); db.prepare('INSERT INTO schema_migrations VALUES(?,?)').run(migration.version, timestamp);
    }
    db.exec('PRAGMA user_version=2;');
    const { rules, ...settings } = defaults;
    db.prepare('INSERT INTO settings VALUES(1,?)').run(JSON.stringify(settings));
    db.prepare('INSERT INTO core_meta(id,revision,current_round_id) VALUES(1,?,?)').run(count + 123, 'synthetic-round-7');
    for (const [index, rule] of rules.entries()) db.prepare('INSERT INTO gift_rules(id,data,archived) VALUES(?,?,?)').run(rule.id, JSON.stringify(rule), Number(index === 2));
    const rounds: Round[] = Array.from({ length: 8 }, (_, index) => {
      const round = createRound(`synthetic-round-${index}`, index % 2 ? 'tikfinity' : 'mock', settings, timestamp);
      return index === 7 ? round : { ...round, status: 'STOPPED', endedAt: timestamp };
    });
    for (const round of rounds) db.prepare('INSERT INTO rounds(id,data) VALUES(?,?)').run(round.id, JSON.stringify(round));
    const insert = db.prepare('INSERT INTO event_ledger(source,event_id,round_id,status,data) VALUES(?,?,?,?,?)');
    const streak = db.prepare('INSERT INTO streak_state VALUES(?,?,?,?,?,?,?)');
    const pending = db.prepare('INSERT INTO pending_streaks VALUES(?,?,?,?,?)');
    const audit = db.prepare('INSERT INTO audit_log(timestamp,action,data) VALUES(?,?,?)');
    const totals = { mock: { giftQuantity: 0, appliedQuantity: 0, knownCoinTotal: 0, unknownCoinQuantity: 0, wins: { messi: 0, ronaldo: 0 } },
      tikfinity: { giftQuantity: 0, appliedQuantity: 0, knownCoinTotal: 0, unknownCoinQuantity: 0, wins: { messi: 0, ronaldo: 0 } } };
    db.exec('COMMIT');
    const distribution: Record<string, number> = {};
    for (let offset = 0; offset < count; offset += 10000) {
      assert.ok(performance.now() - start < 120000, 'Legacy seed exceeded cooperative 120s guard.');
      db.exec('BEGIN IMMEDIATE');
      for (let index = offset; index < Math.min(offset + 10000, count); index++) {
        const source = index % 3 === 0 ? 'mock' : 'tikfinity';
        const status = ['applied', 'ignored', 'unmapped', 'pending', 'quarantined', 'applied', 'ignored', 'applied'][index % 8]!;
        const quantityDelta = status === 'pending' || status === 'quarantined' || index % 8 === 6 ? 0 : index % 3 + 1;
        const rule = index % 8 === 2 ? null : rules[index % rules.length]!;
        const session = `synthetic-session-${index % 4}`;
        const event = { source, id: `seed-${index}`, userId: `synthetic-${index % 100}`, giftId: index % 13 === 0 ? null
          : rule?.giftId ?? String(9900000 + index % 17), giftName: `Synthetic ${index % 9}`,
          timestamp, quantity: Math.max(1, quantityDelta), ...(index % 11 ? { providerSessionId: session } : {}),
          ...(index % 5 ? { coinValue: index % 5 === 1 ? 0 : 2 } : {}),
          ...(source === 'mock' && rule ? { ruleId: rule.id } : {}) };
        const receivedAt = new Date(Date.parse(timestamp) + index).toISOString();
        insert.run(source, event.id, rounds[index % rounds.length]!.id, status,
          JSON.stringify({ event, roundId: rounds[index % rounds.length]!.id, status, reason: 'synthetic-migration-fixture',
            quantityDelta, brickDelta: status === 'applied' && rule ? rule.amount * quantityDelta : 0, rule, receivedAt }));
        distribution[source] = (distribution[source] ?? 0) + 1; distribution[status] = (distribution[status] ?? 0) + 1;
        if (event.coinValue === undefined) distribution['missingCoinMessages'] = (distribution['missingCoinMessages'] ?? 0) + 1;
        if (index % 20 === 0) streak.run(source, event.userId, `synthetic-streak-${index}`, rounds[index % 8]!.id, JSON.stringify([event.giftId, event.ruleId ?? null]), 5, 1);
        if (index % 40 === 0) pending.run(source, event.userId, `synthetic-pending-${index}`, rounds[index % 8]!.id, index % 80 ? 0 : 1);
        if (index % 20 === 0) audit.run(receivedAt, index % 40 ? 'benchmark.synthetic' : 'provider.rejected', JSON.stringify({ providerSessionId: session, synthetic: true }));
        totals[source].giftQuantity += quantityDelta; if (status === 'applied') totals[source].appliedQuantity += quantityDelta;
        if (source === 'tikfinity' && event.coinValue !== undefined) totals[source].knownCoinTotal += event.coinValue * quantityDelta;
        else totals[source].unknownCoinQuantity += quantityDelta;
      }
      db.exec('COMMIT');
    }
    db.exec('BEGIN IMMEDIATE');
    for (const source of ['mock', 'tikfinity'] as const) db.prepare('INSERT INTO session_stats VALUES(?,?)').run(source, JSON.stringify(totals[source]));
    db.exec('COMMIT');
    assert.equal(db.prepare('PRAGMA user_version').get()?.['user_version'], 2);
    return { count, elapsedMs: performance.now() - start, distribution, bytesBeforeClose: diskState(path, db),
      method: 'Actual v1/v2 migration SQL only; explicit v2 settings/rules/rounds/ledger/streak/pending/audit/statistics; prepared inserts in 10000-row WAL/FULL transactions.',
      limitations: 'Synthetic representative ledger shapes; historical score is not replayed. Eight rounds, four sessions plus missing session, default ten-rule catalog, one archived and one disabled rule. Source/status cycles are independent over their common period.' };
  } finally { db.close(); }
}

function captureQueries(db: DatabaseSync, work: () => unknown) {
  const collected: { sql: string; params: SQLInputValue[] }[] = []; const prepare = db.prepare;
  db.prepare = function(sql) {
    const statement = prepare.call(this, sql);
    return new Proxy(statement, { get(target, key) {
      const method: unknown = Reflect.get(target, key, target);
      if (typeof method !== 'function') return method;
      if (key === 'all' || key === 'get') return (...params: SQLInputValue[]) => {
        if (/^\s*SELECT/i.test(sql)) collected.push({ sql, params });
        return Reflect.apply(method, target, params) as unknown;
      };
      return method.bind(target) as unknown;
    } });
  };
  try { work(); } finally { db.prepare = prepare; }
  return collected;
}
function measureQueries(db: DatabaseSync, queries: Query[], repetitions: number) {
  const first = new Measurements(); const warm = new Measurements();
  for (const query of queries) first.measure(query.name, query.work);
  const plans = queries.flatMap((query) => captureQueries(db, query.work).map(({ sql, params }) => ({ name: query.name, sql,
    plan: db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) })));
  for (const query of queries) for (let index = 0; index < 2; index++) query.work();
  const start = performance.now();
  for (let index = 0; index < repetitions; index++) for (const query of queries) {
    assert.ok(performance.now() - start < 120000, 'Query group exceeded cooperative 120s guard.'); warm.measure(query.name, query.work);
  }
  return { firstCall: first.result(), warm: warm.result(), plans,
    cacheScope: 'First call per operation on this connection, not an OS disk cold-cache measurement. Seed/prior reads leave uncontrolled OS/page cache. Two explicit query warmups precede repeated samples.' };
}
function legacyView(db: DatabaseSync) {
  // Frozen oracle functions only access .db; avoid the current constructor which would migrate v2.
  return { db } as GameStore;
}
function oldQueries(db: DatabaseSync, count: number): Query[] {
  const store = legacyView(db);
  return [{ name: 'providerSessionRows', work: () => legacyProviderRows(store, 'synthetic-session-1') },
    { name: 'unmapped', work: () => legacyCatalog(store) },
    ...[0, Math.floor(count / 4), Math.max(0, Math.floor(count * 2 / 3) - 50)].map((offset, index) => ({
      name: ['historyFirst', 'historyMiddle', 'historyDeep'][index]!, work: () => db.prepare('SELECT data FROM event_ledger WHERE source=? ORDER BY sequence DESC LIMIT ? OFFSET ?').all('tikfinity', 50, offset) })),
    { name: 'roundHistory', work: () => db.prepare('SELECT data FROM rounds WHERE source=? ORDER BY rowid DESC LIMIT ? OFFSET ?').all('tikfinity', 50, 0) },
    { name: 'auditLookup', work: () => db.prepare("SELECT 1 FROM audit_log WHERE action='provider.rejected' AND json_extract(data,'$.providerSessionId')=? LIMIT 1").get('synthetic-session-1') }];
}
function projectionRows(store: GameStore, sql: string, session: string) { return store.db.prepare(sql).all(session); }
function assertOracle(store: GameStore, provider: TikfinityProvider, sessionSql: string, extraSession?: string) {
  let checkedRows = 0;
  for (const session of [...Array.from({ length: 4 }, (_, index) => `synthetic-session-${index}`), ...(extraSession ? [extraSession] : [])]) {
    const old = legacyProviderRows(store, session); const actual = projectionRows(store, sessionSql, session);
    assert.deepEqual(actual.toSorted((a, b) => String(a['team']).localeCompare(String(b['team']))), old.toSorted((a, b) => String(a['team']).localeCompare(String(b['team']))));
    checkedRows += old.length;
  }
  assert.ok(checkedRows > 0, 'Session oracle must cover nonempty aggregate rows.');
  const expected = legacyCatalog(store); const actual = provider.unmapped(); assert.ok(expected.length > 0, 'Catalog oracle must be nonempty.');
  assert.deepEqual(actual, expected);
  // Missing session metadata has its own projection bucket; it must not leak into a real session.
  const missing = store.db.prepare("SELECT SUM(json_extract(data,'$.quantityDelta')) AS gifts FROM event_ledger WHERE source='tikfinity' AND status NOT IN ('pending','quarantined') AND json_extract(data,'$.event.providerSessionId') IS NULL").get();
  const projectedMissing = store.db.prepare("SELECT SUM(gifts) AS gifts FROM provider_session_totals WHERE session_id=''").get();
  assert.equal(projectedMissing?.['gifts'], missing?.['gifts']);
  return { pass: true, sessionsCompared: extraSession ? 5 : 4, nonemptySessionRows: checkedRows, catalogRows: actual.length, missingSessionBucketMatches: true };
}

async function migrationCase(size: number, options: MigrationOptions) {
  const directory = mkdtempSync(join(tmpdir(), 'goat-migration-')); const path = join(directory, 'legacy.sqlite');
  const defaults = defaultsForMigration(); let old: DatabaseSync | undefined; let store: GameStore | undefined;
  const start = performance.now(); const cpuStart = process.cpuUsage();
  try {
    const seed = seedLegacy(path, defaults, size); old = new DatabaseSync(path, { timeout: 1000 });
    const originalDigest = digest(old); const oldMigrationRows = old.prepare('SELECT * FROM schema_migrations ORDER BY version').all();
    assert.equal(originalDigest['event_ledger']?.count, size); assert.ok(originalDigest['streak_state']!.count > 0 && originalDigest['audit_log']!.count > 0);
    const beforeState = diskState(path, old); const repetitions = size === 1000000 ? 3 : options.full ? 30 : 5;
    const beforeQueries = measureQueries(old, oldQueries(old, size), repetitions); old.close(); old = undefined;
    const stages = new Measurements(); const originalExec = DatabaseSync.prototype.exec; let migrationSeen = false;
    DatabaseSync.prototype.exec = function(sql) {
      if (/CREATE TABLE provider_session_totals/.test(sql)) { migrationSeen = true; return stages.measure('v3SqlIncludingBackfillAndIndexes', () => originalExec.call(this, sql)); }
      if (migrationSeen && sql.trim() === 'COMMIT') return stages.measure('migrationCommit', () => originalExec.call(this, sql));
      return originalExec.call(this, sql);
    };
    try { store = stages.measure('constructorStartupIncludingMigration', () => new GameStore(path, defaults)); }
    finally { DatabaseSync.prototype.exec = originalExec; }
    assert.ok(migrationSeen, 'Actual constructor must execute v3 migration.');
    const migrated = store; const afterState = diskState(path, migrated.db);
    assert.deepEqual(digest(migrated.db), originalDigest);
    assert.deepEqual(migrated.db.prepare('SELECT * FROM schema_migrations WHERE version<=2 ORDER BY version').all(), oldMigrationRows);
    assert.equal(afterState.schemaVersion, 3); assert.equal(afterState.journalMode, 'wal'); assert.equal(afterState.synchronous, 2);
    assert.equal(migrated.db.prepare('PRAGMA integrity_check').get()?.['integrity_check'], 'ok');
    const engine = new GameEngine(migrated, defaults); const provider = new TikfinityProvider(engine);
    const sessionSql = captureQueries(migrated.db, () => provider.stats()).find((query) => query.sql.includes('FROM provider_session_totals'))?.sql;
    assert.ok(sessionSql, 'Optimized provider stats must expose production projection SQL.');
    const afterQueries = measureQueries(migrated.db, oldQueries(migrated.db, size).map((query) => query.name === 'providerSessionRows'
      ? { name: query.name, work: () => projectionRows(migrated, sessionSql, 'synthetic-session-1') }
      : query.name === 'unmapped' ? { name: query.name, work: () => provider.unmapped() } : query), repetitions);
    const backfillOracle = assertOracle(migrated, provider, sessionSql);
    const historical = JSON.parse(String(migrated.db.prepare("SELECT data FROM event_ledger WHERE event_id='seed-0'").get()?.['data'])) as { event: NormalizedEvent };
    const beforeHistoricalDuplicate = engine.state();
    assert.equal(engine.ingest(historical.event).status, 'duplicate');
    assert.deepEqual(engine.state(), beforeHistoricalDuplicate, 'A deduplicated pre-migration ID must not alter revision/round.');
    assert.equal(migrated.db.prepare('SELECT COUNT(*) AS n FROM event_ledger').get()?.['n'], size);
    const beforeRevision = migrated.revision(); const beforeStats = migrated.stats('tikfinity'); const session = provider.state().sessionId;
    let expectedQuantity = 0; let inserted = 0; const ingest = new Measurements();
    for (const [index, quantity] of [1, 2, 5, 5, 3, 6].entries()) {
      const event: NormalizedEvent = { source: 'tikfinity', id: `after-migration-${index}`, userId: 'synthetic-current', giftId: defaults.rules[0]!.giftId,
        timestamp: new Date().toISOString(), quantity, coinValue: 2, providerSessionId: session,
        streak: { key: 'synthetic-after-migration', cumulative: quantity, final: index === 3, finalTrusted: false } };
      const result = ingest.measure('engineIngestAfterBackfill', () => engine.ingest(event));
      assert.equal(result.quantityDelta, [1, 1, 3, 0, 0, 0][index]);
      assert.equal(result.status, index === 5 ? 'quarantined' : index === 3 || index === 4 ? 'ignored' : 'applied');
      expectedQuantity += result.quantityDelta; inserted++;
      if (index === 0) {
        const revision = migrated.revision(); assert.equal(engine.ingest(event).status, 'duplicate'); assert.equal(migrated.revision(), revision);
      }
    }
    assert.equal(expectedQuantity, 5); assert.equal(migrated.stats('tikfinity').giftQuantity - beforeStats.giftQuantity, 5);
    assert.equal(migrated.revision() - beforeRevision, inserted); assert.equal(migrated.currentRound()?.bricks.messi, 1005);
    const actualRevisionDelta = migrated.revision() - beforeRevision;
    // Capture the first projection reads before correctness/oracle reads warm them.
    const afterInvalidation = new Measurements(); afterInvalidation.measure('providerStatsFirstReadAfterIngest', () => provider.stats());
    afterInvalidation.measure('catalogFirstReadAfterIngest', () => provider.unmapped());
    const afterIngestOracle = assertOracle(migrated, provider, sessionSql, session);
    const currentStats = provider.stats(); assert.equal(currentStats.total.gifts, 5); assert.equal(currentStats.total.coinTotal, 10);
    const ratio = migrated.settings().revenueVndPerCoin; assert.equal(currentStats.total.estimatedNetVnd, 10 * ratio);
    migrated.db.exec('PRAGMA wal_autocheckpoint=0; PRAGMA wal_checkpoint(TRUNCATE);');
    const marker = `synthetic-backup-${size}`;
    migrated.transaction(() => migrated.audit(marker, { synthetic: true }, timestamp));
    assert.ok((bytes(`${path}-wal`) ?? 0) > 32, 'Backup test must have a committed WAL frame.');
    const mainOnlyPath = join(directory, 'main-only-negative-control.sqlite'); copyFileSync(path, mainOnlyPath);
    const mainOnly = new DatabaseSync(mainOnlyPath, { readOnly: true });
    try { assert.equal(mainOnly.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE action=?').get(marker)?.['n'], 0, 'Marker must not yet be checkpointed into main DB.'); }
    finally { mainOnly.close(); }
    const backupStart = performance.now(); await migrated.backup(); const backupMs = performance.now() - backupStart;
    const expectedBackup = digest(migrated.db, true); const backupStore = new GameStore(`${path}.backup.sqlite`, defaults);
    try { assert.equal(backupStore.db.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE action=?').get(marker)?.['n'], 1);
      assert.deepEqual(digest(backupStore.db, true), expectedBackup); }
    finally { backupStore.close(); }
    migrated.db.exec('PRAGMA wal_autocheckpoint=1000;');
    const digestBeforeReopen = digest(migrated.db, true); migrated.close(); store = undefined;
    const reopenSamples = new Samples();
    for (let index = 0; index < (options.full ? 3 : 1); index++) {
      const reopenStart = performance.now(); store = new GameStore(path, defaults); reopenSamples.add(performance.now() - reopenStart);
      assert.equal(store.db.prepare('PRAGMA user_version').get()?.['user_version'], 3);
      if (index === 0) assert.deepEqual(digest(store.db, true), digestBeforeReopen);
      store.close(); store = undefined;
    }
    return { size, status: 'measured', seed, storage: 'temporary-disk-WAL-synchronous-FULL', before: beforeState, afterMigration: afterState,
      migrationTimings: stages.result(), startupReopen: reopenSamples.result(), queries: { before: beforeQueries, after: afterQueries },
      postIngest: { timings: ingest.result(), firstReadAfterCommit: afterInvalidation.result(), oracle: afterIngestOracle,
        expectedQuantity: 5, expectedRevisionDelta: inserted, actualRevisionDelta, duplicateDidNotAdvanceRevision: true },
      correctness: { pass: true, oldTablesExact: true, originalTableHashes: originalDigest, oldMigrationRowsPreserved: true,
        backfillOracle, historicalIdDedup: true, integrity: 'ok', reopenExact: true, sourcesDistinct: true },
      backup: { pass: true, measuredMs: backupMs, committedWalMarkerAbsentFromMainOnlyCopy: true, committedWalMarkerPresentInOnlineBackup: true,
        allTablesAndProjectionsMatch: true, bytes: bytes(`${path}.backup.sqlite`), method: 'GameStore.backup()/node:sqlite online backup; explicit QA-only WAL checkpoint then autocheckpoint disabled only for backup marker test, outside latency measurements.' },
      elapsedMs: performance.now() - start, cpu: process.cpuUsage(cpuStart), memory: { scope: 'benchmark Node process, bytes', end: process.memoryUsage() } };
  } finally { old?.close(); store?.close(); removeTemporary(directory); }
}

export async function runMigration(options: MigrationOptions) {
  const baselineRoot = resolve('docs/qa/05a-performance-baseline'); const output = resolve(options.output);
  assert.ok(output !== baselineRoot && !output.startsWith(`${baselineRoot}${sep}`), '05A baseline output is protected.');
  const startedAt = new Date().toISOString(); const runId = randomUUID();
  const sizes = options.sizes ?? [1000, 10000, 100000, ...(options.includeMillion ? [1000000] : [])];
  assert.ok(sizes.length > 0 && sizes.every((size) => [1000, 10000, 100000, 1000000].includes(size)) && new Set(sizes).size === sizes.length);
  const free = statfsSync(tmpdir()); const freeBytesAtStart = Number(free.bavail) * Number(free.bsize);
  assert.ok(!sizes.includes(1000000) || freeBytesAtStart >= 6 * 1024 ** 3, '1M case needs at least 6GiB free temporary disk.');
  const baseline = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const workingTreeAtStart = execFileSync('git', ['status', '--short'], { encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean);
  const sourceFiles = ['scripts/benchmark/migration.ts', 'apps/server/src/db/store.ts', 'apps/server/src/db/migrations.ts',
    'apps/server/src/core/engine.ts', 'apps/server/src/providers/tikfinity.ts', 'tests/fixtures/provider-oracle.ts', 'packages/shared/dist/index.js'];
  const sourceHashes = () => Object.fromEntries(sourceFiles.map((file) => [file, createHash('sha256').update(readFileSync(resolve(file))).digest('hex')]));
  const sourceAtStart = { capturedAt: new Date().toISOString(), sha256: sourceHashes() };
  const runs = [];
  for (const size of sizes) {
    console.log(`Migration QA v2→v3 started: ${size} synthetic ledger rows`);
    runs.push(await migrationCase(size, options));
    writeResult(output, 'migration-results.json', { status: 'partial', runId, startedAt, full: options.full, runs });
    console.log(`Migration QA completed: ${size} rows, ${Math.round(runs.at(-1)!.elapsedMs)}ms`);
  }
  const sourceAtEnd = { capturedAt: new Date().toISOString(), sha256: sourceHashes() };
  assert.deepEqual(sourceAtEnd.sha256, sourceAtStart.sha256, 'Measured source files must not change during migration suite.');
  const workingTreeAtEnd = execFileSync('git', ['status', '--short'], { encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean);
  const result = { status: 'measured', runId, startedAt, finishedAt: new Date().toISOString(), baseline, workingTreeAtStart, workingTreeAtEnd,
    sourceAtStart, sourceAtEnd, sourceUnchangedDuringRun: true, full: options.full,
    runnerVersion: createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
    productionSource: 'Node24 TypeScript source GameStore/GameEngine/TikfinityProvider; @goat/shared compiled. No HTTP/browser latency claim.',
    resources: { freeTemporaryDiskBytesAtStart: freeBytesAtStart, optionalOneMillionRequested: sizes.includes(1000000) },
    notes: ['Each size is one actual constructor migration, not a repeated migration latency distribution; single-sample stages are explicitly count=1.',
      'Query before uses frozen old SQL oracle; after session rows uses captured production stats SQL with an explicit nonempty seeded-session binding; catalog uses actual provider.unmapped().',
      'Full repeated query samples=30 for 1k/10k/100k; optional1m=3 to bound resources. Low-sample tails are descriptive. Old query and new query return raw rows and exclude HTTP/React.',
      'Migration SQL includes backfill and indexes; constructor startup includes COMMIT and validation. Spans nest and must not be summed. Reopen means warm OS cache, not reboot/cold disk.',
      'Frozen preexisting tables hashed in deterministic key order before/after migration; ledger is never edited. Post-migration ingestion intentionally adds new ledger/streak/stat/revision changes.',
      'Backup test adds a committed audit marker outside query timings. QA-only main-file copy is a negative control, not a recommended backup. Online backup includes WAL marker and matches all table hashes.',
      'Seed/query loops have cooperative120s guards; synchronous SQLite operations cannot be preempted by a same-process timer. All owned DBs are closed and validated temporary directory removed in finally.',
      'Rollback/fault-injection coverage is in tests/unit/read-models.test.ts; this benchmark does not claim to rerun that suite. No operator DB, LIVE or OBS access.'],
    runs };
  writeResult(output, 'migration-results.json', result); return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const output = process.argv.find((arg) => arg.startsWith('--output='))?.slice('--output='.length) ?? 'docs/qa/05b-backend-optimization';
  await runMigration({ full: process.argv.includes('--full'), output, includeMillion: process.argv.includes('--million') });
}
