import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocketServer, WebSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { startServer } from '../../apps/server/src/server.ts';
import { fixtureGift } from '../fixtures/tikfinity.ts';

test('local TikFinity fixture: connection, mapping, dedup, streak/reconnect, invalid/source isolation and post-commit FX', { timeout: 25000 }, async (t) => {
  const upstream = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((resolve) => upstream.once('listening', resolve));
  t.after(() => { for (const c of upstream.clients) c.terminate(); upstream.close(); });
  const server = await startServer({ port: 0, serveWeb: false, databasePath: ':memory:', fixtureMode: true,
    tikfinityEndpoint: `ws://127.0.0.1:${(upstream.address() as AddressInfo).port}/` });
  t.after(() => server.close()); const base = `http://127.0.0.1:${server.address.port}`;
  const api = async (path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') => {
    const r = await fetch(base + '/api' + path, { method, headers: { Origin: base, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { code: r.status, data: r.status === 204 ? null : await r.json() };
  };
  const wait = async (predicate: () => Promise<boolean>) => {
    for (let n = 0; n < 200; n++) { if (await predicate()) return; await new Promise((r) => setTimeout(r, 20)); }
    assert.fail('Timed out waiting for fixture state');
  };
  const send = (value: unknown) => { for (const peer of upstream.clients) peer.send(typeof value === 'string' ? value : JSON.stringify(value)); };
  assert.equal((await api('/provider/connect', { profile: 'legacy-flat-v1' })).code, 409);
  assert.equal((await api('/provider/source', { source: 'tikfinity' })).code, 200);
  await api('/settings', { targetBricks: 1000, autoNext: false }, 'PATCH');
  await api('/provider/connect', { profile: 'legacy-flat-v1', trustCoins: true, operatorVersion: 'synthetic-fixture-not-installed' });
  await wait(async () => (await api('/provider')).data.socket === 'connected');
  assert.equal((await api('/provider')).data.live, 'unverified');
  assert.equal((await api('/mock/event', { ruleId: 'messi_1' })).code, 403);
  send(fixtureGift('unmapped', { giftType: 0 }));
  await wait(async () => (await api('/provider/unmapped')).data.length === 1);
  assert.equal((await api('/state')).data.round, null);
  assert.equal((await api('/provider/map', { giftId: '99000001', ruleId: 'messi_1' })).code, 200);
  await api('/provider/map', { giftId: '99000002', ruleId: 'ronaldo_1' });
  await api('/round/start', {});
  const overlay = new WebSocket(base.replace('http:', 'ws:') + '/ws', { origin: base });
  t.after(() => overlay.terminate()); await new Promise((resolve) => overlay.once('message', resolve));
  const frames: Record<string, unknown>[] = []; overlay.on('message', (d) => frames.push(JSON.parse(String(d))));
  for (const [index, cumulative] of [1, 2, 5, 5].entries()) send(fixtureGift(`combo-${index}`, { repeatCount: cumulative, repeatEnd: index === 3 }));
  await wait(async () => (await api('/state')).data.round.bricks.messi === 5);
  send(fixtureGift('combo-3', { repeatCount: 5, repeatEnd: true })); // duplicate native ID
  send(fixtureGift('old-count', { repeatCount: 2 })); // lower cumulative
  send(fixtureGift('other-user', { userId: 'fixture-user-b', repeatCount: 2, repeatEnd: true }));
  send(fixtureGift('right-single', { giftId: 99000002, giftType: 0, repeatCount: 3 }));
  await wait(async () => { const s = (await api('/state')).data; return s.round.bricks.messi === 7 && s.round.bricks.ronaldo === 3; });
  const metadata = frames.filter((v) => v['type'] === 'game.presentation');
  assert.ok(metadata.length >= 4); assert.ok(metadata.every((v) => !JSON.stringify(v).includes('fixture_sender')));
  const income = (await api('/provider/stats')).data;
  assert.equal(income.total.coinTotal, null); // fixture income is never presented as real.
  assert.equal((await api('/stats')).data.tikfinity.estimatedNetVnd, null);
  assert.equal((await api('/stats')).data.mock.giftQuantity, 0);
  send(fixtureGift('before-reconnect', { groupId: 'reconnect-group', repeatCount: 1 }));
  await wait(async () => (await api('/state')).data.round.bricks.messi === 8);
  for (const peer of upstream.clients) peer.terminate();
  await wait(async () => (await api('/provider')).data.reconnects > 0);
  await wait(async () => (await api('/provider')).data.socket === 'connected');
  send(fixtureGift('after-reconnect', { groupId: 'reconnect-group', repeatCount: 5, repeatEnd: true }));
  await wait(async () => (await api('/state')).data.round.bricks.messi === 12);
  await api('/round/pause', {}); send(fixtureGift('paused', { giftType: 0, repeatCount: 100 }));
  await wait(async () => (await api('/events')).data.some((v: { event: { id: string } }) => v.event.id === 'paused'));
  assert.equal((await api('/state')).data.round.bricks.messi, 12);
  send('not json'); send(fixtureGift('invalid', { msgId: undefined })); send({ event: 'connected', data: { isConnected: true } });
  await wait(async () => (await api('/provider')).data.errors >= 2);
  assert.equal((await api('/provider')).data.live, 'unverified');
  assert.equal((await api('/provider/source', { source: 'mock' })).code, 409);
  const reconnects = (await api('/provider')).data.reconnects;
  send('x'.repeat(65537));
  await wait(async () => (await api('/provider')).data.reconnects > reconnects);
  await wait(async () => (await api('/provider')).data.socket === 'connected');
  assert.equal((await api('/state')).data.round.bricks.messi, 12);
  await api('/round/stop', {}); send(fixtureGift('stopped', { giftType: 0, repeatCount: 100 }));
  await wait(async () => (await api('/events')).data.some((v: { event: { id: string } }) => v.event.id === 'stopped'));
  assert.equal((await api('/state')).data.round.bricks.messi, 12);
  await api('/settings', { targetBricks: 1, autoNext: true, celebrationMs: 1000 }, 'PATCH'); await api('/round/start', {});
  const round = (await api('/state')).data.round;
  send(fixtureGift('winner', { giftType: 0 }));
  await wait(async () => (await api('/state')).data.status === 'FINISHED');
  assert.equal((await api('/provider/source', { source: 'mock' })).code, 409); // pending auto-next
  send(fixtureGift('during-finish', { giftId: 99000002, giftType: 0 }));
  await wait(async () => (await api('/events')).data.some((v: { event: { id: string } }) => v.event.id === 'during-finish'));
  assert.equal((await api('/state')).data.round.bricks.ronaldo, 0);
  await wait(async () => (await api('/state')).data.roundId !== round.id);
  send(fixtureGift('late-previous-round', { giftType: 0, timestamp: Date.parse(round.startedAt) }));
  await wait(async () => (await api('/events')).data.some((v: { event: { id: string } }) => v.event.id === 'late-previous-round'));
  assert.equal((await api('/state')).data.round.bricks.messi, 0);
  await api('/round/stop', {}); await api('/provider/source', { source: 'mock' });
  await wait(async () => (await api('/provider')).data.socket === 'disconnected');
  const received = (await api('/provider')).data.received;
  send(fixtureGift('after-disconnect', { giftType: 0 }));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await api('/provider')).data.received, received);
  assert.equal((await api('/provider')).data.source, 'mock');
  assert.equal((await api('/audit')).data.some((r: { action: string }) => r.action === 'provider.rejected'), true);
});
