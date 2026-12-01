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
    return this.engine.store.db.prepare(`SELECT json_extract(e.data,'$.event.giftId') AS giftId,
      MAX(json_extract(e.data,'$.event.giftName')) AS giftName, SUM(json_extract(e.data,'$.quantityDelta')) AS quantity,
      MAX(json_extract(e.data,'$.receivedAt')) AS lastReceivedAt FROM event_ledger e
      WHERE e.source='tikfinity' AND e.status NOT IN ('pending','quarantined')
      AND json_type(e.data,'$.event.giftId')='text'
      AND NOT EXISTS (SELECT 1 FROM gift_rules r WHERE r.archived=0
        AND json_extract(r.data,'$.giftId')=json_extract(e.data,'$.event.giftId'))
      GROUP BY json_extract(e.data,'$.event.giftId') ORDER BY lastReceivedAt DESC LIMIT ? OFFSET ?`).all(limit, offset);
  }
  incomeComplete(sessionOnly = false) {
    if (this.fixtures || this.status.errors > 0 || this.status.reconnects > 0) return false;
    return !this.engine.store.db.prepare(`SELECT 1 FROM audit_log WHERE action='provider.rejected'
      ${sessionOnly ? "AND json_extract(data,'$.providerSessionId')=?" : ''} LIMIT 1`).get(...(sessionOnly ? [this.sessionId] : []));
  }
  stats() {
    const rows = this.engine.store.db.prepare(`SELECT CASE WHEN json_extract(data,'$.rule.enabled')=1 THEN json_extract(data,'$.rule.team') ELSE NULL END AS team,
      SUM(json_extract(data,'$.quantityDelta')) AS gifts,
      SUM(CASE WHEN json_type(data,'$.event.coinValue') IS NULL THEN json_extract(data,'$.quantityDelta') ELSE 0 END) AS missing,
      SUM(COALESCE(json_extract(data,'$.event.coinValue'),0)*json_extract(data,'$.quantityDelta')) AS coins
      FROM event_ledger WHERE source='tikfinity' AND status NOT IN ('pending','quarantined')
      AND json_extract(data,'$.event.providerSessionId')=? GROUP BY team`).all(this.sessionId);
    const summarize = (selected: typeof rows) => {
      const gifts = selected.reduce((a, r) => a + Number(r['gifts']), 0);
      const missing = selected.reduce((a, r) => a + Number(r['missing']), 0);
      const coins = !this.incomeComplete(true) || !gifts || missing ? null : selected.reduce((a, r) => a + Number(r['coins']), 0);
      return { gifts, missingCoinQuantity: missing, coinTotal: coins,
        estimatedNetVnd: coins === null ? null : coins * this.engine.store.settings().revenueVndPerCoin };
    };
    return { scope: 'local-provider-session-not-verified-live-room', fixtureMode: this.fixtures, coverageComplete: this.incomeComplete(true),
      total: summarize(rows), messi: summarize(rows.filter((r) => r['team'] === 'messi')),
      ronaldo: summarize(rows.filter((r) => r['team'] === 'ronaldo')), unattributed: summarize(rows.filter((r) => r['team'] == null)) };
  }
}
