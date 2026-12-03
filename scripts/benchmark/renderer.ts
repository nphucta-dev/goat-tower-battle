import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance, monitorEventLoopDelay } from 'node:perf_hooks';
import { chromium } from '@playwright/test';
import type { Page, CDPSession } from '@playwright/test';
import { giftRuleSchema } from '@goat/shared';
import type { GameSnapshot, GiftRule } from '@goat/shared';
import type { startServer as StartServer } from '../../apps/server/src/server.ts';
import type { BrowserBenchmark } from '../../apps/web/src/benchmark.ts';

type Probe = ReturnType<BrowserBenchmark['read']>;
type ProbeWindow = Window & { __goatBenchmark?: BrowserBenchmark };
type Counters = { rest: Record<string, number>; wsOpened: number; wsClosed: number; wsFrames: number; wsBytes: number; failures: number };
type MockStats = { giftQuantity: number; appliedQuantity: number; wins: Record<GiftRule['team'], number> };
type ExpectedAction = { team: GiftRule['team']; ruleAction: GiftRule['action']; quantity: number; amount: number };
const unavailable = (reason: string) => ({ available: false, reason });
const delay = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const scenarios = [
  ['A', 'Idle'], ['B', 'Single Build'], ['C', 'Combo Build'], ['D', 'Super Build'],
  ['E', 'Break Small'], ['F', 'Break Large'], ['G', 'Victory'], ['H', 'Both teams build'],
  ['I', 'Build and attack'], ['J', 'Both teams sustained 10 messages/s'], ['K', 'Tower rebase'],
  ['L', 'One message adds 10,000 bricks'], ['M', 'Reset during animation'],
  ['N', 'Reconnect during animation'], ['O', 'Auto-next round'], ['P', 'Reduced motion'],
] as const;
const navNames = ['Tổng quan', 'Trận đấu', 'TikFinity', 'Mapping quà', 'Thử nghiệm', 'Lịch sử', 'Thống kê', 'Âm thanh', 'Cấu hình', 'Sao lưu'];

export function rendererDistribution(values: number[]) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const percentile = (p: number) => sorted.length ? sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)]! : null;
  return { samples: sorted.length, mean: sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : null,
    p50: percentile(.5), p95: percentile(.95), p99: percentile(.99), max: sorted.at(-1) ?? null };
}
export function rendererExpectedBricks(initialBricks: number, targetBricks: number, actions: ExpectedAction[]) {
  const bricks = { messi: initialBricks, ronaldo: initialBricks };
  for (const action of actions) {
    const target = action.ruleAction === 'build' ? action.team : action.team === 'messi' ? 'ronaldo' : 'messi';
    const delta = action.amount * action.quantity * (action.ruleAction === 'build' ? 1 : -1);
    bricks[target] = Math.max(0, Math.min(targetBricks, bricks[target] + delta));
  }
  return bricks;
}
export function summarizeRendererProbe(probe: Probe) {
  const times = probe.frames.map((f) => f.ms);
  const stage = (from: string, to: string) => rendererDistribution(probe.marks.flatMap((mark) => {
    const a = mark.stages[from]; const b = mark.stages[to];
    return a !== undefined && b !== undefined && b >= a ? [b - a] : [];
  }));
  const peak = (key: 'objects' | 'activeObjects' | 'particles' | 'tweens' | 'textures') => probe.frames.length
    ? Math.max(...probe.frames.map((f) => f[key])) : null;
  return {
    frameTimeMs: rendererDistribution(times), activeEffectFrameTimeMs: rendererDistribution(probe.frames.filter((f) => f.animating || f.effectsActive).map((f) => f.ms)), averageFps: times.length ? 1000 * times.length / times.reduce((a, b) => a + b, 0) : null,
    framesOver16_67ms: times.filter((ms) => ms > 16.67).length,
    framesOver33_33ms: times.filter((ms) => ms > 33.33).length,
    longFramesOver50ms: times.filter((ms) => ms > 50).length,
    peakObjects: peak('objects'), peakActiveObjects: peak('activeObjects'), peakParticles: peak('particles'),
    peakTweens: peak('tweens'), peakTextureKeys: peak('textures'),
    browserLatencyMs: {
      presentationReceiveToGate: stage('presentationReceived', 'gateAccepted'),
      gateToRendererPresentation: stage('gateAccepted', 'rendererPresented'),
      presentationReceiveToFirstPhaserPostRender: stage('presentationReceived', 'firstPresentationPostRender'),
      snapshotReceiveToRendererApply: stage('snapshotReceived', 'rendererApplied'),
      rendererApplyToFirstPhaserPostRender: stage('rendererApplied', 'firstSnapshotPostRender'),
      presentationReceiveToAudioScheduled: stage('presentationReceived', 'audioScheduled'),
    },
    correlation: { totalRevisions: probe.marks.length,
      presentationsReceived: probe.marks.filter((m) => m.stages['presentationReceived'] !== undefined).length,
      gateAccepted: probe.marks.filter((m) => m.stages['gateAccepted'] !== undefined).length,
      gateRejected: probe.marks.filter((m) => m.stages['gateRejected'] !== undefined).length,
      presentationsMissingPostRender: probe.marks.filter((m) => m.eventId && m.stages['firstPresentationPostRender'] === undefined).length,
      audioSchedules: probe.marks.filter((m) => m.stages['audioScheduled'] !== undefined).length,
      examples: probe.marks.filter((m) => m.eventId).slice(0, 12),
      droppedMarks: probe.droppedMarks, droppedFrames: probe.droppedFrames },
  };
}

