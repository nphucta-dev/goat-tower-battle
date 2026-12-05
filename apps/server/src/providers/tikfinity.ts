import { randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';
import { providerConnectSchema } from '@goat/shared';
import type { GameEngine } from '../core/engine.ts';
import { CoreError } from '../core/errors.ts';
import { normalizeTikfinity } from './tikfinity-normalize.ts';

export class TikfinityProvider {
  private socket: WebSocket | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private wanted = false;
  private attempt = 0;
  private rateAt = 0;
  private rateCount = 0;
  private options = providerConnectSchema.parse({ profile: 'legacy-flat-v1' });
  private readonly sessionId = randomUUID();
  private readonly engine: GameEngine;
  private readonly url: string;
  readonly fixtures: boolean;
  private auditAt = new Map<string, number>();
  private status = { socket: 'disconnected', live: 'unverified', received: 0, gifts: 0, errors: 0, duplicates: 0,
    unmapped: 0, unsupported: 0, lastEventAt: null as string | null, lastReceivedAt: null as string | null,
    lastError: '', reconnects: 0, retryMs: 0 };

  constructor(engine: GameEngine, { url = 'ws://127.0.0.1:21213/', fixtures = false } = {}) {
    if (fixtures && engine.store.path !== ':memory:') throw new Error('Fixtures require isolated in-memory database');
    const target = new URL(url);
    if (target.protocol !== 'ws:' || target.hostname !== '127.0.0.1' || target.pathname !== '/' || target.username || target.password || target.search || target.hash) throw new Error('Local TikFinity endpoint required');
    this.engine = engine; this.url = url; this.fixtures = fixtures;
  }
  state() { return { ...this.status, source: this.engine.store.settings().provider, sessionId: this.sessionId,
    fixtureMode: this.fixtures, profile: this.options.profile, operatorVersion: this.options.operatorVersion,
    trustCoins: this.options.trustCoins, installedVersionVerified: false, endpoint: this.url }; }
  connect(input: unknown) {
    const options = providerConnectSchema.parse(input);
    if (this.engine.store.settings().provider !== 'tikfinity') throw new CoreError(409, 'Select TIKFINITY mode first.');
    this.disconnect(); this.options = options; this.wanted = true; this.attempt = 0; this.open();
    return this.state();
  }
  syncMode() { if (this.engine.store.settings().provider !== 'tikfinity' && this.wanted) this.disconnect(); }
  disconnect() {
    if (this.wanted && this.status.received > 0) this.fail('operator_disconnected_gap');
    this.wanted = false; clearTimeout(this.timer); clearInterval(this.heartbeat);
    const old = this.socket; this.socket = null; old?.terminate();
    this.status.socket = 'disconnected'; this.status.retryMs = 0; this.status.live = 'unverified';
    return this.state();
  }
  private fail(reason: string) {
    this.status.errors++; this.status.lastError = reason;
    const now = Date.now();
    if (now - (this.auditAt.get(reason) ?? 0) > 1000) {
      this.auditAt.set(reason, now);
      try { this.engine.store.audit('provider.rejected', { reason, providerSessionId: this.sessionId }, new Date(now).toISOString()); } catch { /* No raw payload or secrets in logs. */ }
    }
  }
  private open() {
    if (!this.wanted || this.engine.store.settings().provider !== 'tikfinity') { this.disconnect(); return; }
    this.status.socket = 'connecting';
    const ws = new WebSocket(this.url, { maxPayload: 64 * 1024, perMessageDeflate: false, handshakeTimeout: 3000, followRedirects: false });
    let openedAt = 0;
    this.socket = ws;
    ws.on('open', () => {
      if (ws !== this.socket || !this.wanted) { ws.terminate(); return; }
      this.status.socket = 'connected'; this.status.retryMs = 0; this.status.lastError = ''; openedAt = Date.now();
      let alive = true;
      clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => { if (!alive) { ws.terminate(); return; } alive = false; ws.ping(); }, 20000);
      this.heartbeat.unref(); ws.on('pong', () => { alive = true; });
    });
    ws.on('message', (raw, binary) => {
      if (this.socket !== ws || ws.readyState !== WebSocket.OPEN || this.engine.store.settings().provider !== 'tikfinity') return;
      this.status.received++; this.status.lastReceivedAt = new Date().toISOString();
      if (Date.now() - this.rateAt >= 1000) { this.rateAt = Date.now(); this.rateCount = 0; }
      if (++this.rateCount > 100) { this.fail('rate_limit'); ws.terminate(); return; }
      if (binary) { this.fail('binary_payload'); return; }
      try {
        const outcome = normalizeTikfinity(JSON.parse(raw.toString()), { fixtures: this.fixtures, trustCoins: this.options.trustCoins });
        if (outcome.kind === 'unsupported') { this.status.unsupported++; return; }
        if (outcome.kind === 'rejected') { this.fail(outcome.reason); return; }
        this.status.gifts++; this.status.lastEventAt = outcome.event.timestamp;
        const result = this.engine.ingest({ ...outcome.event, providerSessionId: this.sessionId });
        if (result.status === 'duplicate') {
          this.status.duplicates++;
          if (result.event.streak?.cumulative !== outcome.event.streak?.cumulative || result.event.quantity !== outcome.event.quantity) this.fail('reused_message_id_changed_quantity');
        }
        if (result.status !== 'duplicate' && result.quantityDelta > 0 && result.rule === null) this.status.unmapped++;
      } catch { this.fail('invalid_json_or_core_transaction'); }
    });
    ws.on('error', () => { if (this.socket === ws) this.fail('socket_error'); });
    ws.on('close', () => {
      if (this.socket !== ws) return;
      this.socket = null; clearInterval(this.heartbeat); this.status.live = 'unverified';
      if (!this.wanted || this.engine.store.settings().provider !== 'tikfinity') { this.status.socket = 'disconnected'; return; }
      this.status.socket = 'reconnecting'; this.status.reconnects++;
      this.fail('socket_closed_gap');
      if (openedAt && Date.now() - openedAt >= 10000) this.attempt = 0;
      this.status.retryMs = Math.min(30000, 250 * 2 ** Math.min(this.attempt++, 7));
      this.timer = setTimeout(() => this.open(), this.status.retryMs); this.timer.unref();
    });
  }

  unmapped(limit = 50, offset = 0) {
    return this.engine.store.db.prepare(`SELECT g.gift_id AS giftId, g.gift_name AS giftName,
      g.quantity, g.last_received_at AS lastReceivedAt FROM provider_gift_totals g
      WHERE NOT EXISTS (SELECT 1 FROM gift_rules r WHERE r.archived=0 AND r.gift_id=g.gift_id)
      ORDER BY g.last_received_at DESC LIMIT ? OFFSET ?`).all(limit, offset);
  }
  incomeComplete(sessionOnly = false) {
    if (this.fixtures || this.status.errors > 0 || this.status.reconnects > 0) return false;
    return !this.engine.store.db.prepare(`SELECT 1 FROM audit_log WHERE action='provider.rejected'
      ${sessionOnly ? "AND json_extract(data,'$.providerSessionId')=?" : ''} LIMIT 1`).get(...(sessionOnly ? [this.sessionId] : []));
  }
  stats() {
    const rows = this.engine.store.db.prepare(`SELECT NULLIF(team,'') AS team, gifts, missing, coins
      FROM provider_session_totals WHERE session_id=?`).all(this.sessionId);
    // Coverage and exchange rate can change without a gameplay revision; read live.
    const coverageComplete = this.incomeComplete(true);
    const revenueVndPerCoin = this.engine.store.settings().revenueVndPerCoin;
    const summarize = (selected: typeof rows) => {
      const gifts = selected.reduce((a, r) => a + Number(r['gifts']), 0);
      const missing = selected.reduce((a, r) => a + Number(r['missing']), 0);
      const coins = !coverageComplete || !gifts || missing ? null : selected.reduce((a, r) => a + Number(r['coins']), 0);
      return { gifts, missingCoinQuantity: missing, coinTotal: coins,
        estimatedNetVnd: coins === null ? null : coins * revenueVndPerCoin };
    };
    return { scope: 'local-provider-session-not-verified-live-room', fixtureMode: this.fixtures, coverageComplete,
      total: summarize(rows), messi: summarize(rows.filter((r) => r['team'] === 'messi')),
      ronaldo: summarize(rows.filter((r) => r['team'] === 'ronaldo')), unattributed: summarize(rows.filter((r) => r['team'] == null)) };
  }
}
