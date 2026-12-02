import type { GiftRule } from '@goat/shared';
import type { ProviderController } from './useProviderController';
import { AdminIcon } from './AdminIcon';
export const socketLabels: Record<string, string> = { connected: 'Đã kết nối local', disconnected: 'Đã ngắt', connecting: 'Đang kết nối', reconnecting: 'Đang thử lại' };
const number = (value: number) => value.toLocaleString('vi-VN');
export function ProviderPanel({ model: p, rules, compact = false, onDetails }: { model: ProviderController; rules: GiftRule[]; compact?: boolean; onDetails?: () => void }) {
  const { state, busy, act } = p;
  const connect = <div className="button-row connection-actions"><button className="connect-button" disabled={busy || state?.source !== 'tikfinity' || state.socket !== 'disconnected' || (p.coins && !p.version.trim())} onClick={() => void act('/provider/connect', { profile: 'legacy-flat-v1', operatorVersion: p.version, trustCoins: p.coins }, 'Đã yêu cầu kết nối socket TikFinity local; LIVE chưa xác minh.')}><AdminIcon name="link" />Kết nối TikFinity</button><button disabled={busy || !state || state.socket === 'disconnected'} onClick={() => void act('/provider/disconnect', {}, 'Đã ngắt kết nối TikFinity; giữ nguyên nguồn cấu hình.')}><AdminIcon name="unlink" />Ngắt kết nối</button></div>;
  return <div className={compact ? '' : 'provider-detail'}>
    <section className="dashboard-section provider-panel" aria-labelledby="provider-title">
      <div className="section-heading"><h2 id="provider-title"><AdminIcon name="provider" />Nguồn sự kiện</h2>{compact && onDetails && <button className="text-button" onClick={onDetails}>Chi tiết <AdminIcon name="arrow" size={16} /></button>}</div>
      <div className="source-controls" aria-busy={busy}>
        <div className="source-buttons" role="group" aria-label="Chọn nguồn cấu hình">{(['mock', 'tikfinity'] as const).map((source) => <button type="button" key={source} disabled={busy} aria-label={`Chọn ${source.toUpperCase()}`} aria-pressed={state?.source === source} onClick={() => void act('/provider/source', { source }, state?.source === source ? `Nguồn hiện tại là ${source.toUpperCase()} (server đã xác nhận).` : `Đã chuyển nguồn cấu hình sang ${source.toUpperCase()}.`)}>{state?.source === source && <AdminIcon name="check" size={18} />}{source.toUpperCase()}</button>)}</div>
        <div className="feedback" data-testid="source-feedback" aria-live="polite">{busy && <p role="status">Đang gửi yêu cầu nguồn/kết nối…</p>}{p.notice && <p role="status">{p.notice}</p>}{p.error && <p className="error" role="alert">{p.error}{p.error.startsWith('HTTP 409') && ' Trận đang chạy, tạm dừng hoặc chờ tự mở trận. Bấm “Dừng trận” trong mục Trận đấu rồi chọn lại nguồn; điểm và lịch sử được giữ nguyên.'}</p>}{p.readError && <p className="error" role="alert">{p.readError}</p>}</div>
      </div>
      <div className="provider-state" role="status" data-testid="provider-state" data-socket-state={state?.socket ?? 'unknown'}>
        <p className="scope-line">Nguồn cấu hình cho trận tiếp theo: <strong>{state?.source.toUpperCase() ?? 'Đang đọc…'}</strong></p>
        <p><AdminIcon name="provider" /><span>WebSocket</span><strong className={state?.socket === 'connected' ? 'success-text' : 'muted'}>{socketLabels[state?.socket ?? ''] ?? 'Đang đọc'}</strong></p>
        <p><AdminIcon name="screen" /><span>LIVE:</span>{' '}<strong className="warning-text">chưa xác minh</strong></p>
        {state?.fixtureMode && <p className="warning-text">FIXTURE OFFLINE — không doanh thu thật</p>}
      </div>
      {!compact && <div className="provider-fields"><label>Phiên bản TikFinity operator đã kiểm tra<input value={p.version} maxLength={80} onChange={(e) => p.setVersion(e.target.value)} /></label><label className="checkbox-label"><input type="checkbox" checked={p.coins} onChange={(e) => p.setCoins(e.target.checked)} /><span>Tôi đã đối chiếu diamondCount là số xu mỗi quà trên phiên bản này</span></label></div>}
      {connect}
      <p className="inline-note"><AdminIcon name="info" size={18} /><span>{state?.source === 'mock' ? 'MOCK dùng để thử nghiệm. Không tính doanh thu thật.' : 'Socket local không xác minh phiên TikTok LIVE. Mất kết nối không tự chuyển MOCK.'}</span></p>
    </section>
    {!compact && <>
      <section className="dashboard-section"><div className="section-heading"><h2>Trạng thái kết nối</h2><span className="badge">Phiên backend local</span></div>
        <div className="provider-counters">{([['Tổng message', state?.received], ['Quà hợp lệ', state?.gifts], ['Lỗi', state?.errors], ['Trùng lặp', state?.duplicates], ['Chưa mapping', state?.unmapped], ['Không hỗ trợ', state?.unsupported]] as const).map(([label, value]) => <div key={label}><span>{label}</span><strong>{value === undefined ? '—' : number(value)}</strong></div>)}</div>
        <dl className="detail-list"><div><dt>Endpoint local</dt><dd>{state?.endpoint ?? 'ws://127.0.0.1:21213/'}</dd></div><div><dt>Lần sự kiện cuối</dt><dd>{state?.lastEventAt ? new Date(state.lastEventAt).toLocaleString('vi-VN') : 'Chưa nhận'}</dd></div><div><dt>Thử lại sau</dt><dd>{state?.retryMs ?? 0}ms</dd></div><div><dt>Lỗi gần nhất</dt><dd>{state?.lastError || 'Không có'}</dd></div></dl>
        <details><summary>Thông tin phiên bản và độ tin cậy dữ liệu</summary><p>Chủ dự án báo TikFinity1.7.0; chưa có payload thực tế để xác nhận tương thích. Profile legacy-flat-v1 dựa tài liệu connectorv1.1.9, không phải số phiên bản TikFinity. Payload khác bị loại an toàn. Không yêu cầu gửi quà thật để kiểm thử.</p><p>Chỉ bật xác nhận giá xu sau đối chiếu trên phiên bản này. Không hồi tố giá thiếu; không coi số gạch là số xu.</p></details>
      </section>
      <section className="dashboard-section"><div className="section-heading"><div><h2>Quà chưa mapping</h2><p className="help">Gán thủ công Gift ID cho rule. Không tự chọn phe, không cộng bù lịch sử.</p></div><span className="badge">50 mục / trang</span></div>
        <div className="table-scroll" role="region" aria-label="Quà TikFinity chưa mapping" tabIndex={0}><table><thead><tr><th>Quà / Gift ID</th><th>Số lượng</th><th>Gán rule</th><th>Thao tác</th></tr></thead><tbody>{p.gifts.map((gift) => <tr key={gift.giftId}><td><strong>{gift.giftName || 'Không có tên'}</strong><small>{gift.giftId}</small></td><td>{number(gift.quantity)}</td><td><label><span className="sr-only">Rule cho {gift.giftId}</span><select value={p.selected[gift.giftId] ?? ''} onChange={(e) => p.setSelected({ ...p.selected, [gift.giftId]: e.target.value })}><option value="">Chọn rule</option>{rules.map((r) => <option key={r.id} value={r.id}>{r.team} · {r.label}{r.enabled ? '' : ' (đang tắt)'}</option>)}</select></label></td><td><button disabled={busy || !p.selected[gift.giftId]} onClick={() => void act('/provider/map', { giftId: gift.giftId, ruleId: p.selected[gift.giftId] }, 'Đã gán Gift ID cho rule.', false)}>Gán Gift ID {gift.giftId}</button></td></tr>)}</tbody></table></div>
        {!p.gifts.length && <p className="empty-state">Chưa có quà chưa mapping trong trang này.</p>}
        <div className="pagination"><button disabled={p.offset === 0} onClick={() => p.setOffset(Math.max(0, p.offset - 50))}>Trang quà trước</button><span>Trang {p.offset / 50 + 1}</span><button disabled={p.gifts.length < 50 || p.offset >= 1000000} onClick={() => p.setOffset(p.offset + 50)}>Trang quà sau</button></div>
      </section>
    </>}
    {p.dataError && <p className="inline-note warning-text" role="status">Dữ liệu quà/thống kê chưa cập nhật: {p.dataError}. Điều khiển nguồn vẫn hoạt động.</p>}
  </div>;
}
