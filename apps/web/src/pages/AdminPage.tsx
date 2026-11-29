import { useEffect, useState } from 'react';
import { bootstrapStatusSchema, type BootstrapStatus } from '@goat/shared';

export function AdminPage() {
  const [status, setStatus] = useState<BootstrapStatus>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/status', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Status unavailable');
        setStatus(bootstrapStatusSchema.parse(await response.json() as unknown));
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, []);

  return <main className="admin">
    <p className="eyebrow">GOAT TOWER BATTLE V1.0 · LOCAL</p>
    <h1>Khởi tạo môi trường</h1>
    <p className="intro">Milestone 00 — Bootstrap</p>
    <section className="panel" aria-labelledby="runtime-title">
      <h2 id="runtime-title">Trạng thái hệ thống</h2>
      <p role="status">{error ? 'Không đọc được trạng thái server. Hãy tải lại trang.' : status ? 'Server localhost sẵn sàng' : 'Đang kiểm tra server…'}</p>
      {status && <dl>
        <div><dt>Node.js</dt><dd>{status.nodeVersion}</dd></div>
        <div><dt>SQLite</dt><dd>{status.sqliteVersion} · driver sẵn sàng</dd></div>
        <div><dt>Nguồn sự kiện</dt><dd>Chưa kết nối</dd></div>
      </dl>}
    </section>
    <nav aria-label="Màn hình bootstrap">
      <a href="/game">Mở màn hình game <span aria-hidden="true">↗</span></a>
      <a href="/overlay">Mở overlay 1080 × 1920 <span aria-hidden="true">↗</span></a>
    </nav>
    <p className="note">Đây là skeleton kỹ thuật. Game Core và SQLite đã có qua API backend; điều khiển admin và tài nguyên đồ họa sẽ được triển khai ở các milestone tương ứng.</p>
  </main>;
}
