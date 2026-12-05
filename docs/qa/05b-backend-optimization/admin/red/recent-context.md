# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: admin-polling.spec.ts >> 05B recent activity stays latest for configured source after history pagination and source changes
- Location: tests\e2e\admin-polling.spec.ts:43:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByRole('region', { name: 'Hoạt động gần đây', exact: true })
Expected substring: "MOCK latest receipt"
Received string:    "Thời gianPheQuà / ruleHành độngDelta gạchNguồnTrạng thái07:35:21MessiMOCK older pageXây0MOCKBỏ qua07:35:21MessiMOCK older pageXây0MOCKBỏ qua"
Timeout: 5000ms

Call log:
  - Expect "toContainText" getByRole('region', { name: 'Hoạt động gần đây', exact: true }) with timeout 5000ms
  - waiting for getByRole('region', { name: 'Hoạt động gần đây', exact: true })
    14 × locator resolved to <div tabindex="0" role="region" aria-busy="false" class="table-scroll" aria-label="Hoạt động gần đây">…</div>
       - unexpected value "Thời gianPheQuà / ruleHành độngDelta gạchNguồnTrạng thái07:35:21MessiMOCK older pageXây0MOCKBỏ qua07:35:21MessiMOCK older pageXây0MOCKBỏ qua"

```

```yaml
- region "Hoạt động gần đây":
  - table:
    - rowgroup:
      - row "Thời gian Phe Quà / rule Hành động Delta gạch Nguồn Trạng thái":
        - columnheader "Thời gian"
        - columnheader "Phe"
        - columnheader "Quà / rule"
        - columnheader "Hành động"
        - columnheader "Delta gạch"
        - columnheader "Nguồn"
        - columnheader "Trạng thái"
    - rowgroup:
      - row "07:35:21 Messi MOCK older page Xây 0 MOCK Bỏ qua":
        - cell "07:35:21"
        - cell "Messi"
        - cell "MOCK older page":
          - strong: MOCK older page
        - cell "Xây"
        - cell "0"
        - cell "MOCK"
        - cell "Bỏ qua"
      - row "07:35:21 Messi MOCK older page Xây 0 MOCK Bỏ qua":
        - cell "07:35:21"
        - cell "Messi"
        - cell "MOCK older page":
          - strong: MOCK older page
        - cell "Xây"
        - cell "0"
        - cell "MOCK"
        - cell "Bỏ qua"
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
  40 |   } finally { await page.goto('about:blank'); await app.close(); }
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
> 56 |     await expect(recent).toContainText('MOCK latest receipt');
     |                          ^ Error: expect(locator).toContainText(expected) failed
  57 |     await adminNav(page, 'Lịch sử');
  58 |     await page.getByLabel('Nguồn lịch sử', { exact: true }).selectOption('tikfinity');
  59 |     await adminNav(page, 'Tổng quan');
  60 |     await expect(recent).toContainText('MOCK latest receipt');
  61 |     await expect(recent.locator('tbody tr')).toHaveCount(3);
  62 |     await mkdir(dir, { recursive: true });
  63 |     await page.screenshot({ animations: 'disabled', path: `${dir}/recent-independent-history.png`, fullPage: true });
  64 |   } finally { await page.goto('about:blank'); await app.close(); }
  65 | });
  66 | 
```