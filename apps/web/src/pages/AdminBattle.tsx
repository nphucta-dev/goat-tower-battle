import type { AdminController } from './useAdminController';
import { AdminIcon } from './AdminIcon';
import type { IconName } from './AdminIcon';

export const number = (value: number) => value.toLocaleString('vi-VN');
export const date = (value: string) => new Date(value).toLocaleString('vi-VN', { hour12: false });
export const statusLabels = { IDLE: 'Chờ bắt đầu', RUNNING: 'Đang thi đấu', PAUSED: 'Tạm dừng', FINISHED: 'Đã có người thắng', STOPPED: 'Đã dừng' };
const eventLabels: Record<string, string> = { applied: 'Đã áp dụng', ignored: 'Bỏ qua', unmapped: 'Chưa mapping', pending: 'Chờ xác minh', quarantined: 'Cách ly', duplicate: 'Trùng lặp' };

export function Metric({ icon, label, value, scope, tone = '' }: { icon: IconName; label: string; value: string; scope: string; tone?: string }) {
  return <section className={`metric-card ${tone}`}><AdminIcon name={icon} size={30} /><div><h2>{label}</h2><strong>{value}</strong><span>{scope}</span></div></section>;
}
export function ScoreBoard({ model: m }: { model: AdminController }) {
  const target = m.round?.targetBricks ?? m.settings?.targetBricks ?? 0;
  return <div className="scoreboard">{(['messi', 'ronaldo'] as const).map((team) => {
    const score = m.round?.bricks[team] ?? 0;
    const progress = target > 0 ? Math.max(0, Math.min(100, score / target * 100)) : 0;
    return <div className={`team-score ${team}`} key={team}><div className="team-heading"><h3>{team.toUpperCase()}</h3><span><AdminIcon name="trophy" size={16} />Thắng: {m.state ? number(m.state.wins[team]) : '—'}</span></div><strong data-testid={`score-${team}`}>{m.online ? number(score) : '—'}</strong><progress max={100} value={progress} aria-label={`Tiến độ ${team === 'messi' ? 'Messi' : 'Ronaldo'}`} /><p>{m.online ? `${progress.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% mục tiêu (${number(score)} / ${number(target)})` : 'Đang chờ dữ liệu server'}</p></div>;
  })}</div>;
}
export function BattleControl({ model: m }: { model: AdminController }) {
  return <section className="dashboard-section match-control" aria-labelledby="match-title">
    <div className="section-heading"><h2 id="match-title"><AdminIcon name="battle" />Trận đấu hiện tại</h2><span className={`state-label ${m.state?.status === 'RUNNING' ? 'running' : ''}`}>{m.state ? statusLabels[m.state.status] : 'Chưa có snapshot'}</span></div>
    <div className="battle-meta"><span>Mục tiêu gạch: <strong>{number(m.round?.targetBricks ?? m.settings?.targetBricks ?? 0)}</strong></span><span data-testid="round-source">Nguồn trận: <strong>{m.round?.source.toUpperCase() ?? 'Chưa có trận'}</strong></span></div>
    <ScoreBoard model={m} />
    {m.round?.winner && <p className="winner" role="status"><AdminIcon name="trophy" />{m.round.winner === 'messi' ? 'Messi' : 'Ronaldo'} thắng trận! {m.round.autoNextAt && `Trận tiếp theo: ${date(m.round.autoNextAt)}`}</p>}
    <div className="battle-actions"><div className="button-row"><button className="primary" disabled={m.disabled || m.state?.status === 'RUNNING' || m.state?.status === 'PAUSED'} onClick={() => m.command('start')}><AdminIcon name="play" size={16} />Bắt đầu trận</button><button disabled={m.disabled || m.state?.status !== 'RUNNING'} onClick={() => m.command('pause')}><AdminIcon name="pause" size={16} />Tạm dừng</button><button disabled={m.disabled || m.state?.status !== 'PAUSED'} onClick={() => m.command('resume')}><AdminIcon name="play" size={16} />Tiếp tục</button></div><div className="button-row"><button className="danger stop-button" disabled={m.disabled || !['RUNNING', 'PAUSED', 'FINISHED'].includes(m.state?.status ?? '')} onClick={() => m.command('stop')}><AdminIcon name="stop" size={16} />Dừng trận</button><button className="danger" disabled={m.disabled} onClick={() => m.command('reset')}><AdminIcon name="reset" size={16} />Reset trận</button></div></div>
    <p className="help battle-hint">Chỉ RUNNING nhận điểm. Trận cũ giữ nguyên nguồn lịch sử; nguồn cấu hình dùng khi mở trận mới.</p>
  </section>;
}

