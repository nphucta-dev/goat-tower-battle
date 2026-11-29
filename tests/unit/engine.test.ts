import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { defaultsSchema } from '@goat/shared';
import type { NormalizedEvent } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';

const defaults = defaultsSchema.parse(JSON.parse(readFileSync(new URL('../../config/defaults.json', import.meta.url), 'utf8')) as unknown);
function fixture() {
  let time = Date.parse('2026-11-30T00:00:00.000Z');
  let sequence = 0;
  const store = new GameStore(':memory:', defaults);
  const engine = new GameEngine(store, defaults, { clock: () => new Date(time) });
  const event = (patch: Partial<NormalizedEvent> = {}): NormalizedEvent => ({
    source: 'mock', id: `event-${++sequence}`, timestamp: new Date(time).toISOString(), userId: 'fixture-user', giftId: null,
    ruleId: 'messi_1', quantity: 1, ...patch,
  });
  return { store, engine, event, setTime: (next: number) => { time = next; }, time: () => time };
}

test('dedup, 1/2/5/5 final, finalized and regressing streaks never add twice', () => {
  const { store, engine, event } = fixture();
  try {
    engine.start();
    for (const cumulative of [1, 2, 5, 5]) {
      engine.ingest(event({ streak: { key: 'streak-1', cumulative, final: cumulative === 5, finalTrusted: true } }));
    }
    assert.equal(engine.state().round?.bricks.messi, 5);
    const single = event();
    engine.ingest(single);
    assert.equal(engine.ingest(single).status, 'duplicate');
    assert.equal(engine.state().round?.bricks.messi, 6);
    engine.ingest(event({ streak: { key: 'streak-1', cumulative: 9, final: true, finalTrusted: true } }));
    assert.equal(engine.state().round?.bricks.messi, 6);
    const stats = engine.stats('mock');
    assert.equal(stats.giftQuantity, 6);
    assert.equal(stats.coinTotal, null);
  } finally { store.close(); }
});

test('pause/stop/finished gifts are logged ignored and their combo counts never carry forward', () => {
  const { store, engine, event, time, setTime } = fixture();
  try {
    engine.start(); engine.command('pause');
    assert.equal(engine.ingest(event({ streak: { key: 'pause-combo', cumulative: 5, final: false, finalTrusted: false } })).status, 'ignored');
    engine.command('resume');
    engine.ingest(event({ streak: { key: 'pause-combo', cumulative: 6, final: false, finalTrusted: false } }));
    assert.equal(engine.state().round?.bricks.messi, 1);
    engine.command('stop');
    const ignored = event();
    assert.equal(engine.ingest(ignored).status, 'ignored');
    setTime(time() + 1000); engine.start();
    assert.equal(engine.ingest(ignored).status, 'duplicate');
    engine.ingest(event({ streak: { key: 'pause-combo', cumulative: 10, final: true, finalTrusted: true } }));
    assert.equal(engine.state().round?.bricks.messi, 0);
    assert.ok(store.history('event_ledger', { limit: 100, offset: 0 }).length >= 4);
  } finally { store.close(); }
});

test('unknown/disabled gifts and ambiguous streaks log without guessing', () => {
  const { store, engine, event } = fixture();
  try {
    engine.start();
    assert.equal(engine.ingest(event({ ruleId: 'missing' })).status, 'unmapped');
    engine.updateRule('messi_1', { enabled: false });
    assert.equal(engine.ingest(event()).status, 'ignored');
    engine.updateRule('messi_1', { enabled: true });
    assert.equal(engine.ingest(event({ streak: { cumulative: 2, final: false, finalTrusted: false } })).status, 'pending');
    assert.equal(engine.ingest(event({ streak: { cumulative: 5, final: true, finalTrusted: false } })).status, 'quarantined');
    const final = event({ streak: { cumulative: 5, final: true, finalTrusted: true } });
    engine.ingest(final); engine.ingest(final);
    assert.equal(engine.state().round?.bricks.messi, 5);
    assert.throws(() => engine.ingest({ ...event(), quantity: -1 }));
  } finally { store.close(); }
});

