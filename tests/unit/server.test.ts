import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { WebSocket } from 'ws';
import { bootstrapMessageSchema, bootstrapStatusSchema } from '@goat/shared';
import { startServer } from '../../apps/server/src/server.ts';

test('HTTP and WebSocket bootstrap smoke with loopback and input guards', { timeout: 15_000 }, async (t) => {
  const server = await startServer({ port: 0, serveWeb: false, databasePath: ':memory:' });
  t.after(() => server.close());
  assert.equal(server.address.address, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${server.address.port}`;
  const get = (path: string, headers: Record<string, string> = {}, method = 'GET') => new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request(`${baseUrl}${path}`, { headers, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });

  await t.test('status reports real Node and SQLite versions, no active provider', async () => {
    const response = await get('/api/status');
    assert.equal(response.status, 200);
    const status = bootstrapStatusSchema.parse(JSON.parse(response.body) as unknown);
    assert.equal(status.nodeVersion, process.versions.node);
    assert.match(status.sqliteVersion, /^\d+\.\d+\.\d+$/);
    assert.equal(status.providerConnected, false);
  });

  await t.test('rejects foreign Host, foreign/null Origin and missing Origin on mutations', async () => {
    assert.equal((await get('/api/status', { Host: 'attacker.invalid' })).status, 403);
    assert.equal((await get('/api/status', { Origin: 'https://attacker.invalid' })).status, 403);
    assert.equal((await get('/api/status', { Origin: 'null' })).status, 403);
    assert.equal((await get('/api/status', {}, 'POST')).status, 403);
    assert.equal((await get('/api/status', { Origin: baseUrl })).status, 200);
    assert.equal((await get('/api/state')).status, 200);
    assert.equal((await get('/api/mock/event', { Origin: baseUrl }, 'POST')).status, 415);
  });

  await t.test('WS sends a status contract and rejects client commands', async () => {
    const socket = new WebSocket(baseUrl.replace('http:', 'ws:') + '/ws', { origin: baseUrl });
    t.after(() => socket.terminate());
    const [raw] = await once(socket, 'message');
    const message = bootstrapMessageSchema.parse(JSON.parse(String(raw)) as unknown);
    assert.equal(message.payload.providerConnected, false);
    const closed = once(socket, 'close');
    socket.send('{"type":"round.start"}');
    const [code] = await closed;
    assert.equal(code, 1008);
  });

  await t.test('WS rejects foreign/missing Origin, foreign Host and unknown paths', async () => {
    for (const options of [
      { origin: 'https://attacker.invalid' },
      {},
      { origin: baseUrl, headers: { Host: 'attacker.invalid' } },
      { origin: baseUrl, path: '/other' },
    ]) {
      const socket = new WebSocket(baseUrl.replace('http:', 'ws:') + ('path' in options ? options.path : '/ws'), options);
      t.after(() => socket.terminate());
      const [error] = await once(socket, 'error');
      assert.match(String(error), /Unexpected server response: (403|404)/);
    }
  });

  await t.test('WS payload limit closes oversized input', async () => {
    const socket = new WebSocket(baseUrl.replace('http:', 'ws:') + '/ws', { origin: baseUrl });
    t.after(() => socket.terminate());
    await once(socket, 'message');
    const closed = once(socket, 'close');
    socket.send('x'.repeat(16_385));
    const [code] = await closed;
    assert.equal(code, 1009);
  });
});
