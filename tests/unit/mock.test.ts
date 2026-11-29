import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { defaultsSchema } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';
import { MockProvider } from '../../apps/server/src/providers/mock.ts';

test('mock provider is deterministic, forces mock source and refuses live mode/spoofed coin values', () => {
  const defaults = defaultsSchema.parse(JSON.parse(readFileSync(new URL('../../config/defaults.json', import.meta.url), 'utf8')) as unknown);
  const store = new GameStore(':memory:', defaults);
  try {
    const engine = new GameEngine(store, defaults);
    const provider = new MockProvider(engine, { seed: 'fixture-seed' });
    engine.start();
    const result = provider.emit({ ruleId: 'messi_1', quantity: 10 });
    assert.equal(result.event.id, 'mock:fixture-seed:1');
    assert.equal(result.event.source, 'mock');
    assert.equal(engine.state().round?.bricks.messi, 10);
    assert.throws(() => provider.emit({ source: 'tikfinity', ruleId: 'messi_1' }));
    assert.throws(() => provider.emit({ ruleId: 'messi_1', coinValue: 10 }));
    engine.command('stop'); engine.saveSettings({ provider: 'tikfinity' });
    assert.throws(() => provider.emit({ ruleId: 'messi_1' }), /mock mode/);
  } finally { store.close(); }
});
