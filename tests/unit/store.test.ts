import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { defaultsSchema } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';

const defaults = defaultsSchema.parse(JSON.parse(readFileSync(new URL('../../config/defaults.json', import.meta.url), 'utf8')) as unknown);

test('SQLite migrations are idempotent, WAL persists settings/rules, backup is readable', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'goat-core-')), 'state.sqlite');
  const store = new GameStore(path, defaults);
  assert.equal(store.db.prepare('PRAGMA journal_mode').get()?.['journal_mode'], 'wal');
  assert.equal(store.db.prepare('PRAGMA user_version').get()?.['user_version'], 2);
  assert.equal(store.rules().length, 10);
  store.transaction(() => { store.writeSettings({ ...store.settings(), targetBricks: 123 }); });
  await store.backup();
  store.close();
  const restored = new GameStore(path, defaults);
  assert.equal(restored.settings().targetBricks, 123);
  assert.equal(restored.rules().length, 10);
  assert.equal(restored.db.prepare('PRAGMA integrity_check').get()?.['integrity_check'], 'ok');
  restored.close();
  const backup = new GameStore(`${path}.backup.sqlite`, defaults);
  assert.equal(backup.settings().targetBricks, 123);
  backup.close();
});

test('upgrade preserves old DB and clamps legacy visual values with an audit entry', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'goat-upgrade-')), 'legacy.sqlite');
  const old = new GameStore(path, defaults);
  const settings = old.settings();
  old.db.prepare('UPDATE settings SET data=? WHERE id=1').run(JSON.stringify({ ...settings, visual: { ...settings.visual, cameraMs: 9000, maxVisibleBricksPerTeam: 1000, brickStepPx: 1 } }));
  old.db.exec('PRAGMA user_version=1; DELETE FROM schema_migrations WHERE version=2;');
  old.close();
  const upgraded = new GameStore(path, defaults);
  try {
    assert.equal(upgraded.settings().visual.cameraMs, 2000);
    assert.equal(upgraded.settings().visual.maxVisibleBricksPerTeam, 20);
    assert.equal(upgraded.settings().visual.brickStepPx, 20);
    assert.equal(upgraded.rules().length, 10);
    assert.equal((upgraded.history('audit_log', { limit: 10, offset: 0 })[0] as { action: string }).action, 'settings.safety-upgrade');
  } finally { upgraded.close(); }
});

test('SQLite transaction rolls back settings/revision and rejects duplicate enabled gift IDs', () => {
  const store = new GameStore(':memory:', defaults);
  try {
    const before = store.settings();
    assert.throws(() => store.transaction(() => {
      store.writeSettings({ ...before, targetBricks: 50 });
      store.bumpRevision();
      throw new Error('injected failure');
    }), /injected failure/);
    assert.deepEqual(store.settings(), before);
    assert.equal(store.revision(), 0);
    const first = store.rules()[0]!;
    store.writeRule({ ...first, giftId: 'fixture-gift' });
    assert.throws(() => store.writeRule({ ...store.rules()[1]!, giftId: 'fixture-gift' }));
    assert.equal(store.rules()[1]!.giftId, null);
  } finally { store.close(); }
});