export function ActivityTable({ model: m, recent = false }: { model: AdminController; recent?: boolean }) {
  const rows = recent ? m.events.slice(0, 3) : m.events;
  return <><div className="table-scroll" role="region" aria-label={recent ? 'Hoạt động gần đây' : 'Lịch sử quà'} tabIndex={0} aria-busy={m.loading}><table className={recent ? 'activity-table' : 'history-table'}><thead><tr><th>Thời gian</th><th>Phe</th><th>Quà / rule</th>{!recent && <th>Người gửi</th>}<th>Hành động</th>{!recent && <th>Delta quà</th>}<th>Delta gạch</th><th>Nguồn</th><th>Trạng thái</th>{!recent && <th>Lý do</th>}</tr></thead><tbody>{rows.map((event) => <tr key={`${event.event.source}:${event.event.id}`}><td>{recent ? new Date(event.receivedAt).toLocaleTimeString('vi-VN', { hour12: false }) : date(event.receivedAt)}</td><td>{event.rule ? <span className={`badge team-text ${event.rule.team}`}>{event.rule.team === 'messi' ? 'Messi' : 'Ronaldo'}</span> : 'Chưa gán'}</td><td><strong>{event.event.giftName || event.rule?.label || 'Chưa mapping'}</strong>{!recent && <small>{event.event.id}</small>}</td>{!recent && <td>{event.event.username || 'Không có dữ liệu'}</td>}<td className={event.rule?.action === 'break' ? 'ruby-text' : ''}>{event.rule ? event.rule.action === 'build' ? 'Xây' : 'Phá đối thủ' : '—'}</td>{!recent && <td>{number(event.quantityDelta)}</td>}<td className={event.brickDelta < 0 ? 'ruby-text' : 'success-text'}>{event.brickDelta > 0 ? '+' : ''}{number(event.brickDelta)}</td><td><span className="badge source-badge">{event.event.source.toUpperCase()}</span></td><td><span className={`event-status ${event.status}`}>{eventLabels[event.status] ?? event.status}</span></td>{!recent && <td>{event.reason}</td>}</tr>)}</tbody></table></div>{!rows.length && <p className="empty-state" role="status">{m.loading ? 'Đang tải lịch sử…' : 'Chưa có sự kiện trong trang này.'}</p>}</>;
}

export function Statistics({ model: m }: { model: AdminController }) {
  const summary = m.provider.summary;
  return <div className="view-stack"><section className="dashboard-section"><div className="section-heading"><h2>Tổng hợp theo nguồn</h2><span className="badge">Thống kê bền vững từ SQLite</span></div><div className="stats-columns">{(['mock', 'tikfinity'] as const).map((source) => {
    const s = m.stats?.[source];
    return <div key={source} className="stat-source"><h3>{source === 'mock' ? 'MOCK · thử nghiệm' : 'TikFinity · LIVE chưa xác minh'}</h3><dl className="detail-list"><div><dt>Tổng quà</dt><dd>{s ? number(s.giftQuantity) : '—'}</dd></div><div><dt>Quà áp dụng</dt><dd>{s ? number(s.appliedQuantity) : '—'}</dd></div><div><dt>Số xu đã xác minh</dt><dd>{s?.coinTotal == null ? 'Thiếu dữ liệu' : number(s.coinTotal)}</dd></div><div><dt>Doanh thu dự toán</dt><dd>{source === 'mock' ? 'Không tính thu nhập thật' : s?.estimatedNetVnd == null ? 'Thiếu dữ liệu' : `${number(s.estimatedNetVnd)} VNĐ`}</dd></div><div><dt>Thắng Messi / Ronaldo</dt><dd>{s ? `${number(s.wins.messi)} / ${number(s.wins.ronaldo)}` : '—'}</dd></div></dl></div>;
  })}</div></section><section className="dashboard-section"><div className="section-heading"><h2>Phiên nhận TikFinity local</h2><span className="badge">Không coi là phiên LIVE đã xác minh</span></div>
    <div className="summary-grid">{(['total', 'messi', 'ronaldo', 'unattributed'] as const).map((key) => { const s = summary?.[key]; return <div key={key}><h3>{({ total: 'Tổng phiên local', messi: 'Messi', ronaldo: 'Ronaldo', unattributed: 'Chưa gán phe' })[key]}</h3><strong>{s ? number(s.gifts) : '—'} <small>quà</small></strong><p>Xu: {s?.coinTotal == null ? 'Thiếu dữ liệu' : number(s.coinTotal)}</p><p>Ròng dự toán: {s?.estimatedNetVnd == null ? 'Thiếu dữ liệu' : `${number(s.estimatedNetVnd)} VNĐ`}</p><p className="help">Thiếu giá: {s ? number(s.missingCoinQuantity) : '—'} quà</p></div>; })}</div>
    {summary && !summary.coverageComplete && <p className="inline-note warning-text">Coverage chưa đủ (fixture/khoảng ngắt/payload lỗi); không báo thu nhập thật.</p>}
    <p className="help">Tỷ lệ hiện tại: {number(m.settings?.revenueVndPerCoin ?? 115)} VNĐ/xu thực nhận dự toán, không trừ thêm70%. Không quy số gạch thành xu. Thiếu coin/coverage giữ nguyên trạng thái thiếu dữ liệu; MOCK không cộng doanh thu.</p>
  </section></div>;
}