export function rendererSelfCheck() {
  assert.deepEqual(rendererDistribution([50, 10, 20, Number.NaN]), { samples: 3, mean: 80 / 3, p50: 20, p95: 50, p99: 50, max: 50 });
  assert.equal(rendererDistribution([]).p95, null);
  const measured = summarizeRendererProbe({ frames: [], droppedFrames: 0, droppedMarks: 0,
    marks: [{ sessionId: 'synthetic-selfcheck', revision: 1, eventId: 'test', stages: { presentationReceived: 10, gateAccepted: 11, firstPresentationPostRender: 20 } }] });
  assert.equal(measured.browserLatencyMs.presentationReceiveToFirstPhaserPostRender.mean, 10);
  assert.equal(measured.browserLatencyMs.rendererApplyToFirstPhaserPostRender.samples, 0);
  assert.equal(measured.averageFps, null);
  assert.equal(measured.correlation.presentationsMissingPostRender, 0);
  assert.deepEqual(rendererExpectedBricks(200, 1_000_000, [{ team: 'messi', ruleAction: 'build', amount: 1, quantity: 10_000 },
    { team: 'messi', ruleAction: 'break', amount: 50, quantity: 10 }]), { messi: 10_200, ronaldo: 0 });
  assert.deepEqual(rendererExpectedBricks(200, 201, [{ team: 'messi', ruleAction: 'build', amount: 100, quantity: 1 }]), { messi: 201, ronaldo: 200 });
}

