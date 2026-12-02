import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { configImportSchema, giftRuleSchema, roundSchema, settingsSchema } from '@goat/shared';
import type { GiftRule, Round, Settings, Source } from '@goat/shared';
import { useLiveState } from '../live.ts';
import './admin.css';
import { AudioPanel } from './AudioPanel';
import { ProviderPanel } from './ProviderPanel';

const effectKeys = ['build_single', 'build_combo', 'break_small', 'break_large', 'build_super'];
const statusLabels = { IDLE: 'Chờ bắt đầu', RUNNING: 'Đang thi đấu', PAUSED: 'Tạm dừng', FINISHED: 'Đã có người thắng', STOPPED: 'Đã dừng' };
const eventLabels: Record<string, string> = { applied: 'Đã áp dụng', ignored: 'Bỏ qua', unmapped: 'Chưa mapping', pending: 'Chờ xác minh', quarantined: 'Cách ly', duplicate: 'Trùng lặp' };
const number = (value: number) => value.toLocaleString('vi-VN');
const date = (value: string) => new Date(value).toLocaleString('vi-VN', { hour12: false });
interface LedgerRow { event: { id: string; source: Source; giftName?: string; username?: string; timestamp?: string }; rule: GiftRule | null; status: string; reason: string; quantityDelta: number; brickDelta: number; receivedAt: string }
interface Stats { giftQuantity: number; appliedQuantity: number; coinTotal: number | null; estimatedNetVnd: number | null; wins: { messi: number; ronaldo: number } }
type StatsBySource = Record<Source, Stats>;

async function request(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`/api${path}`, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), ...(signal ? { signal } : {}) });
  if (response.status === 204) return null;
  const data: unknown = await response.json();
  if (!response.ok) {
    const detail = typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string' ? data.error : 'Server không hoàn tất yêu cầu.';
    throw new Error(`${detail} (HTTP ${response.status})`);
  }
  return data;
}
function NumericField({ name, label, value, min = 0, max = 1_000_000, step = 1 }: { name: string; label: string; value: number; min?: number; max?: number; step?: number }) {
  return <label>{label}<input type="number" name={name} defaultValue={value} min={min} max={max} step={step} required /></label>;
}

