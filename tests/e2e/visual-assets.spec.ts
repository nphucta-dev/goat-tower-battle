import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('03A partial assets load separately; static header and two portrait screenshots', async ({ page, request }) => {
  const base = 'http://127.0.0.1:3001';
  for (const [path, data, method] of [
    ['/round/reset', { confirm: true }, 'POST'],
    ['/settings', { targetBricks: 10000, initialBricks: 3, autoNext: false }, 'PATCH'],
    ['/round/start', {}, 'POST'],
  ] as const) {
    const response = await request.fetch(`${base}/api${path}`, { method, headers: { Origin: base }, data });
    expect(response.ok()).toBeTruthy();
  }
  const errors: string[] = [];
  const loaded = new Set<string>();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().includes('/assets/03a/')) { expect(response.status()).toBe(200); loaded.add(response.url().split('/').pop()!); }
  });
  await page.setViewportSize({ width: 1080, height: 1920 });
  await page.goto('/overlay');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-scene', 'play');
  await expect(canvas).toHaveAttribute('data-messi-score', '3');
  expect([...loaded].sort()).toEqual(['glass.png', 'hud.png', 'pedestal.png', 'stadium.png']);
  await mkdir('docs/qa/03a-visual', { recursive: true });
  await page.screenshot({ path: 'docs/qa/03a-visual/overlay-1080x1920.png' });
  const header = await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 780 } });
  const rightCamera = await canvas.getAttribute('data-ronaldo-camera');
  await request.post(`${base}/api/mock/event`, { headers: { Origin: base }, data: { ruleId: 'messi_2' } });
  await expect(canvas).toHaveAttribute('data-messi-score', '13');
  await expect(canvas).toHaveAttribute('data-animating', 'false');
  expect(await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 780 } })).toEqual(header);
  expect(await canvas.getAttribute('data-ronaldo-camera')).toBe(rightCamera);
  await page.setViewportSize({ width: 390, height: 693 });
  await page.screenshot({ path: 'docs/qa/03a-visual/overlay-390x693.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});
