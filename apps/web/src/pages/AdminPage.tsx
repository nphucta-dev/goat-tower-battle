import { useRef, useState } from 'react';
import { useAdminController } from './useAdminController';
import { AdminIcon } from './AdminIcon';
import type { IconName } from './AdminIcon';
import { AdminDialog } from './AdminDialog';
import { ActivityTable, BattleControl, Metric, Statistics, number, statusLabels } from './AdminBattle';
import { MappingView, RuleEditor } from './AdminMapping';
import { BackupView, HistoryView, SettingsView, TestingView } from './AdminViews';
import { AudioPanel } from './AudioPanel';
import { ProviderPanel, socketLabels } from './ProviderPanel';
import './admin.css';

const views = [
  { id: 'overview', name: 'Tổng quan', icon: 'overview', description: 'Điều hành trận đấu và theo dõi sự kiện.' },
  { id: 'battle', name: 'Trận đấu', icon: 'battle', description: 'Điều khiển trận đấu từ trạng thái chính thức của server.' },
  { id: 'tikfinity', name: 'TikFinity', icon: 'provider', description: 'Quản lý nguồn sự kiện và kết nối local.' },
  { id: 'mapping', name: 'Mapping quà', icon: 'gift', description: 'Quản lý kỹ năng và gán Gift ID đã xác minh.' },
  { id: 'testing', name: 'Thử nghiệm', icon: 'testing', description: 'Gửi quà MOCK, tách biệt doanh thu thật.' },
  { id: 'history', name: 'Lịch sử', icon: 'history', description: 'Tra cứu quà và trận đấu đã lưu trong SQLite.' },
  { id: 'statistics', name: 'Thống kê', icon: 'statistics', description: 'Số liệu theo nguồn và phạm vi nhận sự kiện.' },
  { id: 'audio', name: 'Âm thanh', icon: 'audio', description: 'Điều chỉnh âm lượng và nghe thử hiệu ứng.' },
  { id: 'settings', name: 'Cấu hình', icon: 'settings', description: 'Thiết lập gameplay, chuyển động và tỷ lệ dự toán.' },
  { id: 'backup', name: 'Sao lưu', icon: 'backup', description: 'Xuất và nhập cấu hình có xác nhận.' },
] as const satisfies ReadonlyArray<{ id: string; name: string; icon: IconName; description: string }>;
type View = typeof views[number]['id'];
function initialView(): View { return views.find((v) => `#${v.id}` === location.hash)?.id ?? 'overview'; }
function initialCollapsed() { try { return localStorage.getItem('goat.admin.sidebar') === 'collapsed'; } catch { return false; } }

