import assert from 'node:assert/strict';
import test from 'node:test';
import { sendSnapshot } from '../../apps/server/src/sync.ts';
import { isNewSnapshot } from '../../apps/web/src/live.ts';
import type { GameSnapshot } from '@goat/shared';

test('slow clients are terminated without queued snapshots, closed clients receive nothing', () => {
  let sent = 0; let terminated = 0;
  const peer = { readyState: 1, bufferedAmount: 65537, send: () => { sent++; }, terminate: () => { terminated++; } };
  sendSnapshot(peer, '{}'); assert.equal(terminated, 1); assert.equal(sent, 0);
  peer.bufferedAmount = 0; sendSnapshot(peer, '{}'); assert.equal(sent, 1);
  peer.readyState = 3; sendSnapshot(peer, '{}'); assert.equal(sent, 1);
});

test('client rejects equal/old revisions but accepts a fresh server session snapshot', () => {
  const previous = { sessionId: 'a', revision: 5 } as GameSnapshot;
  assert.equal(isNewSnapshot(previous, { ...previous, revision: 4 }), false);
  assert.equal(isNewSnapshot(previous, { ...previous, revision: 5 }), false);
  assert.equal(isNewSnapshot(previous, { ...previous, revision: 6 }), true);
  assert.equal(isNewSnapshot(previous, { ...previous, sessionId: 'b', revision: 0 }), true);
});