export function AdminPage() {
  const { snapshot, connection } = useLiveState();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [settingsKey, setSettingsKey] = useState(0);
  const [rules, setRules] = useState<GiftRule[]>([]);
  const [stats, setStats] = useState<StatsBySource | null>(null);
  const [events, setEvents] = useState<LedgerRow[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [offset, setOffset] = useState(0);
  const [historySource, setHistorySource] = useState<Source>('mock');
  const [editor, setEditor] = useState<GiftRule | null>(null);
  const [isNewRule, setIsNewRule] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [mockRule, setMockRule] = useState('');
  const [secondRule, setSecondRule] = useState('');
  const [importText, setImportText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [providerBusy, setProviderBusy] = useState(false);
  const [configuredSource, setConfiguredSource] = useState<Source | null>(null);
  const [readError, setReadError] = useState('');
  const configuredRef = useRef<Source | null>(null);
  const sourceChanged = useCallback((source: Source) => {
    configuredRef.current = source; setConfiguredSource(source);
    setSettings((current) => current ? { ...current, provider: source } : current);
  }, []);
  const dirty = useRef(true);
  const inFlight = useRef(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const state = snapshot?.state;
  const round = state?.round;
  const online = connection === 'connected' && snapshot !== null;
  const editorOpen = editor !== null;

  const refresh = useCallback(async (signal: AbortSignal) => {
    if (inFlight.current) { dirty.current = true; return; }
    inFlight.current = true; dirty.current = false;
    try {
      const reads: [string, (data: unknown) => void][] = [
        ['/settings', (data) => { const next = settingsSchema.parse(data); setSettings({ ...next, provider: configuredRef.current ?? next.provider }); }],
        ['/rules', (data) => setRules(giftRuleSchema.array().parse(data))],
        ['/stats', (data) => setStats(data as StatsBySource)],
        [`/events?limit=20&offset=${offset}&source=${historySource}`, (data) => setEvents(data as LedgerRow[])],
        [`/rounds?limit=10&source=${historySource}`, (data) => setRounds(roundSchema.array().parse(data))],
      ];
      const results = await Promise.allSettled(reads.map(async ([path, apply]) => {
        const data = await request(path, 'GET', undefined, signal);
        if (!signal.aborted) apply(data);
      }));
      if (!signal.aborted) setReadError(results.flatMap((r, index) => r.status === 'rejected' ? [`${reads[index]![0]}: ${String(r.reason)}`] : []).join('; '));
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : 'Không đọc được dữ liệu. Hãy thử tải lại.');
    } finally { inFlight.current = false; }
  }, [offset, historySource]);
  useEffect(() => { dirty.current = true; }, [snapshot?.revision, snapshot?.sessionId]);
  useEffect(() => {
    const controller = new AbortController(); dirty.current = true; void refresh(controller.signal);
    // Coalesce revision bursts; only one bounded REST batch can be active.
    const timer = setInterval(() => { if (dirty.current && !inFlight.current) void refresh(controller.signal); }, 350);
    return () => { clearInterval(timer); controller.abort(); };
  }, [refresh]);
  useEffect(() => {
    if (editorOpen) { editorRef.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' }); editorRef.current?.querySelector<HTMLInputElement>('input:not([readonly])')?.focus(); }
  }, [editorOpen]);

  async function act(work: () => Promise<unknown>, message: string) {
    setBusy(true); setError(''); setNotice('');
    try { await work(); dirty.current = true; setNotice(message); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Yêu cầu thất bại. Hãy thử lại.'); }
    finally { setBusy(false); }
  }
  function command(action: string) {
    if (action === 'reset' && !window.confirm('Reset trận về trạng thái chờ? Lịch sử và số trận thắng được giữ lại.')) return;
    void act(() => request(`/round/${action}`, 'POST', action === 'reset' ? { confirm: true } : {}), 'Server đã nhận lệnh điều khiển.');
  }
  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const numeric = (key: string) => Number(form.get(key));
    if (numeric('initialBricks') >= numeric('targetBricks')) {
      setError('Gạch khởi đầu phải nhỏ hơn mục tiêu gạch. Sửa một trong hai trường rồi lưu lại.'); return;
    }
    void act(async () => {
      const next = await request('/settings', 'PATCH', {
        targetBricks: numeric('targetBricks'), initialBricks: numeric('initialBricks'), autoNext: form.has('autoNext'), celebrationMs: numeric('celebrationMs'), revenueVndPerCoin: numeric('revenueVndPerCoin'),
        visual: { cameraMs: numeric('cameraMs'), singleDropMs: numeric('singleDropMs'), comboStepMs: numeric('comboStepMs'), maxBatchMs: numeric('maxBatchMs') },
      });
      setSettings(settingsSchema.parse(next)); setSettingsKey((value) => value + 1);
    }, 'Đã lưu cấu hình. Mục tiêu và gạch khởi đầu áp dụng từ trận kế tiếp.');
  }
  function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editor) return;
    void act(async () => {
      const valid = giftRuleSchema.parse(editor);
      if (isNewRule) await request('/rules', 'POST', valid);
      else { const { id, ...patch } = valid; await request(`/rules/${encodeURIComponent(id)}`, 'PATCH', patch); }
      setEditor(null);
    }, 'Đã lưu rule. Event mới dùng mapping mới.');
  }
  function sendMock(ruleId: string, count = quantity) { return request('/mock/event', 'POST', { ruleId, quantity: count }); }
  function combo() {
    if (!mockRule) return;
    void act(async () => {
      const key = `admin-${crypto.randomUUID()}`;
      for (const [index, cumulative] of [1, 2, 5, 5].entries()) await request('/mock/event', 'POST', { ruleId: mockRule, quantity: 1, streak: { key, cumulative, final: index === 3, finalTrusted: true } });
    }, 'Đã gửi combo MOCK 1 → 2 → 5 → 5 final. Tổng tối đa 5 quà, không cộng lặp.');
  }
  function importConfig() {
    let config: ReturnType<typeof configImportSchema.parse>;
    try { config = configImportSchema.parse({ ...JSON.parse(importText) as object, confirm: true }); }
    catch { setError('JSON cấu hình không hợp lệ. Dùng file xuất từ dashboard và kiểm tra các trường trước khi nhập.'); return; }
    if (!window.confirm(`Thay cấu hình và ${config.rules.length} rule bằng JSON này? Các rule bị loại sẽ được archive.`)) return;
    void act(async () => {
      await request('/config/import', 'POST', config); setSettings(config.settings); setSettingsKey((value) => value + 1); setEditor(null);
    }, 'Đã nhập cấu hình. Lịch sử và số trận thắng được giữ lại.');
  }
  function exportConfig() {
    void act(async () => {
      const config = await request('/config/export'); const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = 'goat-tower-config.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'Đã xuất cấu hình JSON.');
  }
  const disabled = busy || providerBusy || !online;
  const mockDisabled = disabled || configuredSource !== 'mock' || state?.status !== 'RUNNING' || round?.source !== 'mock';
  const validQuantity = Number.isInteger(quantity) && quantity >= 1 && quantity <= 1_000_000;

  return <main className="admin dashboard">
    <AudioPanel />
    <ProviderPanel onSourceChange={sourceChanged} onBusyChange={setProviderBusy} revision={snapshot?.revision} />
    <header className="dashboard-header"><div><h1>Điều khiển trận đấu</h1><p>GOAT Tower Battle · Milestone 04 — TikFinity · localhost</p></div><nav aria-label="Màn hình game"><a href="/game" target="_blank" rel="noreferrer">Mở game</a><a href="/overlay" target="_blank" rel="noreferrer">Mở overlay</a></nav></header>
    <div className="connection-strip"><span className={`connection-dot ${online ? 'online' : ''}`} aria-hidden="true" /><strong>{online ? 'Đã đồng bộ server' : connection === 'connecting' ? 'Đang kết nối server…' : 'Mất kết nối · đang thử lại…'}</strong><span data-testid="configured-source">Nguồn cấu hình cho trận tiếp theo: {configuredSource?.toUpperCase() ?? 'Đang đọc…'}</span><span>Revision {snapshot?.revision ?? '—'}</span></div>
    <div className="feedback" aria-live="polite">{busy ? <p role="status">Đang gửi yêu cầu…</p> : notice && <p role="status">{notice}</p>}{error && <p className="error" role="alert">{error} <button type="button" onClick={() => { setError(''); dirty.current = true; }}>Thử tải dữ liệu lại</button></p>}</div>
    {readError && <p className="help" role="status">Một phần dữ liệu chưa cập nhật: {readError}. Dữ liệu đọc thành công vẫn được hiển thị.</p>}
    <section className="dashboard-section match-control" aria-labelledby="match-title">
      <div className="section-heading"><h2 id="match-title">Trận hiện tại</h2><span className="state-label">{state ? statusLabels[state.status] : 'Chưa có snapshot'}</span></div>
      <p className="help" data-testid="round-source">Nguồn của trận đang hiển thị: {round?.source.toUpperCase() ?? 'Chưa có trận'}. Trận đã dừng/kết thúc giữ nguyên nguồn lịch sử; nguồn cấu hình bên trên áp dụng khi bắt đầu trận mới.</p>
      <div className="scoreboard">{(['messi', 'ronaldo'] as const).map((team) => <div className={`team-score ${team}`} key={team}><h3>{team === 'messi' ? 'Messi' : 'Ronaldo'}</h3><p><strong data-testid={`score-${team}`}>{online ? number(round?.bricks[team] ?? 0) : '—'}</strong><span> / {round ? number(round.targetBricks) : '—'} gạch</span></p><span>{state ? number(state.wins[team]) : '—'} trận thắng · {state?.source ?? '—'}</span></div>)}</div>
      {round?.winner && <p className="winner" role="status">{round.winner === 'messi' ? 'Messi' : 'Ronaldo'} thắng trận! {round.autoNextAt && `Trận tiếp theo theo lịch server: ${date(round.autoNextAt)}`}</p>}
      <div className="button-row"><button className="primary" disabled={disabled || state?.status === 'RUNNING' || state?.status === 'PAUSED'} onClick={() => command('start')}>Bắt đầu trận</button><button disabled={disabled || state?.status !== 'RUNNING'} onClick={() => command('pause')}>Tạm dừng</button><button disabled={disabled || state?.status !== 'PAUSED'} onClick={() => command('resume')}>Tiếp tục</button><button disabled={disabled || !['RUNNING', 'PAUSED', 'FINISHED'].includes(state?.status ?? '')} onClick={() => command('stop')}>Dừng trận</button><button className="danger" disabled={disabled} onClick={() => command('reset')}>Reset trận</button></div>
      <p className="help">Chỉ RUNNING nhận điểm. Quà lúc tạm dừng, dừng hoặc đã có người thắng được ghi lịch sử và bỏ qua, không cộng bù.</p>
    </section>
    <div className="dashboard-columns">
      <section className="dashboard-section" aria-labelledby="settings-title"><h2 id="settings-title">Cấu hình trận & chuyển động</h2>{settings ? <form key={settingsKey} onSubmit={saveSettings}><fieldset disabled={busy || providerBusy}><legend className="sr-only">Cấu hình trận</legend><div className="form-grid">
        <NumericField name="targetBricks" label="Mục tiêu gạch" value={settings.targetBricks} min={1} /><NumericField name="initialBricks" label="Gạch khởi đầu" value={settings.initialBricks} max={999_999} /><NumericField name="celebrationMs" label="Ăn mừng (ms)" value={settings.celebrationMs} max={2_147_483_647} /><NumericField name="revenueVndPerCoin" label="Ước tính ròng (đồng/xu)" value={settings.revenueVndPerCoin} step={0.01} />
        </div><label className="checkbox-label"><input name="autoNext" type="checkbox" defaultChecked={settings.autoNext} />Tự mở trận tiếp sau ăn mừng</label><p className="help">Mục tiêu và gạch khởi đầu dùng cho trận kế tiếp. Ước tính ròng chỉ hiển thị khi có giá trị xu thật; MOCK không có doanh thu.</p><div className="form-grid animation-settings">
        <NumericField name="cameraMs" label="Camera (ms)" value={settings.visual.cameraMs} max={2000} /><NumericField name="singleDropMs" label="Thả một gạch (ms)" value={settings.visual.singleDropMs} max={2000} /><NumericField name="comboStepMs" label="Mỗi bước combo (ms)" value={settings.visual.comboStepMs} min={20} max={500} /><NumericField name="maxBatchMs" label="Tối đa một đợt (ms)" value={settings.visual.maxBatchMs} min={100} max={2000} /></div><button type="submit" className="primary" disabled={!online}>Lưu cấu hình</button></fieldset></form> : <p role="status">Đang đọc cấu hình…</p>}</section>
      <section className="dashboard-section" aria-labelledby="mock-title"><div className="section-heading"><h2 id="mock-title">Thử quà offline</h2><span className="mock-label">MOCK</span></div><p className="help">Dữ liệu thử nghiệm được tách khỏi TikFinity. Mỗi rule có nút thử riêng trong bảng mapping.</p>
        <p className="help">Nút thử chỉ bật khi nguồn cấu hình là MOCK và trận MOCK đang RUNNING. Chọn MOCK rồi bấm “Bắt đầu trận” để thử; không tự reset điểm hoặc lịch sử.</p>
        <div className="form-grid"><label>Số lượng quà<input type="number" min={1} max={1_000_000} step={1} value={Number.isNaN(quantity) ? '' : quantity} onChange={(event) => setQuantity(event.currentTarget.valueAsNumber)} /></label><label>Rule thứ nhất<select value={mockRule} onChange={(event) => setMockRule(event.target.value)}><option value="">Chọn rule</option>{rules.map((rule) => <option key={rule.id} value={rule.id}>{rule.team} · {rule.label} ({rule.id})</option>)}</select></label><label>Rule thứ hai<select value={secondRule} onChange={(event) => setSecondRule(event.target.value)}><option value="">Chọn rule</option>{rules.map((rule) => <option key={rule.id} value={rule.id}>{rule.team} · {rule.label} ({rule.id})</option>)}</select></label></div>
        <div className="button-row"><button disabled={mockDisabled || !mockRule || !validQuantity} onClick={() => void act(() => sendMock(mockRule), 'Đã gửi quà MOCK. Kiểm tra kết quả trong lịch sử.')}>Gửi quà MOCK</button><button disabled={mockDisabled || !mockRule || !secondRule || !validQuantity} onClick={() => void act(() => Promise.all([sendMock(mockRule), sendMock(secondRule)]), 'Đã gửi đồng thời hai quà MOCK.')}>Gửi đồng thời hai quà</button><button disabled={mockDisabled || !mockRule} onClick={combo}>Combo 1 → 2 → 5 → 5</button></div><p className="help">Số lượng nhân với amount của rule; combo cumulative luôn dùng delta. Score chính thức lấy từ server, không từ hiệu ứng.</p>
        {stats && <div className="stats-list">{(['mock', 'tikfinity'] as const).map((source) => <div key={source}><h3>{source === 'mock' ? 'MOCK · thử nghiệm' : 'TikFinity · nguồn chưa xác minh LIVE'}</h3><p>{number(stats[source].giftQuantity)} quà ghi nhận · {number(stats[source].appliedQuantity)} quà áp dụng</p><p>Xu: {stats[source].coinTotal === null ? 'Chưa có giá trị thật' : number(stats[source].coinTotal)} · Ròng ước tính: {stats[source].estimatedNetVnd == null ? '—' : `${number(stats[source].estimatedNetVnd)} đ`}</p><p>Thắng Messi {number(stats[source].wins.messi)} / Ronaldo {number(stats[source].wins.ronaldo)}</p></div>)}</div>}
      </section>
    </div>
    <section className="dashboard-section" aria-labelledby="rules-title"><div className="section-heading"><div><h2 id="rules-title">Mapping quà</h2><p className="help">{rules.length} rule · Gift ID để trống dùng cho mock; không tự gán quà TikTok.</p></div><div className="button-row"><button disabled={disabled} onClick={() => { setIsNewRule(true); setEditor({ id: `rule_${crypto.randomUUID()}`, team: 'messi', label: '', giftId: null, enabled: true, action: 'build', amount: 1, effectKey: 'build_single', soundKey: 'build_single', order: rules.reduce((max, rule) => Math.max(max, rule.order), 0) + 1 }); }}>Thêm rule</button><button className="danger" disabled={disabled} onClick={() => { if (window.confirm('Khôi phục mapping mặc định? Rule hiện tại sẽ được archive, lịch sử được giữ lại.')) void act(async () => { await request('/rules/restore', 'POST', { confirm: true }); setEditor(null); }, 'Đã khôi phục mapping mặc định.'); }}>Khôi phục mặc định</button></div></div>
      {editor && <div className="rule-editor" ref={editorRef}><h3>{isNewRule ? 'Thêm rule mới' : `Sửa ${editor.id}`}</h3><form onSubmit={saveRule}><fieldset disabled={busy}><legend className="sr-only">Chi tiết rule</legend><div className="form-grid rule-fields">
        <label>ID rule<input required maxLength={80} value={editor.id} readOnly={!isNewRule} onChange={(event) => setEditor({ ...editor, id: event.target.value })} /></label><label>Tên hiển thị<input required maxLength={120} value={editor.label} onChange={(event) => setEditor({ ...editor, label: event.target.value })} /></label><label>Phe<select value={editor.team} onChange={(event) => setEditor({ ...editor, team: event.target.value as GiftRule['team'] })}><option value="messi">Messi</option><option value="ronaldo">Ronaldo</option></select></label><label>Hành động<select value={editor.action} onChange={(event) => setEditor({ ...editor, action: event.target.value as GiftRule['action'] })}><option value="build">Xây cho phe mình</option><option value="break">Phá phe đối phương</option></select></label><label>Số gạch mỗi quà<input type="number" required min={1} max={1_000_000} value={Number.isNaN(editor.amount) ? '' : editor.amount} onChange={(event) => setEditor({ ...editor, amount: event.currentTarget.valueAsNumber })} /></label><label>Gift ID thật (tùy chọn)<input maxLength={128} value={editor.giftId ?? ''} onChange={(event) => setEditor({ ...editor, giftId: event.target.value || null })} /></label><label>Hiệu ứng<select value={editor.effectKey} onChange={(event) => setEditor({ ...editor, effectKey: event.target.value })}>{effectKeys.map((key) => <option key={key}>{key}</option>)}</select></label><label>Âm thanh<select value={editor.soundKey} onChange={(event) => setEditor({ ...editor, soundKey: event.target.value })}>{effectKeys.map((key) => <option key={key}>{key}</option>)}</select></label><label>Thứ tự<input type="number" required min={0} max={2_147_483_647} value={Number.isNaN(editor.order) ? '' : editor.order} onChange={(event) => setEditor({ ...editor, order: event.currentTarget.valueAsNumber })} /></label><label className="checkbox-label"><input type="checkbox" checked={editor.enabled} onChange={(event) => setEditor({ ...editor, enabled: event.target.checked })} />Bật rule</label>
      </div><div className="button-row"><button className="primary" type="submit" disabled={!online}>Lưu rule</button><button type="button" onClick={() => setEditor(null)}>Hủy chỉnh sửa</button></div></fieldset></form></div>}
      <div className="table-scroll" role="region" aria-label="Danh sách mapping quà" tabIndex={0}><table><thead><tr><th>Phe / rule</th><th>Tác động</th><th>Gift ID</th><th>Thứ tự</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{rules.map((rule) => <tr key={rule.id} data-rule-id={rule.id}><td><span className={`team-text ${rule.team}`}>{rule.team === 'messi' ? 'Messi' : 'Ronaldo'}</span><strong>{rule.label}</strong><small>{rule.id}</small></td><td>{rule.action === 'build' ? 'Xây' : 'Phá đối thủ'} {number(rule.amount)}</td><td>{rule.giftId ?? 'Chưa gán'}</td><td>{rule.order}</td><td><button disabled={disabled} aria-label={`${rule.enabled ? 'Tắt' : 'Bật'} rule ${rule.id}`} onClick={() => void act(() => request(`/rules/${encodeURIComponent(rule.id)}`, 'PATCH', { enabled: !rule.enabled }), 'Đã cập nhật trạng thái rule.')}>{rule.enabled ? 'Đang bật' : 'Đã tắt'}</button></td><td><div className="row-actions"><button disabled={mockDisabled || !validQuantity} aria-label={`Mock ${rule.label} (${rule.id})`} onClick={() => void act(() => sendMock(rule.id), `Đã gửi MOCK ${rule.label}.`)}>Mock ×{validQuantity ? number(quantity) : '—'}</button><button disabled={disabled} aria-label={`Sửa rule ${rule.id}`} onClick={() => { setIsNewRule(false); setEditor({ ...rule }); }}>Sửa</button><button className="danger" disabled={disabled} aria-label={`Archive rule ${rule.id}`} onClick={() => { if (window.confirm(`Archive rule “${rule.label}”? Lịch sử được giữ lại.`)) void act(() => request(`/rules/${encodeURIComponent(rule.id)}`, 'DELETE'), 'Đã archive rule.'); }}>Archive</button></div></td></tr>)}</tbody></table></div>
      {rules.length === 0 && <p className="empty-state">Chưa có rule. Thêm rule hoặc khôi phục mapping mặc định.</p>}
    </section>
    <section className="dashboard-section" aria-labelledby="history-title"><div className="section-heading"><h2 id="history-title">Lịch sử từ server</h2><label>Nguồn lịch sử<select value={historySource} onChange={(event) => { setHistorySource(event.target.value as Source); setOffset(0); }}><option value="mock">MOCK · thử nghiệm</option><option value="tikfinity">TikFinity</option></select></label></div><div className="table-scroll" role="region" aria-label="Lịch sử quà" tabIndex={0}><table><thead><tr><th>Thời gian</th><th>Quà / rule</th><th>Kết quả</th><th>Delta quà</th><th>Delta gạch</th><th>Lý do</th></tr></thead><tbody>{events.map((event) => <tr key={`${event.event.source}:${event.event.id}`}><td>{date(event.receivedAt)}</td><td>{event.rule?.label ?? 'Chưa mapping'}<small>{event.event.giftName ?? ''}</small><small>{event.event.username ?? ''}</small><small>{event.event.id}</small></td><td><span className={`event-status ${event.status}`}>{eventLabels[event.status] ?? event.status}</span></td><td>{number(event.quantityDelta)}</td><td>{event.brickDelta > 0 ? '+' : ''}{number(event.brickDelta)}</td><td>{event.reason}</td></tr>)}</tbody></table></div>{events.length === 0 && <p className="empty-state">Chưa có sự kiện trong trang này.</p>}
      <div className="pagination"><button disabled={offset === 0} onClick={() => setOffset((value) => Math.max(0, value - 20))}>Trang trước</button><span>Trang {offset / 20 + 1} · tối đa 20 sự kiện</span><button disabled={events.length < 20 || offset >= 999_980} onClick={() => setOffset((value) => value + 20)}>Trang sau</button></div><h3>10 trận gần nhất · {historySource}</h3><div className="round-history">{rounds.length ? rounds.map((item) => <p key={item.id}><span>{date(item.startedAt)}</span><strong>{number(item.bricks.messi)} : {number(item.bricks.ronaldo)}</strong><span>{item.winner ? `${item.winner === 'messi' ? 'Messi' : 'Ronaldo'} thắng` : statusLabels[item.status]}</span></p>) : <p className="help">Chưa có trận nào cho nguồn này.</p>}</div>
    </section>
    <section className="dashboard-section" aria-labelledby="config-title"><div className="section-heading"><h2 id="config-title">Sao lưu cấu hình JSON</h2><button disabled={disabled} onClick={exportConfig}>Xuất JSON</button></div><p className="help">Chỉ xuất settings và mapping; không xuất ledger hay dữ liệu người dùng. Nội dung nhập sẽ thay cấu hình hiện tại sau khi xác nhận.</p><label>Chọn file cấu hình<input type="file" accept="application/json,.json" disabled={busy} onChange={(event) => { const file = event.currentTarget.files?.[0]; if (!file) return; if (file.size > 1_048_576) { setError('File vượt quá giới hạn 1 MiB.'); return; } void file.text().then(setImportText).catch(() => setError('Không đọc được file. Hãy chọn lại.')); }} /></label><label>Nội dung JSON<textarea value={importText} maxLength={1_048_576} rows={5} spellCheck={false} placeholder="Dán JSON hoặc chọn file xuất trước đó" onChange={(event) => setImportText(event.target.value)} /></label><button disabled={disabled || !importText.trim()} onClick={importConfig}>Nhập JSON có xác nhận</button></section>
    <footer className="dashboard-footer">Dashboard nội bộ · không đưa màn hình này lên stream. TikFinity/OBS thật chưa được kiểm chứng trong phiên này.</footer>
  </main>;
}
