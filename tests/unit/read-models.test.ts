import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep, basename } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { defaultsSchema } from '@goat/shared';
import type { NormalizedEvent } from '@goat/shared';
import { GameStore } from '../../apps/server/src/db/store.ts';
import { GameEngine } from '../../apps/server/src/core/engine.ts';
import { TikfinityProvider } from '../../apps/server/src/providers/tikfinity.ts';
import { migrations } from '../../apps/server/src/db/migrations.ts';
import { legacyCatalog, legacyProviderRows } from '../fixtures/provider-oracle.ts';

const defaults = defaultsSchema.parse(JSON.parse(readFileSync(new URL('../../config/defaults.json', import.meta.url), 'utf8')));
function fixture(path = ':memory:') {
  const store = new GameStore(path, defaults); const engine = new GameEngine(store, defaults); const provider = new TikfinityProvider(engine);
  const sessionId = provider.state().sessionId; let id = 0;
  const event = (patch: Partial<NormalizedEvent> = {}): NormalizedEvent => ({ source: 'tikfinity', id: `read-model-${++id}`,
    timestamp: new Date().toISOString(), userId: 'synthetic-read-model', giftId: 'synthetic-gift', quantity: 1,
    coinValue: 2, providerSessionId: sessionId, ...patch });
  return { store, engine, provider, sessionId, event };
}
function check(f: ReturnType<typeof fixture>, coverage = true) {
  const rows = legacyProviderRows(f.store, f.sessionId); const actual = f.provider.stats();
  assert.equal(actual.coverageComplete, coverage);
  for (const name of ['total', 'messi', 'ronaldo', 'unattributed'] as const) {
    const selected = rows.filter((r) => name === 'total' || (name === 'unattributed' ? r['team'] == null : r['team'] === name));
    const gifts = selected.reduce((n, r) => n + Number(r['gifts']), 0);
    const missing = selected.reduce((n, r) => n + Number(r['missing']), 0);
    const coins = coverage && gifts && !missing ? selected.reduce((n, r) => n + Number(r['coins']), 0) : null;
    assert.deepEqual(actual[name], { gifts, missingCoinQuantity: missing, coinTotal: coins,
      estimatedNetVnd: coins === null ? null : coins * f.store.settings().revenueVndPerCoin });
  }
  const sort = (rows: ReturnType<typeof legacyCatalog>) => rows.toSorted((a, b) => String(a['giftId']).localeCompare(String(b['giftId'])));
  assert.deepEqual(sort(f.provider.unmapped()), sort(legacyCatalog(f.store)));
}

test('provider read models match legacy SQL across cumulative gifts, disabled/remapped rules, missing coins and coverage', () => {
  const f = fixture(); const { store, engine, provider, event } = f;
  try {
    engine.saveSettings({ provider: 'tikfinity', targetBricks: 1000000, autoNext: false });
    engine.updateRule('messi_1', { giftId: 'synthetic-gift' }); engine.updateRule('ronaldo_1', { giftId: 'synthetic-right' });
    engine.start(); check(f);
    for (const [index, quantity] of [1, 2, 5, 5, 3, 8].entries()) {
      engine.ingest(event({ quantity, streak: { key: 'combo', cumulative: quantity, final: index === 3, finalTrusted: false } })); check(f);
    }
    const single = event({ giftId: 'synthetic-right' }); engine.ingest(single); engine.ingest(single);
    engine.ingest(event({ providerSessionId: 'other-session', quantity: 19 }));
    engine.ingest(event({ giftId: 'unmapped', giftName: 'Z name', coinValue: undefined }));
    engine.ingest(event({ giftId: 'unmapped', giftName: 'A name' }));
    engine.ingest(event({ giftId: 'pending', streak: { cumulative: 4, final: false, finalTrusted: false } }));
    engine.ingest(event({ giftId: 'quarantine', streak: { cumulative: 4, final: true, finalTrusted: false } })); check(f);
    engine.updateRule('messi_1', { enabled: false }); engine.ingest(event()); check(f);
    engine.updateRule('messi_1', { giftId: 'unmapped', enabled: true, team: 'ronaldo' }); check(f);
    engine.ingest(event({ giftId: 'unmapped' })); check(f);
    engine.deleteRule('messi_1'); check(f);
    engine.restoreRules(true); check(f);
    const config = engine.exportConfig(); config.rules[0]!.giftId = 'unmapped';
    engine.importConfig({ ...config, confirm: true }); check(f);
    engine.saveSettings({ revenueVndPerCoin: 130 }); check(f);
    // A provider fault changes coverage without a gameplay revision.
    const revision = store.revision(); store.audit('provider.rejected', { providerSessionId: f.sessionId }, new Date().toISOString());
    assert.equal(store.revision(), revision); check(f, false);
    const sql: string[] = []; const prepare = store.db.prepare;
    store.db.prepare = function (text) { sql.push(text); return prepare.call(this, text); };
    try { provider.stats(); provider.unmapped(); } finally { store.db.prepare = prepare; }
    assert.ok(!sql.some((text) => /FROM event_ledger/i.test(text)), 'P1 reads must use the committed bounded read model, not scan ledger');
  } finally { store.close(); }
});

