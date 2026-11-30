import assert from 'node:assert/strict';
import test from 'node:test';
import { synthesize, soundKeys } from '../../apps/web/src/audio.ts';
import { audioSchema } from '@goat/shared';
import { defaultsSchema } from '@goat/shared';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';
test('six original sounds are finite, bounded, distinct and deterministic', () => {
  const fingerprints = new Set<number>();
  for (const key of soundKeys) {
    const data = synthesize(key);
    assert.ok(data.length <= 44100);
    assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) < .4));
    assert.ok(data.some((v) => Math.abs(v) > .01));
    assert.deepEqual(data, synthesize(key));
    fingerprints.add(data.reduce((sum, value) => sum + Math.abs(value), 0));
  }
  assert.equal(fingerprints.size, 6);
  assert.equal(audioSchema.safeParse({ master: 101 }).success, false);
});
test('audio partial updates preserve other sliders and survive SQLite reopen', () => {
  const defaults = defaultsSchema.parse(JSON.parse(readFileSync('config/defaults.json', 'utf8')));
  const file = join(mkdtempSync(join(tmpdir(), 'goat-audio-')), 'test.sqlite');
  let store = new GameStore(file, defaults);
  const engine = new GameEngine(store, defaults);
  engine.saveSettings({ audio: { master: 23, sfx: 17, muted: true, victory: false } });
  engine.saveSettings({ audio: { sfx: 11 } });
  store.close(); store = new GameStore(file, defaults);
  try { assert.deepEqual(store.settings().audio, { master: 23, sfx: 11, muted: true, victory: false }); }
  finally { store.close(); }
});
