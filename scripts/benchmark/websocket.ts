import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import type { AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket, WebSocketServer } from 'ws';
import type { RawData } from 'ws';
import type { GiftRule } from '@goat/shared';
import type { EventResult } from '../../apps/server/src/core/engine.ts';
import type { startServer as StartServer } from '../../apps/server/src/server.ts';
import { fixtureGift } from '../../tests/fixtures/tikfinity.ts';

const MAX_SAMPLES = 20_000;
const REQUEST_TIMEOUT_MS = 5000;
const now = () => performance.now();
const byteLength = (raw: RawData) => Array.isArray(raw) ? raw.reduce((sum, chunk) => sum + chunk.byteLength, 0) : raw.byteLength;
type ProviderState = { received: number; gifts: number; errors: number; duplicates: number; unmapped: number;
  unsupported: number; reconnects: number; socket: string; source: string; live: string; fixtureMode: boolean };
type State = { revision: number; status: string; source: string; roundId: string | null;
  round: { bricks: { messi: number; ronaldo: number }; winner: string | null } | null };
type Stats = { mock: { giftQuantity: number }; tikfinity: { giftQuantity: number } };
type Audit = { action: string; data: { reason?: string } };

class Samples {
  private values: number[] = [];
  count = 0;
  sum = 0;
  min = Infinity;
  max = -Infinity;
  add(value: number) {
    if (!Number.isFinite(value)) return;
    this.min = Math.min(this.min, value); this.max = Math.max(this.max, value); this.sum += value;
    this.values[this.count++ % MAX_SAMPLES] = value;
  }
  result() {
    const sorted = [...this.values].sort((a, b) => a - b);
    const quantile = (p: number) => sorted.length ? sorted[Math.ceil(sorted.length * p) - 1]! : null;
    return { count: this.count, retained: sorted.length, min: this.count ? this.min : null, max: this.count ? this.max : null,
      mean: this.count ? this.sum / this.count : null, p50: quantile(0.5), p95: quantile(0.95), p99: quantile(0.99),
      percentileNote: this.count < 100 ? 'Fewer than 100 samples; tail percentiles are descriptive only.' : null };
  }
}

async function until(predicate: () => boolean | Promise<boolean>, timeoutMs = REQUEST_TIMEOUT_MS) {
  const deadline = now() + timeoutMs;
  while (now() < deadline) { if (await predicate()) return; await delay(10); }
  throw new Error(`WebSocket benchmark wait exceeded ${timeoutMs}ms`);
}

async function ping(socket: WebSocket, samples: Samples, aggregate?: Samples) {
  if (socket.readyState !== WebSocket.OPEN) return false;
  return new Promise<boolean>((resolve) => {
    const token = Buffer.from(`qa:${now()}`); const started = now();
    const finish = (ok: boolean) => { clearTimeout(timer); socket.off('pong', onPong); socket.off('close', onClose); resolve(ok); };
    const onPong = (payload: Buffer) => { if (payload.equals(token)) { const elapsed = now() - started; samples.add(elapsed); aggregate?.add(elapsed); finish(true); } };
    const onClose = () => finish(false);
    const timer = setTimeout(() => finish(false), 1000);
    socket.on('pong', onPong); socket.once('close', onClose);
    socket.ping(token, undefined, (error) => { if (error) finish(false); });
  });
}

