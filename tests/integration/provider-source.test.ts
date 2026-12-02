import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { WebSocketServer } from 'ws';
import type { AddressInfo } from 'node:net';
import type { Settings } from '@goat/shared';
import type { GameEngine } from '../../apps/server/src/core/engine.ts';
import { startServer } from '../../apps/server/src/server.ts';

test('provider source state matrix keeps round history, guards, settings and restart consistent', async () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'goat-source-api-')), 'state.sqlite');
  let app = await startServer({ port: 0, serveWeb: false, databasePath });
  let base = `http://127.0.0.1:${app.address.port}`;
  const api = async <T = unknown>(path: string, body?: unknown, method = 'POST') => {
    const r = await fetch(base + '/api' + path, { method, headers: { Origin: base, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: r.status, body: await r.json() as T };
  };
  const state = async () => (await api<ReturnType<GameEngine['state']>>('/state', undefined, 'GET')).body;
  const source = async (name: string, status = 200) => {
    const r = await api<{ source?: string; error?: string }>('/provider/source', { source: name });
    assert.equal(r.status, status); if (status === 200) assert.equal(r.body.source, name); else assert.match(r.body.error!, /Stop the active round/);
  };
  try {
    await source('tikfinity'); await api('/round/start', {});
    await source('mock', 409); await source('tikfinity'); // Matches the read-only operator observation: RUNNING TIKFINITY.
    await api('/round/stop', {}); await source('mock'); await source('mock');
    await api('/settings', { targetBricks: 1, initialBricks: 0, autoNext: false }, 'PATCH');
    await api('/round/start', {});
    await source('tikfinity', 409); await source('mock'); // RUNNING.
    await api('/round/pause', {}); await source('tikfinity', 409); // PAUSED.
    await api('/round/stop', {});
    const stopped = await state();
    await source('tikfinity'); // STOPPED may choose next source; the old round never changes.
    assert.equal((await state()).round?.id, stopped.round?.id);
    assert.equal((await state()).round?.source, 'mock'); assert.equal((await state()).source, 'mock');
    assert.equal((await api<Settings>('/settings', undefined, 'GET')).body.provider, 'tikfinity');
    await source('mock'); await api('/round/start', {}); await api('/mock/event', { ruleId: 'messi_1' });
    assert.equal((await state()).status, 'FINISHED'); await source('tikfinity'); // No auto-next.
    const finishedId = (await state()).roundId;
    const history = await api('/rounds', undefined, 'GET'); const stats = await api('/stats', undefined, 'GET');
    const rules = await api('/rules', undefined, 'GET'); const events = await api('/events', undefined, 'GET');
    await app.close(); app = await startServer({ port: 0, serveWeb: false, databasePath }); base = `http://127.0.0.1:${app.address.port}`;
    assert.equal((await api<Settings>('/settings', undefined, 'GET')).body.provider, 'tikfinity');
    assert.equal((await state()).roundId, finishedId); assert.equal((await state()).round?.source, 'mock');
    for (const [path, before] of [['/rounds', history.body], ['/stats', stats.body], ['/rules', rules.body], ['/events', events.body]] as const) {
      assert.deepEqual((await api(path, undefined, 'GET')).body, before);
    }
    const db = new DatabaseSync(databasePath, { readOnly: true });
    assert.equal(db.prepare("SELECT json_extract(data,'$.provider') AS p FROM settings WHERE id=1").get()?.['p'], 'tikfinity'); db.close();
    await source('mock'); await api('/settings', { autoNext: true, celebrationMs: 60000 }, 'PATCH');
    await api('/round/start', {}); await api('/mock/event', { ruleId: 'messi_1' });
    assert.ok((await state()).round?.autoNextAt); await source('tikfinity', 409);
    await api('/round/stop', {}); await source('tikfinity');
    assert.equal((await state()).wins.messi, 2); // Both wins/history retained for old MOCK rounds.
  } finally { await app.close(); }
});

test('source switch disconnects a local provider and also works when its listener is absent', async () => {
  const fixture = new WebSocketServer({ host: '127.0.0.1', port: 0 }); await once(fixture, 'listening');
  const app = await startServer({ port: 0, serveWeb: false, databasePath: ':memory:',
    tikfinityEndpoint: `ws://127.0.0.1:${(fixture.address() as AddressInfo).port}/` });
  const base = `http://127.0.0.1:${app.address.port}`;
  const post = (path: string, data: unknown) => fetch(base + '/api' + path, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  try {
    await post('/provider/source', { source: 'tikfinity' });
    const connected = once(fixture, 'connection'); await post('/provider/connect', { profile: 'legacy-flat-v1' }); await connected;
    let r = await post('/provider/source', { source: 'mock' }); assert.equal(r.status, 200);
    assert.equal((await r.json() as { socket: string }).socket, 'disconnected');
    for (const c of fixture.clients) c.terminate(); await new Promise<void>((resolve) => fixture.close(() => resolve()));
    await post('/provider/source', { source: 'tikfinity' }); await post('/provider/connect', { profile: 'legacy-flat-v1' });
    let socket = '';
    for (let attempt = 0; attempt < 30; attempt++) {
      socket = (await (await fetch(base + '/api/provider')).json() as { socket: string }).socket;
      if (socket === 'reconnecting') break;
      await delay(10);
    }
    assert.equal(socket, 'reconnecting');
    r = await post('/provider/source', { source: 'mock' }); assert.equal(r.status, 200);
    assert.equal((await r.json() as { source: string }).source, 'mock');
  } finally {
    await app.close(); for (const c of fixture.clients) c.terminate();
    if (fixture.address()) await new Promise<void>((resolve) => fixture.close(() => resolve()));
  }
});
