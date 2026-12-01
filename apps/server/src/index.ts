import { startServer } from './server.ts';

try {
  const server = await startServer({ dev: process.argv.includes('--dev'),
    ...(process.env['GOAT_PORT'] ? { port: Number(process.env['GOAT_PORT']) } : {}),
    ...(process.env['GOAT_DB_PATH'] ? { databasePath: process.env['GOAT_DB_PATH'] } : {}) });
  console.log(`GOAT Tower Battle · Milestone 04 · http://127.0.0.1:${server.address.port}/admin`);
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    server.close().catch(() => { process.exitCode = 1; });
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  const code = error instanceof Error && 'code' in error ? error.code : undefined;
  console.error(code === 'EADDRINUSE'
    ? 'Port 3001 đang được sử dụng. Dừng tiến trình cũ rồi chạy lại.'
    : 'Không khởi động được server. Kiểm tra Node 24, config/defaults.json, quyền truy cập SQLite và chạy npm.cmd run build.');
  process.exitCode = 1;
}