async function createHarness() {
  // Resolve the build before allocating sockets, including the missing-build failure path.
  const moduleUrl = new URL('../../apps/server/dist/server.js', import.meta.url);
  const { startServer } = await import(moduleUrl.href) as { startServer: typeof StartServer };
  const upstream = new WebSocketServer({ port: 0, host: '127.0.0.1', maxPayload: 64 * 1024, perMessageDeflate: false });
  await new Promise<void>((resolve, reject) => { upstream.once('listening', resolve); upstream.once('error', reject); });
  // Import the emitted server, so the primary baseline exercises the production build.
  let server: Awaited<ReturnType<typeof startServer>>;
  try { server = await startServer({ port: 0, serveWeb: true, dev: false, databasePath: ':memory:', fixtureMode: true,
    tikfinityEndpoint: `ws://127.0.0.1:${(upstream.address() as AddressInfo).port}/` }); }
  catch (error) { await new Promise<void>((resolve) => upstream.close(() => resolve())); throw error; }
  const base = `http://127.0.0.1:${server.address.port}`;
  const clients = new Set<WebSocket>();
  const api = async <T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> => {
    const response = await fetch(`${base}/api${path}`, { method, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Origin: base, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (!response.ok) throw new Error(`QA API ${method} ${path}: HTTP ${response.status}`);
    return await response.json() as T;
  };
  const peer = () => [...upstream.clients].find((candidate) => candidate.readyState === WebSocket.OPEN);
  const openClient = async () => {
    const client = new WebSocket(`${base.replace('http:', 'ws:')}/ws`, { origin: base, perMessageDeflate: false });
    clients.add(client); client.on('error', () => {}); client.once('close', () => clients.delete(client));
    const started = now();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { client.terminate(); reject(new Error('QA client handshake timeout')); }, REQUEST_TIMEOUT_MS);
      client.once('message', () => { clearTimeout(timer); resolve(); });
      client.once('error', (error) => { clearTimeout(timer); reject(error); });
    });
    return { client, firstSnapshotMs: now() - started };
  };
  return { upstream, base, api, peer, openClient,
    send(value: unknown) { const target = peer(); if (!target) return false; target.send(typeof value === 'string' ? value : JSON.stringify(value)); return true; },
    async setup() {
      await api('/provider/source', { source: 'tikfinity' });
      await api('/settings', { targetBricks: 1_000_000, initialBricks: 1000, autoNext: false }, 'PATCH');
      const rules = await api<GiftRule[]>('/rules');
      const build = rules.filter((r) => r.action === 'build' && r.amount === 1);
      const attack = rules.filter((r) => r.action === 'break' && r.amount === 20);
      const selected = [...build, ...attack];
      assert.equal(selected.length, 4, 'Fixture benchmark requires both teams single-build and small-break rules');
      const giftIds = new Map<string, number>();
      for (const [index, rule] of selected.entries()) {
        const giftId = 99_000_001 + index; // Synthetic QA mapping; never an operator/live gift ID.
        giftIds.set(rule.id, giftId); await api('/provider/map', { giftId: String(giftId), ruleId: rule.id });
      }
      const connectAt = now();
      await api('/provider/connect', { profile: 'legacy-flat-v1', operatorVersion: 'synthetic-fixture-not-installed', trustCoins: false });
      await until(async () => (await api<ProviderState>('/provider')).socket === 'connected' && Boolean(peer()));
      const connectionMs = now() - connectAt;
      await api('/round/start', {});
      return { connectionMs, build: build.map((r) => ({ ...r, fixtureGiftId: giftIds.get(r.id)! })),
        attack: attack.map((r) => ({ ...r, fixtureGiftId: giftIds.get(r.id)! })) };
    },
    async ledger() {
      const rows: EventResult[] = [];
      for (let offset = 0; offset < 20_000; offset += 100) {
        const page = await api<EventResult[]>(`/events?source=tikfinity&limit=100&offset=${offset}`); rows.push(...page);
        if (page.length < 100) return rows;
      }
      throw new Error('QA ledger exceeded bounded 20,000-row scenario limit');
    },
    async close() {
      for (const client of clients) { client.resume(); client.terminate(); }
      try { await server.close(); } finally {
        for (const client of upstream.clients) client.terminate();
        await new Promise<void>((resolve) => upstream.close(() => resolve()));
      }
    },
  };
}

