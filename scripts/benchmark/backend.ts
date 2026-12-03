import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep, basename } from 'node:path';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import type { SQLInputValue } from 'node:sqlite';
import { defaultsSchema, normalizedEventSchema } from '@goat/shared';
import type { Defaults, NormalizedEvent } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';
import { applyGift } from '../../apps/server/src/core/round.ts';
import { normalizeTikfinity } from '../../apps/server/src/providers/tikfinity-normalize.ts';

/** No production hooks: wrappers exist only on isolated benchmark store instances. */
export interface BenchmarkOptions { full: boolean; output: string }
export class Samples {
  private values: number[] = [];
  private count = 0;
  private sum = 0;
  private min = Infinity;
  private max = -Infinity;
  private random = 123456789;
  add(ms: number) {
    assert.ok(Number.isFinite(ms) && ms >= 0);
    this.count++; this.sum += ms; this.min = Math.min(this.min, ms); this.max = Math.max(this.max, ms);
    if (this.values.length < 30000) this.values.push(ms);
    else {
      this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
      const position = Math.floor((this.random / 4294967296) * this.count);
      if (position < this.values.length) this.values[position] = ms;
    }
  }
  result() {
    const sorted = [...this.values].sort((a, b) => a - b);
    const percentile = (p: number) => sorted.length ? sorted[Math.ceil(sorted.length * p) - 1]! : null;
    return { unit: 'ms', count: this.count, sampledCount: sorted.length, min: this.count ? this.min : null,
      max: this.count ? this.max : null, mean: this.count ? this.sum / this.count : null,
      p50: percentile(.5), p95: percentile(.95), p99: percentile(.99),
      note: this.count < 100 ? 'Low sample count; tail percentiles are descriptive only.' : 'Nearest-rank percentiles; deterministic reservoir bounded to 30000 samples.' };
  }
}
export class Measurements {
  private samples = new Map<string, Samples>();
  measure<T>(name: string, work: () => T): T {
    const start = performance.now();
    try { return work(); } finally { this.add(name, performance.now() - start); }
  }
  add(name: string, ms: number) {
    let series = this.samples.get(name);
    if (!series) { series = new Samples(); this.samples.set(name, series); }
    series.add(ms);
  }
  result() { return Object.fromEntries([...this.samples].map(([name, samples]) => [name, samples.result()])); }
}