export function AdminPage() {
  const m = useAdminController();
  const [view, setView] = useState<View>(initialView);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const current = views.find((v) => v.id === view)!;
  const navigate = (next: View) => { setView(next); setDrawer(false); history.replaceState(null, '', `#${next}`); };
  const navigation = () => <nav aria-label="Điều hướng quản trị">{views.map((v, index) => <div className="nav-entry" key={v.id}>{(index === 0 || index === 7) && <p className="nav-group">{index === 0 ? 'VẬN HÀNH' : 'HỆ THỐNG'}</p>}<button aria-label={v.name} title={v.name} aria-current={view === v.id ? 'page' : undefined} onClick={() => navigate(v.id)}><AdminIcon name={v.icon} /><span>{v.name}</span></button></div>)}</nav>;
  const stats = m.configuredSource ? m.stats?.[m.configuredSource] : null;
  return <div className={`admin dashboard ${collapsed ? 'sidebar-collapsed' : ''}`}>
    <a href="#admin-content" className="skip-link">Đến nội dung chính</a>
    <aside className="admin-sidebar"><div className="admin-brand"><AdminIcon name="trophy" size={34} /><div><strong>GOAT TOWER</strong><span>Control Center</span></div></div>{navigation()}<div className="sidebar-footer"><span className="local-label"><span className="status-dot" />LOCAL CONTROL</span><button aria-label={collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'} onClick={() => { setCollapsed(!collapsed); try { localStorage.setItem('goat.admin.sidebar', collapsed ? 'expanded' : 'collapsed'); } catch { /* UI preference only. */ } }}><AdminIcon name="collapse" /><span>Thu gọn sidebar</span></button></div></aside>
    <div className="admin-workspace"><header className="admin-topbar"><button className="mobile-menu icon-button" aria-label="Mở menu quản trị" onClick={() => setDrawer(true)}><AdminIcon name="menu" /></button><div className="page-title"><h1 ref={titleRef} tabIndex={-1}>{current.name}</h1><p>{current.description}</p></div><div className="topbar-status connection-strip"><span className={m.online ? 'backend-online' : 'warning-text'}><span className="status-dot" />{m.online ? 'Server online' : m.connection === 'connecting' ? 'Đang kết nối server' : 'Mất kết nối server'}</span><span className="badge" data-testid="configured-source">Nguồn cấu hình: {m.configuredSource?.toUpperCase() ?? 'Đang đọc'}</span><span className="topbar-round">{m.state ? statusLabels[m.state.status] : 'Chờ snapshot'}</span></div><div className="topbar-links"><a href="/game" aria-label="Mở game" target="_blank" rel="noopener noreferrer"><AdminIcon name="play" size={16} /><span>Mở game</span></a><a className="overlay-link" href="/overlay" aria-label="Mở overlay" target="_blank" rel="noopener noreferrer"><AdminIcon name="arrow" size={16} /><span>Mở overlay</span></a></div></header>
      <main id="admin-content" className="admin-content"><div className="dashboard-feedback" aria-live="polite">{m.busy && <p className="inline-note">Đang gửi yêu cầu…</p>}{m.notice && <p className="success inline-note">{m.notice}</p>}{m.error && <p role="alert" className="error inline-note">{m.error}</p>}{m.readError && <div role="alert" className="error inline-note"><span>{m.readError}</span><button onClick={m.retry}>Thử đọc lại</button></div>}</div>
      {view === 'overview' && <div className="view-stack overview-view"><div className="kpi-grid"><Metric icon="gift" label="Tổng số quà" value={stats ? number(stats.giftQuantity) : '—'} scope={`${m.configuredSource?.toUpperCase() ?? 'Đang đọc'} · toàn bộ lịch sử`} /><Metric icon="statistics" label="Ròng dự toán" value={m.configuredSource === 'mock' ? '—' : stats?.estimatedNetVnd == null ? 'Thiếu dữ liệu' : `${number(stats.estimatedNetVnd)} ₫`} scope={m.configuredSource === 'mock' ? 'MOCK không tính doanh thu thật' : 'TikFinity · cần đủ coin và coverage'} tone="success-tone" /><Metric icon="trophy" label="Tổng trận thắng" value={stats ? number(stats.wins.messi + stats.wins.ronaldo) : '—'} scope={`${m.configuredSource?.toUpperCase() ?? 'Đang đọc'} · trận có người thắng`} tone="warning-tone" /><Metric icon="provider" label="TikFinity local" value={socketLabels[m.provider.state?.socket ?? ''] ?? 'Đang đọc'} scope="Trạng thái WebSocket · LIVE chưa xác minh" /></div><div className="overview-grid"><BattleControl model={m} /><ProviderPanel model={m.provider} rules={m.rules} compact onDetails={() => navigate('tikfinity')} /></div><section className="dashboard-section"><div className="section-heading"><h2><AdminIcon name="history" />Hoạt động gần đây</h2><button className="text-button" onClick={() => { m.setOffset(0); navigate('history'); }}>Xem tất cả <AdminIcon name="arrow" size={16} /></button></div><p className="scope-line">Nguồn {m.historySource.toUpperCase()} · ba sự kiện trên trang lịch sử hiện tại</p><ActivityTable model={m} recent /></section></div>}
      {view === 'battle' && <div className="view-stack"><p className="scope-line">Nguồn cấu hình cho trận tiếp theo: <strong>{m.configuredSource?.toUpperCase() ?? 'Đang đọc'}</strong></p><BattleControl model={m} /></div>}
      {view === 'tikfinity' && <ProviderPanel model={m.provider} rules={m.rules} />}
      <div hidden={view !== 'mapping'}><MappingView model={m} /></div>
      <div hidden={view !== 'testing'}><TestingView model={m} active={view === 'testing'} /></div>
      <div hidden={view !== 'history'}><HistoryView model={m} /></div>
      {view === 'statistics' && <Statistics model={m} />}
      <div hidden={view !== 'audio'}><AudioPanel key={m.settingsKey} active={view === 'audio'} settings={m.settings?.audio ?? null} onSaved={(audio) => m.setSettings((s) => s ? { ...s, audio } : s)} /></div>
      <div hidden={view !== 'settings'}><SettingsView key={m.settingsKey} model={m} /></div>
      {view === 'backup' && <BackupView model={m} />}
      <footer className="admin-content-footer">GOAT Tower Battle V1.0 <span>04B · Admin Dashboard</span></footer></main></div>
    <AdminDialog open={drawer} title="Menu quản trị" drawer onClose={() => setDrawer(false)}>{navigation()}</AdminDialog><RuleEditor model={m} />
  </div>;
}