async function runLoad(rate: number, repetition: number, full: boolean) {
  const h = await createHarness();
  try {
    const setup = await h.setup(); const { client } = await h.openClient();
    const warmupMs = full ? 10_000 : 150;
    const measurementMs = full ? 30_000 : 1100;
    const sendToPresentationMs = new Samples(); const sendToSnapshotMs = new Samples();
    const messageBytes = { snapshot: new Samples(), presentation: new Samples() };
    const arrivalGapMs = new Samples(); const absoluteScheduleErrorMs = new Samples(); const upstreamBufferedBytes = new Samples();
    const pending = new Map<string, { at: number; phase: string }>();
    const snapshots = new Map<number, number>();
    let previousArrival: number | undefined; let measuredMessages = 0; let receivedBytes = 0;
    let phase = 'warmup'; let successful = 0; let measuredPresentations = 0;
    client.on('message', (raw) => {
      const arrivedAt = now();
      const message = JSON.parse(String(raw)) as { type: string; revision: number; eventId?: string };
      if (phase === 'measurement') {
        measuredMessages++; receivedBytes += byteLength(raw);
        if (previousArrival !== undefined) arrivalGapMs.add(arrivedAt - previousArrival);
        previousArrival = arrivedAt;
        if (message.type === 'game.snapshot') messageBytes.snapshot.add(byteLength(raw));
        if (message.type === 'game.presentation') messageBytes.presentation.add(byteLength(raw));
      }
      if (message.type === 'game.snapshot') {
        snapshots.set(message.revision, arrivedAt);
        if (snapshots.size > 4096) snapshots.delete(snapshots.keys().next().value!);
      }
      if (message.type !== 'game.presentation' || !message.eventId) return;
      const sent = pending.get(message.eventId);
      if (!sent) return;
      pending.delete(message.eventId);
      if (sent.phase === 'measurement') {
        successful++; measuredPresentations++;
        sendToPresentationMs.add(arrivedAt - sent.at);
        const snapshotAt = snapshots.get(message.revision);
        if (snapshotAt !== undefined) sendToSnapshotMs.add(snapshotAt - sent.at);
      }
    });
    let sequence = 0;
    const paced = async (durationMs: number, measured: boolean) => {
      const expected = Math.floor(rate * durationMs / 1000); const started = now();
      let sent = 0; let disconnectedSlots = 0; let backpressureSlots = 0; let scheduleMissed = 0;
      let firstSent: number | null = null; let lastSent: number | null = null;
      for (let index = 0; index < expected; index++) {
        const due = started + (index + 1) * 1000 / rate;
        const wait = due - now(); if (wait > 0) await delay(wait);
        if (now() > started + durationMs + 100) { scheduleMissed = expected - index; break; }
        const target = h.peer();
        if (!target) { disconnectedSlots++; continue; }
        upstreamBufferedBytes.add(target.bufferedAmount);
        if (target.bufferedAmount > 128 * 1024) { backpressureSlots++; continue; }
        const id = `load:${repetition}:${sequence++}`; const rule = setup.build[index % 2]!;
        const at = now(); firstSent ??= at; lastSent = at;
        if (pending.size >= 4096) throw new Error('Bounded QA correlation map exhausted');
        pending.set(id, { at, phase });
        target.send(JSON.stringify(fixtureGift(id, { giftId: rule.fixtureGiftId, giftType: 0, repeatCount: 1 })));
        if (measured) absoluteScheduleErrorMs.add(Math.abs(at - due)); sent++;
      }
      const remainder = started + durationMs - now(); if (remainder > 0) await delay(remainder);
      return { expected, sent, disconnectedSlots, backpressureSlots, scheduleMissed, elapsedMs: now() - started,
        firstSentAtOffsetMs: firstSent === null ? null : firstSent - started,
        lastSentAtOffsetMs: lastSent === null ? null : lastSent - started };
    };
    await paced(warmupMs, false); await delay(50);
    pending.clear(); snapshots.clear();
    const before = await h.api<ProviderState>('/provider'); const stateBefore = await h.api<State>('/state');
    const statsBefore = await h.api<Stats>('/stats');
    phase = 'measurement';
    const counts = await paced(measurementMs, true);
    phase = 'drain'; await delay(200);
    const after = await h.api<ProviderState>('/provider'); const stateAfter = await h.api<State>('/state');
    const statsAfter = await h.api<Stats>('/stats'); const rows = await h.ledger();
    const currentRows = rows.filter((row) => row.event.id.startsWith(`load:${repetition}:`) && row.event.id.split(':')[2] !== undefined)
      .filter((row) => Number(row.event.id.split(':')[2]) >= sequence - counts.sent);
    const received = after.received - before.received; const processed = after.gifts - before.gifts;
    const rejected = received - processed - (after.unsupported - before.unsupported);
    const audit = await h.api<Audit[]>('/audit?limit=100');
    const actualQuantity = statsAfter.tikfinity.giftQuantity - statsBefore.tikfinity.giftQuantity;
    const actualBricks = stateAfter.round!.bricks.messi + stateAfter.round!.bricks.ronaldo
      - stateBefore.round!.bricks.messi - stateBefore.round!.bricks.ronaldo;
    const correct = actualQuantity === processed && actualBricks === processed && currentRows.length === processed
      && stateAfter.status === 'RUNNING' && stateAfter.round!.winner === null && statsAfter.mock.giftQuantity === 0
      && stateAfter.revision - stateBefore.revision === processed;
    const lost = counts.sent - received;
    return { targetMessagesPerSecond: rate, repetition, warmupMs, measurementMs,
      counts: { ...counts, backendReceived: received, normalizedGiftMessages: processed, committedLedgerMessages: currentRows.length, normalizationCommitMismatch: processed - currentRows.length, ledgerRows: currentRows.length,
        applied: currentRows.filter((r) => r.status === 'applied').length, rejectedMessages: rejected,
        unsupported: after.unsupported - before.unsupported, duplicate: after.duplicates - before.duplicates,
        providerDiagnosticErrors: after.errors - before.errors, sentButNotReceived: lost,
        presentationTimeouts: counts.sent - successful, presentationReceived: measuredPresentations },
      achieved: { sentMessagesPerSecond: counts.sent * 1000 / counts.elapsedMs, receivedMessagesPerSecond: received * 1000 / counts.elapsedMs,
        processedMessagesPerSecond: processed * 1000 / counts.elapsedMs,
        broadcastMessagesPerSecond: measuredMessages * 1000 / counts.elapsedMs, broadcastBytesPerSecond: receivedBytes * 1000 / counts.elapsedMs },
      localFixtureSendToQaPresentationMs: sendToPresentationMs.result(), localFixtureSendToMatchingSnapshotMs: sendToSnapshotMs.result(),
      qaArrivalGapMs: arrivalGapMs.result(), absoluteSendScheduleJitterMs: absoluteScheduleErrorMs.result(),
      messageBytes: { snapshot: messageBytes.snapshot.result(), presentation: messageBytes.presentation.result() },
      upstreamBufferedBytes: upstreamBufferedBytes.result(),
      protection: { overload: rate > 100, rateLimitObserved: audit.some((r) => r.action === 'provider.rejected' && r.data.reason === 'rate_limit'),
        disconnects: after.reconnects - before.reconnects, expectedProtectionDisconnect: rate > 100 },
      correctness: { pass: correct && (rate > 100 || (lost === 0 && rejected === 0 && processed === counts.sent)),
        expectedBricksDeltaFromAcceptedMessages: processed, expectedBricksDeltaWithoutRejection: counts.sent, actualBricksDelta: actualBricks,
        expectedGiftQuantityDelta: processed, actualGiftQuantityDelta: actualQuantity, ledgerMatchesProcessed: currentRows.length === processed,
        revisionDelta: stateAfter.revision - stateBefore.revision, roundState: stateAfter.status, winner: stateAfter.round!.winner,
        mockGiftQuantity: statsAfter.mock.giftQuantity, source: stateAfter.source,
        noSilentLoss: rate > 100 ? lost >= 0 : lost === 0 && rejected === 0 && processed === counts.sent,
        overloadNote: rate > 100 ? 'Rate-limit termination has no application ACK/replay; unsent and sent-but-unreceived messages remain explicit.' : null } };
  } finally { await h.close(); }
}

