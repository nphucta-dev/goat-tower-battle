# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: admin-polling.spec.ts >> 05B failed recent read after configured source switch never labels old-source rows as new source
- Location: tests\e2e\admin-polling.spec.ts:67:1

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  getByRole('region', { name: 'Hoạt động gần đây', exact: true }).locator('tbody tr')
Expected: 0
Received: 1
Timeout:  5000ms

Call log:
  - Expect "toHaveCount" getByRole('region', { name: 'Hoạt động gần đây', exact: true }).locator('tbody tr') with timeout 5000ms
  - waiting for getByRole('region', { name: 'Hoạt động gần đây', exact: true }).locator('tbody tr')
    14 × locator resolved to 1 element
       - unexpected value "1"

```

# Test source

```ts
  1  | import { mkdir, writeFile } from 'node:fs/promises';
  2  | import { expect, test } from '@playwright/test';
  3  | import { startServer } from '../../apps/server/src/server.ts';
  4  | import { adminNav } from './admin-navigation.ts';
  5  | 
  6  | const dir = 'docs/qa/05b-backend-optimization/admin';
  7  | 
  8  | test('05B admin reads only visible data and pauses nonessential hidden browser reads', async ({ page, request }) => {
  9  |   const app = await startServer({ port: 0, databasePath: ':memory:' });
  10 |   const base = `http://127.0.0.1:${app.address.port}`;
  11 |   const paths: string[] = [];
  12 |   page.on('request', (r) => { if (r.method() === 'GET' && new URL(r.url()).pathname.startsWith('/api/')) paths.push(new URL(r.url()).pathname); });
  13 |   try {
  14 |     await page.goto(base + '/admin');
  15 |     await expect(page.getByTestId('configured-source')).toContainText('MOCK');
  16 |     await page.waitForTimeout(3200);
  17 |     await mkdir(dir, { recursive: true });
  18 |     await writeFile(`${dir}/visible-request-counts.json`, JSON.stringify(paths, null, 2));
  19 |     expect(paths.filter((p) => p === '/api/provider/unmapped')).toHaveLength(0);
  20 |     expect(paths.filter((p) => p === '/api/provider/stats')).toHaveLength(0);
  21 |     expect(paths.filter((p) => p === '/api/rounds')).toHaveLength(0);
  22 |     await adminNav(page, 'Lịch sử');
  23 |     await expect.poll(() => paths.filter((p) => p === '/api/events').length).toBeGreaterThan(1);
  24 |     expect(paths.filter((p) => p === '/api/rounds')).toHaveLength(0);
  25 |     await page.getByRole('tab', { name: 'Lịch sử trận đấu', exact: true }).click();
  26 |     await expect.poll(() => paths.filter((p) => p === '/api/rounds').length).toBeGreaterThan(0);
  27 |     await adminNav(page, 'TikFinity');
  28 |     await expect.poll(() => paths.filter((p) => p === '/api/provider/unmapped').length).toBeGreaterThan(0);
  29 |     await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: true }));
  30 |     await page.waitForTimeout(400);
  31 |     const hiddenStart = paths.length;
  32 |     await page.waitForTimeout(2200);
  33 |     expect(paths.slice(hiddenStart).filter((p) => p !== '/api/provider')).toEqual([]);
  34 |     // The control connection and authoritative snapshots remain alive while hidden.
  35 |     expect((await request.post(base + '/api/provider/source', { headers: { Origin: base }, data: { source: 'tikfinity' } })).ok()).toBeTruthy();
  36 |     await expect(page.getByTestId('configured-source')).toContainText('TIKFINITY');
  37 |     await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: false }));
  38 |     await page.waitForTimeout(1200);
  39 |     await page.screenshot({ animations: 'disabled', path: `${dir}/visible-provider.png`, fullPage: true });
  40 |   } finally { await page.goto('about:blank').catch(() => {}); await app.close(); }
  41 | });
  42 | 
  43 | test('05B recent activity stays latest for configured source after history pagination and source changes', async ({ page, request }) => {
  44 |   const app = await startServer({ port: 0, databasePath: ':memory:' });
  45 |   const base = `http://127.0.0.1:${app.address.port}`;
  46 |   const post = async (path: string, data: unknown) => { expect((await request.post(base + '/api' + path, { headers: { Origin: base }, data })).ok()).toBeTruthy(); };
  47 |   try {
  48 |     for (let i = 0; i < 21; i++) await post('/mock/event', { ruleId: 'messi_1', id: `old-${i}`, giftName: 'MOCK older page' });
  49 |     await post('/mock/event', { ruleId: 'ronaldo_1', id: 'latest', giftName: 'MOCK latest receipt' });
  50 |     await page.goto(base + '/admin#history');
  51 |     await expect(page.getByRole('region', { name: 'Lịch sử quà', exact: true })).toContainText('MOCK latest receipt');
  52 |     await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
  53 |     await expect(page.getByRole('region', { name: 'Lịch sử quà', exact: true })).not.toContainText('MOCK latest receipt');
  54 |     await adminNav(page, 'Tổng quan');
  55 |     const recent = page.getByRole('region', { name: 'Hoạt động gần đây', exact: true });
  56 |     await expect(recent).toContainText('MOCK latest receipt');
  57 |     await adminNav(page, 'Lịch sử');
  58 |     await page.getByRole('combobox', { name: /Nguồn lịch sử/ }).selectOption('tikfinity');
  59 |     await adminNav(page, 'Tổng quan');
  60 |     await expect(recent).toContainText('MOCK latest receipt');
  61 |     await expect(recent.locator('tbody tr')).toHaveCount(3);
  62 |     await mkdir(dir, { recursive: true });
  63 |     await page.screenshot({ animations: 'disabled', path: `${dir}/recent-independent-history.png`, fullPage: true });
  64 |   } finally { await page.goto('about:blank').catch(() => {}); await app.close(); }
  65 | });
  66 | 
  67 | test('05B failed recent read after configured source switch never labels old-source rows as new source', async ({ page, request }) => {
  68 |   const app = await startServer({ port: 0, databasePath: ':memory:' });
  69 |   const base = `http://127.0.0.1:${app.address.port}`;
  70 |   try {
  71 |     expect((await request.post(base + '/api/mock/event', { headers: { Origin: base }, data: { ruleId: 'messi_1', giftName: 'MOCK previous source' } })).ok()).toBeTruthy();
  72 |     await page.goto(base + '/admin');
  73 |     const recent = page.getByRole('region', { name: 'Hoạt động gần đây', exact: true });
  74 |     await expect(recent).toContainText('MOCK previous source');
  75 |     await page.route('**/api/events?*', (route) => new URL(route.request().url()).searchParams.get('source') === 'tikfinity'
  76 |       ? route.fulfill({ status: 503, json: { error: 'QA recent unavailable' } }) : route.continue());
  77 |     await page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true }).click();
  78 |     await expect(page.getByTestId('configured-source')).toContainText('TIKFINITY');
  79 |     await expect(page.getByRole('alert').filter({ hasText: '/events?' })).toBeVisible();
> 80 |     await expect(recent.locator('tbody tr')).toHaveCount(0);
     |                                              ^ Error: expect(locator).toHaveCount(expected) failed
  81 |     await expect(recent).not.toContainText('MOCK previous source');
  82 |     await page.screenshot({ animations: 'disabled', path: `${dir}/recent-source-error.png`, fullPage: true });
  83 |   } finally { await page.goto('about:blank').catch(() => {}); await app.close(); }
  84 | });
  85 | 
```