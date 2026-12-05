import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';
import type { Page } from '@playwright/test';
import { WebSocket } from 'ws';
import type { GiftRule } from '@goat/shared';
import type { GameEngine } from '../../apps/server/src/core/engine.ts';
import type { startServer as StartServer } from '../../apps/server/src/server.ts';
import type { EventResult } from '../../apps/server/src/core/engine.ts';
type GameState = ReturnType<GameEngine['state']>;

export function readpressureDistribution(values: number[]) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const p = (fraction: number) => sorted.length ? sorted[Math.ceil(sorted.length * fraction) - 1]! : null;
  return { count: sorted.length, mean: sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : null,
    p50: p(.5), p95: p(.95), p99: p(.99), max: sorted.at(-1) ?? null };
}
export function readpressureSelfCheck() {
  assert.deepEqual(readpressureDistribution([3, 1, Number.NaN, 2]), { count: 3, mean: 2, p50: 2, p95: 3, p99: 3, max: 3 });
  assert.equal(readpressureDistribution([]).mean, null);
  assert.throws(() => assertReadpressureCounts({ planned: 1, sent: 0, committed: 0, received: 0, lost: 0 }));
  assert.throws(() => assertReadpressureCounts({ planned: 1, sent: 1, committed: 1, received: 0, lost: 1 }));
  assertReadpressureCounts({ planned: 1, sent: 1, committed: 1, received: 1, lost: 0 });
}
export function assertReadpressureCounts(counts: { planned: number; sent: number; committed: number; received: number; lost: number }) {
  assert.ok(counts.planned > 0 && counts.sent > 0, 'A zero-event benchmark cannot pass');
  assert.equal(counts.sent, counts.committed); assert.equal(counts.sent, counts.received); assert.equal(counts.lost, 0);
  assert.ok(counts.planned >= counts.sent);
}
type Network = { requests: Record<string, number>; durations: Record<string, number[]>; failures: string[]; wsOpened: number; wsClosed: number };
function observe(page: Page): Network {
  const result: Network = { requests: {}, durations: {}, failures: [], wsOpened: 0, wsClosed: 0 };
  const starts = new Map<object, number>();
  page.on('request', (request) => { const url = new URL(request.url()); if (!url.pathname.startsWith('/api/')) return;
    const key = `${request.method()} ${url.pathname}${url.search}`;
    result.requests[key] = (result.requests[key] ?? 0) + 1; starts.set(request, performance.now()); });
  page.on('requestfinished', (request) => { const start = starts.get(request); if (start === undefined) return;
    const key = `${request.method()} ${new URL(request.url()).pathname}`;
    (result.durations[key] ??= []).push(performance.now() - start); starts.delete(request); });
  page.on('requestfailed', (request) => { starts.delete(request); if (result.failures.length < 100) result.failures.push(`${new URL(request.url()).pathname}: ${request.failure()?.errorText}`); });
  page.on('websocket', (socket) => { result.wsOpened++; socket.on('close', () => result.wsClosed++); });
  return result;
}
function loopResult(histogram: ReturnType<typeof monitorEventLoopDelay>) {
  return { count: histogram.count, mean: histogram.count ? histogram.mean / 1e6 : null,
    p50: histogram.count ? histogram.percentile(50) / 1e6 : null, p95: histogram.count ? histogram.percentile(95) / 1e6 : null,
    p99: histogram.count ? histogram.percentile(99) / 1e6 : null, max: histogram.count ? histogram.max / 1e6 : null };
}
function cleanup(directory: string) {
  const target = resolve(directory); assert.ok(target.startsWith(resolve(tmpdir()) + sep));
  assert.ok(basename(target).startsWith('goat-readpressure-')); rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
function seed(path: string, rules: GiftRule[], state: GameState, providerSessionId: string, size: number) {
  assert.ok(state.round);
  const db = new DatabaseSync(path, { timeout: 1000, enableForeignKeyConstraints: true });
  const started = performance.now();
  try {
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
    assert.equal(db.prepare('PRAGMA journal_mode').get()?.['journal_mode'], 'wal');
    assert.equal(db.prepare('PRAGMA synchronous').get()?.['synchronous'], 2);
    const insert = db.prepare('INSERT INTO event_ledger(source,event_id,round_id,status,data) VALUES(?,?,?,?,?)');
    const applied = { mock: 0, tikfinity: 0 };
    for (let offset = 0; offset < size; offset += 10000) {
      db.exec('BEGIN IMMEDIATE');
      try {
        for (let index = offset; index < Math.min(offset + 10000, size); index++) {
          const source = index % 2 ? 'mock' : 'tikfinity'; const rule = rules[index % rules.length]!;
          const unmapped = index % 10 === 0; const ignored = index % 10 === 1;
          const status = unmapped ? 'unmapped' : ignored ? 'ignored' : 'applied'; if (status === 'applied') applied[source]++;
          const row: EventResult = { event: { source, id: `readpressure-seed-${index}`, userId: `synthetic-${index % 100}`,
            giftId: unmapped ? String(9900000 + index % 20) : rule.giftId, quantity: 1, coinValue: 1,
            providerSessionId, timestamp: state.round.startedAt, ...(source === 'mock' ? { ruleId: rule.id } : {}) },
            roundId: state.round.id, status, reason: unmapped ? 'unknown_gift' : ignored ? 'source_mismatch' : 'applied',
            quantityDelta: 1, brickDelta: status === 'applied' ? rule.amount * (rule.action === 'build' ? 1 : -1) : 0,
            rule: unmapped ? null : rule, receivedAt: state.round.startedAt };
          insert.run(source, row.event.id, state.round.id, status, JSON.stringify(row));
        }
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const source of ['mock', 'tikfinity'] as const) db.prepare('UPDATE session_stats SET data=? WHERE source=?').run(JSON.stringify({
        giftQuantity: size / 2, appliedQuantity: applied[source], knownCoinTotal: source === 'tikfinity' ? size / 2 : 0,
        unknownCoinQuantity: source === 'mock' ? size / 2 : 0, wins: { messi: 0, ronaldo: 0 } }), source);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    assert.equal(db.prepare('SELECT COUNT(*) n FROM event_ledger').get()?.['n'], size);
    return { rows: size, elapsedMs: performance.now() - started, journalMode: 'wal', synchronous: 2,
      currentProviderSessionRows: size / 2, unmappedQuantity: size / 10,
      method: 'Prepared direct inserts after production server startup, on a second temporary-file connection closed before measurements; production INSERT triggers maintain any aggregate. Session ID read from this server. Synthetic historic scores not replayed.' };
  } finally { db.close(); }
}

export async function runReadpressure(options: { full: boolean; output: string; productionRoot?: string; size?: number }) {
  readpressureSelfCheck(); const root = resolve(options.productionRoot ?? '.'); const output = resolve(options.output);
  assert.ok(output.toLowerCase().includes('05b') && !output.toLowerCase().includes('05a'), 'Readpressure evidence requires explicit QA05B output');
  mkdirSync(output, { recursive: true }); const runId = `05b-readpressure-${randomUUID()}`;
  const provenance = { runId, startedAt: new Date().toISOString(), baselineCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    workingTree: execFileSync('git', ['status', '--short'], { encoding: 'utf8' }), node: process.version, productionRoot: root,
    hashes: Object.fromEntries(['apps/server/dist/server.js', 'apps/server/dist/db/store.js', 'apps/server/dist/providers/tikfinity.js', 'apps/web/dist/index.html', 'scripts/benchmark/readpressure.ts'].map((path) => {
      const actual = path.startsWith('scripts/') ? resolve(path) : join(root, path);
      return [path, createHash('sha256').update(readFileSync(actual)).digest('hex')]; })) };
  writeFileSync(join(output, 'readpressure-runner.ts.txt'), readFileSync(fileURLToPath(import.meta.url)));
  const { startServer } = await import(pathToFileURL(join(root, 'apps/server/dist/server.js')).href) as { startServer: typeof StartServer };
  const directory = mkdtempSync(join(tmpdir(), 'goat-readpressure-')); const databasePath = join(directory, 'readpressure.sqlite');
  let server: Awaited<ReturnType<typeof startServer>>;
  try { server = await startServer({ port: 0, databasePath, dev: false, serveWeb: true, fixtureMode: false }); }
  catch (error) { cleanup(directory); throw error; }
  const base = `http://127.0.0.1:${server.address.port}`;
  let preparingSeed = true;
  const api = async <T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> => {
    // Synchronous QA seeding can outlive the server's idle keep-alive timeout.
    const response = await fetch(`${base}/api${path}`, { method, headers: { Origin: base, 'Content-Type': 'application/json', ...(preparingSeed ? { Connection: 'close' } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000) });
    assert.equal(response.ok, true, `${method} ${path}: HTTP${response.status}`); return await response.json() as T;
  };
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined; let sequence = 0;
  const results: unknown[] = []; let totalMeasuredCommitted = 0;
  try {
    await api('/settings', { targetBricks: 1_000_000, initialBricks: 1000, autoNext: false, provider: 'mock' }, 'PATCH');
    let rules = await api<GiftRule[]>('/rules');
    for (const [index, rule] of rules.entries()) await api(`/rules/${rule.id}`, { giftId: String(800000 + index) }, 'PATCH');
    rules = await api<GiftRule[]>('/rules'); await api('/round/start', {});
    const provider = await api<{ sessionId: string; socket: string }>('/provider'); assert.equal(provider.socket, 'disconnected');
    const state = await api<GameState>('/state'); const size = options.size ?? 100000; assert.equal(size % 10, 0);
    const seeded = seed(databasePath, rules, state, provider.sessionId, size);
    preparingSeed = false;
    const queries: Record<string, unknown> = {};
    for (const path of ['/provider/stats', '/provider/unmapped?limit=50&offset=0', '/events?source=tikfinity&limit=50&offset=0']) {
      const durations: number[] = []; let response: unknown;
      for (let index = 0; index < (options.full ? 11 : 4); index++) { const started = performance.now(); response = await api(path); durations.push(performance.now() - started); }
      if (path === '/provider/stats') assert.equal((response as { total: { gifts: number } }).total.gifts, size / 2);
      else {
        assert.ok(Array.isArray(response) && response.length > 0, `${path} cannot pass with empty data`);
        if (path.startsWith('/provider/unmapped')) assert.equal((response as { quantity: number }[]).reduce((sum, row) => sum + Number(row.quantity), 0), size / 10);
        if (path.startsWith('/events')) assert.ok((response as EventResult[]).every((row) => row.event.source === 'tikfinity'));
      }
      queries[path] = { firstObservedMs: durations[0], warmMs: readpressureDistribution(durations.slice(1)), responseRows: Array.isArray(response) ? response.length : null };
    }
    browser = await chromium.launch({ channel: process.env['PLAYWRIGHT_CHANNEL'] ?? 'msedge', headless: true });
    const warmupMs = options.full ? 10000 : 150; const measurementMs = options.full ? 30000 : 2000;
    // Same histogram resolutions and workload policy for every control and loaded condition.
    for (const repetition of Array.from({ length: options.full ? 3 : 1 }, (_, i) => i + 1)) {
      for (const condition of ['idle-no-browser', 'overlay-only', 'overview', 'statistics', 'history', 'mapping']) {
        const context = await browser.newContext({ viewport: { width: 1080, height: 1920 } });
        let socket: WebSocket | undefined;
        const histograms: { resolution: number; histogram: ReturnType<typeof monitorEventLoopDelay> }[] = [];
        try {
          let overlay: Page | undefined; let admin: Page | undefined; let network: Network | undefined;
          const errors: string[] = [];
          if (condition !== 'idle-no-browser') {
            overlay = await context.newPage(); overlay.on('pageerror', (error) => errors.push(error.message));
            await overlay.goto(`${base}/overlay?benchmark=1`); await overlay.waitForFunction(() => document.querySelector('canvas')?.dataset['scene'] === 'play');
            if (condition !== 'overlay-only') {
              admin = await context.newPage(); network = observe(admin); admin.on('pageerror', (error) => errors.push(error.message));
              await admin.goto(`${base}/admin#${condition}`);
              await admin.getByRole('heading', { name: condition === 'overview' ? 'Tổng quan' : condition === 'statistics' ? 'Thống kê' : condition === 'history' ? 'Lịch sử' : 'Mapping quà', exact: true }).waitFor();
            }
            await overlay.bringToFront();
          }
          const visibility = { overlay: overlay ? await overlay.evaluate(() => document.visibilityState) : null,
            admin: admin ? await admin.evaluate(() => document.visibilityState) : null };
          const beforeState = await api<GameState>('/state'); const beforeStats = await api<{ mock: { giftQuantity: number } }>('/stats');
          const selected = rules.filter((rule) => rule.action === 'build' && rule.amount === 1);
          assert.equal(selected.length, 2);
          const pending = new Map<string, number>(); const presentations: number[] = []; const pings: number[] = [];
          let received = 0; let pingTimeout = 0;
          socket = new WebSocket(`${base.replace('http:', 'ws:')}/ws`, { origin: base });
          socket.on('message', (raw) => { const message = JSON.parse(String(raw)) as { type: string; eventId?: string };
            if (message.type === 'game.presentation' && message.eventId && pending.has(message.eventId)) { presentations.push(performance.now() - pending.get(message.eventId)!); pending.delete(message.eventId); received++; } });
          await new Promise<void>((done, fail) => {
            const timer = setTimeout(() => { socket!.terminate(); fail(new Error('QA WebSocket handshake exceeded 5s')); }, 5000);
            socket!.once('open', () => { clearTimeout(timer); done(); });
            socket!.once('error', (error) => { clearTimeout(timer); fail(error); });
          });
          await delay(warmupMs);
          if (network) { network.requests = {}; network.durations = {}; network.failures = []; }
          histograms.push(...[1, 10].map((resolution) => ({ resolution, histogram: monitorEventLoopDelay({ resolution }) })));
          for (const item of histograms) item.histogram.enable();
          const cpuStart = process.cpuUsage(); const eluStart = performance.eventLoopUtilization(); const memoryStart = process.memoryUsage();
          const started = performance.now(); const ingest: number[] = []; let sent = 0; let committed = 0; let rejected = 0;
          const rate = condition === 'idle-no-browser' ? 0 : 10;
          let nextGift = started; let nextPing = started; let nextPingSequence = 0;
          const pingPending = new Map<string, number>();
          socket.on('pong', (raw) => { const key = String(raw); const at = pingPending.get(key); if (at !== undefined) { pings.push(performance.now() - at); pingPending.delete(key); } });
          while (performance.now() - started < measurementMs) {
            const now = performance.now();
            if (now >= nextPing) { const key = `${runId}:${++nextPingSequence}`; pingPending.set(key, now); socket.ping(key); nextPing = now + 200; }
            if (rate && now >= nextGift) {
              const id = `${runId}-${++sequence}`; const selectedRule = selected[sent % 2]!;
              pending.set(id, performance.now()); sent++; const at = performance.now();
              const row = await api<EventResult>('/mock/event', { id, ruleId: selectedRule.id, quantity: 1 });
              ingest.push(performance.now() - at); if (row.status === 'applied') committed++; else rejected++;
              nextGift = Math.max(nextGift + 1000 / rate, performance.now());
            }
            await delay(2);
          }
          const elapsedMs = performance.now() - started;
          for (const item of histograms) item.histogram.disable();
          const cpu = process.cpuUsage(cpuStart); const elu = performance.eventLoopUtilization(eluStart); const memoryEnd = process.memoryUsage();
          const drainStarted = performance.now(); while ((pending.size || pingPending.size) && performance.now() - drainStarted < 5000) await delay(10);
          pingTimeout += pingPending.size;
          const afterState = await api<GameState>('/state'); const afterStats = await api<{ mock: { giftQuantity: number } }>('/stats');
          const counts = { planned: rate ? Math.ceil(measurementMs * rate / 1000) : 0, sent, committed, received, lost: pending.size,
            rejected, duplicates: 0, timeout: pingTimeout, disconnect: socket.readyState === WebSocket.OPEN ? 0 : 1,
            unsentSlots: rate ? Math.max(0, Math.ceil(measurementMs * rate / 1000) - sent) : 0 };
          if (rate) {
            assertReadpressureCounts(counts); assert.equal(afterStats.mock.giftQuantity - beforeStats.mock.giftQuantity, sent);
            assert.equal(afterState.revision - beforeState.revision, sent); assert.ok(beforeState.round && afterState.round);
            assert.equal(afterState.round.bricks.messi - beforeState.round.bricks.messi, Math.ceil(sent / 2));
            assert.equal(afterState.round.bricks.ronaldo - beforeState.round.bricks.ronaldo, Math.floor(sent / 2));
          }
          assert.equal(errors.length, 0); assert.equal(pingTimeout, 0); totalMeasuredCommitted += committed;
          results.push({ condition, repetition, size, warmupMs, requestedMeasurementMs: measurementMs, elapsedMs, counts,
            actualGiftRate: sent * 1000 / elapsedMs, httpMockIngestMs: readpressureDistribution(ingest),
            nodeSendToPresentationMs: readpressureDistribution(presentations), protocolRttMs: readpressureDistribution(pings),
            eventLoop: histograms.map((item) => ({ resolution: item.resolution, ...loopResult(item.histogram) })), eventLoopUtilization: elu,
            nodeServerAndHarness: { cpuMicroseconds: cpu, memoryStart, memoryEnd },
            visibility, admin: network ? { requests: network.requests, durationsMs: Object.fromEntries(Object.entries(network.durations).map(([key, values]) => [key, readpressureDistribution(values)])),
              failedRequests: network.failures, wsOpenedIncludingStartup: network.wsOpened, wsActiveAtEnd: network.wsOpened - network.wsClosed } : null,
            correctness: { pass: rate ? true : null, reason: rate ? 'Nonempty synthetic fixture; commit, presentation, stats, exact revision and both scores reconciled' : 'Idle control; no gift correctness PASS assigned',
              revisionDelta: afterState.revision - beforeState.revision, giftQuantityDelta: afterStats.mock.giftQuantity - beforeStats.mock.giftQuantity }, browserErrors: errors });
          if (repetition === 1 && admin) await admin.screenshot({ path: join(output, `readpressure-${condition}.png`) });
          writeFileSync(join(output, 'dashboard-readpressure.partial.json'), JSON.stringify({ ...provenance, seeded, queries, results }, null, 2));
          console.log(`QA05B readpressure ${condition}/${repetition}: ${sent} sent, ${received} presentation, ingestP95=${readpressureDistribution(ingest).p95}, loop1P95=${loopResult(histograms[0]!.histogram).p95}`);
        } finally { for (const item of histograms) item.histogram.disable(); socket?.terminate(); await context.close(); }
      }
    }
    const db = new DatabaseSync(databasePath, { readOnly: true }); let finalLedger: number; let integrity: unknown;
    try { finalLedger = Number(db.prepare('SELECT COUNT(*) n FROM event_ledger').get()?.['n']); integrity = db.prepare('PRAGMA integrity_check').get()?.['integrity_check']; } finally { db.close(); }
    assert.equal(integrity, 'ok'); assert.ok(totalMeasuredCommitted > 0); assert.equal(finalLedger, size + totalMeasuredCommitted);
    assert.equal((await api<{ socket: string }>('/provider')).socket, 'disconnected');
    assert.equal((await api<{ total: { gifts: number } }>('/provider/stats')).total.gifts, size / 2);
    const result = { suite: '05b-dashboard-readpressure', status: 'measured', ...provenance, finishedAt: new Date().toISOString(),
      full: options.full, browser: { channel: process.env['PLAYWRIGHT_CHANNEL'] ?? 'msedge', version: browser.version(), headed: false, overlayForeground: true },
      server: { port: server.address.port, database: 'temporary-file-WAL-FULL', source: 'MOCK TEST MODE', tikfinityConnected: false }, seeded, queries, results,
      integrity, finalLedger, cleanup: 'Server/browser/sockets closed; checked temporary directory deleted in finally',
      methodology: ['Production emitted server and web assets; no operator DB/port or TikFinity connection. Node harness and server share process/clock; browser is a separate process.',
        'Dataset 50% mock/50% tikfinity; 80% applied/10% ignored/10% unmapped. Both mapped catalog and provider current-session statistics are nonempty.',
        '10 MOCK HTTP requests/s target, sequential bounded requests; planned/sent/committed/presentation/unsent reconciled. Scheduling pauses under blocking, so achieved rate is reported.',
        'Warmup is settled idle browser exposure, without gift ingest. Measurement includes loopback HTTP, JSON, COMMIT, WS transport and harness; it is not isolated core-ingest latency.',
        'Node WebSocket protocol ping RTT and send-to-presentation use performance.now in one process; no physical display/audio or cross-process one-way claim.',
        'monitorEventLoopDelay resolutions 1 and 10ms observed simultaneously in every window; no idle subtraction. CPU/memory scope includes server + generator + instrumentation.',
        'First observed query is not guaranteed OS cold cache; warm query repeats are separate. Seed/startup/queries/screenshots excluded from measurement windows.',
        'Admin uses real production polling; overlay stays foreground, so browser background timer policy applies. Request durations use Node Playwright event arrivals including server blocking.',
        'Full important windows repeated three times, 10s warm/30s measured; no OBS/TikTok LIVE, 1m optional omitted.'] };
    writeFileSync(join(output, 'dashboard-readpressure.json'), JSON.stringify(result, null, 2));
    return result;
  } catch (error) {
    writeFileSync(join(output, 'dashboard-readpressure.failure.json'), JSON.stringify({ ...provenance, status: 'failed', finishedAt: new Date().toISOString(),
      completedWindows: results.length, error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : String(error) }, null, 2));
    throw error;
  } finally { try { await browser?.close(); } finally { try { await server.close(); } finally { cleanup(directory); } } }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const output = process.argv.find((argument) => argument.startsWith('--output='))?.slice('--output='.length);
  const productionRoot = process.argv.find((argument) => argument.startsWith('--production-root='))?.slice('--production-root='.length);
  const size = Number(process.argv.find((argument) => argument.startsWith('--size='))?.slice('--size='.length) ?? '100000');
  if (!output) throw new Error('Explicit --output=docs/qa/05b-backend-optimization/<before|after> is required');
  await runReadpressure({ full: process.argv.includes('--full'), output, ...(productionRoot ? { productionRoot } : {}), size });
}