function observe(page: Page): Counters {
  const counters: Counters = { rest: {}, wsOpened: 0, wsClosed: 0, wsFrames: 0, wsBytes: 0, failures: 0 };
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) {
      const key = `${request.method()} ${url.pathname}${url.search}`;
      counters.rest[key] = (counters.rest[key] ?? 0) + 1;
    }
  });
  page.on('requestfailed', () => counters.failures++);
  page.on('websocket', (socket) => {
    counters.wsOpened++;
    socket.on('close', () => counters.wsClosed++);
    socket.on('framereceived', (frame) => { counters.wsFrames++; counters.wsBytes += Buffer.byteLength(frame.payload); });
  });
  return counters;
}
function counterDelta(before: Counters, after: Counters) {
  return { rest: Object.fromEntries(Object.entries(after.rest).map(([key, value]) => [key, value - (before.rest[key] ?? 0)]).filter(([, n]) => Number(n) > 0)),
    wsOpened: after.wsOpened - before.wsOpened, wsClosed: after.wsClosed - before.wsClosed,
    wsActiveAtEnd: after.wsOpened - after.wsClosed, wsFramesReceived: after.wsFrames - before.wsFrames,
    wsPayloadBytesReceived: after.wsBytes - before.wsBytes, failedRequests: after.failures - before.failures };
}
async function cdpMetrics(session: CDPSession) {
  const data = await session.send('Performance.getMetrics') as { metrics: { name: string; value: number }[] };
  return Object.fromEntries(data.metrics.map((metric) => [metric.name, metric.value]));
}
function cdpDelta(before: Record<string, number>, after: Record<string, number>, elapsedMs: number) {
  const delta = (name: string) => before[name] === undefined || after[name] === undefined ? null : after[name]! - before[name]!;
  const task = delta('TaskDuration');
  return { scope: 'Chromium target CDP; task time is main-thread busy time, heap is JavaScript heap only',
    jsHeapUsedBytesBefore: before['JSHeapUsedSize'] ?? null, jsHeapUsedBytesAfter: after['JSHeapUsedSize'] ?? null,
    jsHeapTotalBytesAfter: after['JSHeapTotalSize'] ?? null, domNodesAfter: after['Nodes'] ?? null,
    taskDurationSeconds: task, mainThreadBusyFraction: task === null ? null : task / (elapsedMs / 1000),
    scriptDurationSeconds: delta('ScriptDuration'), layoutDurationSeconds: delta('LayoutDuration'),
    cpuPercent: unavailable('CDP task duration is not OS process CPU; browser processes may be shared'),
    totalBrowserRam: unavailable('Target JS heap excludes native allocations and other browser processes') };
}

