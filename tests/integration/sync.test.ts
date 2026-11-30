import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { WebSocket } from 'ws';
import { startServer } from '../../apps/server/src/server.ts';
import { snapshotSchema } from '@goat/shared';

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
