import { useEffect, useRef, useState } from 'react';
import type { GiftRule, Source } from '@goat/shared';

interface ProviderState { socket: string; source: string; live: string; endpoint: string; fixtureMode: boolean;
  received: number; gifts: number; errors: number; duplicates: number; unmapped: number; unsupported: number;
  lastEventAt: string | null; lastError: string; retryMs: number; operatorVersion: string; }
interface Gift { giftId: string; giftName: string | null; quantity: number; lastReceivedAt: string }
interface Revenue { gifts: number; missingCoinQuantity: number; coinTotal: number | null; estimatedNetVnd: number | null }
interface Summary { total: Revenue; messi: Revenue; ronaldo: Revenue; unattributed: Revenue; coverageComplete: boolean }
async function api(path: string, data?: unknown) {
  const r = await fetch(`/api${path}`, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const body: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    const reason = body !== null && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : r.statusText || 'Phản hồi không hợp lệ';
    throw new Error(`HTTP ${r.status}: ${reason}`);
  }
  if (body === null) throw new Error(`HTTP ${r.status}: Phản hồi JSON không hợp lệ`);
  return body;
}
const num = (v: number | null) => v === null ? 'Thiếu dữ liệu' : v.toLocaleString('vi-VN');
const socketLabels: Record<string, string> = { connected: 'đã kết nối socket local', disconnected: 'đã ngắt', connecting: 'đang kết nối', reconnecting: 'đang thử lại' };
export function ProviderPanel({ onSourceChange, onBusyChange, revision }: {
  onSourceChange: (source: Source) => void; onBusyChange: (busy: boolean) => void; revision: number | undefined;
}) {
  const [state, setState] = useState<ProviderState | null>(null);
  const [gifts, setGifts] = useState<Gift[]>([]); const [rules, setRules] = useState<GiftRule[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [version, setVersion] = useState('1.7.0'); const [coins, setCoins] = useState(false);
  const [selected, setSelected] = useState<Record<string, string>>({}); const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false); const [notice, setNotice] = useState('');
  const [readError, setReadError] = useState(''); const [dataError, setDataError] = useState('');
  const epoch = useRef(0); const mutating = useRef(false);
  const callbacks = useRef({ onSourceChange, onBusyChange }); callbacks.current = { onSourceChange, onBusyChange };
  const refreshNow = useRef<() => void>(() => {});
  const mounted = useRef(false);
  const accept = (next: ProviderState) => { setState(next); callbacks.current.onSourceChange(next.source as Source); };
  const acceptRef = useRef(accept); acceptRef.current = accept;
  // Source/socket status never waits for income/catalog APIs. Fence reads started before a mutation.
  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController(); let reading = false;
    const refresh = async () => {
      if (reading || mutating.current) return;
      reading = true; const generation = epoch.current;
      try {
        const r = await fetch('/api/provider', { signal: abort.signal });
        if (!r.ok) throw new Error(`HTTP ${r.status}: Không đọc được nguồn/kết nối`);
        const next = await r.json() as ProviderState;
        if (!abort.signal.aborted && generation === epoch.current) { acceptRef.current(next); setReadError(''); }
      } catch (e) {
        if (!abort.signal.aborted && generation === epoch.current) setReadError(e instanceof Error ? e.message : 'Không đọc được nguồn');
      } finally { reading = false; }
    };
    refreshNow.current = () => { void refresh(); };
    void refresh(); const timer = setInterval(() => void refresh(), 1000);
    return () => { mounted.current = false; clearInterval(timer); abort.abort(); refreshNow.current = () => {}; };
  }, []);
  useEffect(() => { refreshNow.current(); }, [revision]);
  useEffect(() => {
    const abort = new AbortController(); let busy = false;
    const refresh = async () => {
      if (busy) return; busy = true;
      try {
        const paths = [`/provider/unmapped?limit=50&offset=${offset}`, '/rules', '/provider/stats'];
        const results = await Promise.allSettled(paths.map(async (p, index) => {
          const r = await fetch(`/api${p}`, { signal: abort.signal });
          if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
          const data: unknown = await r.json();
          if (!abort.signal.aborted) {
            if (index === 0) setGifts(data as Gift[]);
            if (index === 1) setRules(data as GiftRule[]);
            if (index === 2) setSummary(data as Summary);
          }
        }));
        if (!abort.signal.aborted) setDataError(results.flatMap((r) => r.status === 'rejected' ? [String(r.reason)] : []).join('; '));
      } catch { if (!abort.signal.aborted) setDataError('Không đọc được dữ liệu quà/thống kê'); }
      finally { busy = false; }
    };
    void refresh(); const timer = setInterval(() => void refresh(), 1000);
    return () => { clearInterval(timer); abort.abort(); };
  }, [offset]);
  const act = async (path: string, data: unknown, message: string, providerResponse = true) => {
    if (mutating.current) return;
    mutating.current = true; epoch.current++; setBusy(true); callbacks.current.onBusyChange(true); setError(''); setNotice('');
    try {
      const result = await api(path, data);
      if (!mounted.current) return;
      if (providerResponse) { acceptRef.current(result as ProviderState); setReadError(''); }
      setNotice(message);
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Thao tác thất bại'); }
    finally {
      mutating.current = false;
      if (mounted.current) { setBusy(false); callbacks.current.onBusyChange(false); refreshNow.current(); }
    }
  };
  return <section className="dashboard-section" aria-labelledby="provider-title"><h2 id="provider-title">Kết nối TikFinity</h2>
    <p>Endpoint {state?.endpoint ?? 'ws://127.0.0.1:21213/'} · chỉ WebSocket local. Kết nối socket không xác minh TikTok LIVE.</p>
    <p role="status" data-testid="provider-state" data-socket-state={state?.socket ?? 'unknown'}>Nguồn cấu hình cho trận tiếp theo: <strong>{state?.source?.toUpperCase() ?? '…'}</strong> · WebSocket: {socketLabels[state?.socket ?? ''] ?? 'đang đọc'} · LIVE: chưa xác minh{state?.fixtureMode ? ' · FIXTURE OFFLINE — không doanh thu thật' : ''}</p>
    <div className="source-controls" aria-busy={busy}>
      <div className="button-row" role="group" aria-label="Chọn nguồn cấu hình"><button type="button" disabled={busy} aria-pressed={state?.source === 'mock'} onClick={() => void act('/provider/source', { source: 'mock' }, state?.source === 'mock' ? 'Nguồn hiện tại là MOCK (server đã xác nhận).' : 'Đã chuyển nguồn cấu hình sang MOCK.')}>Chọn MOCK</button>
        <button type="button" disabled={busy} aria-pressed={state?.source === 'tikfinity'} onClick={() => void act('/provider/source', { source: 'tikfinity' }, state?.source === 'tikfinity' ? 'Nguồn hiện tại là TIKFINITY (server đã xác nhận).' : 'Đã chuyển nguồn cấu hình sang TIKFINITY.')}>Chọn TIKFINITY</button></div>
      <div className="feedback" data-testid="source-feedback" aria-live="polite">
        {busy && <p role="status">Đang gửi yêu cầu nguồn/kết nối…</p>}
        {notice && <p role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}{error.startsWith('HTTP 409') && ' Trận đang chạy, tạm dừng hoặc chờ tự mở trận. Bấm “Dừng trận” ở mục Trận hiện tại, rồi chọn lại nguồn; điểm và lịch sử được giữ nguyên.'}</p>}
        {readError && <p className="error" role="alert">{readError}</p>}
      </div>
    </div>
    <p>Chủ dự án báo TikFinity 1.7.0; chưa có payload thực tế 1.7.0 để xác nhận tương thích. Profile legacy-flat-v1 dựa tài liệu connector v1.1.9, không phải số phiên bản TikFinity. Payload khác bị loại an toàn. Không gửi quà thử thật.</p>
    <label>Phiên bản TikFinity operator đã kiểm tra<input value={version} maxLength={80} onChange={(e) => setVersion(e.target.value)} /></label>
    <label><input type="checkbox" checked={coins} onChange={(e) => setCoins(e.target.checked)} />Tôi đã đối chiếu diamondCount là số xu mỗi quà trên phiên bản này</label>
    <div className="button-row"><button disabled={busy || state?.source !== 'tikfinity' || state?.socket !== 'disconnected' || (coins && !version.trim())} onClick={() => void act('/provider/connect', { profile: 'legacy-flat-v1', operatorVersion: version, trustCoins: coins }, 'Đã yêu cầu kết nối socket TikFinity local; LIVE chưa xác minh.')}>Kết nối TikFinity</button>
      <button disabled={busy || !state || state.socket === 'disconnected'} onClick={() => void act('/provider/disconnect', {}, 'Đã ngắt kết nối TikFinity; giữ nguyên nguồn cấu hình.')}>Ngắt kết nối</button></div>
    <p>Lần sự kiện cuối: {state?.lastEventAt ?? 'Chưa nhận'} · nhận {state?.received ?? 0} / quà {state?.gifts ?? 0} / lỗi {state?.errors ?? 0} / trùng {state?.duplicates ?? 0} / chưa mapping {state?.unmapped ?? 0} / không hỗ trợ {state?.unsupported ?? 0}</p>
    <p>Retry: {state?.retryMs ?? 0}ms · lỗi gần nhất: {state?.lastError || 'Không có'}. Mất kết nối không tự chuyển MOCK.</p>
    {summary && !summary.coverageComplete && <p>Dữ liệu tổng chưa đầy đủ (fixture/khoảng ngắt/payload lỗi); không báo thu nhập thật. Giá xu chỉ xác nhận cho quà mới, không hồi tố lịch sử thiếu giá.</p>}
    {summary && <div className="stats-list">{(['total', 'messi', 'ronaldo', 'unattributed'] as const).map((team) => <div key={team}><h3>{({ total: 'Tổng phiên nhận local', messi: 'Messi', ronaldo: 'Ronaldo', unattributed: 'Chưa gán phe' })[team]}</h3>
      <p>{num(summary[team].gifts)} quà · Xu: {num(summary[team].coinTotal)} · Ròng dự toán: {num(summary[team].estimatedNetVnd)} VNĐ</p>
      <p>Thiếu giá xu: {num(summary[team].missingCoinQuantity)} quà. Đây là phiên backend local, chưa xác minh là một phiên LIVE.</p></div>)}</div>}
    <h3>Quà chưa mapping (50 mục/trang)</h3><p>Gán thủ công Gift ID; không tự gán phe và không hồi tố điểm. Lịch sử gốc được giữ lại.</p>
    <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Trang quà trước</button>
    <button disabled={gifts.length < 50 || offset >= 1000000} onClick={() => setOffset(offset + 50)}>Trang quà sau</button>
    {gifts.map((gift) => <div key={gift.giftId}><span>{gift.giftName || 'Không có tên'} · ID {gift.giftId} · {num(gift.quantity)} quà</span>
      <label>Rule cho {gift.giftId}<select value={selected[gift.giftId] ?? ''} onChange={(e) => setSelected({ ...selected, [gift.giftId]: e.target.value })}><option value="">Chọn rule</option>{rules.map((r) => <option key={r.id} value={r.id}>{r.team} · {r.label}{r.enabled ? '' : ' (đang tắt)'}</option>)}</select></label>
      <button disabled={busy || !selected[gift.giftId]} onClick={() => void act('/provider/map', { giftId: gift.giftId, ruleId: selected[gift.giftId] }, 'Đã gán Gift ID cho rule.', false)}>Gán Gift ID {gift.giftId}</button></div>)}
    {dataError && <p className="help" role="status">Dữ liệu quà/thống kê chưa cập nhật: {dataError}. Điều khiển nguồn vẫn hoạt động.</p>}
  </section>;
}
