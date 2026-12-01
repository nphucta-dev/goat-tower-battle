import { useEffect, useState } from 'react';
import type { GiftRule } from '@goat/shared';

interface ProviderState { socket: string; source: string; live: string; endpoint: string; fixtureMode: boolean;
  received: number; gifts: number; errors: number; duplicates: number; unmapped: number; unsupported: number;
  lastEventAt: string | null; lastError: string; retryMs: number; operatorVersion: string; }
interface Gift { giftId: string; giftName: string | null; quantity: number; lastReceivedAt: string }
interface Revenue { gifts: number; missingCoinQuantity: number; coinTotal: number | null; estimatedNetVnd: number | null }
interface Summary { total: Revenue; messi: Revenue; ronaldo: Revenue; unattributed: Revenue; coverageComplete: boolean }
async function api(path: string, data?: unknown) {
  const r = await fetch(`/api${path}`, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  if (!r.ok) throw new Error(`Yêu cầu không thành công (${r.status}); dừng/reset trận trước khi đổi nguồn.`);
  return await r.json() as unknown;
}
const num = (v: number | null) => v === null ? 'Thiếu dữ liệu' : v.toLocaleString('vi-VN');
const socketLabels: Record<string, string> = { connected: 'đã kết nối socket local', disconnected: 'đã ngắt', connecting: 'đang kết nối', reconnecting: 'đang thử lại' };
export function ProviderPanel() {
  const [state, setState] = useState<ProviderState | null>(null);
  const [gifts, setGifts] = useState<Gift[]>([]); const [rules, setRules] = useState<GiftRule[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [version, setVersion] = useState('1.7.0'); const [coins, setCoins] = useState(false);
  const [selected, setSelected] = useState<Record<string, string>>({}); const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const abort = new AbortController(); let busy = false;
    const refresh = async () => {
      if (busy) return; busy = true;
      try {
        const responses = await Promise.all(['/provider', `/provider/unmapped?limit=50&offset=${offset}`, '/rules', '/provider/stats'].map((p) => fetch(`/api${p}`, { signal: abort.signal })));
        if (responses.some((r) => !r.ok)) throw new Error();
        const [status, list, mappings, stats] = await Promise.all(responses.map((r) => r.json()));
        if (!abort.signal.aborted) { setState(status as ProviderState); setGifts(list as Gift[]); setRules(mappings as GiftRule[]); setSummary(stats as Summary); }
      } catch { if (!abort.signal.aborted) setError('Không đọc được trạng thái TikFinity'); }
      finally { busy = false; }
    };
    void refresh(); const timer = setInterval(() => void refresh(), 1000);
    return () => { clearInterval(timer); abort.abort(); };
  }, [offset]);
  const act = async (path: string, data: unknown) => {
    try { await api(path, data); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Thao tác thất bại'); }
  };
  return <section className="dashboard-section" aria-labelledby="provider-title"><h2 id="provider-title">Kết nối TikFinity</h2>
    <p>Endpoint {state?.endpoint ?? 'ws://127.0.0.1:21213/'} · chỉ WebSocket local. Kết nối socket không xác minh TikTok LIVE.</p>
    <p role="status" data-testid="provider-state" data-socket-state={state?.socket ?? 'unknown'}>Nguồn: {state?.source?.toUpperCase() ?? '…'} · WebSocket: {socketLabels[state?.socket ?? ''] ?? 'đang đọc'} · LIVE: chưa xác minh{state?.fixtureMode ? ' · FIXTURE OFFLINE — không doanh thu thật' : ''}</p>
    <div className="button-row"><button onClick={() => void act('/provider/source', { source: 'mock' })}>Chọn MOCK</button>
      <button onClick={() => void act('/provider/source', { source: 'tikfinity' })}>Chọn TIKFINITY</button></div>
    <p>Chủ dự án báo TikFinity 1.7.0; chưa có payload thực tế 1.7.0 để xác nhận tương thích. Profile legacy-flat-v1 dựa tài liệu connector v1.1.9, không phải số phiên bản TikFinity. Payload khác bị loại an toàn. Không gửi quà thử thật.</p>
    <label>Phiên bản TikFinity operator đã kiểm tra<input value={version} maxLength={80} onChange={(e) => setVersion(e.target.value)} /></label>
    <label><input type="checkbox" checked={coins} onChange={(e) => setCoins(e.target.checked)} />Tôi đã đối chiếu diamondCount là số xu mỗi quà trên phiên bản này</label>
    <div className="button-row"><button disabled={state?.source !== 'tikfinity' || (coins && !version.trim())} onClick={() => void act('/provider/connect', { profile: 'legacy-flat-v1', operatorVersion: version, trustCoins: coins })}>Kết nối TikFinity</button>
      <button onClick={() => void act('/provider/disconnect', {})}>Ngắt kết nối</button></div>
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
      <button disabled={!selected[gift.giftId]} onClick={() => void act('/provider/map', { giftId: gift.giftId, ruleId: selected[gift.giftId] })}>Gán Gift ID {gift.giftId}</button></div>)}
    {error && <p role="alert">{error}</p>}
  </section>;
}
