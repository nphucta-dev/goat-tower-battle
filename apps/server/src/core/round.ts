import type { GiftRule, Round, Source } from '@goat/shared';

export function createRound(id: string, source: Source, settings: { targetBricks: number; initialBricks: number }, now: string): Round {
  const { targetBricks, initialBricks } = settings;
  if (!Number.isInteger(targetBricks) || targetBricks < 1 || targetBricks > 1_000_000
    || !Number.isInteger(initialBricks) || initialBricks < 0 || initialBricks >= targetBricks) {
    throw new RangeError('Invalid initial/target bricks.');
  }
  return { id, source, status: 'RUNNING', targetBricks, initialBricks,
    bricks: { messi: initialBricks, ronaldo: initialBricks }, winner: null, startedAt: now, endedAt: null, autoNextAt: null };
}

export function applyGift(round: Round, rule: Pick<GiftRule, 'team' | 'action' | 'amount'>, quantity: number, now: string): Round {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(rule.amount) || rule.amount < 1
    || !Number.isSafeInteger(quantity * rule.amount)) throw new RangeError('Invalid gift quantity/amount.');
  if (round.status !== 'RUNNING') return round;
  const target = rule.action === 'build' ? rule.team : rule.team === 'messi' ? 'ronaldo' : 'messi';
  const change = quantity * rule.amount * (rule.action === 'build' ? 1 : -1);
  const bricks = { ...round.bricks, [target]: Math.max(0, Math.min(round.targetBricks, round.bricks[target] + change)) };
  const winner = bricks[target] === round.targetBricks ? target : null;
  return { ...round, bricks, winner, status: winner ? 'FINISHED' : 'RUNNING', endedAt: winner ? now : null };
}

export function transitionRound(round: Round, command: 'pause' | 'resume' | 'stop', now: string): Round {
  if (command === 'pause' && round.status === 'RUNNING') return { ...round, status: 'PAUSED' };
  if (command === 'resume' && round.status === 'PAUSED') return { ...round, status: 'RUNNING' };
  if (command === 'stop' && round.status === 'FINISHED') return { ...round, autoNextAt: null };
  if (command === 'stop' && (round.status === 'RUNNING' || round.status === 'PAUSED')) {
    return { ...round, status: 'STOPPED', endedAt: now, autoNextAt: null };
  }
  throw new Error(`Cannot ${command} a ${round.status} round.`);
}