test('auto-next honors exact deadline, ignores finish-window/late events, snapshots next target', () => {
  const { store, engine, event, time, setTime } = fixture();
  try {
    engine.saveSettings({ targetBricks: 10 }); engine.start();
    const winning = event({ ruleId: 'messi_2' });
    engine.ingest(winning);
    const firstRound = engine.state().round!;
    assert.equal(firstRound.winner, 'messi');
    assert.equal(engine.state().wins.messi, 1);
    const late = event({ ruleId: 'ronaldo_5' });
    assert.equal(engine.ingest(late).status, 'ignored');
    engine.saveSettings({ targetBricks: 100, initialBricks: 2 });
    assert.equal(engine.state().round?.targetBricks, 10);
    setTime(time() + 4999); assert.equal(engine.tick(), false);
    setTime(time() + 1); assert.equal(engine.tick(), true);
    assert.notEqual(engine.state().round?.id, firstRound.id);
    assert.equal(engine.state().round?.targetBricks, 100);
    assert.equal(engine.state().round?.bricks.ronaldo, 2);
    assert.equal(engine.ingest(winning).status, 'duplicate');
    assert.equal(engine.ingest(late).status, 'duplicate');
    assert.equal(engine.ingest(event({ timestamp: firstRound.startedAt })).status, 'ignored');
    assert.equal(engine.state().wins.messi, 1);
    assert.equal(engine.tick(), false);
  } finally { store.close(); }
});

test('disable auto-next and confirmed reset do not erase winners/history or restart stopped rounds', () => {
  const { store, engine, event, time, setTime } = fixture();
  try {
    engine.saveSettings({ targetBricks: 1 }); engine.start(); engine.ingest(event());
    engine.saveSettings({ autoNext: false });
    setTime(time() + 60_000); assert.equal(engine.tick(), false);
    assert.equal(engine.state().round?.status, 'FINISHED');
    assert.throws(() => engine.reset(false));
    engine.reset(true);
    assert.equal(engine.state().status, 'IDLE');
    assert.equal(engine.state().wins.messi, 1);
    assert.equal(store.history('rounds', { limit: 50, offset: 0 }).length, 1);
    assert.equal(store.history('audit_log', { limit: 50, offset: 0 }).length > 0, true);
  } finally { store.close(); }
});

test('dynamic rule CRUD preserves historical snapshots and rejects duplicate live mappings/unknown effects', () => {
  const { store, engine, event } = fixture();
  try {
    engine.start();
    const custom = { ...store.rules()[0]!, id: 'extra', amount: 7, order: 6, giftId: 'fixture-gift' };
    engine.addRule(custom);
    assert.equal(store.rules().length, 11);
    const result = engine.ingest(event({ ruleId: 'extra' }));
    engine.updateRule('extra', { amount: 9, order: 0 });
    assert.equal(result.rule?.amount, 7);
    assert.equal(engine.ingest(event({ ruleId: 'extra' })).rule?.amount, 9);
    assert.throws(() => engine.addRule({ ...custom, id: 'conflict' }));
    assert.throws(() => engine.updateRule('extra', { effectKey: 'new-art-not-available' }));
    engine.deleteRule('extra');
    assert.equal(store.rules().length, 10);
    assert.throws(() => engine.addRule(custom));
    assert.equal(engine.ingest(event({ ruleId: 'extra' })).status, 'unmapped');
    assert.throws(() => engine.restoreRules(false));
    engine.restoreRules(true);
    assert.equal(store.rules().length, 10);
    assert.ok(store.rules().every((rule) => rule.giftId === null));
    assert.throws(() => engine.saveSettings({ initialBricks: 10_000 }));
  } finally { store.close(); }
});

