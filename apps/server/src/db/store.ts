import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { giftRuleSchema, roundSchema, settingsSchema } from '@goat/shared';
import type { Defaults, GiftRule, Page, Round, Settings, Source } from '@goat/shared';
import { migrations } from './migrations.ts';

export interface SourceStats {
  giftQuantity: number;
  appliedQuantity: number;
  knownCoinTotal: number;
  unknownCoinQuantity: number;
  wins: { messi: number; ronaldo: number };
}

export class GameStore {
  readonly db: DatabaseSync;
  readonly path: string;

  constructor(path: string, defaults: Defaults) {
    this.path = path;
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path, { timeout: 1000, enableForeignKeyConstraints: true, enableDoubleQuotedStringLiterals: false });
    try {
      this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
      const version = Number(this.db.prepare('PRAGMA user_version').get()?.['user_version']);
      if (version > migrations.length) throw new Error('Database schema is newer than this server.');
      this.transaction(() => {
        for (const migration of migrations) {
          if (migration.version <= version) continue;
          this.db.exec(migration.sql);
          if (migration.version === 2) this.upgradeVisualSettings();
          this.db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(migration.version, new Date().toISOString());
          this.db.exec(`PRAGMA user_version=${migration.version}`);
        }
        if (!this.db.prepare('SELECT id FROM settings WHERE id=1').get()) {
          const { rules, ...settings } = defaults;
          this.db.prepare('INSERT INTO settings VALUES (1,?)').run(JSON.stringify(settingsSchema.parse(settings)));
          this.db.prepare('INSERT INTO core_meta(id,revision) VALUES(1,0)').run();
          for (const rule of rules) this.writeRule(rule);
          for (const source of ['mock', 'tikfinity'] as const) {
            this.writeStats(source, { giftQuantity: 0, appliedQuantity: 0, knownCoinTotal: 0, unknownCoinQuantity: 0, wins: { messi: 0, ronaldo: 0 } });
          }
        }
      });
      this.settings();
      this.rules();
      this.currentRound();
    } catch (error) { this.db.close(); throw error; }
  }

  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = work();
      this.db.exec('COMMIT');
      return value;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }

  private upgradeVisualSettings() {
    const before = this.json('SELECT data FROM settings WHERE id=1') as Record<string, unknown> | null;
    if (!before) return;
    const visual = { ...(before['visual'] as Record<string, unknown>) };
    // Frozen v2 migration policy; new writes still use the strict shared schema.
    const bounds: Record<string, [number, number]> = { brickStepPx: [20, 80], cameraMs: [0, 2000], singleDropMs: [0, 2000],
      comboStepMs: [20, 500], maxBatchMs: [100, 2000], maxVisibleBricksPerTeam: [1, 20], maxParticles: [0, 120] };
    for (const [key, [min, max]] of Object.entries(bounds)) {
      const value = visual[key];
      if (typeof value === 'number' && Number.isFinite(value)) visual[key] = Math.max(min, Math.min(max, value));
    }
    const after = settingsSchema.parse({ ...before, visual });
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      this.writeSettings(after); this.bumpRevision();
      this.audit('settings.safety-upgrade', { before, after }, new Date().toISOString());
    }
  }

  json(sql: string, ...params: SQLInputValue[]): unknown {
    const row = this.db.prepare(sql).get(...params);
    return typeof row?.['data'] === 'string' ? JSON.parse(row['data']) as unknown : null;
  }

  settings(): Settings { return settingsSchema.parse(this.json('SELECT data FROM settings WHERE id=1')); }
  writeSettings(settings: Settings) { this.db.prepare('UPDATE settings SET data=? WHERE id=1').run(JSON.stringify(settingsSchema.parse(settings))); }
  revision() { return Number(this.db.prepare('SELECT revision FROM core_meta WHERE id=1').get()?.['revision']); }
  bumpRevision() { this.db.prepare('UPDATE core_meta SET revision=revision+1 WHERE id=1').run(); }

  rules(): GiftRule[] {
    return this.db.prepare('SELECT data FROM gift_rules WHERE archived=0 ORDER BY json_extract(data,\'$.order\'),id').all()
      .map((row) => giftRuleSchema.parse(JSON.parse(String(row['data'])) as unknown));
  }
  rule(id: string) { return this.rules().find((rule) => rule.id === id); }
  hasRuleId(id: string) { return Boolean(this.db.prepare('SELECT id FROM gift_rules WHERE id=?').get(id)); }
  writeRule(rule: GiftRule) {
    const valid = giftRuleSchema.parse(rule);
    this.db.prepare('INSERT INTO gift_rules(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,archived=0')
      .run(valid.id, JSON.stringify(valid));
  }
  archiveRule(id: string) { this.db.prepare('UPDATE gift_rules SET archived=1 WHERE id=?').run(id); }
  archiveAllRules() { this.db.prepare('UPDATE gift_rules SET archived=1').run(); }

  currentRound(): Round | null {
    const value = this.json('SELECT data FROM rounds WHERE id=(SELECT current_round_id FROM core_meta WHERE id=1)');
    return value === null ? null : roundSchema.parse(value);
  }
  writeRound(round: Round) {
    this.db.prepare('INSERT INTO rounds(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(round.id, JSON.stringify(roundSchema.parse(round)));
    this.db.prepare('UPDATE core_meta SET current_round_id=? WHERE id=1').run(round.id);
  }
  clearRound() { this.db.prepare('UPDATE core_meta SET current_round_id=NULL WHERE id=1').run(); }
  stats(source: Source): SourceStats { return this.json('SELECT data FROM session_stats WHERE source=?', source) as SourceStats; }
  writeStats(source: Source, stats: SourceStats) {
    for (const value of [stats.giftQuantity, stats.appliedQuantity, stats.knownCoinTotal, stats.unknownCoinQuantity, ...Object.values(stats.wins)]) {
      if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Statistics overflow.');
    }
    this.db.prepare('INSERT INTO session_stats VALUES(?,?) ON CONFLICT(source) DO UPDATE SET data=excluded.data').run(source, JSON.stringify(stats));
  }
  audit(action: string, data: unknown, now: string) { this.db.prepare('INSERT INTO audit_log(timestamp,action,data) VALUES(?,?,?)').run(now, action, JSON.stringify(data)); }
  history(table: 'event_ledger' | 'rounds' | 'audit_log', page: Page) {
    const filter = page.source && table !== 'audit_log' ? ' WHERE source=?' : '';
    const values = filter ? [page.source!] : [];
    const order = table === 'rounds' ? 'rowid' : 'sequence';
    return this.db.prepare(`SELECT ${table === 'audit_log' ? 'sequence,timestamp,action,data' : 'data'} FROM ${table}${filter} ORDER BY ${order} DESC LIMIT ? OFFSET ?`).all(...values, page.limit, page.offset)
      .map((row) => table === 'audit_log' ? { ...row, data: JSON.parse(String(row['data'])) as unknown } : JSON.parse(String(row['data'])) as unknown);
  }
  async backup() { if (this.path !== ':memory:') await backup(this.db, `${this.path}.backup.sqlite`); }
  close() { this.db.close(); }
}