test('read model updates roll back with ledger, score, streak, stats and revision on pre-COMMIT faults', () => {
  const f = fixture(); const { store, engine, event } = f;
  try {
    engine.saveSettings({ provider: 'tikfinity', autoNext: false }); engine.updateRule('messi_1', { giftId: 'synthetic-gift' }); engine.start();
    engine.ingest(event()); const before = engine.state(); const stats = store.stats('tikfinity');
    const rows = legacyProviderRows(store, f.sessionId); const catalog = f.provider.unmapped();
    assert.throws(() => store.transaction(() => {
      store.db.prepare(`INSERT INTO event_ledger(source,event_id,status,data) VALUES('tikfinity','rollback','ignored',?)`)
        .run(JSON.stringify({ event: event({ giftId: 'rollback-gift' }), quantityDelta: 10, rule: null, receivedAt: new Date().toISOString() }));
      throw new Error('before COMMIT');
    }), /before COMMIT/);
    assert.deepEqual(legacyProviderRows(store, f.sessionId), rows); assert.deepEqual(f.provider.unmapped(), catalog); check(f);
    store.db.exec("CREATE TRIGGER abort_revision BEFORE UPDATE ON core_meta BEGIN SELECT RAISE(ABORT,'injected commit boundary'); END;");
    assert.throws(() => engine.ingest(event({ streak: { key: 'failed', cumulative: 5, final: true, finalTrusted: false } })), /injected commit boundary/);
    assert.deepEqual(engine.state(), before); assert.deepEqual(store.stats('tikfinity'), stats); check(f);
    assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM streak_state').get()?.['n'], 0);
  } finally { store.close(); }
});