test('ledger/streak/score/winner/statistics roll back atomically on SQLite write failure', () => {
  const { store, engine, event } = fixture();
  try {
    engine.saveSettings({ targetBricks: 5 }); engine.start();
    const revision = engine.state().revision;
    const gift = event({ streak: { key: 'rollback', cumulative: 5, final: true, finalTrusted: true } });
    store.db.exec("CREATE TRIGGER fail_ledger BEFORE INSERT ON event_ledger BEGIN SELECT RAISE(ABORT,'injected failure'); END;");
    assert.throws(() => engine.ingest(gift), /injected failure/);
    assert.equal(engine.state().round?.bricks.messi, 0);
    assert.equal(engine.state().wins.messi, 0);
    assert.equal(engine.stats('mock').giftQuantity, 0);
    assert.equal(engine.state().revision, revision);
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM streak_state').get()?.['n'], 0);
    store.db.exec('DROP TRIGGER fail_ledger;');
    engine.ingest(gift); engine.ingest(gift);
    assert.equal(engine.state().wins.messi, 1);
  } finally { store.close(); }
});

test('mock/live statistics and wins stay separate, live mapping never trusts ruleId', () => {
  const { store, engine, event } = fixture();
  try {
    engine.saveSettings({ targetBricks: 1, autoNext: false }); engine.start(); engine.ingest(event({ id: 'same' }));
    engine.reset(true);
    engine.saveSettings({ provider: 'tikfinity' });
    engine.updateRule('ronaldo_1', { giftId: 'fixture-live-gift' });
    engine.start();
    assert.throws(() => engine.ingest(event({ source: 'tikfinity' })));
    const live = event({ source: 'tikfinity', id: 'same', giftId: 'fixture-live-gift', coinValue: 10 });
    delete live.ruleId;
    engine.ingest(live);
    assert.equal(engine.state().wins.ronaldo, 1);
    assert.equal(engine.state().wins.messi, 0);
    assert.equal(engine.stats('mock').coinTotal, null);
    assert.equal(engine.stats('tikfinity').coinTotal, 10);
    assert.equal(engine.stats('mock').wins.messi, 1);
  } finally { store.close(); }
});

test('unkeyed pending combo cannot cross pause or round boundaries even with trusted final', () => {
  const { store, engine, event, time, setTime } = fixture();
  try {
    engine.start();
    engine.ingest(event({ streak: { cumulative: 2, final: false, finalTrusted: false } }));
    engine.command('pause'); engine.command('resume');
    assert.equal(engine.ingest(event({ streak: { cumulative: 5, final: true, finalTrusted: true } })).status, 'quarantined');
    assert.equal(engine.state().round?.bricks.messi, 0);
    engine.ingest(event({ userId: 'other-user', streak: { cumulative: 2, final: false, finalTrusted: false } }));
    engine.command('stop'); setTime(time() + 1000); engine.start();
    assert.equal(engine.ingest(event({ userId: 'other-user', streak: { cumulative: 5, final: true, finalTrusted: true } })).status, 'quarantined');
    assert.equal(engine.state().round?.bricks.messi, 0);
  } finally { store.close(); }
});

test('running rounds never time out; default build supports 10000 actual gifts without extra wins', () => {
  const { store, engine, event, time, setTime } = fixture();
  try {
    engine.saveSettings({ autoNext: false }); engine.start();
    setTime(time() + 365 * 24 * 60 * 60 * 1000);
    assert.equal(engine.tick(), false);
    assert.equal(engine.state().status, 'RUNNING');
    for (let index = 0; index < 10_000; index++) engine.ingest(event());
    assert.equal(engine.state().round?.bricks.messi, 10_000);
    assert.equal(engine.state().wins.messi, 1);
    engine.ingest(event({ ruleId: 'ronaldo_5', quantity: 10_000 }));
    assert.equal(engine.state().wins.ronaldo, 0);
    assert.equal(engine.stats('mock').appliedQuantity, 10_000);
  } finally { store.close(); }
});

