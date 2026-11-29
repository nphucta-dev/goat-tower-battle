import assert from 'node:assert/strict';
import test from 'node:test';
import { createRound, applyGift, transitionRound } from '../../apps/server/src/core/round.ts';

const at = '2026-11-30T00:00:00.000Z';
const settings = { targetBricks: 10_000, initialBricks: 0 };

test('round snapshots valid initial/target and has no running deadline', () => {
  const round = createRound('r1', 'mock', settings, at);
  assert.equal(round.status, 'RUNNING');
  assert.deepEqual(round.bricks, { messi: 0, ronaldo: 0 });
  assert.equal(round.autoNextAt, null);
  assert.throws(() => createRound('r', 'mock', { targetBricks: 0, initialBricks: 0 }, at));
  assert.throws(() => createRound('r', 'mock', { targetBricks: 5, initialBricks: 5 }, at));
});

test('build 1/10/100/10000 clamps at target and commits a single winner', () => {
  for (const amount of [1, 10, 100, 10_000]) {
    const round = createRound('r1', 'mock', settings, at);
    const result = applyGift(round, { team: 'messi', action: 'build', amount }, 1, at);
    assert.equal(result.bricks.messi, amount);
    assert.equal(result.bricks.ronaldo, 0);
    assert.equal(result.winner, amount === 10_000 ? 'messi' : null);
  }
  const won = applyGift(createRound('r1', 'mock', settings, at), { team: 'messi', action: 'build', amount: 100 }, 1000, at);
  assert.equal(won.bricks.messi, 10_000);
  assert.equal(won.status, 'FINISHED');
  assert.deepEqual(applyGift(won, { team: 'ronaldo', action: 'build', amount: 10_000 }, 1, at), won);
});

test('break targets opponent and clamps zero; pause/stop ignore gifts', () => {
  const round = createRound('r1', 'mock', { targetBricks: 100, initialBricks: 10 }, at);
  const broken = applyGift(round, { team: 'messi', action: 'break', amount: 50 }, 1, at);
  assert.deepEqual(broken.bricks, { messi: 10, ronaldo: 0 });
  const paused = transitionRound(round, 'pause', at);
  assert.equal(paused.status, 'PAUSED');
  assert.deepEqual(applyGift(paused, { team: 'messi', action: 'build', amount: 100 }, 1, at), paused);
  assert.equal(transitionRound(paused, 'resume', at).status, 'RUNNING');
  assert.equal(transitionRound(paused, 'stop', at).status, 'STOPPED');
  assert.throws(() => transitionRound(round, 'resume', at));
});
