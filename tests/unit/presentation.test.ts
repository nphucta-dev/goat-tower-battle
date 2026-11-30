import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { defaultsSchema } from '@goat/shared';
import type { PresentationEvent } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';
import { PresentationGate } from '../../apps/web/src/presentation.ts';

const defaults = defaultsSchema.parse(JSON.parse(readFileSync('config/defaults.json', 'utf8')));
test('presentation emits only after commit, carries actor/target/clamped delta and never emits rollback or duplicate', () => {
  const store = new GameStore(':memory:', defaults);
  const engine = new GameEngine(store, defaults);
  const seen: PresentationEvent[] = [];
  const unsubscribe = engine.onPresentation((event) => {
    assert.equal(store.db.isTransaction, false);
    assert.equal(store.revision(), event.revision);
    seen.push(event);
  });
  const gift = (id: string, ruleId: string, quantity = 1) => ({ id, ruleId, quantity, source: 'mock',
    userId: 'qa', giftId: null, timestamp: new Date().toISOString() });
  try {
    engine.start();
    engine.ingest(gift('a', 'messi_2'));
    engine.ingest(gift('b', 'ronaldo_4'));
    engine.ingest(gift('a', 'messi_2'));
    engine.ingest(gift('zero', 'ronaldo_4'));
    assert.equal(seen.length, 2);
    assert.equal(seen[0]?.effectKey, 'build_combo');
    assert.equal(seen[0]?.soundKey, 'build_combo');
    assert.equal(seen[1]?.actorTeam, 'ronaldo');
    assert.equal(seen[1]?.targetTeam, 'messi');
    assert.equal(seen[1]?.brickDelta, -10);
    assert.equal(seen[1]?.beforeBricks, 10);
    assert.equal(seen[1]?.afterBricks, 0);
    store.db.exec("CREATE TRIGGER fail_fx BEFORE INSERT ON event_ledger BEGIN SELECT RAISE(ABORT, 'qa rollback'); END;");
    assert.throws(() => engine.ingest(gift('rollback', 'messi_1')));
    assert.equal(seen.length, 2);
    assert.equal(engine.state().round?.bricks.messi, 0);
    unsubscribe();
  } finally { store.close(); }
});

test('presentation gate rejects initial/reconnect history, duplicates, old session and round; preserves build/break net-zero', () => {
  const gate = new PresentationGate();
  const snapshot = { sessionId: 'session', roundId: 'round', revision: 1 };
  gate.snapshot(snapshot, true);
  const event = (revision: number) => ({ ...snapshot, revision }) as PresentationEvent;
  assert.equal(gate.accept(event(1)), false);
  gate.snapshot({ ...snapshot, revision: 3 }, false);
  assert.equal(gate.accept(event(2)), true);
  assert.equal(gate.accept(event(3)), true);
  assert.equal(gate.accept(event(2)), false);
  gate.snapshot({ ...snapshot, revision: 8 }, true);
  assert.equal(gate.accept(event(3)), false);
  gate.snapshot({ ...snapshot, revision: 9 }, false);
  assert.equal(gate.accept({ ...event(9), roundId: 'old' }), false);
  assert.equal(gate.accept({ ...event(9), sessionId: 'old' }), false);
  assert.equal(gate.accept(event(10)), false);
  assert.equal(gate.accept(event(9)), true);
});

test('cumulative combo emits only actual increments and captures dynamically configured keys', () => {
  const store = new GameStore(':memory:', defaults);
  const engine = new GameEngine(store, defaults);
  const events: PresentationEvent[] = [];
  engine.onPresentation((event) => events.push(event));
  try {
    engine.start();
    engine.updateRule('messi_1', { effectKey: 'build_super', soundKey: 'build_combo' });
    for (const [i, cumulative] of [1, 2, 5, 5].entries()) engine.ingest({
      source: 'mock', id: `combo-${i}`, timestamp: new Date().toISOString(), userId: 'qa', giftId: null,
      ruleId: 'messi_1', quantity: cumulative, streak: { key: 'combo', cumulative, final: i === 3 },
    });
    assert.deepEqual(events.map((v) => v.brickDelta), [1, 1, 3]);
    assert.ok(events.every((v) => v.effectKey === 'build_super' && v.soundKey === 'build_combo'));
    assert.equal(engine.state().round?.bricks.messi, 5);
  } finally { store.close(); }
});
