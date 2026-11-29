import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { startServer } from '../../apps/server/src/server.ts';

test('core API validates CRUD, serializes concurrent gifts, persists restart and guards localhost', { timeout: 20_000 }, async (t) => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'goat-api-')), 'state.sqlite');
  let server = await startServer({ port: 0, serveWeb: false, databasePath });
  t.after(() => server.close());
  let base = `http://127.0.0.1:${server.address.port}`;
  async function api(path: string, method = 'GET', body?: unknown, extraHeaders: Record<string, string> = {}) {
    const response = await fetch(`${base}/api${path}`, { method, headers: { Origin: base, 'Content-Type': 'application/json', ...extraHeaders },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const data: unknown = response.status === 204 ? null : await response.json();
    return { status: response.status, data };
  }
  assert.equal((await api('/settings', 'PATCH', { targetBricks: 100_000, autoNext: false })).status, 200);
  assert.equal((await api('/settings', 'PATCH', { initialBricks: 100_000 })).status, 400);
  assert.equal((await api('/settings', 'PATCH', { targetBricks: 10, extra: true })).status, 400);
  assert.equal((await api('/round/start', 'POST', {})).status, 200);
  assert.equal((await api('/settings', 'PATCH', { provider: 'tikfinity' })).status, 409);
  const gifts = Array.from({ length: 100 }, (_, index) => ({ id: `concurrent-${index}`, ruleId: index % 2 ? 'messi_1' : 'ronaldo_1' }));
  const responses = await Promise.all(gifts.map((gift) => api('/mock/event', 'POST', gift)));
  assert.ok(responses.every((response) => response.status === 200));
  const state = (await api('/state')).data as { round: { id: string; bricks: { messi: number; ronaldo: number } }; revision: number };
  assert.deepEqual(state.round.bricks, { messi: 50, ronaldo: 50 });
  await Promise.all(gifts.map((gift) => api('/mock/event', 'POST', gift)));
  assert.deepEqual(((await api('/state')).data as typeof state).round.bricks, state.round.bricks);
  assert.equal((await api('/events?limit=101')).status, 400);
  assert.equal(((await api('/events?limit=5&offset=10')).data as unknown[]).length, 5);
  assert.equal((await api('/mock/event', 'POST', { source: 'tikfinity', ruleId: 'messi_1' })).status, 400);
  assert.equal((await api('/mock/event', 'POST', { ruleId: 'messi_1' }, { Origin: 'null' })).status, 403);
  assert.equal((await api('/mock/event', 'POST', { id: 'x'.repeat(17_000) })).status, 413);
  const malformed = await fetch(`${base}/api/mock/event`, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: '{invalid' });
  assert.equal(malformed.status, 400);
  assert.equal((await api('/round/reset', 'POST', {})).status, 400);
  assert.equal((await api('/rules/restore', 'POST', {})).status, 400);
  const rules = (await api('/rules')).data as Record<string, unknown>[];
  assert.equal(rules.length, 10);
  assert.equal((await api('/rules', 'POST', { ...rules[0], id: 'sixth-messi', order: 6 })).status, 201);
  assert.equal((await api('/rules/sixth-messi', 'PATCH', { amount: 12, enabled: false })).status, 200);
  assert.equal((await api('/rules/sixth-messi', 'DELETE')).status, 204);
  const exported = (await api('/config/export')).data as Record<string, unknown>;
  assert.equal((await api('/config/import', 'POST', { ...exported, confirm: true })).status, 200);
  const manyRules = Array.from({ length: 200 }, (_, index) => ({ ...rules[0], id: `import-${index}`, order: index }));
  assert.equal((await api('/config/import', 'POST', { ...exported, rules: manyRules, confirm: true })).status, 200);
  assert.equal(((await api('/rules')).data as unknown[]).length, 200);
  assert.equal((await api('/config/import', 'POST', { padding: 'x'.repeat(1024 * 1024) })).status, 413);
  assert.equal((await api('/rules/restore', 'POST', { confirm: true })).status, 200);

  await server.close();
  server = await startServer({ port: 0, serveWeb: false, databasePath });
  base = `http://127.0.0.1:${server.address.port}`;
  const restored = (await api('/state')).data as typeof state;
  assert.equal(restored.round.id, state.round.id);
  assert.deepEqual(restored.round.bricks, state.round.bricks);
  assert.equal((await api('/mock/event', 'POST', gifts[0])).status, 200);
  assert.deepEqual(((await api('/state')).data as typeof state).round.bricks, state.round.bricks);

  await api('/round/stop', 'POST', {});
  await api('/settings', 'PATCH', { targetBricks: 1 });
  await api('/round/start', 'POST', {});
  await Promise.all([
    api('/mock/event', 'POST', { id: 'win-left', ruleId: 'messi_1' }),
    api('/mock/event', 'POST', { id: 'win-right', ruleId: 'ronaldo_1' }),
  ]);
  const finished = (await api('/state')).data as { status: string; wins: { messi: number; ronaldo: number }; round: { winner: string } };
  assert.equal(finished.status, 'FINISHED');
  assert.equal(finished.wins.messi + finished.wins.ronaldo, 1);
  assert.ok(['messi', 'ronaldo'].includes(finished.round.winner));
});

test('server clock automatically starts the next round and mock endpoint refuses live mode', { timeout: 10_000 }, async (t) => {
  const server = await startServer({ port: 0, serveWeb: false, databasePath: ':memory:' });
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address.port}`;
  const mutate = (path: string, body: unknown = {}, method = 'POST') => fetch(`${base}/api${path}`, {
    method, headers: { Origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  await mutate('/settings', { targetBricks: 1, autoNext: true, celebrationMs: 500 }, 'PATCH');
  await mutate('/round/start');
  const result = await (await mutate('/mock/event', { id: 'timer-winner', ruleId: 'messi_1' })).json() as { roundId: string };
  let state: { roundId: string; status: string; wins: { messi: number }; round: { bricks: { messi: number } } };
  const deadline = Date.now() + 5000;
  do {
    state = await (await fetch(`${base}/api/state`)).json() as typeof state;
    if (state.roundId !== result.roundId) break;
    await delay(25);
  } while (Date.now() < deadline);
  assert.notEqual(state.roundId, result.roundId);
  assert.equal(state.status, 'RUNNING');
  assert.equal(state.round.bricks.messi, 0);
  assert.equal(state.wins.messi, 1);
  const duplicate = await (await mutate('/mock/event', { id: 'timer-winner', ruleId: 'messi_1' })).json() as { status: string };
  assert.equal(duplicate.status, 'duplicate');
  await mutate('/round/reset', { confirm: true });
  await mutate('/settings', { provider: 'tikfinity' }, 'PATCH');
  assert.equal((await mutate('/mock/event', { ruleId: 'messi_1' })).status, 403);
});
