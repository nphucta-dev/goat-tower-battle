import { mkdtempSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, test } from '@playwright/test';
import { startServer } from '../../apps/server/src/server.ts';
import { adminNav } from './admin-navigation.ts';

test('source response updates dashboard despite failed statistics; SQLite and snapshot agree', async ({ page }) => {
  const path = join(mkdtempSync(join(tmpdir(), 'goat-source-ui-')), 'state.sqlite');
  let app = await startServer({ port: 0, databasePath: path });
  const snapshots: unknown[] = []; const errors: string[] = [];
  const consoleMessages: { type: string; text: string }[] = [];
  const network: { path: string; method: string; status: number }[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleMessages.push({ type: m.type(), text: m.text() }); });
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname;
    if (['/api/provider/source', '/api/provider', '/api/settings', '/api/state', '/api/stats', '/api/provider/stats'].includes(path)) network.push({ path, method: r.request().method(), status: r.status() });
  });
  page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
    const data = JSON.parse(String(payload)) as { type: string; state?: unknown };
    if (data.type === 'game.snapshot') snapshots.push(data.state);
  }));
  // Inject only statistics faults. The actual source APIs and SQLite stay real.
  await page.route('**/api/provider/stats', (route) => route.fulfill({ status: 503, json: { error: 'QA statistics unavailable' } }));
  await page.route('**/api/stats', (route) => route.fulfill({ status: 503, json: { error: 'QA statistics unavailable' } }));
  try {
    let base = `http://127.0.0.1:${app.address.port}`;
    await page.goto(base + '/admin');
    const response = page.waitForResponse((r) => r.url().endsWith('/api/provider/source') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true }).click();
    const switched = await response;
    const evidence: Record<string, unknown> = { postStatus: switched.status(), postBody: await switched.json(), errors, consoleMessages, network };
    evidence['reads'] = await page.evaluate(async () => Object.fromEntries(await Promise.all(['/provider', '/settings', '/state'].map(async (p) => {
      const r = await fetch('/api' + p); return [p, { status: r.status, body: await r.json() }];
    }))));
    const db = new DatabaseSync(path, { readOnly: true });
    evidence['sqlite'] = db.prepare("SELECT json_extract(data,'$.provider') AS provider FROM settings WHERE id=1").get(); db.close();
    await page.waitForTimeout(1200); evidence['snapshots'] = snapshots;
    await mkdir('docs/qa/04b-admin-redesign', { recursive: true });
    await writeFile('docs/qa/04b-admin-redesign/stats-failure-evidence.json', JSON.stringify(evidence, null, 2));
    await page.screenshot({ animations: 'disabled', path: 'docs/qa/04b-admin-redesign/stats-failure.png', fullPage: true });
    expect(switched.status()).toBe(200);
    await expect(page.getByTestId('provider-state')).toContainText('TIKFINITY');
    await expect(page.locator('.connection-strip')).toContainText('TIKFINITY');
    await expect(page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.source-controls').screenshot({ animations: 'disabled', path: 'docs/qa/04b-admin-redesign/source-selected.png' });
    await expect(page.getByRole('button', { name: 'Kết nối TikFinity', exact: true })).toBeEnabled();
    expect(errors).toEqual([]);
    await page.reload(); await expect(page.getByTestId('provider-state')).toContainText('TIKFINITY');
    await page.goto('about:blank'); await app.close();
    app = await startServer({ port: 0, databasePath: path }); base = `http://127.0.0.1:${app.address.port}`;
    await page.goto(base + '/admin'); await expect(page.getByTestId('provider-state')).toContainText('TIKFINITY');
    await page.getByRole('button', { name: 'Chọn MOCK', exact: true }).click();
    await expect(page.getByTestId('provider-state')).toContainText('MOCK');
    await expect(page.getByRole('button', { name: 'Kết nối TikFinity', exact: true })).toBeDisabled();
  } finally { await page.goto('about:blank').catch(() => {}); await app.close(); }
});

