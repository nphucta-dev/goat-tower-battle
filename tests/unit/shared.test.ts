import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { defaultsSchema } from '@goat/shared';

const defaults: unknown = JSON.parse(readFileSync(new URL('../../config/defaults.json', import.meta.url), 'utf8'));

test('provided defaults satisfy the shared contract without assigning live gift IDs', () => {
  const config = defaultsSchema.parse(defaults);
  assert.equal(config.rules.length, 10);
  for (const team of ['messi', 'ronaldo']) {
    assert.equal(config.rules.filter((rule) => rule.team === team).length, 5);
  }
  assert.ok(config.rules.every((rule) => rule.giftId === null));
});

test('invalid settings and forbidden visual flags are rejected', () => {
  const config = defaultsSchema.parse(defaults);
  for (const targetBricks of [0, 1_000_001, 1.5]) {
    assert.equal(defaultsSchema.safeParse({ ...config, targetBricks }).success, false);
  }
  assert.equal(defaultsSchema.safeParse({ ...config, initialBricks: config.targetBricks }).success, false);
  assert.equal(defaultsSchema.safeParse({ ...config, unexpected: true }).success, false);
  assert.equal(defaultsSchema.safeParse({ ...config, visual: { ...config.visual, cameraShake: true } }).success, false);
});
