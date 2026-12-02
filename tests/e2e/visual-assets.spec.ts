import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('bottom glass rests on its own pedestal while building and breaking', async ({ page, request }) => {
  const base = `http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}`;
  const api = async (path: string, data: unknown = {}, method = 'POST') => {
    const response = await request.fetch(`${base}/api${path}`, { method, headers: { Origin: base }, data });
    expect(response.ok()).toBeTruthy();
  };
  await api('/round/reset', { confirm: true });
  await api('/settings', { targetBricks: 100000, initialBricks: 3, autoNext: false }, 'PATCH');
  await api('/round/start');
  await page.setViewportSize({ width: 1080, height: 1920 });
  await page.goto('/overlay');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-messi-score', '3');
  const contactGap = async (team: string) => canvas.evaluate((element, side) => {
    const brick = element.getAttribute(`data-${side}-bottom-brick-contact-y`);
    const deck = element.getAttribute(`data-${side}-pedestal-contact-y`);
    return brick && deck ? Math.abs(Number(brick) - Number(deck)) : Infinity;
  }, team);
  for (const team of ['messi', 'ronaldo']) expect(await contactGap(team)).toBeLessThanOrEqual(0.5);
  const rightCamera = await canvas.getAttribute('data-ronaldo-camera');
  const rightDeck = await canvas.getAttribute('data-ronaldo-pedestal-contact-y');
  const samples: Record<string, string | number | null>[] = [];
  const sample = async (phase: string) => {
    const gap = await contactGap('messi');
    expect(gap).toBeLessThanOrEqual(0.5);
    expect(await canvas.getAttribute('data-ronaldo-camera')).toBe(rightCamera);
    expect(await canvas.getAttribute('data-ronaldo-pedestal-contact-y')).toBe(rightDeck);
    samples.push({ phase, gap, camera: await canvas.getAttribute('data-messi-camera'),
      deckY: await canvas.getAttribute('data-messi-pedestal-contact-y') });
  };
  await sample('three bricks');
  await api('/mock/event', { ruleId: 'messi_1' });
  await expect(canvas).toHaveAttribute('data-messi-score', '4');
  for (let frame = 0; frame < 6; frame++) {
    await page.waitForTimeout(30);
    await sample('single build in progress');
  }
  await expect(canvas).toHaveAttribute('data-animating', 'false');
  await sample('four bricks');
  // Foundation must leave the viewport with a tall tower, rather than cut through it.
  await api('/mock/event', { ruleId: 'messi_1', quantity: 9999 });
  await expect(canvas).toHaveAttribute('data-messi-score', '10003');
  await expect(canvas).toHaveAttribute('data-animating', 'false');
  expect(Number(await canvas.getAttribute('data-messi-pedestal-contact-y'))).toBeGreaterThan(1570);
  await api('/mock/event', { ruleId: 'ronaldo_4', quantity: 200 });
  await expect(canvas).toHaveAttribute('data-messi-score', '3');
  await expect(canvas).toHaveAttribute('data-animating', 'false');
  await sample('three bricks after break across rebase');
  await mkdir('docs/qa/04b-admin-redesign', { recursive: true });
  await page.screenshot({ path: 'docs/qa/04b-admin-redesign/pedestal-after-break-1080x1920.png' });
  for (const initialBricks of [1, 10, 0]) {
    await api('/round/reset', { confirm: true });
    await api('/settings', { initialBricks }, 'PATCH');
    await api('/round/start');
    await expect(canvas).toHaveAttribute('data-messi-score', String(initialBricks));
    await expect(canvas).toHaveAttribute('data-animating', 'false');
    expect(Number(await canvas.getAttribute('data-messi-camera'))).toBeCloseTo(-initialBricks * 45, 6);
    if (initialBricks === 1) {
      for (const team of ['messi', 'ronaldo']) expect(await contactGap(team)).toBeLessThanOrEqual(0.5);
    } else if (initialBricks === 10) {
      expect(Number(await canvas.getAttribute('data-messi-pedestal-contact-y'))).toBeGreaterThan(1570);
    } else {
      await expect(canvas).toHaveAttribute('data-messi-visible-bricks', '0');
      await expect(canvas).toHaveAttribute('data-messi-pedestal-contact-y', '1260');
    }
    await page.screenshot({ path: `docs/qa/04b-admin-redesign/pedestal-${initialBricks}-bricks-1080x1920.png` });
  }
  await writeFile('docs/qa/04b-admin-redesign/pedestal-contact.json', JSON.stringify(samples, null, 2));
});

test('03A six separate assets; proportional static characters and two portrait screenshots', async ({ page, request }) => {
  const base = `http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}`;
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
  // Snapshot diagnostics can update before Phaser has drawn its first complete frame.
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect([...loaded].sort()).toEqual(['glass.png', 'hud.png', 'messi-chibi.png', 'pedestal.png', 'ronaldo-chibi.png', 'stadium.png']);
  const characters = await canvas.evaluate((element) => ['messi', 'ronaldo'].map((team) =>
    JSON.parse(element.getAttribute(`data-${team}-character`)!) as {
      x: number; y: number; width: number; height: number; scaleX: number; scaleY: number; flipX: boolean;
    }));
  for (const [index, character] of characters.entries()) {
    expect(character.x).toBe(270 + index * 540);
    expect(character.y).toBe(793);
    expect(character.height).toBeCloseTo(541, 6);
    expect(character.width / character.height).toBeCloseTo(1086 / 1448, 10);
    expect(character.scaleX).toBe(character.scaleY);
    expect(character.flipX).toBe(false);
  }
  await mkdir('docs/qa/04b-admin-redesign', { recursive: true });
  await page.screenshot({ path: 'docs/qa/04b-admin-redesign/overlay-1080x1920.png' });
  await page.setViewportSize({ width: 390, height: 693 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: 'docs/qa/04b-admin-redesign/overlay-390x693.png' });
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(693);
  await page.setViewportSize({ width: 1080, height: 1920 });
  const header = await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 860 } });
  const rightLane = await page.screenshot({ clip: { x: 540, y: 780, width: 540, height: 790 } });
  const rightCamera = await canvas.getAttribute('data-ronaldo-camera');
  await request.post(`${base}/api/mock/event`, { headers: { Origin: base }, data: { ruleId: 'messi_2' } });
  await expect(canvas).toHaveAttribute('data-messi-score', '13');
  await expect(canvas).toHaveAttribute('data-animating', 'false');
  expect(await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 860 } })).toEqual(header);
  expect(await page.screenshot({ clip: { x: 540, y: 780, width: 540, height: 790 } })).toEqual(rightLane);
  expect(await canvas.getAttribute('data-ronaldo-camera')).toBe(rightCamera);
  expect(errors).toEqual([]);
});