test('source controls serialize clicks, reject stale polls and show409 reasons beside buttons', async ({ page, request }) => {
  test.setTimeout(60000);
  const app = await startServer({ port: 0, databasePath: ':memory:' });
  const base = `http://127.0.0.1:${app.address.port}`;
  let releasePoll = () => {}; let releasePost = () => {};
  try {
    await page.goto(base + '/admin');
    const mock = page.getByRole('button', { name: 'Chọn MOCK', exact: true });
    const live = page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true });
    const status = page.getByTestId('provider-state'); const feedback = page.getByTestId('source-feedback');
    await expect(mock).toHaveAttribute('aria-pressed', 'true');
    let pollHeld!: () => void; const held = new Promise<void>((resolve) => { pollHeld = resolve; });
    let hold = true;
    await page.route('**/api/provider', async (route) => {
      const response = await route.fetch();
      if (hold) { hold = false; pollHeld(); await new Promise<void>((resolve) => { releasePoll = resolve; }); }
      await route.fulfill({ response });
    });
    await held;
    let writes = 0;
    let postHeld!: () => void; const postReady = new Promise<void>((resolve) => { postHeld = resolve; });
    await page.route('**/api/provider/source', async (route) => {
      writes++; const response = await route.fetch();
      await new Promise<void>((resolve) => { releasePost = resolve; postHeld(); }); await route.fulfill({ response });
    });
    await page.getByRole('group', { name: 'Chọn nguồn cấu hình' }).evaluate((group) => {
      const b = group.querySelectorAll('button'); b[1]!.click(); b[0]!.click(); b[1]!.click();
    });
    await expect(feedback).toContainText('Đang gửi'); await expect(mock).toBeDisabled(); await expect(live).toBeDisabled();
    await postReady; expect(writes).toBe(1); releasePost();
    await expect(status).toContainText('TIKFINITY'); await expect(live).toHaveAttribute('aria-pressed', 'true');
    releasePoll(); await page.waitForTimeout(150);
    await expect(status).toContainText('TIKFINITY'); await expect(live).toHaveAttribute('aria-pressed', 'true');
    await page.unroute('**/api/provider/source'); await page.unroute('**/api/provider');
    await live.click(); await expect(feedback).toContainText('Nguồn hiện tại là TIKFINITY');
    await mock.click(); await expect(mock).toHaveAttribute('aria-pressed', 'true');
    const send = page.getByRole('button', { name: 'Gửi quà MOCK', exact: true });
    const expectMock = async (enabled: boolean) => {
      await adminNav(page, 'Thử nghiệm');
      if (enabled) await expect(send).toBeEnabled(); else await expect(send).toBeDisabled();
      await adminNav(page, 'Tổng quan');
    };
    const sendMock = async () => { await adminNav(page, 'Thử nghiệm'); await send.click(); await adminNav(page, 'Tổng quan'); };
    await adminNav(page, 'Thử nghiệm');
    await page.getByRole('combobox', { name: /Rule thứ nhất/ }).selectOption('messi_1');
    await expect(send).toBeDisabled(); // IDLE.
    await adminNav(page, 'Tổng quan');
    await page.getByRole('button', { name: 'Bắt đầu trận', exact: true }).click(); await expectMock(true);
    await live.click(); await expect(feedback).toContainText('HTTP 409'); await expect(feedback).toContainText('Stop the active round');
    await expect(feedback).toContainText('Dừng trận'); await expect(mock).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ animations: 'disabled', path: 'docs/qa/04b-admin-redesign/guard409.png', fullPage: true });
    await page.locator('.source-controls').screenshot({ path: 'docs/qa/04b-admin-redesign/guard409-controls.png' });
    await page.getByRole('button', { name: 'Tạm dừng', exact: true }).click(); await expectMock(false);
    await live.click(); await expect(feedback).toContainText('HTTP 409');
    await page.getByRole('button', { name: 'Dừng trận', exact: true }).click();
    await live.click(); await expect(live).toHaveAttribute('aria-pressed', 'true'); await expectMock(false);
    await expect(page.getByRole('button', { name: 'Kết nối TikFinity', exact: true })).toBeEnabled();
    const r = await request.get(base + '/api/state'); expect((await r.json()).round.bricks).toEqual({ messi: 0, ronaldo: 0 });
    const settings = async (autoNext: boolean) => {
      const r = await request.patch(base + '/api/settings', { headers: { Origin: base }, data: { targetBricks: 1, initialBricks: 0, autoNext, celebrationMs: 60000 } });
      expect(r.ok()).toBeTruthy();
    };
    await mock.click(); await expect(mock).toHaveAttribute('aria-pressed', 'true'); await settings(false);
    await page.getByRole('button', { name: 'Bắt đầu trận', exact: true }).click(); await expectMock(true); await sendMock();
    await expect(page.locator('.state-label')).toHaveText('Đã có người thắng'); await expectMock(false);
    await live.click(); await expect(live).toHaveAttribute('aria-pressed', 'true'); // FINISHED, no auto-next.
    await mock.click(); await expect(mock).toHaveAttribute('aria-pressed', 'true'); await settings(true);
    await page.getByRole('button', { name: 'Bắt đầu trận', exact: true }).click(); await expectMock(true); await sendMock();
    await expect(page.locator('.state-label')).toHaveText('Đã có người thắng');
    await live.click(); await expect(feedback).toContainText('HTTP 409'); // Pending auto-next stays protected.
    await page.getByRole('button', { name: 'Dừng trận', exact: true }).click();
    await live.click(); await expect(live).toHaveAttribute('aria-pressed', 'true');
    await page.setViewportSize({ width: 390, height: 693 });
    await page.screenshot({ animations: 'disabled', path: 'docs/qa/04b-admin-redesign/source-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally { releasePost(); releasePoll(); await page.goto('about:blank').catch(() => {}); await app.close(); }
});

test('stopped round keeps its history source while configured source updates across admin', async ({ page, request }) => {
  const app = await startServer({ port: 0, databasePath: ':memory:' });
  const base = `http://127.0.0.1:${app.address.port}`;
  try {
    for (const p of ['/round/start', '/round/stop']) {
      const r = await request.post(base + '/api' + p, { headers: { Origin: base }, data: {} }); expect(r.ok()).toBeTruthy();
    }
    await page.goto(base + '/admin');
    await page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true }).click();
    await expect(page.getByTestId('provider-state')).toContainText('TIKFINITY');
    await mkdir('docs/qa/04b-admin-redesign', { recursive: true });
    await page.screenshot({ animations: 'disabled', path: 'docs/qa/04b-admin-redesign/stopped-round.png', fullPage: true });
    await expect(page.locator('.connection-strip')).toContainText('TIKFINITY');
    await expect(page.getByTestId('round-source')).toContainText('MOCK');
    const state = await (await request.get(base + '/api/state')).json();
    expect(state.source).toBe('mock'); expect(state.round.source).toBe('mock');
    expect((await (await request.get(base + '/api/settings')).json()).provider).toBe('tikfinity');
  } finally { await page.goto('about:blank').catch(() => {}); await app.close(); }
});