function legacy(path: string) {
  const db = new DatabaseSync(path); db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  for (const migration of migrations.filter((m) => m.version <= 2)) { db.exec(migration.sql); db.prepare('INSERT INTO schema_migrations VALUES(?,?)').run(migration.version, 'synthetic-old-db'); }
  db.exec('PRAGMA user_version=2;'); const { rules, ...settings } = defaults;
  db.prepare('INSERT INTO settings VALUES(1,?)').run(JSON.stringify(settings)); db.exec('INSERT INTO core_meta(id,revision) VALUES(1,23);');
  for (const rule of rules) db.prepare('INSERT INTO gift_rules(id,data) VALUES(?,?)').run(rule.id, JSON.stringify(rule));
  for (const source of ['mock', 'tikfinity']) db.prepare('INSERT INTO session_stats VALUES(?,?)').run(source, JSON.stringify({ giftQuantity: 0, appliedQuantity: 0, knownCoinTotal: 0, unknownCoinQuantity: 0, wins: { messi: 0, ronaldo: 0 } }));
  return db;
}
test('COMMIT fault rolls back victory and projections; retry commits exactly one win and presentation', () => {
  const f = fixture(); const { store, engine, event } = f;
  try {
    engine.saveSettings({ provider: 'tikfinity', targetBricks: 2, initialBricks: 0, autoNext: false });
    engine.updateRule('messi_1', { giftId: 'synthetic-gift' }); engine.start();
    const before = engine.state(); const beforeStats = store.stats('tikfinity'); const effects: unknown[] = [];
    engine.onPresentation((effect) => effects.push(effect));
    const gift = event({ quantity: 2 }); const exec = store.db.exec;
    store.db.exec = function (sql) { if (sql === 'COMMIT') throw new Error('injected COMMIT failure'); return exec.call(this, sql); };
    try { assert.throws(() => engine.ingest(gift), /injected COMMIT failure/); }
    finally { store.db.exec = exec; }
    assert.deepEqual(engine.state(), before); assert.deepEqual(store.stats('tikfinity'), beforeStats);
    assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM event_ledger').get()?.['n'], 0);
    assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM provider_session_totals').get()?.['n'], 0);
    assert.equal(effects.length, 0); check(f);
    engine.ingest(gift); engine.ingest(gift); check(f);
    assert.equal(engine.state().wins.messi, 1); assert.equal(effects.length, 1);
  } finally { store.close(); }
});
test('v3 migration backfills old ledger atomically, preserves history and survives restart/online WAL backup', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'goat-read-model-')); const path = join(dir, 'legacy.sqlite');
  try {
    const old = legacy(path); const record = JSON.stringify({ event: { giftId: 'old-gift', giftName: 'Legacy', providerSessionId: 'old-session', coinValue: 3 }, quantityDelta: 5, rule: { enabled: true, team: 'messi' }, receivedAt: '2026-12-01' });
    old.prepare("INSERT INTO event_ledger(source,event_id,status,data) VALUES('tikfinity','old-id','ignored',?)").run(record); old.close();
    const f = fixture(path); try { assert.equal(f.store.db.prepare('PRAGMA user_version').get()?.['user_version'], 3);
    assert.equal(f.store.revision(), 23); assert.equal(f.store.rules().length, 10);
    assert.equal(f.store.db.prepare('SELECT data FROM event_ledger').get()?.['data'], record);
    assert.deepEqual(f.provider.unmapped(), legacyCatalog(f.store));
    assert.equal(f.store.db.prepare('SELECT gifts FROM provider_session_totals WHERE session_id=?').get('old-session')?.['gifts'], 5);
    await f.store.backup(); } finally { f.store.close(); }
    for (const file of [path, `${path}.backup.sqlite`]) {
      const again = new GameStore(file, defaults);
      try { assert.equal(again.revision(), 23); assert.equal(again.db.prepare('SELECT quantity FROM provider_gift_totals').get()?.['quantity'], 5); assert.equal(again.db.prepare('PRAGMA integrity_check').get()?.['integrity_check'], 'ok'); }
      finally { again.close(); }
    }
  } finally { assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep) && basename(dir).startsWith('goat-read-model-')); rmSync(dir, { recursive: true, force: true }); }
});

test('failed v3 migration rolls back DDL/backfill and keeps old schema version and ledger', () => {
  const dir = mkdtempSync(join(tmpdir(), 'goat-migration-fault-')); const path = join(dir, 'old.sqlite');
  try {
    const old = legacy(path); old.exec('CREATE TABLE provider_gift_totals(injected INTEGER);'); old.close();
    assert.throws(() => { const unexpected = new GameStore(path, defaults); unexpected.close(); }, /already exists/);
    const db = new DatabaseSync(path);
    try { assert.equal(db.prepare('PRAGMA user_version').get()?.['user_version'], 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM gift_rules').get()?.['n'], 10); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='provider_session_totals'").get()?.['n'], 0); }
    finally { db.close(); }
    const latePath = join(dir, 'late-fault.sqlite'); const lateOld = legacy(latePath);
    const receipt = JSON.stringify({ event: { giftId: 'late-gift', providerSessionId: 'late-session', coinValue: 1 }, quantityDelta: 2, rule: null, receivedAt: '2026-12-01' });
    lateOld.prepare("INSERT INTO event_ledger(source,event_id,status,data) VALUES('tikfinity','late-id','ignored',?)").run(receipt); lateOld.close();
    const migration = migrations.find((item) => item.version === 3)!; const frozenSql = migration.sql;
    try {
      migration.sql += '\nSELECT * FROM qa_injected_migration_failure;';
      assert.throws(() => new GameStore(latePath, defaults), /qa_injected_migration_failure/);
    } finally { migration.sql = frozenSql; }
    const lateDb = new DatabaseSync(latePath);
    try {
      assert.equal(lateDb.prepare('PRAGMA user_version').get()?.['user_version'], 2);
      assert.equal(lateDb.prepare('SELECT data FROM event_ledger').get()?.['data'], receipt);
      assert.equal(lateDb.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('provider_session_totals','provider_gift_totals','events_source_sequence','provider_receipt_totals')").get()?.['n'], 0);
    } finally { lateDb.close(); }
  } finally { assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep) && basename(dir).startsWith('goat-migration-fault-')); rmSync(dir, { recursive: true, force: true }); }
});
