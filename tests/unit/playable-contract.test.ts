import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { defaultsSchema, settingsSchema } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';

test('visual limits reject unsafe camera/object/particle values; old settings default net rate to 115', () => {
  const defaults = defaultsSchema.parse(JSON.parse(readFileSync(new URL('../../config/defaults.json', import.meta.url), 'utf8')) as unknown);
  const { rules: _rules, ...settings } = defaults; void _rules;
  assert.equal(settings.revenueVndPerCoin, 115);
  for (const patch of [{ cameraMs: 2001 }, { maxVisibleBricksPerTeam: 21 }, { maxParticles: 121 }, { comboStepMs: 0 }, { brickStepPx: 1000 }]) {
    assert.equal(settingsSchema.safeParse({ ...settings, visual: { ...settings.visual, ...patch } }).success, false);
  }
  const store = new GameStore(':memory:', defaults);
  try {
    const engine = new GameEngine(store, defaults);
    engine.saveSettings({ revenueVndPerCoin: 120 });
    const audit = store.history('audit_log', { limit: 10, offset: 0 })[0] as Record<string, unknown>;
    assert.equal(audit['action'], 'settings.update');
    assert.equal(typeof audit['timestamp'], 'string'); assert.equal(typeof audit['sequence'], 'number');
    engine.saveSettings({ targetBricks: 20000 });
    assert.equal(store.settings().revenueVndPerCoin, 120);
    const stats = store.stats('tikfinity'); stats.giftQuantity = 1; stats.knownCoinTotal = 10; store.writeStats('tikfinity', stats);
    assert.equal(engine.stats('tikfinity').estimatedNetVnd, 1200);
    assert.equal(engine.stats('mock').estimatedNetVnd, null);
  } finally { store.close(); }
});
