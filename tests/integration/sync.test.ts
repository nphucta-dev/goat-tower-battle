import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { WebSocket } from 'ws';
import { startServer } from '../../apps/server/src/server.ts';
import { presentationSchema, snapshotSchema } from '@goat/shared';

test('WS sends bounded public snapshots, updates both clients and resyncs after reconnect', async (t) => {
  const server = await startServer({ port: 0, serveWeb: false, databasePath: ':memory:' });
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address.port}`;
  const connect = async () => {
    const socket = new WebSocket(origin.replace('http:', 'ws:') + '/ws', { origin });
    t.after(() => socket.terminate());
    const [raw] = await once(socket, 'message');
    return { socket, initial: snapshotSchema.parse(JSON.parse(String(raw)) as unknown) };
  };
  const a = await connect(); const b = await connect();
  assert.equal(a.initial.sessionId, b.initial.sessionId);
  const update = once(a.socket, 'message'); const other = once(b.socket, 'message');
  await fetch(origin + '/api/round/start', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' });
  const first = snapshotSchema.parse(JSON.parse(String((await update)[0])) as unknown);
  const second = snapshotSchema.parse(JSON.parse(String((await other)[0])) as unknown);
  assert.equal(first.revision, second.revision);
  assert.ok(first.revision > a.initial.revision);
  assert.equal(first.state.status, 'RUNNING');
  a.socket.terminate();
  const c = await connect(); assert.equal(c.initial.roundId, first.roundId);
  assert.equal(JSON.stringify(c.initial).includes('userId'), false);
});

test('WS delivers each committed build/break even with net-zero score; reconnect has snapshot only', async (t) => {
  const server = await startServer({ port: 0, serveWeb: false, databasePath: ':memory:' });
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address.port}`;
  const socket = new WebSocket(origin.replace('http:', 'ws:') + '/ws', { origin });
  t.after(() => socket.terminate());
  await once(socket, 'message');
  const frames: Record<string, unknown>[] = [];
  socket.on('message', (data) => frames.push(JSON.parse(String(data)) as Record<string, unknown>));
  const post = (path: string, data: unknown) => fetch(origin + '/api' + path, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  await post('/round/start', {});
  await post('/mock/event', { id: 'build', ruleId: 'messi_2' });
  await post('/mock/event', { id: 'break', ruleId: 'ronaldo_3' });
  await post('/mock/event', { id: 'build', ruleId: 'messi_2' });
  // HTTP reads and socket delivery are separate; wait for the final authoritative frame.
  for (let tries = 0; tries < 50 && frames.filter((v) => v['type'] === 'game.presentation').length < 2; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const effects = frames.filter((v) => v['type'] === 'game.presentation').map((v) => presentationSchema.parse(v));
  assert.deepEqual(effects.map((v) => [v.action, v.brickDelta]), [['build', 10], ['break', -10]]);
  for (const effect of effects) {
    const index = frames.findIndex((v) => v['type'] === 'game.presentation' && v['revision'] === effect.revision);
    assert.equal(frames[index - 1]?.['type'], 'game.snapshot');
    assert.equal(frames[index - 1]?.['revision'], effect.revision);
    assert.equal(JSON.stringify(effect).includes('userId'), false);
  }
  const reconnect = new WebSocket(origin.replace('http:', 'ws:') + '/ws', { origin });
  t.after(() => reconnect.terminate());
  const initial = snapshotSchema.parse(JSON.parse(String((await once(reconnect, 'message'))[0])));
  assert.equal(initial.state.round?.bricks.messi, 0);
  let replay = 0;
  reconnect.on('message', () => replay++);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(replay, 0);
});