/** Isolated production-build/local MOCK benchmark; does not connect to the operator server. */
export async function runRenderer(options: { full: boolean; output: string; headed?: boolean }) {
  rendererSelfCheck();
  // Build outside every measured interval so direct module runs also use current production assets.
  await promisify(execFile)(process.platform === 'win32' ? 'cmd.exe' : 'npm', process.platform === 'win32' ? ['/d', '/c', 'npm.cmd run build'] : ['run', 'build'], { timeout: 60000, maxBuffer: 2 * 1024 * 1024 });
  await readFile(new URL('../../apps/web/dist/index.html', import.meta.url));
  const output = resolve(options.output); await mkdir(output, { recursive: true });
  const warmupMs = options.full ? 10_000 : 150;
  const measurementMs = options.full ? 30_000 : 900;
  const { startServer } = await import(new URL('../../apps/server/dist/server.js', import.meta.url).href) as { startServer: typeof StartServer };
  const server = await startServer({ port: 0, databasePath: ':memory:', dev: false, serveWeb: true, fixtureMode: true });
  const base = `http://127.0.0.1:${server.address.port}`;
  let sequence = 0;
  const api = async (path: string, method = 'GET', body?: unknown) => {
    const response = await fetch(`${base}/api${path}`, { method, headers: { Origin: base, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(8000) });
    const data: unknown = await response.json();
    if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status} ${JSON.stringify(data)}`);
    return data;
  };
  const results: unknown[] = []; const dashboard: unknown[] = [];
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    browser = await chromium.launch({ channel: process.env['PLAYWRIGHT_CHANNEL'] ?? 'msedge', headless: !options.headed });
    const browserVersion = browser.version();
    let graphicsBackend: unknown = unavailable('Browser GPU backend could not be queried');
    const browserCdp = await browser.newBrowserCDPSession();
    try { const info = await browserCdp.send('SystemInfo.getInfo') as { gpu: { devices: { vendorString?: string; deviceString?: string; driverVersion?: string }[]; auxAttributes?: Record<string, unknown> } }; graphicsBackend = { devices: info.gpu.devices.map((d) => ({ vendor: d.vendorString ?? null, device: d.deviceString ?? null, driver: d.driverVersion ?? null })), glRenderer: info.gpu.auxAttributes?.['glRenderer'] ?? null }; } catch { /* A missing driver attribution is not zero GPU utilization. */ } finally { await browserCdp.detach(); }
    const rules = giftRuleSchema.array().parse(await api('/rules'));
    const rule = (team: GiftRule['team'], effectKey: string) => {
      const found = rules.find((r) => r.team === team && r.effectKey === effectKey && r.enabled);
      assert.ok(found, `Missing benchmark fixture rule ${team}/${effectKey}`); return found.id;
    };
    const emit = async (team: GiftRule['team'], effect = 'build_single', quantity = 1) => {
      const id = `renderer-05a-${++sequence}`;
      const ruleId = rule(team, effect); const selected = rules.find((r) => r.id === ruleId)!;
      let status: string; let error: string | null = null;
      try {
        const result = await api('/mock/event', 'POST', { id, ruleId, quantity });
        status = result !== null && typeof result === 'object' && 'status' in result ? String(result.status) : 'unknown';
      } catch (cause) { status = 'request_failed'; error = cause instanceof Error ? cause.message : String(cause); }
      return { id, status, team, effect, quantity, ruleAction: selected.action, amount: selected.amount, error };
    };
    for (const route of ['/overlay', '/game']) for (const width of [1080, 390]) {
      const context = await browser.newContext({ viewport: { width, height: width === 1080 ? 1920 : 693 } });
      try {
        const page = await context.newPage(); page.setDefaultTimeout(8000);
        const network = observe(page);
        const browserErrors: string[] = []; page.on('pageerror', (error) => { if (browserErrors.length < 20) browserErrors.push(error.message); });
        await page.goto(`${base}${route}?benchmark=1`);
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset['scene'] === 'play'
          && !!(window as ProbeWindow).__goatBenchmark && document.querySelector('[data-connection="connected"]'));
        await page.getByRole('button', { name: /ENABLE AUDIO/ }).click();
        const cdp = await context.newCDPSession(page); await cdp.send('Performance.enable');
        const selectedScenarios = !options.full || (route === '/overlay' && width === 1080) ? scenarios
          : scenarios.filter(([id]) => route === '/game' && width === 390 ? ['A', 'J', 'L'].includes(id) : ['A', 'L'].includes(id));
        for (const [id, name] of selectedScenarios) {
          const repetitions = options.full && ((route === '/overlay' && width === 1080) || (route === '/game' && width === 390))
            && ['A', 'J', 'L'].includes(id) ? 3 : 1;
          for (let repetition = 1; repetition <= repetitions; repetition++) {
            await page.emulateMedia({ reducedMotion: id === 'P' ? 'reduce' : 'no-preference' });
            await api('/round/reset', 'POST', { confirm: true });
            const initialBricks = id === 'K' ? 995 : 200;
            await api('/settings', 'PATCH', { targetBricks: ['G', 'O'].includes(id) ? 201 : 1_000_000,
              initialBricks, autoNext: id === 'O', celebrationMs: 5000 });
            await api('/round/start', 'POST', {});
            await delay(warmupMs);
            const beforeState = await api('/state') as GameSnapshot['state'];
            const beforeStats = (await api('/stats') as { mock: MockStats }).mock;
            await page.evaluate(() => (window as ProbeWindow).__goatBenchmark!.reset());
            const netBefore = structuredClone(network); const metricBefore = await cdpMetrics(cdp);
            const cpuBefore = process.cpuUsage(); const loopBefore = performance.eventLoopUtilization();
            const loopDelay = monitorEventLoopDelay({ resolution: 20 }); loopDelay.enable();
            const start = performance.now(); const actions: Awaited<ReturnType<typeof emit>>[] = [];
            let actionToPostRenderUpperBoundMs: number | null = null;
            let sampledObservation = false;
            const observationFailures: { eventId: string; status: string; elapsedMs: number; error: string }[] = [];
            const scenarioFailures: string[] = [];
            let reconnectObserved = false; let autoNextObserved = false; let animationAtInterruption: boolean | null = null;
            try {
              const timedEmit = async (team: GiftRule['team'], effect = 'build_single', quantity = 1) => {
                const actionStart = performance.now(); const action = await emit(team, effect, quantity); actions.push(action);
                if (!sampledObservation && action.status === 'applied') {
                  sampledObservation = true;
                  try {
                    await page.waitForFunction((eventId) => (window as ProbeWindow).__goatBenchmark!.read().marks
                      .some((m) => m.eventId === eventId && m.stages['firstPresentationPostRender'] !== undefined), action.id);
                    actionToPostRenderUpperBoundMs = performance.now() - actionStart;
                  } catch (cause) {
                    observationFailures.push({ eventId: action.id, status: action.status, elapsedMs: performance.now() - actionStart,
                      error: cause instanceof Error ? cause.message : String(cause) });
                  }
                }
              };
              if (id !== 'A' && id !== 'J') {
                const effect = id === 'C' ? 'build_combo' : ['D', 'K', 'M', 'N', 'P'].includes(id) ? 'build_super'
                  : id === 'E' ? 'break_small' : id === 'F' ? 'break_large' : 'build_single';
                if (['H', 'I'].includes(id)) await Promise.all([timedEmit('messi', 'build_combo'),
                  timedEmit('ronaldo', id === 'H' ? 'build_combo' : 'break_small')]);
                else await timedEmit('messi', effect, id === 'L' ? 10_000 : 1);
                if (['M', 'N'].includes(id)) {
                  animationAtInterruption = await page.locator('canvas').evaluate((canvas) => canvas.dataset['animating'] === 'true');
                  if (id === 'M') await api('/round/reset', 'POST', { confirm: true });
                  else {
                    const generation = await page.locator('canvas').getAttribute('data-generation');
                    await page.evaluate(() => {
                      const probe = (window as ProbeWindow).__goatBenchmark!;
                      if (!probe.disconnect) throw new Error('Missing opt-in reconnect probe');
                      probe.disconnect();
                    });
                    await page.waitForFunction((old) => document.querySelector('canvas')?.dataset['generation'] !== old
                      && !!document.querySelector('[data-connection="connected"]'), generation);
                    reconnectObserved = true;
                  }
                }
                if (id === 'O') {
                  const round = await page.locator('canvas').getAttribute('data-round-id');
                  await page.waitForFunction((old) => document.querySelector('canvas')?.dataset['roundId'] !== old
                    && document.querySelector('canvas')?.dataset['status'] === 'RUNNING', round, { timeout: 8000 });
                  autoNextObserved = true;
                }
              }
              if (id === 'J') {
                let sent = 0;
                while (performance.now() - start < measurementMs - 100) {
                  await timedEmit(sent++ % 2 ? 'messi' : 'ronaldo', sent % 3 ? 'build_combo' : 'build_super');
                  await delay(Math.max(0, start + sent * 100 - performance.now()));
                }
              }
              await delay(Math.max(0, measurementMs - (performance.now() - start)));
            } catch (cause) {
              scenarioFailures.push(cause instanceof Error ? cause.message : String(cause));
              await delay(Math.max(0, measurementMs - (performance.now() - start)));
            } finally { loopDelay.disable(); }
            const elapsedMs = performance.now() - start;
            const nodeCpuAtEnd = process.cpuUsage(cpuBefore); const nodeMemoryAtEnd = process.memoryUsage();
            const nodeEluAtEnd = performance.eventLoopUtilization(loopBefore);
            const probe = await page.evaluate(() => (window as ProbeWindow).__goatBenchmark!.read());
            const metricAfter = await cdpMetrics(cdp);
            const canvas = await page.locator('canvas').evaluate((element) => ({ width: (element as HTMLCanvasElement).width,
              height: (element as HTMLCanvasElement).height, diagnostics: { ...element.dataset } }));
            assert.equal(canvas.width, 1080); assert.equal(canvas.height, 1920);
            const summary = summarizeRendererProbe(probe);
            assert.ok(summary.peakParticles === null || summary.peakParticles <= 120, 'Particle pool exceeded');
            // Independent arithmetic oracle, outside the measured window; never call Game Core to predict Game Core.
            const afterState = await api('/state') as GameSnapshot['state'];
            const afterStats = (await api('/stats') as { mock: MockStats }).mock;
            const targetBricks = ['G', 'O'].includes(id) ? 201 : 1_000_000;
            const expectedBricks = rendererExpectedBricks(initialBricks, targetBricks, actions);
            const expectedWinner = ['G', 'O'].includes(id) ? 'messi' : null;
            const expectedFinalBricks = id === 'M' ? null : id === 'O' ? { messi: initialBricks, ronaldo: initialBricks } : expectedBricks;
            const actualFinalBricks = afterState.round?.bricks ?? null;
            const expectedQuantity = actions.reduce((sum, action) => sum + action.quantity, 0);
            const expectedRevisionDelta = actions.length + (['M', 'O'].includes(id) ? 1 : 0);
            const expectedStatus = id === 'M' ? 'IDLE' : id === 'G' ? 'FINISHED' : 'RUNNING';
            const checks = {
              actionsApplied: actions.every((action) => action.status === 'applied'),
              scenarioCompleted: scenarioFailures.length === 0,
              finalBricks: JSON.stringify(actualFinalBricks) === JSON.stringify(expectedFinalBricks),
              finalStatus: afterState.status === expectedStatus,
              revisionDelta: afterState.revision - beforeState.revision === expectedRevisionDelta,
              giftQuantityDelta: afterStats.giftQuantity - beforeStats.giftQuantity === expectedQuantity,
              appliedQuantityDelta: afterStats.appliedQuantity - beforeStats.appliedQuantity === expectedQuantity,
              winsDelta: (['messi', 'ronaldo'] as const).every((team) => afterStats.wins[team] - beforeStats.wins[team] === Number(team === expectedWinner)),
              winner: afterState.round?.winner === (id === 'G' ? 'messi' : null) || (id === 'M' && afterState.round === null),
              conditions: !['M', 'N'].includes(id) || animationAtInterruption === true,
              reconnect: id !== 'N' || reconnectObserved,
              autoNext: id !== 'O' || (autoNextObserved && afterState.roundId !== beforeState.roundId),
              observation: observationFailures.length === 0 && actions.every((action) => action.status !== 'applied'
                || probe.marks.some((mark) => mark.eventId === action.id && mark.stages['firstPresentationPostRender'] !== undefined)),
            };
            results.push({ route, viewportWidth: width, scenario: id, name, repetition, warmupMs, requestedMeasurementMs: measurementMs,
              elapsedMs, ...summary, actions: { sent: actions.length, byStatus: actions.reduce<Record<string, number>>((counts, action) => {
                counts[action.status] = (counts[action.status] ?? 0) + 1; return counts;
              }, {}), withObservedPresentation: actions.filter((action) => probe.marks.some((mark) => mark.eventId === action.id)).length,
              missingPresentationIds: actions.filter((action) => !probe.marks.some((mark) => mark.eventId === action.id)).map((action) => action.id),
              observationFailures, scenarioFailures, requestFailures: actions.filter((action) => action.error).map(({ id, status, error }) => ({ id, status, error })) },
              firstSampleNodeActionToObservedPostRenderUpperBoundMs: actionToPostRenderUpperBoundMs,
              animationAtInterruption, reconnectObserved, autoNextObserved,
              correctness: { valid: Object.values(checks).every(Boolean), checks, expectedFinalBricks, actualFinalBricks,
                expectedStatus, actualStatus: afterState.status, expectedQuantity,
                actualGiftQuantityDelta: afterStats.giftQuantity - beforeStats.giftQuantity,
                actualAppliedQuantityDelta: afterStats.appliedQuantity - beforeStats.appliedQuantity,
                expectedRevisionDelta, actualRevisionDelta: afterState.revision - beforeState.revision },
              network: counterDelta(netBefore, network), resources: cdpDelta(metricBefore, metricAfter, elapsedMs),
              nodeServerAndHarnessCpuMicroseconds: nodeCpuAtEnd, nodeServerAndHarnessMemory: nodeMemoryAtEnd,
              nodeServerAndHarnessEventLoop: { ...nodeEluAtEnd, delayMeanMs: loopDelay.mean / 1e6, delayMaxMs: loopDelay.max / 1e6 },
              renderer: canvas.diagnostics['renderer'], canvas, browserErrors: [...browserErrors] });
            await writeFile(resolve(output, 'renderer-progress.json'), JSON.stringify({ partial: true, results, dashboard }));
            console.log(`Renderer completed ${route}/${width} scenario=${id} repetition=${repetition}`);
            if (repetition === 1 && ['A', 'D', 'L', 'P'].includes(id)) {
              await page.screenshot({ path: resolve(output, `renderer-${route.slice(1)}-${width}-${id}.png`) });
            }
          }
        }
      } finally { await context.close(); }
    }

    // Same overlay workload for all six dashboard conditions; REST counts exclude Node fixture requests.
    for (const condition of ['overlay-only', 'overview', 'statistics', 'history', 'mapping', 'navigate-10']) {
      const context = await browser.newContext({ viewport: { width: 1080, height: 1920 } });
      try {
        await api('/round/reset', 'POST', { confirm: true });
        await api('/settings', 'PATCH', { targetBricks: 1_000_000, initialBricks: 200, autoNext: false });
        await api('/round/start', 'POST', {});
        const overlay = await context.newPage(); const overlayNetwork = observe(overlay);
        await overlay.goto(`${base}/overlay?benchmark=1`);
        await overlay.waitForFunction(() => document.querySelector('canvas')?.dataset['scene'] === 'play');
        let admin: Page | undefined; let adminNetwork: Counters | undefined; let adminCdp: CDPSession | undefined;
        if (condition !== 'overlay-only') {
          admin = await context.newPage(); admin.setDefaultTimeout(8000); adminNetwork = observe(admin);
          await admin.goto(`${base}/admin#${condition === 'navigate-10' ? 'overview' : condition}`);
          await admin.getByRole('heading', { name: condition === 'navigate-10' || condition === 'overview' ? 'Tổng quan'
            : condition === 'statistics' ? 'Thống kê' : condition === 'history' ? 'Lịch sử' : 'Mapping quà', exact: true }).waitFor();
          adminCdp = await context.newCDPSession(admin); await adminCdp.send('Performance.enable');
        }
        // Keep renderer page foreground for all conditions; background admin throttling remains browser policy.
        await overlay.bringToFront(); await delay(warmupMs);
        const overlayCdp = await context.newCDPSession(overlay); await overlayCdp.send('Performance.enable');
        const overlayBefore = await cdpMetrics(overlayCdp); const adminBefore = adminCdp ? await cdpMetrics(adminCdp) : null;
        const overlayNetBefore = structuredClone(overlayNetwork); const adminNetBefore = adminNetwork ? structuredClone(adminNetwork) : null;
        await overlay.evaluate(() => (window as ProbeWindow).__goatBenchmark!.reset());
        const nodeBefore = process.cpuUsage(); const eluBefore = performance.eventLoopUtilization();
        const eventLoop = monitorEventLoopDelay({ resolution: 20 }); eventLoop.enable();
        const started = performance.now(); let emitted = 0; let navigationCount = 0;
        try {
          while (performance.now() - started < measurementMs || (condition === 'navigate-10' && navigationCount < 10)) {
            await emit(emitted++ % 2 ? 'messi' : 'ronaldo', 'build_combo');
            if (admin && condition === 'navigate-10') {
              const name = navNames[navigationCount++ % navNames.length]!;
              await admin.getByRole('navigation', { name: 'Điều hướng quản trị' }).getByRole('button', { name, exact: true }).click();
              await overlay.bringToFront();
            }
            await delay(options.full ? 1000 : 35);
          }
        } finally { eventLoop.disable(); }
        const elapsedMs = performance.now() - started;
        const overlayProbe = await overlay.evaluate(() => (window as ProbeWindow).__goatBenchmark!.read());
        const adminAfter = adminCdp ? await cdpMetrics(adminCdp) : null;
        dashboard.push({ condition, warmupMs, requestedMeasurementMs: measurementMs, elapsedMs, fixtureMessages: emitted, actualFixtureMessagesPerSecond: emitted * 1000 / elapsedMs, navigationCount,
          overlay: { ...summarizeRendererProbe(overlayProbe), network: counterDelta(overlayNetBefore, overlayNetwork),
            resources: cdpDelta(overlayBefore, await cdpMetrics(overlayCdp), elapsedMs) },
          admin: adminAfter && adminBefore && adminNetwork && adminNetBefore ? { network: counterDelta(adminNetBefore, adminNetwork),
            resources: cdpDelta(adminBefore, adminAfter, elapsedMs),
            reactRerenders: unavailable('Production React does not expose commit counts without a profiling build; DOM mutations are not renders') } : null,
          nodeServerAndHarnessCpuMicroseconds: process.cpuUsage(nodeBefore), nodeServerAndHarnessMemory: process.memoryUsage(),
          nodeServerAndHarnessEventLoop: { ...performance.eventLoopUtilization(eluBefore), delayMeanMs: eventLoop.mean / 1e6, delayMaxMs: eventLoop.max / 1e6 } });
        await (admin ?? overlay).screenshot({ path: resolve(output, `dashboard-${condition}.png`) });
      } finally { await context.close(); }
    }
    return { suite: 'renderer-dashboard', mode: options.full ? 'full' : 'quick-smoke-not-baseline', productionBuild: true,
      browserVersion, graphicsBackend, browserChannel: process.env['PLAYWRIGHT_CHANNEL'] ?? 'msedge', headed: !!options.headed,
      internalCanvas: { width: 1080, height: 1920 }, server: { database: ':memory:', randomQaPort: true, source: 'MOCK TEST MODE' },
      warmupMs, measurementMs, results, dashboard,
      methodology: {
        frames: 'Intervals between Phaser game POST_RENDER hooks using performance.now; not physical display presentation or dropped-frame counts',
        latency: 'Browser stages share performance.now. Node action to observed postrender is one-clock round-trip upper bound including HTTP, Playwright and polling',
        audio: 'audioScheduled marks only after successful AudioBufferSourceNode.start; zero samples may mean blocked/muted/cooldown. Not speaker latency',
        dashboard: 'Overlay foreground; target one MOCK message/s; sequential API/navigation overhead reduces achieved rate; dashboard can be background-throttled. Quick uses fast smoke load. Navigation count and API counts measured',
        repetitions: 'Full main lane overlay/1080 runs A..P with A/J/L x3; game/390 A/J/L x3; overlay/390 and game/1080 A/L x1; dashboard x1. Quick all 64 route/viewport/scenario combinations x1',
        headlessLimit: 'Headless results do not establish OBS or physical GPU performance. No OBS, TikTok LIVE or operator TikFinity connection was used',
        measurementIncludesInstrumentation: true,
      }, unavailable: {
        drawCalls: unavailable('No reliable existing public Phaser draw-call counter'), rendererGpuMemory: unavailable('No reliable per-target GPU memory API'),
        gpuUtilization: unavailable('Browser target cannot attribute shared GPU process utilization'),
        animationCompletionByEvent: unavailable('Existing FX coalesces into shared lane batches; per-event completion/cancel attribution is not available'),
        physicalDisplayAndSpeakerLatency: unavailable('No external optical/audio measurement'),
        trueNetworkOneWayLatency: unavailable('No synchronized cross-process clock'),
      } };
  } finally { try { await browser?.close(); } finally { await server.close(); } }
}
