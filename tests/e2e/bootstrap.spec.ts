import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
const qaDir = process.env['QA_ARTIFACT_DIR'] ?? 'docs/qa/05a-performance-baseline/regression';

test('admin, Phaser game and overlay load locally without browser errors', async ({ page }) => {
  const errors: string[] = [];
  const mode = process.env['QA_DEV'] === '1' ? 'dev' : 'production';
  const artifacts = qaDir;
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  page.on('request', (request) => {
    if (!request.url().startsWith(`http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}/`) && !request.url().startsWith('data:')
      && !request.url().startsWith(`blob:http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}/`)) {
      errors.push(`Non-local request: ${request.url()}`);
    }
  });
  await mkdir(artifacts, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Tổng quan', exact: true })).toBeVisible();
  expect(await page.evaluate(() => '__goatBenchmark' in window)).toBe(false);
  await page.locator('a[href="/game"]').first().focus();
  await expect(page.locator('a[href="/game"]').first()).toBeFocused();
  await page.screenshot({ path: `${artifacts}/${mode}-admin.png`, fullPage: true });
  const popupReady = page.waitForEvent('popup');
  await page.locator('a[href="/game"]').first().click();
  const popup = await popupReady; await popup.waitForURL('**/game'); await popup.close();
  await page.goto('/game');
  await expect(page).toHaveURL('/game');
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveAttribute('data-scene', 'play');
  await expect(page.locator('canvas')).toHaveAttribute('data-phaser-version', '3.90.0');
  expect(await page.evaluate(() => '__goatBenchmark' in window)).toBe(false);
  await expect(page.locator('canvas')).toHaveAttribute('data-renderer', 'webgl');
  await page.screenshot({ path: `${artifacts}/${mode}-game.png`, fullPage: true });

  for (const viewport of [{ width: 1080, height: 1920 }, { width: 390, height: 693 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/overlay');
    const canvas = page.locator('canvas');
    await expect(canvas).toHaveAttribute('data-scene', 'play');
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(canvas).toHaveAttribute('width', '1080');
    await expect(canvas).toHaveAttribute('height', '1920');
    const bounds = await canvas.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds!.height).toBeLessThanOrEqual(viewport.height);
    expect(bounds!.width / bounds!.height).toBeCloseTo(1080 / 1920, 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: `${artifacts}/${mode}-overlay-${viewport.width}x${viewport.height}.png` });
  }
  expect(errors).toEqual([]);
});