async function connectionAndClients(full: boolean) {
  const h = await createHarness();
  try {
    const setup = await h.setup(); const initial = await h.openClient();
    const upstreamRtt = new Samples(); const downstreamRtt = new Samples();
    const connectionSamples = new Samples(); connectionSamples.add(initial.firstSnapshotMs);
    let upstreamTimeouts = 0; let downstreamTimeouts = 0;
    const rttRuns = [];
    for (let repetition = 0; repetition < (full ? 3 : 1); repetition++) {
      const warmupMs = full ? 10_000 : 25; const measurementMs = full ? 30_000 : 150;
      const warmupStarted = now(); const discardedWarmupSamples = new Samples();
      while (now() - warmupStarted < warmupMs) {
        await ping(h.peer()!, discardedWarmupSamples); await ping(initial.client, discardedWarmupSamples);
        await delay(full ? 100 : 5);
      }
      const upstreamRun = new Samples(); const downstreamRun = new Samples();
      let fixtureTimeouts = 0; let qaTimeouts = 0;
      const started = now();
      while (now() - started < measurementMs) {
        if (!await ping(h.peer()!, upstreamRun, upstreamRtt)) fixtureTimeouts++;
        if (!await ping(initial.client, downstreamRun, downstreamRtt)) qaTimeouts++;
        await delay(full ? 100 : 10);
      }
      upstreamTimeouts += fixtureTimeouts; downstreamTimeouts += qaTimeouts;
      rttRuns.push({ repetition, warmupMs, measurementMs, elapsedMs: now() - started,
        fixtureToProviderProtocolPingPongMs: upstreamRun.result(), backendToNodeQaProtocolPingPongMs: downstreamRun.result(), fixtureTimeouts, qaTimeouts });
    }
    const reconnectAt = now(); h.peer()!.terminate();
    await until(async () => (await h.api<ProviderState>('/provider')).reconnects > 0);
    await until(async () => (await h.api<ProviderState>('/provider')).socket === 'connected' && Boolean(h.peer()));
    const providerReconnectMs = now() - reconnectAt;
    const clientReconnectAt = now(); initial.client.terminate();
    const replacement = await h.openClient(); const qaReconnectMs = now() - clientReconnectAt;
    const scenarios = [];
    for (const [name, count] of [['one-renderer', 1], ['renderer-admin', 2], ['admin-game-overlay', 3], ['many-qa-clients', 16], ['slow-client', 3]] as const) {
      const opened: WebSocket[] = [replacement.client];
      for (let index = 1; index < count; index++) { const item = await h.openClient(); connectionSamples.add(item.firstSnapshotMs); opened.push(item.client); }
      const paused = name === 'slow-client' ? opened.at(-1)! : undefined;
      const counters = opened.map(() => ({ snapshots: 0, presentations: 0, bytes: 0, disconnects: 0 }));
      const listeners = opened.map((socket, index) => {
        const data = counters[index]!;
        const handler = (raw: RawData) => { const value = JSON.parse(String(raw)) as { type: string };
          data.bytes += byteLength(raw); if (value.type === 'game.snapshot') data.snapshots++; if (value.type === 'game.presentation') data.presentations++; };
        socket.on('message', handler); socket.once('close', () => data.disconnects++); return handler;
      });
      paused?.pause();
      const durationMs = full ? 30_000 : 600;
      const warmupMs = full ? 10_000 : 100;
      const run = async (duration: number, prefix: string) => {
        const started = now(); let sent = 0; let maximumUpstreamBufferedBytes = 0;
        const expected = Math.floor(duration * 50 / 1000);
        for (let index = 0; index < expected; index++) {
          const wait = started + (index + 1) * 20 - now(); if (wait > 0) await delay(wait);
          const target = h.peer(); if (!target) continue;
          maximumUpstreamBufferedBytes = Math.max(maximumUpstreamBufferedBytes, target.bufferedAmount);
          target.send(JSON.stringify(fixtureGift(`${prefix}:${index}`, { giftType: 0, giftId: setup.build[index % 2]!.fixtureGiftId })));
          sent++;
        }
        return { expected, sent, elapsedMs: now() - started, maximumUpstreamBufferedBytes };
      };
      await run(warmupMs, `${name}:warmup`); await delay(30);
      counters.forEach((item) => { item.snapshots = 0; item.presentations = 0; item.bytes = 0; item.disconnects = 0; });
      const load = await run(durationMs, `${name}:measured`); await delay(100);
      const duringPause = counters.map((c) => ({ ...c }));
      const slowClientStateDuringPause = paused ? { readyState: paused.readyState, bufferedAmount: paused.bufferedAmount } : null;
      paused?.resume(); await delay(100);
      scenarios.push({ name, clients: count, clientKind: 'Node QA read-only transport subscribers; labels do not simulate browser rendering/admin polling',
        warmupMs, measurementMs: durationMs, ...load, countersDuringMeasurement: duringPause,
        countersAfterSlowClientResume: paused ? counters.map((c) => ({ ...c })) : null,
        slowClientStateDuringPause, slowClientDisconnectObserved: paused ? counters.at(-1)!.disconnects > 0 : null,
        expectedHealthyPresentationsPerClient: load.sent,
        healthyClientsReceivedAllPresentations: duringPause.filter((_counter, index) => opened[index] !== paused).every((counter) => counter.presentations === load.sent),
        backendBufferedAmount: { status: 'unavailable', reason: 'Production startServer does not expose server-side peer bufferedAmount; no threshold changes.' },
        backpressureThresholdBytes: 64 * 1024,
        note: paused ? 'ws.pause() blocks reads including control frames. OS buffers can absorb bounded load, and production heartbeat can also disconnect; closure cannot be attributed exclusively to backpressure without server instrumentation.' : null });
      opened.forEach((socket, index) => { socket.off('message', listeners[index]!); if (index > 0) socket.terminate(); });
    }
    const provider = await h.api<ProviderState>('/provider');
    return { connection: { fixtureConnectCommandToProviderConnectedMs: setup.connectionMs, qaConnectToFirstSnapshotMs: connectionSamples.result(),
      providerReconnectToConnectedMs: providerReconnectMs, qaManualDisconnectReconnectToSnapshotMs: qaReconnectMs,
      providerDiagnosticErrors: provider.errors, providerDisconnects: provider.reconnects,
      reconnectNote: 'Provider includes unchanged 250ms production retry. QA Node client reconnects immediately; browser backoff is measured separately.' },
      rtt: { fixtureToProviderProtocolPingPongMs: upstreamRtt.result(), backendToNodeQaProtocolPingPongMs: downstreamRtt.result(),
        fixtureTimeouts: upstreamTimeouts, qaTimeouts: downstreamTimeouts, runs: rttRuns,
        directions: ['Fixture server sends WebSocket protocol ping to the production provider socket; pong returns to fixture.',
          'Node QA client sends WebSocket protocol ping to production /ws; pong returns to the same Node client.'] }, clientScenarios: scenarios };
  } finally { await h.close(); }
}

