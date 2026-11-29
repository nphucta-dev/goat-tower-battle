import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('admin, Phaser game and overlay load locally without browser errors', async ({ page }) => {
  const errors: string[] = [];
  const mode = process.env['QA_DEV'] === '1' ? 'dev' : 'production';
  const artifacts = 'docs/qa/01-core';
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:3001/') && !request.url().startsWith('data:')) {
      errors.push(`Non-local request: ${request.url()}`);
    }
  });
  await mkdir(artifacts, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Khởi tạo môi trường' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Server localhost sẵn sàng');
  await expect(page.getByText('Chưa kết nối', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Mở màn hình game' }).focus();
  await expect(page.getByRole('link', { name: 'Mở màn hình game' })).toBeFocused();
  await page.screenshot({ path: `${artifacts}/${mode}-admin.png`, fullPage: true });
  await page.getByRole('link', { name: 'Mở màn hình game' }).click();
  await expect(page).toHaveURL('/game');
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveAttribute('data-scene', 'bootstrap');
  await expect(page.locator('canvas')).toHaveAttribute('data-phaser-version', '3.90.0');
  await expect(page.locator('canvas')).toHaveAttribute('data-renderer', 'webgl');
  await page.screenshot({ path: `${artifacts}/${mode}-game.png`, fullPage: true });

  for (const viewport of [{ width: 1080, height: 1920 }, { width: 390, height: 693 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/overlay');
    const canvas = page.locator('canvas');
    await expect(canvas).toHaveAttribute('data-scene', 'bootstrap');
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
