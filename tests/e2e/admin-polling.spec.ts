import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { startServer } from '../../apps/server/src/server.ts';
import { adminNav } from './admin-navigation.ts';

const dir = 'docs/qa/05b-backend-optimization/admin';

test('05B admin reads only visible data and pauses nonessential hidden browser reads', async ({ page, request }) => {
  const app = await startServer({ port: 0, databasePath: ':memory:' });
  const base = `http://127.0.0.1:${app.address.port}`;
  const paths: string[] = [];
  page.on('request', (r) => { if (r.method() === 'GET' && new URL(r.url()).pathname.startsWith('/api/')) paths.push(new URL(r.url()).pathname); });
  try {
    await page.goto(base + '/admin');
    await expect(page.getByTestId('configured-source')).toContainText('MOCK');
    await page.waitForTimeout(3200);
    await mkdir(dir, { recursive: true });
    await writeFile(`${dir}/visible-request-counts.json`, JSON.stringify(paths, null, 2));
    expect(paths.filter((p) => p === '/api/provider/unmapped')).toHaveLength(0);
    expect(paths.filter((p) => p === '/api/provider/stats')).toHaveLength(0);
    expect(paths.filter((p) => p === '/api/rounds')).toHaveLength(0);
    await adminNav(page, 'Lịch sử');
    await expect.poll(() => paths.filter((p) => p === '/api/events').length).toBeGreaterThan(1);
    expect(paths.filter((p) => p === '/api/rounds')).toHaveLength(0);
    await page.getByRole('tab', { name: 'Lịch sử trận đấu', exact: true }).click();
    await expect.poll(() => paths.filter((p) => p === '/api/rounds').length).toBeGreaterThan(0);
    await adminNav(page, 'TikFinity');
    await expect.poll(() => paths.filter((p) => p === '/api/provider/unmapped').length).toBeGreaterThan(0);
    await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: true }));
    await page.waitForTimeout(400);
    const hiddenStart = paths.length;
    await page.waitForTimeout(2200);
    expect(paths.slice(hiddenStart).filter((p) => p !== '/api/provider')).toEqual([]);
    // The control connection and authoritative snapshots remain alive while hidden.
    expect((await request.post(base + '/api/provider/source', { headers: { Origin: base }, data: { source: 'tikfinity' } })).ok()).toBeTruthy();
    await expect(page.getByTestId('configured-source')).toContainText('TIKFINITY');
    await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: false }));
    await page.waitForTimeout(1200);
    await page.screenshot({ animations: 'disabled', path: `${dir}/visible-provider.png`, fullPage: true });
  } finally { await page.goto('about:blank').catch(() => {}); await app.close(); }
});

test('05B recent activity stays latest for configured source after history pagination and source changes', async ({ page, request }) => {
  const app = await startServer({ port: 0, databasePath: ':memory:' });
  const base = `http://127.0.0.1:${app.address.port}`;
  const post = async (path: string, data: unknown) => { expect((await request.post(base + '/api' + path, { headers: { Origin: base }, data })).ok()).toBeTruthy(); };
  try {
    for (let i = 0; i < 21; i++) await post('/mock/event', { ruleId: 'messi_1', id: `old-${i}`, giftName: 'MOCK older page' });
    await post('/mock/event', { ruleId: 'ronaldo_1', id: 'latest', giftName: 'MOCK latest receipt' });
    await page.goto(base + '/admin#history');
    await expect(page.getByRole('region', { name: 'Lịch sử quà', exact: true })).toContainText('MOCK latest receipt');
    await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Lịch sử quà', exact: true })).not.toContainText('MOCK latest receipt');
    await adminNav(page, 'Tổng quan');
    const recent = page.getByRole('region', { name: 'Hoạt động gần đây', exact: true });
    await expect(recent).toContainText('MOCK latest receipt');
    await adminNav(page, 'Lịch sử');
    await page.getByRole('combobox', { name: /Nguồn lịch sử/ }).selectOption('tikfinity');
    await adminNav(page, 'Tổng quan');
    await expect(recent).toContainText('MOCK latest receipt');
    await expect(recent.locator('tbody tr')).toHaveCount(3);
    await mkdir(dir, { recursive: true });
    await page.screenshot({ animations: 'disabled', path: `${dir}/recent-independent-history.png`, fullPage: true });
  } finally { await page.goto('about:blank').catch(() => {}); await app.close(); }
});

test('05B failed recent read after configured source switch never labels old-source rows as new source', async ({ page, request }) => {
  const app = await startServer({ port: 0, databasePath: ':memory:' });
  const base = `http://127.0.0.1:${app.address.port}`;
  try {
    expect((await request.post(base + '/api/mock/event', { headers: { Origin: base }, data: { ruleId: 'messi_1', giftName: 'MOCK previous source' } })).ok()).toBeTruthy();
    await page.goto(base + '/admin');
    const recent = page.getByRole('region', { name: 'Hoạt động gần đây', exact: true });
    await expect(recent).toContainText('MOCK previous source');
    await page.route('**/api/events?*', (route) => new URL(route.request().url()).searchParams.get('source') === 'tikfinity'
      ? route.fulfill({ status: 503, json: { error: 'QA recent unavailable' } }) : route.continue());
    await page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true }).click();
    await expect(page.getByTestId('configured-source')).toContainText('TIKFINITY');
    await expect(page.getByRole('alert').filter({ hasText: '/events?' })).toBeVisible();
    await expect(recent.locator('tbody tr')).toHaveCount(0);
    await expect(recent).not.toContainText('MOCK previous source');
    await page.screenshot({ animations: 'disabled', path: `${dir}/recent-source-error.png`, fullPage: true });
  } finally { await page.goto('about:blank').catch(() => {}); await app.close(); }
});

test('05B audio save fences older settings reads without rolling back the saved slider', async ({ page, request }) => {
  const app = await startServer({ port: 0, databasePath: ':memory:' });
  const base = `http://127.0.0.1:${app.address.port}`;
  let release = () => {};
  try {
    await page.clock.install();
    await page.goto(base + '/admin#audio');
    const master = page.getByLabel('Âm lượng tổng (Master Volume)', { exact: true });
    await expect(master).toHaveValue('70');
    let ready!: () => void; const held = new Promise<void>((resolve) => { ready = resolve; });
    let hold = true;
    await page.route('**/api/settings', async (route) => {
      if (route.request().method() !== 'GET' || !hold) { await route.continue(); return; }
      hold = false; const response = await route.fetch();
      ready(); await new Promise<void>((resolve) => { release = resolve; });
      await route.fulfill({ response }).catch(() => {});
    });
    // Trigger the existing settings TTL without a real15-second test delay.
    await page.clock.fastForward(16000); await held;
    await master.fill('43');
    await page.getByRole('button', { name: 'Lưu âm thanh', exact: true }).click();
    await expect(page.getByText('Đã lưu âm thanh', { exact: true })).toBeVisible();
    const oldRead = page.waitForResponse((r) => r.url().endsWith('/api/settings') && r.request().method() === 'GET');
    release(); await oldRead;
    await page.clock.runFor(100);
    await expect(master).toHaveValue('43');
    expect((await (await request.get(base + '/api/settings')).json()).audio.master).toBe(43);
  } finally { release(); await page.goto('about:blank').catch(() => {}); await app.close(); }
});