export async function checkWebsocketFixture() {
  const h = await createHarness();
  try {
    const setup = await h.setup(); const { client } = await h.openClient();
    let presentationCount = 0; let orderingErrors = 0; let revision = -1;
    client.on('message', (raw) => {
      const msg = JSON.parse(String(raw)) as { type: string; revision: number };
      if (msg.type === 'game.snapshot') revision = msg.revision;
      if (msg.type === 'game.presentation') { presentationCount++; if (msg.revision !== revision) orderingErrors++; }
    });
    const start = await h.api<State>('/state');
    for (const rule of setup.build) {
      for (const [index, cumulative] of [1, 2, 5, 5].entries()) h.send(fixtureGift(`${rule.team}:combo:${index}`,
        { giftId: rule.fixtureGiftId, groupId: `${rule.team}:combo`, repeatCount: cumulative, repeatEnd: index === 3 }));
      h.send(fixtureGift(`${rule.team}:combo:3`, { giftId: rule.fixtureGiftId, groupId: `${rule.team}:combo`, repeatCount: 5, repeatEnd: true }));
      h.send(fixtureGift(`${rule.team}:old`, { giftId: rule.fixtureGiftId, groupId: `${rule.team}:combo`, repeatCount: 2 }));
      h.send(fixtureGift(`${rule.team}:finalized-growth`, { giftId: rule.fixtureGiftId, groupId: `${rule.team}:combo`, repeatCount: 6, repeatEnd: true }));
    }
    h.send(fixtureGift('unmapped', { giftId: 99_999_999, giftType: 0, repeatCount: 2 }));
    h.send('not-json'); h.send(fixtureGift('invalid', { msgId: undefined }));
    h.send({ fixture: true, event: 'connected', data: { isConnected: true } });
    for (const rule of setup.attack) h.send(fixtureGift(`${rule.team}:attack`, { giftId: rule.fixtureGiftId, giftType: 0 }));
    await until(async () => (await h.api<ProviderState>('/provider')).received === 20);
    const state = await h.api<State>('/state'); const stats = await h.api<Stats>('/stats');
    const provider = await h.api<ProviderState>('/provider'); const rows = await h.ledger();
    const comboRows = rows.filter((r) => r.event.id.includes(':combo:'));
    const comboQuantityByTeam = Object.fromEntries(setup.build.map((rule) => [rule.team,
      comboRows.filter((r) => r.event.id.startsWith(`${rule.team}:`)).reduce((sum, row) => sum + row.quantityDelta, 0)]));
    const mockResponse = await fetch(`${h.base}/api/mock/event`, { method: 'POST', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Origin: h.base, 'Content-Type': 'application/json' }, body: JSON.stringify({ ruleId: setup.build[0]!.id }) });
    await mockResponse.arrayBuffer();
    const pass = state.round!.bricks.messi === 985 && state.round!.bricks.ronaldo === 985
      && stats.tikfinity.giftQuantity === 14 && stats.mock.giftQuantity === 0 && provider.duplicates === 2
      && rows.length === 15 && comboQuantityByTeam['messi'] === 5 && comboQuantityByTeam['ronaldo'] === 5
      && rows.filter((r) => r.status === 'quarantined').length === 2 && rows.filter((r) => r.status === 'unmapped').length === 1
      && provider.errors === 2 && provider.unsupported === 1 && state.revision - start.revision === 15
      && state.status === 'RUNNING' && state.round!.winner === null && mockResponse.status === 403 && orderingErrors === 0;
    return { pass, expectedMessages: 20, backendReceived: provider.received, normalizedGiftMessages: provider.gifts,
      rejectedMessages: 2, actualRejectionDiagnostics: provider.errors, unsupportedMessages: provider.unsupported,
      expectedBricks: { messi: 985, ronaldo: 985 }, actualBricks: state.round!.bricks,
      expectedGiftQuantity: 14, actualGiftQuantity: stats.tikfinity.giftQuantity,
      comboSequence: '1 -> 2 -> 5 -> 5 final', comboQuantityByTeam,
      expectedDuplicates: 2, duplicateCount: provider.duplicates, outOfOrderZeroDelta: rows.filter((r) => r.event.id.endsWith(':old')).every((r) => r.quantityDelta === 0),
      quarantined: rows.filter((r) => r.status === 'quarantined').length, unmapped: provider.unmapped,
      expectedLedgerRows: 15, actualLedgerRows: rows.length, expectedRevisionDelta: 15, actualRevisionDelta: state.revision - start.revision,
      mockRejectedHttpStatus: mockResponse.status, mockGiftQuantity: stats.mock.giftQuantity,
      roundState: state.status, winner: state.round!.winner, fixtureMode: provider.fixtureMode, live: provider.live,
      presentationCount, snapshotBeforePresentationErrors: orderingErrors,
      source: state.source, fixtureSource: 'Existing tests/fixtures/tikfinity.ts (synthetic offline data; not captured LIVE payload)' };
  } finally { await h.close(); }
}

