import { defineConfig } from '@playwright/test';
const port = process.env['QA_PORT'] ?? '3001';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: 'chromium',
    channel: process.env['PLAYWRIGHT_CHANNEL'] ?? 'msedge',
    headless: true,
    screenshot: 'only-on-failure',
  },
  webServer: {
    env: { GOAT_DB_PATH: ':memory:', GOAT_PORT: port },
    command: process.env['QA_DEV'] === '1' ? 'npm run dev' : 'npm start',
    url: `http://127.0.0.1:${port}/api/status`,
    reuseExistingServer: false,
    timeout: 45_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
