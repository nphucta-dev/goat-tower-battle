import { randomUUID } from 'node:crypto';
import { configImportSchema, giftRuleSchema, normalizedEventSchema, rulePatchSchema, settingsPatchSchema, settingsSchema } from '@goat/shared';
import type { Defaults, GiftRule, NormalizedEvent, Source, PresentationEvent } from '@goat/shared';
import type { GameStore } from '../db/store.ts';
import { applyGift, createRound, transitionRound } from './round.ts';
import { CoreError } from './errors.ts';

export interface EventResult {
  event: NormalizedEvent;
  roundId: string | null;
  status: 'applied' | 'ignored' | 'unmapped' | 'pending' | 'quarantined' | 'duplicate';
  reason: string;
  quantityDelta: number;
  brickDelta: number;
  rule: GiftRule | null;
  receivedAt: string;
}

export class GameEngine {
  readonly store: GameStore;
  readonly sessionId = randomUUID();
  private readonly defaults: Defaults;
  private readonly clock: () => Date;
  private readonly presentationListeners = new Set<(event: PresentationEvent) => void>();

  onPresentation(listener: (event: PresentationEvent) => void) {
    this.presentationListeners.add(listener);
    return () => { this.presentationListeners.delete(listener); };
  }

  constructor(store: GameStore, defaults: Defaults, { clock = () => new Date() } = {}) {
    this.store = store; this.defaults = structuredClone(defaults); this.clock = clock;
  }
  private now() { return this.clock().toISOString(); }
  private mutate<T>(work: () => T): T {
    return this.store.transaction(() => { const value = work(); this.store.bumpRevision(); return value; });
  }
  state() {
    const round = this.store.currentRound();
    const source = round?.source ?? this.store.settings().provider;
    return { sessionId: this.sessionId, revision: this.store.revision(), roundId: round?.id ?? null,
      status: round?.status ?? 'IDLE', round, source, wins: this.store.stats(source).wins };
  }
  stats(source: Source) {
    const stats = this.store.stats(source);
    const coinTotal = source === 'mock' || stats.giftQuantity === 0 || stats.unknownCoinQuantity > 0 ? null : stats.knownCoinTotal;
    const revenueVndPerCoin = this.store.settings().revenueVndPerCoin;
    return { source, ...stats, coinTotal, revenueVndPerCoin, estimatedNetVnd: coinTotal === null ? null : coinTotal * revenueVndPerCoin };
  }
  start() {
    return this.mutate(() => {
      const current = this.store.currentRound();
      if (current?.status === 'RUNNING' || current?.status === 'PAUSED') throw new CoreError(409, 'Round already active.');
      if (current?.autoNextAt) this.store.writeRound({ ...current, autoNextAt: null });
      const settings = this.store.settings();
      const round = createRound(randomUUID(), settings.provider, settings, this.now());
      this.store.writeRound(round); this.store.audit('round.start', { roundId: round.id }, this.now());
      return round;
    });
  }
  command(command: 'pause' | 'resume' | 'stop') {
    return this.mutate(() => {
      const current = this.store.currentRound();
      if (!current) throw new CoreError(409, 'No active round.');
      let next;
      try { next = transitionRound(current, command, this.now()); }
      catch { throw new CoreError(409, `Cannot ${command} a ${current.status} round.`); }
      if (command !== 'resume') this.store.db.prepare('UPDATE pending_streaks SET blocked=1 WHERE round_id=?').run(current.id);
      this.store.writeRound(next); this.store.audit(`round.${command}`, { roundId: next.id }, this.now());
      return next;
    });
  }
  reset(confirm: boolean) {
    if (confirm !== true) throw new CoreError(400, 'Reset requires confirm=true.');
    this.mutate(() => {
      const current = this.store.currentRound();
      if (current) {
        this.store.db.prepare('UPDATE pending_streaks SET blocked=1 WHERE round_id=?').run(current.id);
        this.store.writeRound(current.status === 'RUNNING' || current.status === 'PAUSED'
          ? transitionRound(current, 'stop', this.now()) : { ...current, autoNextAt: null });
      }
      this.store.audit('round.reset', { roundId: current?.id ?? null, confirmed: true }, this.now());
      this.store.clearRound();
    });
    return this.state();
  }
  tick(): boolean {
    const current = this.store.currentRound();
    const settings = this.store.settings();
    if (current?.status !== 'FINISHED' || !current.autoNextAt || !settings.autoNext || current.autoNextAt > this.now()) return false;
    this.mutate(() => {
      this.store.writeRound({ ...current, autoNextAt: null });
      const next = createRound(randomUUID(), settings.provider, settings, this.now());
      this.store.writeRound(next);
      this.store.audit('round.auto-next', { previousRoundId: current.id, roundId: next.id }, this.now());
    });
    return true;
  }
  saveSettings(input: unknown) {
    const patch = settingsPatchSchema.parse(input);
    return this.mutate(() => {
      const before = this.store.settings();
      const next = settingsSchema.parse({ ...before, ...patch, visual: { ...before.visual, ...patch.visual }, audio: { ...before.audio, ...patch.audio } });
      const round = this.store.currentRound();
      if (next.provider !== before.provider && (round?.status === 'RUNNING' || round?.status === 'PAUSED' || round?.autoNextAt != null)) {
        throw new CoreError(409, 'Stop the active round before changing provider mode.');
      }
      this.store.writeSettings(next);
      if (!next.autoNext && round?.autoNextAt) this.store.writeRound({ ...round, autoNextAt: null });
      this.store.audit('settings.update', { before, after: next }, this.now());
      return next;
    });
  }
  private validateRule(rule: GiftRule) {
    if (!this.defaults.rules.some((item) => item.effectKey === rule.effectKey)
      || !this.defaults.rules.some((item) => item.soundKey === rule.soundKey)) throw new CoreError(400, 'Effect/sound key is not available.');
    if (rule.enabled && rule.giftId !== null && this.store.rules().some((item) => item.id !== rule.id && item.enabled && item.giftId === rule.giftId)) {
      throw new CoreError(409, 'Gift ID already mapped to an enabled rule.');
    }
  }
  addRule(input: unknown) {
    const rule = giftRuleSchema.parse(input);
    return this.mutate(() => {
      if (this.store.hasRuleId(rule.id)) throw new CoreError(409, 'Rule ID already exists, including archived rules.');
      this.validateRule(rule); this.store.writeRule(rule); this.store.audit('rule.create', rule, this.now());
      return rule;
    });
  }
  updateRule(id: string, input: unknown) {
    const patch = rulePatchSchema.parse(input);
    return this.mutate(() => {
      const before = this.store.rule(id);
      if (!before) throw new CoreError(404, 'Rule not found.');
      const rule = giftRuleSchema.parse({ ...before, ...patch });
      this.validateRule(rule); this.store.writeRule(rule); this.store.audit('rule.update', { before, after: rule }, this.now());
      return rule;
    });
  }
  deleteRule(id: string) {
    this.mutate(() => {
      const rule = this.store.rule(id);
      if (!rule) throw new CoreError(404, 'Rule not found.');
      this.store.archiveRule(id); this.store.audit('rule.archive', rule, this.now());
    });
  }
  restoreRules(confirm: boolean) {
    if (confirm !== true) throw new CoreError(400, 'Restore requires confirm=true.');
    this.mutate(() => {
      this.store.archiveAllRules();
      for (const rule of this.defaults.rules) this.store.writeRule(rule);
      this.store.audit('rules.restore', { confirmed: true }, this.now());
    });
    return this.store.rules();
  }
  exportConfig() { return { version: 1 as const, settings: this.store.settings(), rules: this.store.rules() }; }
  importConfig(input: unknown) {
    const config = configImportSchema.parse(input);
    if (new Set(config.rules.map((rule) => rule.id)).size !== config.rules.length) throw new CoreError(400, 'Duplicate rule IDs.');
    this.mutate(() => {
      const before = this.store.settings();
      const round = this.store.currentRound();
      if (config.settings.provider !== before.provider && (round?.status === 'RUNNING' || round?.status === 'PAUSED' || round?.autoNextAt != null)) throw new CoreError(409, 'Stop the active round before changing provider mode.');
      this.store.archiveAllRules();
      for (const rule of config.rules) { this.validateRule(rule); this.store.writeRule(rule); }
      this.store.writeSettings(config.settings);
      if (!config.settings.autoNext && round?.autoNextAt) this.store.writeRound({ ...round, autoNextAt: null });
      this.store.audit('config.import', { confirmed: true, ruleCount: config.rules.length }, this.now());
    });
    return this.exportConfig();
  }
  ingest(input: unknown): EventResult {
    const event = normalizedEventSchema.parse(input);
    const result = this.store.transaction<EventResult>(() => {
      const previous = this.store.json('SELECT data FROM event_ledger WHERE source=? AND event_id=?', event.source, event.id) as EventResult | null;
      if (previous) return { ...previous, status: 'duplicate', reason: 'duplicate_id', quantityDelta: 0, brickDelta: 0 };
      const round = this.store.currentRound();
      const rules = this.store.rules();
      const byGift = rules.filter((rule) => event.giftId !== null && rule.giftId === event.giftId);
      const rule = event.source === 'mock' && event.ruleId !== undefined
        ? rules.find((item) => item.id === event.ruleId) : byGift.find((item) => item.enabled) ?? byGift[0];
      const result: EventResult = { event, roundId: round?.id ?? null, status: 'ignored', reason: 'inactive_round',
        quantityDelta: event.quantity, brickDelta: 0, rule: rule ?? null, receivedAt: this.now() };
      let streakRound = round?.id ?? null;
      if (event.streak) {
        const streak = event.streak;
        if (!streak.key) {
          const identity = JSON.stringify([event.giftId, event.ruleId ?? null]);
          const pending = this.store.db.prepare('SELECT * FROM pending_streaks WHERE source=? AND user_id=? AND gift_identity=?')
            .get(event.source, event.userId, identity);
          result.quantityDelta = 0;
          result.status = streak.final ? 'quarantined' : 'pending';
          result.reason = 'missing_stable_streak_key';
          if (!streak.final) {
            const blocked = round?.status !== 'RUNNING' || round.source !== event.source || event.timestamp < round.startedAt;
            this.store.db.prepare(`INSERT INTO pending_streaks VALUES(?,?,?,?,?)
              ON CONFLICT(source,user_id,gift_identity) DO UPDATE SET blocked=MAX(blocked,excluded.blocked)`)
              .run(event.source, event.userId, identity, round?.id ?? null, Number(blocked));
          } else if (streak.finalTrusted) {
            if (!pending || (pending['blocked'] === 0 && pending['round_id'] === round?.id)) {
              result.quantityDelta = streak.cumulative; result.status = 'ignored';
            } else result.reason = 'ambiguous_round_or_pause_boundary';
            this.store.db.prepare('DELETE FROM pending_streaks WHERE source=? AND user_id=? AND gift_identity=?').run(event.source, event.userId, identity);
          }
        } else {
          const existing = this.store.db.prepare('SELECT * FROM streak_state WHERE source=? AND user_id=? AND streak_key=?')
            .get(event.source, event.userId, streak.key);
          const identity = JSON.stringify([event.giftId, event.ruleId ?? null]);
          const consumed = Number(existing?.['cumulative'] ?? 0);
          streakRound = existing ? existing['round_id'] as string | null : round?.id ?? null;
          if (existing && existing['gift_identity'] !== identity) {
            result.quantityDelta = 0; result.status = 'quarantined'; result.reason = 'streak_identity_changed';
          } else if (existing?.['finalized'] === 1 && streak.cumulative > consumed) {
            result.quantityDelta = 0; result.status = 'quarantined'; result.reason = 'streak_already_finalized';
          } else {
            result.quantityDelta = Math.max(0, streak.cumulative - consumed);
            this.store.db.prepare(`INSERT INTO streak_state VALUES(?,?,?,?,?,?,?)
              ON CONFLICT(source,user_id,streak_key) DO UPDATE SET cumulative=excluded.cumulative,finalized=excluded.finalized`)
              .run(event.source, event.userId, streak.key, streakRound, identity, Math.max(consumed, streak.cumulative), Number(Boolean(existing?.['finalized']) || streak.final));
          }
        }
      }
      if (result.quantityDelta > 0 && result.status !== 'quarantined') {
        if (!round || round.status !== 'RUNNING') { result.status = 'ignored'; result.reason = 'inactive_round'; }
        else if (round.source !== event.source) { result.status = 'ignored'; result.reason = 'source_mismatch'; }
        else if (streakRound !== round.id || event.timestamp < round.startedAt) { result.status = 'ignored'; result.reason = 'previous_round_event'; }
        else if (!rule) { result.status = 'unmapped'; result.reason = 'unknown_gift'; }
        else if (!rule.enabled) { result.status = 'ignored'; result.reason = 'disabled_rule'; }
        else {
          const next = applyGift(round, rule, result.quantityDelta, result.receivedAt);
          const target = rule.action === 'build' ? rule.team : rule.team === 'messi' ? 'ronaldo' : 'messi';
          result.brickDelta = next.bricks[target] - round.bricks[target];
          result.status = 'applied'; result.reason = 'applied';
          if (next.winner) {
            this.store.db.prepare('UPDATE pending_streaks SET blocked=1 WHERE round_id=?').run(round.id);
            const settings = this.store.settings();
            next.autoNextAt = settings.autoNext ? new Date(Date.parse(result.receivedAt) + settings.celebrationMs).toISOString() : null;
            const stats = this.store.stats(event.source); stats.wins[next.winner]++;
            this.store.writeStats(event.source, stats);
          }
          this.store.writeRound(next);
        }
      } else if (result.quantityDelta === 0 && result.status === 'ignored') result.reason = 'no_new_quantity';

      if (result.quantityDelta > 0 && result.status !== 'quarantined' && result.status !== 'pending') {
        const stats = this.store.stats(event.source);
        stats.giftQuantity += result.quantityDelta;
        if (result.status === 'applied') stats.appliedQuantity += result.quantityDelta;
        if (event.source === 'tikfinity' && event.coinValue !== undefined) stats.knownCoinTotal += event.coinValue * result.quantityDelta;
        else stats.unknownCoinQuantity += result.quantityDelta;
        this.store.writeStats(event.source, stats);
      }
      this.store.db.prepare('INSERT INTO event_ledger(source,event_id,round_id,status,data) VALUES(?,?,?,?,?)')
        .run(event.source, event.id, result.roundId, result.status, JSON.stringify(result));
      this.store.bumpRevision();
      return result;
    });
    // COMMIT has returned. Rollback, duplicate, ignored and zero-impact gifts cannot emit effects.
    if (result.status === 'applied' && result.brickDelta !== 0 && result.rule && result.roundId) {
      const rule = result.rule;
      const targetTeam = rule.action === 'build' ? rule.team : rule.team === 'messi' ? 'ronaldo' : 'messi';
      const round = this.store.currentRound()!;
      const presentation: PresentationEvent = { type: 'game.presentation', sessionId: this.sessionId,
        revision: this.store.revision(), roundId: result.roundId, eventId: event.id, timestamp: result.receivedAt,
        source: event.source, actorTeam: rule.team, targetTeam, ruleId: rule.id, action: rule.action,
        effectKey: rule.effectKey, soundKey: rule.soundKey, quantityDelta: result.quantityDelta,
        brickDelta: result.brickDelta, beforeBricks: round.bricks[targetTeam] - result.brickDelta,
        afterBricks: round.bricks[targetTeam], winner: round.winner };
      for (const listener of this.presentationListeners) {
        try { listener(presentation); } catch { console.error('Presentation observer failed after commit.'); }
      }
    }
    return result;
  }
}