export function benchmarkDefaults(): Defaults {
  const defaults = defaultsSchema.parse(JSON.parse(readFileSync(new URL('../../config/defaults.json', import.meta.url), 'utf8')) as unknown);
  return { ...defaults, provider: 'tikfinity', targetBricks: 1000000, initialBricks: 1000, autoNext: false,
    rules: defaults.rules.map((rule, index) => ({ ...rule, giftId: String(800000 + index) })) };
}
export function writeResult(output: string, name: string, result: unknown) {
  mkdirSync(resolve(output), { recursive: true });
  writeFileSync(join(resolve(output), name), `${JSON.stringify(result, null, 2)}\n`);
}
export function createTemporaryStore(defaults = benchmarkDefaults(), memory = false) {
  const directory = mkdtempSync(join(tmpdir(), 'goat-benchmark-'));
  let store: GameStore;
  try { store = new GameStore(memory ? ':memory:' : join(directory, 'benchmark.sqlite'), defaults); }
  catch (error) { const target = resolve(directory); const root = resolve(tmpdir()); assert.ok(target.startsWith(root + sep)); assert.ok(basename(target).startsWith('goat-benchmark-')); rmSync(target, { recursive: true, force: true }); throw error; }
  return { store, cleanup() {
    try { store.close(); } finally {
      const root = resolve(tmpdir()); const target = resolve(directory);
      assert.ok(target.startsWith(`${root}\\`) || target.startsWith(`${root}/`), 'Cleanup must stay inside system temp.');
      assert.ok(target.split(/[\\/]/).at(-1)?.startsWith('goat-benchmark-'));
      rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  } };
}

function sqlStage(sql: string): string {
  const text = sql.replace(/\s+/g, ' ').trim().toUpperCase();
  if (text === 'COMMIT') return 'commit';
  if (text.startsWith('BEGIN')) return 'begin';
  if (text.startsWith('ROLLBACK')) return 'rollback';
  if (text.includes('EVENT_LEDGER')) return text.startsWith('SELECT') ? 'dedupLookup' : 'ledgerInsert';
  if (text.includes('STREAK_STATE') || text.includes('PENDING_STREAKS')) return text.startsWith('SELECT') ? 'streakLookup' : 'streakUpdate';
  if (text.includes('GIFT_RULES')) return 'giftRuleQuery';
  if (text.includes('SESSION_STATS')) return text.startsWith('SELECT') ? 'statsRead' : 'statsUpdate';
  if (text.includes('SETTINGS')) return 'settingsQuery';
  if (text.includes('AUDIT_LOG')) return 'auditWrite';
  if (text.includes('ROUNDS')) return text.startsWith('SELECT') ? 'roundRead' : 'roundUpdate';
  return 'metadataQuery';
}
export function instrumentStore(store: GameStore, measurements: Measurements) {
  const db = store.db;
  const originalPrepare = db.prepare;
  const originalExec = db.exec;
  const originalTransaction = store.transaction;
  db.exec = function(sql: string) { return measurements.measure(sqlStage(sql), () => originalExec.call(db, sql)); };
  db.prepare = function(sql: string) {
    const statement = measurements.measure('statementPrepare', () => originalPrepare.call(db, sql));
    return new Proxy(statement, { get(target, property) {
      const value: unknown = Reflect.get(target, property, target);
      if (typeof value !== 'function') return value;
      if (property === 'get' || property === 'all' || property === 'run') {
        return (...args: SQLInputValue[]) => measurements.measure(sqlStage(sql), () => Reflect.apply(value, target, args) as unknown);
      }
      return value.bind(target) as unknown;
    } });
  };
  store.transaction = function<T>(work: () => T): T {
    return measurements.measure('transactionIncludingCommit', () => originalTransaction.call(store, work) as T);
  };
  return () => { db.prepare = originalPrepare; db.exec = originalExec; store.transaction = originalTransaction; };
}

const fixedTime = 1700000000000;
type Fixture = { input: unknown; direct?: true; expectedStatus: string; quantity: number; ruleIndex?: number };
function fixture(index: number, defaults: Defaults): Fixture {
  const position = index % 16; const cycle = Math.floor(index / 16);
  const ruleIndex = position === 1 || position === 12 || position === 15 ? 5 : position === 11 ? 2 : position === 14 ? 4 : 0;
  const quantity = position === 12 ? 10 : position >= 2 && position <= 6 ? [1, 2, 5, 5, 3][position - 2]! : position === 10 ? 6 : 1;
  if (position === 9) return { input: '{invalid', expectedStatus: 'rejected', quantity: 0 };
  if (position === 13) return { input: { source: 'mock', id: `mock-${index}`, userId: 'synthetic', giftId: null,
    ruleId: defaults.rules[0]!.id, timestamp: new Date(fixedTime).toISOString(), quantity: 1 }, direct: true, expectedStatus: 'ignored', quantity: 1 };
  const combo = (position >= 2 && position <= 6) || position === 10;
  return { input: JSON.stringify({ event: 'gift', fixture: true, data: {
    msgId: `bench-${position === 7 ? cycle * 16 : index}`, userId: 'synthetic',
    giftId: position === 8 ? '9999999' : defaults.rules[ruleIndex]!.giftId,
    timestamp: fixedTime, repeatCount: quantity, giftType: combo ? 1 : 0,
    ...(combo ? { groupId: `combo-${cycle}`, repeatEnd: position === 5 || position === 10 } : {}),
  } }), expectedStatus: position === 7 ? 'duplicate' : position === 8 ? 'unmapped' : position === 10 ? 'quarantined'
    : position === 5 || position === 6 ? 'ignored' : 'applied',
    quantity: position === 7 || position === 10 || position === 5 || position === 6 ? 0
      : position === 3 ? 1 : position === 4 ? 3 : quantity, ruleIndex };
}

function executeFixture(engine: GameEngine, item: Fixture, timings?: Measurements) {
  const measure = <T>(name: string, work: () => T) => timings ? timings.measure(name, work) : work();
  let event: NormalizedEvent;
  if (item.direct) event = normalizedEventSchema.parse(item.input);
  else {
    let parsed: unknown;
    try { parsed = measure('jsonParse', () => JSON.parse(item.input as string) as unknown); }
    catch { return { status: 'rejected', quantityDelta: 0, brickDelta: 0 }; }
    const outcome = measure('normalizeIncludingValidation', () => normalizeTikfinity(parsed, { fixtures: true }));
    if (outcome.kind !== 'gift') return { status: 'rejected', quantityDelta: 0, brickDelta: 0 };
    event = outcome.event;
  }
  const result = measure('engineIngest', () => engine.ingest(event));
  const snapshot = measure('snapshotGeneration', () => engine.state());
  measure('jsonSerialization', () => JSON.stringify(snapshot));
  return result;
}

async function loadRun(rate: number, repetition: number, full: boolean, memory: boolean) {
  const defaults = benchmarkDefaults(); const temp = createTemporaryStore(defaults, memory);
  const { store } = temp; const engine = new GameEngine(store, defaults, { clock: () => new Date(fixedTime) });
  let restore: (() => void) | undefined;
  let eventLoop: ReturnType<typeof monitorEventLoopDelay> | undefined;
  try {
    engine.start();
    const warmupMs = full ? 10000 : 100; const durationMs = full ? 30000 : 1000;
    // Warmup uses its own IDs, and its state is reset outside the measured interval.
    let warmIndex = 0; const warmStart = performance.now();
    while (performance.now() - warmStart < warmupMs) {
      if (rate) executeFixture(engine, fixture(warmIndex++, defaults));
      await delay(rate ? 1000 / rate : Math.min(warmupMs, 20));
    }
    const warmLedger = Number(store.db.prepare('SELECT COUNT(*) AS n FROM event_ledger').get()?.['n']);
    engine.reset(true); engine.start();
    // New phase namespace: IDs and combo groups must not collide with warmup.
    const phaseOffset = Math.ceil((warmIndex + 16) / 16) * 16;
    const beforeRevision = store.revision(); const beforeStats = store.stats('tikfinity'); const beforeMock = store.stats('mock');
    const timings = new Measurements(); restore = instrumentStore(store, timings);
    eventLoop = monitorEventLoopDelay({ resolution: 1 }); eventLoop.enable();
    const cpuStart = process.cpuUsage(); const utilizationStart = performance.eventLoopUtilization();
    const memoryStart = process.memoryUsage(); let memoryPeak = memoryStart;
    const expectedBricks = { messi: 1000, ronaldo: 1000 };
    const counts: Record<string, number> = { applied: 0, ignored: 0, duplicate: 0, unmapped: 0, quarantined: 0, rejected: 0, pending: 0 };
    let quantity = 0; let mockQuantity = 0; let brickChanges = 0; let sent = 0;
    const planned = Math.round(rate * durationMs / 1000); const start = performance.now();
    for (let index = 0; index < planned; index++) {
      const deadline = start + index * 1000 / rate;
      const remaining = deadline - performance.now(); if (remaining > 0) await delay(remaining);
      assert.ok(performance.now() - start < durationMs + 15000, 'Bounded load timeout exceeded.');
      timings.add('scheduledArrivalDelay', Math.max(0, performance.now() - deadline));
      const item = fixture(phaseOffset + index, defaults);
      const result = timings.measure('receiveToSerializedSnapshot', () => executeFixture(engine, item, timings));
      sent++; counts[result.status] = (counts[result.status] ?? 0) + 1;
      assert.equal(result.status, item.expectedStatus, `Fixture status at ${index}`);
      assert.equal(result.quantityDelta, item.quantity, `Fixture quantity at ${index}`);
      if (item.direct) mockQuantity += item.quantity; else quantity += item.quantity;
      if (result.status === 'applied') {
        const rule = defaults.rules[item.ruleIndex!]!;
        const team = rule.action === 'build' ? rule.team : rule.team === 'messi' ? 'ronaldo' : 'messi';
        const before = expectedBricks[team];
        expectedBricks[team] = Math.max(0, Math.min(1000000, before + item.quantity * rule.amount * (rule.action === 'build' ? 1 : -1)));
        const expectedDelta = expectedBricks[team] - before;
        assert.equal(result.brickDelta, expectedDelta); brickChanges += Math.abs(expectedDelta);
      }
      const currentMemory = process.memoryUsage();
      memoryPeak = { rss: Math.max(memoryPeak.rss, currentMemory.rss), heapUsed: Math.max(memoryPeak.heapUsed, currentMemory.heapUsed),
        heapTotal: Math.max(memoryPeak.heapTotal, currentMemory.heapTotal), external: Math.max(memoryPeak.external, currentMemory.external),
        arrayBuffers: Math.max(memoryPeak.arrayBuffers, currentMemory.arrayBuffers) };
    }
    const remaining = start + durationMs - performance.now(); if (remaining > 0) await delay(remaining);
    const elapsedMs = performance.now() - start; const cpu = process.cpuUsage(cpuStart);
    const utilization = performance.eventLoopUtilization(utilizationStart); eventLoop.disable();
    restore(); restore = undefined;
    const actual = engine.state(); const stats = store.stats('tikfinity');
    const ledger = Number(store.db.prepare('SELECT COUNT(*) AS n FROM event_ledger').get()?.['n']) - warmLedger;
    const expectedLedger = sent - counts['duplicate']! - counts['rejected']!;
    assert.deepEqual(actual.round?.bricks, expectedBricks);
    assert.equal(stats.giftQuantity - beforeStats.giftQuantity, quantity);
    assert.equal(store.stats('mock').giftQuantity - beforeMock.giftQuantity, mockQuantity);
    assert.equal(ledger, expectedLedger); assert.equal(actual.revision - beforeRevision, expectedLedger);
    assert.equal(actual.status, 'RUNNING'); assert.equal(actual.round?.winner, null); assert.equal(actual.source, 'tikfinity');
    const appliedQuantity = Number(store.db.prepare("SELECT COALESCE(SUM(json_extract(data,'$.quantityDelta')),0) AS n FROM event_ledger WHERE source='tikfinity' AND status='applied' AND sequence>?").get(warmLedger)?.['n']);
    assert.equal(stats.appliedQuantity - beforeStats.appliedQuantity, appliedQuantity);
    return { rate, repetition, mode: memory ? 'memory-control' : 'disk-WAL-FULL', plannedMessages: planned, sentMessages: sent,
      receivedMessages: sent, processedMessages: sent - counts['rejected']!, counts, pendingBacklog: 0,
      durationMs: elapsedMs, warmupMs, actualReceivedPerSecond: sent * 1000 / elapsedMs,
      actualProcessedPerSecond: (sent - counts['rejected']!) * 1000 / elapsedMs,
      giftQuantityDelta: quantity, brickChanges, timings: timings.result(),
      eventLoopDelay: { unit: 'ms', count: eventLoop.count, min: eventLoop.count ? eventLoop.min / 1e6 : null,
        max: eventLoop.count ? eventLoop.max / 1e6 : null, mean: eventLoop.count ? eventLoop.mean / 1e6 : null,
        p50: eventLoop.count ? eventLoop.percentile(50) / 1e6 : null, p95: eventLoop.count ? eventLoop.percentile(95) / 1e6 : null, p99: eventLoop.count ? eventLoop.percentile(99) / 1e6 : null },
      eventLoopUtilization: utilization, cpu: { userMs: cpu.user / 1000, systemMs: cpu.system / 1000, percentOfOneCore: (cpu.user + cpu.system) / (elapsedMs * 10) },
      memory: { scope: 'benchmark Node process; includes generator/instrumentation; bytes; peak sampled after each message', start: memoryStart, end: process.memoryUsage(), peak: memoryPeak },
      correctness: { pass: true, expectedBricks, actualBricks: actual.round?.bricks, expectedGiftQuantity: quantity, actualGiftQuantity: stats.giftQuantity - beforeStats.giftQuantity,
        expectedLedger, actualLedger: ledger, expectedRevisionDelta: expectedLedger, actualRevisionDelta: actual.revision - beforeRevision,
        duplicateCount: counts['duplicate'], combo: '1→2→5→5 final→3 out-of-order gives 5; finalized→6 quarantined (when full cycle fits)',
        sourceIsolation: 'mock events are ignored by live-source round; their statistics remain separate', winner: actual.round?.winner, roundStatus: actual.status } };
  } finally { eventLoop?.disable(); restore?.(); temp.cleanup(); }
}

export async function runBackend(options: BenchmarkOptions) {
  const startedAt = new Date().toISOString(); const runs = [];
  for (const memory of [false, true]) {
    for (const rate of [0, 1, 10, 25, 50, 95, 125]) {
      for (let repetition = 1; repetition <= (options.full ? 3 : 1); repetition++) { runs.push(await loadRun(rate, repetition, options.full, memory)); writeResult(options.output, 'backend-progress.json', { partial: true, runs }); console.log(`Backend completed ${memory ? 'memory' : 'disk-FULL'} rate=${rate} repetition=${repetition}`); }
    }
  }
  const temp = createTemporaryStore(benchmarkDefaults(), true);
  const coreTimings = new Measurements();
  try {
    const defaults = benchmarkDefaults(); const engine = new GameEngine(temp.store, defaults, { clock: () => new Date(fixedTime) });
    const round = engine.start(); const event: NormalizedEvent = { source: 'mock', id: 'micro', userId: 'synthetic', giftId: null,
      timestamp: new Date(fixedTime).toISOString(), quantity: 1, ruleId: defaults.rules[0]!.id };
    for (let i = 0; i < (options.full ? 10000 : 1000); i++) {
      coreTimings.measure('validationStandalone', () => normalizedEventSchema.parse(event));
      coreTimings.measure('gameCoreStandalone', () => applyGift(round, defaults.rules[0]!, 1, event.timestamp));
    }
  } finally { temp.cleanup(); }
  const result = { status: 'measured', startedAt, finishedAt: new Date().toISOString(), full: options.full,
    scope: 'In-process synthetic fixture → real normalizer → real GameEngine/GameStore → snapshot/serialization. No WebSocket or provider rate limiter in this suite.',
    notes: ['125 message/s measures core only; actual provider overload protection is tested separately.',
      'No maximum-throughput claim. Full: 10s warmup +30s measurement ×3 per rate/storage; quick: 100ms +1s ×1.',
      'SQL execution timings exclude prepare, transaction includes nested SQL and COMMIT; stage durations overlap and must not be summed.',
      'Standalone validation/core microbenchmarks are separate measurements, not isolated stages inside ingest. Normalizer includes its schema validation.',
      'All messages, including invalid/duplicate/ignored/quarantined, remain in counters; no async application queue in this in-process suite.',
      'Instrumentation wraps only isolated benchmark objects; production source/protocol/defaults/database remain unchanged.'],
    unavailable: { websocketBroadcast: 'Measured by separate WebSocket suite; not present in in-process core benchmark.',
      gameCoreInsideIngest: 'Unavailable without production instrumentation; real pure applyGift measured separately.',
      validationInsideIngest: 'Included in engineIngest; real schema measured separately.' },
    standaloneTimings: coreTimings.result(), runs };
  writeResult(options.output, 'backend-results.json', result); return result;
}
