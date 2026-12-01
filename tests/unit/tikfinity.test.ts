import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTikfinity } from '../../apps/server/src/providers/tikfinity-normalize.ts';
import { readFileSync } from 'node:fs';
import { defaultsSchema } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';
import { TikfinityProvider } from '../../apps/server/src/providers/tikfinity.ts';

// Synthetic IDs, names and users. Derived from documented legacy flat field names, NOT live captures.
const gift = (patch = {}) => ({ event: 'gift', fixture: true, data: { msgId: 'fixture-message-1', userId: 'fixture-user-a',
  giftId: 99000001, giftName: 'Fixture glass', uniqueId: 'fixture_sender', giftType: 1, groupId: 'fixture-group',
  repeatCount: 1, repeatEnd: false, timestamp: Date.now(), diamondCount: 2, ...patch } });
test('legacy flat adapter requires reliable identity/time/streak; coin trust is explicit', () => {
  const a = normalizeTikfinity(gift(), { fixtures: true, trustCoins: false });
  assert.equal(a.kind, 'gift'); if (a.kind !== 'gift') return;
  assert.equal(a.event.coinValue, undefined); assert.equal(a.event.id, 'fixture-message-1');
  assert.equal(a.event.giftId, '99000001'); assert.equal(a.event.userId.includes('fixture-user'), false);
  assert.equal(a.event.streak?.key, '99000001:fixture-group');
  const b = normalizeTikfinity(gift(), { fixtures: true, trustCoins: true });
  assert.equal(b.kind === 'gift' && b.event.coinValue, 2);
  for (const patch of [{ msgId: undefined }, { msgId: Number.MAX_SAFE_INTEGER + 2 }, { userId: undefined },
    { timestamp: undefined }, { groupId: undefined }, { repeatEnd: 'false' }, { repeatCount: -1 }]) {
    assert.equal(normalizeTikfinity(gift(patch), { fixtures: true }).kind, 'rejected');
  }
  assert.equal(normalizeTikfinity(gift()).kind, 'rejected'); // Production refuses marked fixtures.
  assert.equal(normalizeTikfinity({ event: 'chat', data: {} }).kind, 'unsupported');
  assert.equal(normalizeTikfinity({ event: 'gift', data: { user: {}, common: {} } }).kind, 'rejected');
});

test('accepted receipt coins use actual quantity, actor mapping and115; unknown coverage stays null', () => {
  const defaults = defaultsSchema.parse(JSON.parse(readFileSync('config/defaults.json', 'utf8')));
  const store = new GameStore(':memory:', defaults); const engine = new GameEngine(store, defaults);
  const provider = new TikfinityProvider(engine); // No connection or real feed; synthetic normalized test only.
  try {
    engine.saveSettings({ provider: 'tikfinity', autoNext: false });
    engine.updateRule('messi_1', { giftId: '99000001' }); engine.updateRule('ronaldo_3', { giftId: '99000002' }); engine.start();
    const event = (id: string, giftId: string, quantity: number, coins?: number) => ({ source: 'tikfinity', id,
      timestamp: new Date().toISOString(), userId: 'fixture-hash', giftId, quantity,
      providerSessionId: provider.state().sessionId, ...(coins === undefined ? {} : { coinValue: coins }) });
    engine.ingest(event('receipt-build', '99000001', 5, 2));
    engine.ingest(event('receipt-break', '99000002', 1, 4));
    engine.ingest(event('receipt-unmapped', '99000003', 2, 3));
    let result = provider.stats();
    assert.equal(result.total.coinTotal, 20); assert.equal(result.total.estimatedNetVnd, 2300);
    assert.equal(result.messi.coinTotal, 10); assert.equal(result.ronaldo.coinTotal, 4); assert.equal(result.unattributed.coinTotal, 6);
    assert.equal(engine.state().round?.bricks.messi, 0); // Breaking5 bricks is still one4coin gift.
    engine.ingest(event('receipt-unknown-price', '99000001', 1)); result = provider.stats();
    assert.equal(result.total.coinTotal, null); assert.equal(result.messi.estimatedNetVnd, null);
    assert.equal(result.ronaldo.coinTotal, 4); assert.equal(engine.stats('mock').giftQuantity, 0);
    store.audit('provider.rejected', { providerSessionId: provider.state().sessionId, reason: 'synthetic-gap' }, new Date().toISOString());
    assert.equal(provider.incomeComplete(), false); assert.equal(provider.stats().ronaldo.coinTotal, null);
  } finally { provider.disconnect(); store.close(); }
});
