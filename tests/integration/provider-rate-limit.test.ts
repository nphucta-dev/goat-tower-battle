import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocketServer } from 'ws';
import type { AddressInfo } from 'node:net';
import { startServer } from '../../apps/server/src/server.ts';
import { fixtureGift } from '../fixtures/tikfinity.ts';

for (const kind of ['gift', 'unsupported', 'invalid-json'] as const) {
  test(`provider rate limit covers ${kind} messages before parsing (125-message local burst)`, { timeout: 10000 }, async () => {
    const upstream = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise<void>((done) => upstream.once('listening', done));
    const app = await startServer({ port: 0, serveWeb: false, databasePath: ':memory:', fixtureMode: true,
      tikfinityEndpoint: `ws://127.0.0.1:${(upstream.address() as AddressInfo).port}/` });
    const base = `http://127.0.0.1:${app.address.port}`;
    const api = async (path: string, body?: unknown): Promise<unknown> => {
      const response = await fetch(base + '/api' + path, { ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
        headers: { Origin: base, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(2000) });
      assert.equal(response.status, 200); return response.json() as Promise<unknown>;
    };
    const wait = async (check: () => Promise<boolean>) => {
      for (let attempt = 0; attempt < 200; attempt++) { if (await check()) return; await new Promise((done) => setTimeout(done, 5)); }
      assert.fail('Timed out waiting for local rate-limit fixture');
    };
    try {
      await api('/provider/source', { source: 'tikfinity' }); await api('/provider/connect', { profile: 'legacy-flat-v1' });
      await wait(async () => (await api('/provider') as { socket: string }).socket === 'connected');
      for (let index = 0; index < 125; index++) for (const peer of upstream.clients) peer.send(kind === 'invalid-json' ? '{' : JSON.stringify(
        kind === 'gift' ? fixtureGift(`rate-${index}`, { giftType: 0 }) : { fixture: true, event: 'unsupported-local-fixture', data: {} }));
      await wait(async () => (await api('/audit?limit=100') as { data: { reason?: string } }[]).some((row) => row.data.reason === 'rate_limit'));
      const state = await api('/provider') as { received: number; gifts: number; unsupported: number; errors: number; live: string; source: string };
      assert.equal(state.received, 101); assert.equal(state.gifts, kind === 'gift' ? 100 : 0);
      assert.equal(state.unsupported, kind === 'unsupported' ? 100 : 0);
      assert.ok(state.errors >= (kind === 'invalid-json' ? 101 : 1));
      assert.equal(state.live, 'unverified'); assert.equal(state.source, 'tikfinity');
      const rows = await api('/events?limit=100') as unknown[];
      assert.equal(rows.length, kind === 'gift' ? 100 : 0);
    } finally {
      await app.close(); for (const peer of upstream.clients) peer.terminate();
      await new Promise<void>((done) => upstream.close(() => done()));
    }
  });
}