test('out-of-order cumulative counts and user identity isolation preserve the exact quantity', () => {
  const { store, engine, event } = fixture();
  try {
    engine.start();
    for (const cumulative of [5, 2, 7, 7]) engine.ingest(event({ streak: { key: 'same-key', cumulative, final: false, finalTrusted: false } }));
    engine.ingest(event({ userId: 'other', streak: { key: 'same-key', cumulative: 3, final: true, finalTrusted: true } }));
    assert.equal(engine.state().round?.bricks.messi, 10);
    assert.equal(engine.stats('mock').giftQuantity, 10);
  } finally { store.close(); }
});

test('persisted streak/dedup/wins and overdue auto-next survive process-level engine recreation', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'goat-restart-')), 'state.sqlite');
  let time = Date.parse('2026-11-30T00:00:00.000Z');
  let store = new GameStore(path, defaults);
  let engine = new GameEngine(store, defaults, { clock: () => new Date(time) });
  const gift: NormalizedEvent = { id: 'persisted', source: 'mock', timestamp: new Date(time).toISOString(), userId: 'fixture', giftId: null,
    ruleId: 'messi_1', quantity: 1, streak: { key: 'persisted-key', cumulative: 2, final: false, finalTrusted: false } };
  engine.saveSettings({ targetBricks: 5 }); engine.start(); engine.ingest(gift);
  const roundId = engine.state().roundId;
  store.close();
  store = new GameStore(path, defaults); engine = new GameEngine(store, defaults, { clock: () => new Date(time) });
  try {
    assert.equal(engine.state().roundId, roundId);
    assert.equal(engine.ingest(gift).status, 'duplicate');
    engine.ingest({ ...gift, id: 'final', streak: { ...gift.streak!, cumulative: 5, final: true } });
    assert.equal(engine.state().wins.messi, 1);
    store.close(); time += 6000;
    store = new GameStore(path, defaults); engine = new GameEngine(store, defaults, { clock: () => new Date(time) });
    assert.equal(engine.tick(), true);
    assert.notEqual(engine.state().roundId, roundId);
    engine.ingest({ ...gift, id: 'late-final', timestamp: new Date(time).toISOString(), streak: { ...gift.streak!, cumulative: 8, final: true } });
    assert.equal(engine.state().round?.bricks.messi, 0);
    assert.equal(engine.state().wins.messi, 1);
  } finally { store.close(); }
});

test('invalid config import rolls back archived rules/settings/revision and nested visual PATCH merges safely', () => {
  const { store, engine } = fixture();
  try {
    const config = engine.exportConfig();
    const revision = engine.state().revision;
    assert.throws(() => engine.importConfig({ ...config, confirm: true, rules: config.rules.map((rule) => ({ ...rule, giftId: 'conflict' })) }));
    assert.deepEqual(engine.exportConfig(), config);
    assert.equal(engine.state().revision, revision);
    const next = engine.saveSettings({ visual: { cameraMs: 200 } });
    assert.equal(next.visual.cameraMs, 200);
    assert.equal(next.visual.brickStepPx, config.settings.visual.brickStepPx);
    assert.throws(() => engine.saveSettings({ celebrationMs: Number.MAX_SAFE_INTEGER }));
  } finally { store.close(); }
});

test('event timestamps with different fractional precision cannot leak old gifts into a new round', () => {
  const { store, engine, event, time, setTime } = fixture();
  try {
    setTime(time() + 500); engine.start();
    assert.equal(engine.ingest(event({ timestamp: '2026-11-30T00:00:00Z' })).status, 'ignored');
    assert.equal(engine.ingest(event({ timestamp: '2026-11-30T00:00:00.5000Z' })).status, 'applied');
    engine.ingest(event({ timestamp: '2026-11-30T00:00:00Z', userId: 'keyless', streak: { cumulative: 2, final: false, finalTrusted: false } }));
    assert.equal(engine.ingest(event({ userId: 'keyless', streak: { cumulative: 5, final: true, finalTrusted: true } })).status, 'quarantined');
    assert.equal(engine.state().round?.bricks.messi, 1);
  } finally { store.close(); }
});
