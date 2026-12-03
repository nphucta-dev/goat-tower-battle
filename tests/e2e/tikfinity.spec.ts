import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { WebSocketServer } from 'ws';
import type { AddressInfo } from 'node:net';
import { startServer } from '../../apps/server/src/server.ts';
import { fixtureGift } from '../fixtures/tikfinity.ts';
import { adminNav } from './admin-navigation.ts';
const qaDir = process.env['QA_ARTIFACT_DIR'] ?? 'docs/qa/05a-performance-baseline/regression';

test('TikFinity dashboard offline socket, manual mapping, counters and source controls', async ({ page }) => {
  test.setTimeout(40000);
  const fixture = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise<void>((resolve) => fixture.once('listening', resolve));
  const app = await startServer({ port: 0, databasePath: ':memory:', fixtureMode: true,
    tikfinityEndpoint: `ws://127.0.0.1:${(fixture.address() as AddressInfo).port}/` });
  try {
    const base = `http://127.0.0.1:${app.address.port}`;
    await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto(base + '/admin');
    await page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true }).click();
    const status = page.getByTestId('provider-state');
    await expect(status).toContainText('TIKFINITY');
    await page.getByRole('button', { name: 'Kết nối TikFinity', exact: true }).click();
    await expect(status).toHaveAttribute('data-socket-state', 'connected'); await expect(status).toContainText('LIVE: chưa xác minh');
    await expect(status).toContainText('FIXTURE OFFLINE');
    await expect(page.getByRole('button', { name: 'Kết nối TikFinity', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Chọn MOCK', exact: true }).click();
    await expect(status).toHaveAttribute('data-socket-state', 'disconnected');
    await expect(page.getByRole('button', { name: 'Kết nối TikFinity', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true }).click();
    await page.getByRole('button', { name: 'Kết nối TikFinity', exact: true }).click();
    await expect(status).toHaveAttribute('data-socket-state', 'connected');
    const send = (data: unknown) => { for (const client of fixture.clients) client.send(typeof data === 'string' ? data : JSON.stringify(data)); };
    // Start via API inside the same local browser, preserving Origin guards.
    await page.evaluate(async () => { await fetch('/api/round/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); });
    send(fixtureGift('browser-unmapped', { giftType: 0 }));
    await adminNav(page, 'TikFinity');
    await expect(page.getByRole('button', { name: 'Gán Gift ID 99000001', exact: true })).toBeVisible();
    await page.getByRole('combobox', { name: /Rule cho 99000001/ }).selectOption('messi_1');
    await page.getByRole('button', { name: 'Gán Gift ID 99000001', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Gán Gift ID 99000001', exact: true })).toHaveCount(0);
    send(fixtureGift('browser-applied', { giftType: 0, repeatCount: 10 }));
    await adminNav(page, 'Tổng quan');
    await expect(page.getByTestId('score-messi')).toHaveText('10');
    send(fixtureGift('browser-applied', { giftType: 0, repeatCount: 10 })); send('invalid json');
    await adminNav(page, 'TikFinity');
    await expect(page.locator('.provider-counters > div').filter({ hasText: 'Lỗi' }).locator('strong')).toHaveText('1');
    await expect(page.locator('.provider-counters > div').filter({ hasText: 'Trùng lặp' }).locator('strong')).toHaveText('1');
    await mkdir(qaDir, { recursive: true });
    await page.screenshot({ animations: 'disabled', path: `${qaDir}/provider-dashboard.png`, fullPage: true });
    await page.getByRole('button', { name: 'Ngắt kết nối', exact: true }).click();
    await expect(status).toHaveAttribute('data-socket-state', 'disconnected'); await expect(status).toContainText('TIKFINITY');
    await adminNav(page, 'Tổng quan');
    await page.getByRole('button', { name: 'Dừng trận', exact: true }).click();
    await page.getByRole('button', { name: 'Chọn MOCK', exact: true }).click();
    await expect(status).toContainText('MOCK');
    await page.setViewportSize({ width: 390, height: 693 });
    await page.screenshot({ animations: 'disabled', path: `${qaDir}/provider-mobile.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    if (!page.isClosed()) await page.goto('about:blank').catch(() => {});
    for (const c of fixture.clients) c.terminate(); await app.close();
    await new Promise<void>((resolve) => fixture.close(() => resolve()));
  }
});
