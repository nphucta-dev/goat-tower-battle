import { useEffect, useRef, useState } from 'react';
import type { AudioSettings } from '@goat/shared';
import { audioSchema } from '@goat/shared';
import { GameAudio, soundKeys } from '../audio';
import { AdminIcon } from './AdminIcon';
const labels = { build_single: 'Xây thường', build_combo: 'Combo xây', build_super: 'Siêu xây dựng', break_small: 'Phá nhỏ', break_large: 'Phá lớn', victory: 'Chiến thắng' };
export function AudioPanel({ active, settings: saved, onSaved }: { active: boolean; settings: AudioSettings | null; onSaved: (next: AudioSettings) => void }) {
  const [settings, setSettings] = useState<AudioSettings | null>(saved);
  const [message, setMessage] = useState('Chưa kích hoạt nghe thử');
  const [saving, setSaving] = useState(false);
  const dirty = useRef(false); const audio = useRef<GameAudio | null>(null);
  const activeRef = useRef(active); activeRef.current = active;
  useEffect(() => { if (saved && !dirty.current) setSettings(saved); }, [saved]);
  useEffect(() => {
    if (!active && audio.current) { audio.current.close(); audio.current = null; setMessage('Đã nhả quyền phát khi rời trang Âm thanh'); }
  }, [active]);
  useEffect(() => () => audio.current?.close(), []);
  if (!settings) return <section className="dashboard-section"><p role="status">Đang đọc cấu hình âm thanh…</p></section>;
  const change = (next: AudioSettings) => { dirty.current = true; setSettings(next); };
  return <div className="view-stack audio-view"><section className="dashboard-section"><div className="section-heading"><h2><AdminIcon name="audio" />Điều khiển âm lượng</h2><span className="badge">Cấu hình lưu trong SQLite</span></div><form onSubmit={(e) => {
    e.preventDefault(); if (saving) return; setSaving(true);
    void fetch('/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio: settings }) })
      .then(async (r) => { const body = await r.json() as { audio: unknown; error?: string }; if (!r.ok) throw new Error(`HTTP ${r.status}: ${body.error ?? 'Không lưu được âm thanh'}`); const next = audioSchema.parse(body.audio); dirty.current = false; setSettings(next); onSaved(next); setMessage('Đã lưu âm thanh'); })
      .catch((e: unknown) => setMessage(e instanceof Error ? e.message : 'Không lưu được âm thanh')).finally(() => setSaving(false));
  }}><fieldset disabled={saving}><legend className="sr-only">Cấu hình âm thanh</legend><div className="volume-grid"><label>Âm lượng tổng (Master Volume)<span className="volume-value">{settings.master}%</span><input aria-label="Âm lượng tổng (Master Volume)" type="range" min="0" max="100" value={settings.master} onChange={(e) => change({ ...settings, master: Number(e.target.value) })} /></label><label>Âm lượng hiệu ứng (Sound Effects Volume)<span className="volume-value">{settings.sfx}%</span><input aria-label="Âm lượng hiệu ứng (Sound Effects Volume)" type="range" min="0" max="100" value={settings.sfx} onChange={(e) => change({ ...settings, sfx: Number(e.target.value) })} /></label></div><div className="audio-toggles"><label className="checkbox-label"><input type="checkbox" checked={settings.muted} onChange={(e) => change({ ...settings, muted: e.target.checked })} /><span>Tắt tiếng (Mute)</span></label><label className="checkbox-label"><input type="checkbox" checked={settings.victory} onChange={(e) => change({ ...settings, victory: e.target.checked })} /><span>Âm thanh chiến thắng</span></label></div><button className="primary" type="submit">{saving ? 'Đang lưu…' : 'Lưu âm thanh'}</button></fieldset></form></section>
    <section className="dashboard-section"><div className="section-heading"><h2>Nghe thử hiệu ứng</h2><span className="badge">6 âm thanh tổng hợp</span></div><p className="help">Bấm nghe thử để cấp quyền audio. Chỉ một tab cùng origin/profile được phát. Rời mục Âm thanh sẽ dừng preview và nhả quyền; không ảnh hưởng âm thanh game đã cấu hình.</p><div className="audio-preview-grid">{soundKeys.map((key) => <button key={key} data-sound-key={key} onClick={() => { void (async () => {
      const player = audio.current ?? new GameAudio(); audio.current = player; player.configure(settings);
      const enabled = await player.enable();
      if (!activeRef.current || audio.current !== player) { player.close(); return; }
      if (enabled) { player.play(key); setMessage(`Nghe thử ${labels[key]}`); }
      else setMessage('Audio bị chặn hoặc tab khác đang giữ quyền phát');
    })(); }}><AdminIcon name={key === 'victory' ? 'trophy' : key.startsWith('break') ? 'battle' : 'audio'} /><span>{labels[key]}</span><AdminIcon name="play" size={16} /></button>)}</div><div className="audio-stop"><button onClick={() => { audio.current?.close(); audio.current = null; setMessage('Đã nhả quyền phát'); }}><AdminIcon name="stop" size={16} />Dừng nghe thử</button><p role="status">{message}</p></div></section>
  </div>;
}