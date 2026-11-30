import { useEffect, useRef, useState } from 'react';
import type { AudioSettings } from '@goat/shared';
import { audioSchema } from '@goat/shared';
import { GameAudio, soundKeys } from '../audio';

export function AudioPanel() {
  const [settings, setSettings] = useState<AudioSettings | null>(null);
  const [message, setMessage] = useState('Chưa kích hoạt nghe thử');
  const audio = useRef<GameAudio | null>(null);
  useEffect(() => {
    audio.current = new GameAudio();
    void fetch('/api/settings').then((r) => r.json()).then((s: { audio: unknown }) => setSettings(audioSchema.parse(s.audio))).catch(() => setMessage('Không đọc được cấu hình âm thanh'));
    return () => audio.current?.close();
  }, []);
  if (!settings) return <p>{message}</p>;
  return <section className="dashboard-section"><h2>Âm thanh</h2><form onSubmit={(e) => {
    e.preventDefault();
    void fetch('/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio: settings }) })
      .then((r) => { if (!r.ok) throw new Error(); setMessage('Đã lưu âm thanh'); }).catch(() => setMessage('Không lưu được âm thanh'));
  }}>
    <label>Âm lượng tổng (Master Volume) {settings.master}%<input type="range" min="0" max="100" value={settings.master} onChange={(e) => setSettings({ ...settings, master: Number(e.target.value) })} /></label>
    <label>Âm lượng hiệu ứng (Sound Effects Volume) {settings.sfx}%<input type="range" min="0" max="100" value={settings.sfx} onChange={(e) => setSettings({ ...settings, sfx: Number(e.target.value) })} /></label>
    <label><input type="checkbox" checked={settings.muted} onChange={(e) => setSettings({ ...settings, muted: e.target.checked })} />Tắt tiếng (Mute)</label>
    <label><input type="checkbox" checked={settings.victory} onChange={(e) => setSettings({ ...settings, victory: e.target.checked })} />Âm thanh chiến thắng</label>
    <button>Lưu âm thanh</button>
  </form><p>Chỉ một tab được phát âm thanh. Đóng tab game/overlay đang bật âm thanh để nghe thử ở đây.</p>
    {soundKeys.map((key) => <button key={key} onClick={() => { void (async () => {
      const player = audio.current!; player.configure(settings);
      if (await player.enable()) { player.play(key); setMessage(`Nghe thử ${key}`); }
      else setMessage('Audio bị chặn hoặc tab khác đang giữ quyền phát');
    })(); }}>{key}</button>)}<button onClick={() => { audio.current?.close(); audio.current = new GameAudio(); setMessage('Đã nhả quyền phát'); }}>Dừng nghe thử</button>
    <p role="status">{message}</p></section>;
}