/** Sequential by design: callers must not overlap this with backend/database/renderer load. */
export async function runWebsocket(options: { full: boolean; output: string }) {
  const transport = await connectionAndClients(options.full);
  const load = [];
  for (const rate of [0, 1, 10, 25, 50, 95, 125]) {
    for (let repetition = 0; repetition < (options.full ? 3 : 1); repetition++) { load.push(await runLoad(rate, repetition, options.full)); await writeFile(`${options.output}/websocket-progress.json`, JSON.stringify({ partial: true, transport, load })); console.log(`WebSocket completed rate=${rate} repetition=${repetition}`); }
  }
  const integrity = await checkWebsocketFixture();
  return { mode: options.full ? 'full' : 'quick', status: 'measured', outputDirectory: options.output,
    methodology: { build: 'Production emitted apps/server/dist/server.js, production web assets, dev:false',
      endpoint: 'Random loopback ports only, unchanged localhost Origin/Host guards', database: ':memory: isolated per scenario',
      sampleLimit: MAX_SAMPLES, correlationLimit: 4096, ledgerRowLimit: 20_000, requestTimeoutMs: REQUEST_TIMEOUT_MS,
      loadWarmupMs: options.full ? 10_000 : 150, loadMeasurementMs: options.full ? 30_000 : 1100,
      repetitions: options.full ? 3 : 1, clock: 'Single Node performance.now() monotonic clock, fixture and Node QA clients in the same process',
      jitter: 'Absolute scheduling error and receive inter-arrival gaps are reported separately from RTT.',
      sentDefinition: 'Accepted by fixture peer.send(); not an application ACK. Socket receive/processed/ledger counts are separately reconciled.',
      localLatency: 'Fixture send to matching snapshot/presentation at Node QA includes provider parse/normalize/core/in-memory commit/broadcast/event-loop scheduling; not isolated network transfer.',
      roles: 'Node clients only. Browser rendering and admin REST polling require the separate browser benchmark.' },
    limits: { providerMessagesPerSecond: 100, upstreamMaxPayloadBytes: 64 * 1024, backendMaxClients: 32,
      backpressureBytes: 64 * 1024, backendHeartbeatMs: 30_000, providerHeartbeatMs: 20_000,
      fixtureDiskDatabase: 'Unavailable: existing production fixture/endpoint override guards require :memory:. Disk WAL/FULL belongs to database benchmark.',
      browserReceiveLatency: 'Unavailable in this module: Node QA transport clients are not browser renderers.',
      preciseBackendReceiveNormalizeCommitBroadcastStages: 'Unavailable: production API does not expose monotonic T0/T1/T2/T3/T4 stamps. The local fixture-send metric includes all stages and scheduling.',
      physicalDisplayAudioTikTokObsLatency: 'Not tested: offline local fixture only.' },
    ...transport, load, correctness: integrity };
}
