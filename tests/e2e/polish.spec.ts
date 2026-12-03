import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
const qaDir = process.env['QA_ARTIFACT_DIR'] ?? 'docs/qa/05a-performance-baseline/regression';

test('03D projected glass, moving energy, bounded pools and reduced motion', async ({ page, request }) => {
  const base = `http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}`;
  const api = async (path: string, data: unknown = {}, method = 'POST') => {
    const r = await request.fetch(`${base}/api${path}`, { method, headers: { Origin: base }, data });
    expect(r.ok(), await r.text()).toBeTruthy();
  };
  await api('/round/reset', { confirm: true });
  await api('/settings', { initialBricks: 3, targetBricks: 100000, autoNext: false,
    visual: { brickStepPx: 45, singleDropMs: 450, cameraMs: 450, comboStepMs: 100, maxBatchMs: 2000, maxParticles: 120 } }, 'PATCH');
  await api('/round/start');
  await page.setViewportSize({ width: 1080, height: 1920 }); await page.goto('/overlay');
  const c = page.locator('canvas');
  await expect(c).toHaveAttribute('data-glass-projection', 'diamond-two-faces');
  for (const team of ['messi', 'ronaldo']) {
    expect(await c.getAttribute(`data-${team}-glass-corner-alpha`)).toBe('0');
    const alpha = Number(await c.getAttribute(`data-${team}-glass-face-alpha`));
    expect(alpha).toBeGreaterThan(0); expect(alpha).toBeLessThan(255);
  }
  const objects = await c.getAttribute('data-object-count');
  const right = await c.getAttribute('data-ronaldo-camera');
  await api('/mock/event', { ruleId: 'messi_1' });
  await expect(c).toHaveAttribute('data-messi-falling', 'true');
  await expect.poll(async () => Number(await c.getAttribute('data-messi-drop-gap'))).toBeGreaterThan(100);
  await expect(c).toHaveAttribute('data-animating', 'false');
  expect(await c.getAttribute('data-ronaldo-camera')).toBe(right);
  await api('/mock/event', { ruleId: 'messi_5' });
  await expect.poll(async () => Number(await c.getAttribute('data-messi-lightning'))).toBeGreaterThan(0);
  await expect(c).toHaveAttribute('data-messi-beams', '1');
  const phase = await c.getAttribute('data-messi-energy-phase');
  const frame = await page.screenshot({ clip: { x: 50, y: 870, width: 450, height: 690 } });
  await page.waitForTimeout(90);
  expect(await c.getAttribute('data-messi-energy-phase')).not.toBe(phase);
  expect((await page.screenshot({ clip: { x: 50, y: 870, width: 450, height: 690 } })).equals(frame)).toBe(false);
  await mkdir(qaDir, { recursive: true });
  await page.screenshot({ path: `${qaDir}/energy-1080x1920.png` });
  for (let i = 0; i < 8; i++) {
    await api('/mock/event', { ruleId: 'messi_5' }); await page.waitForTimeout(25);
  }
  expect(Number(await c.getAttribute('data-messi-energy-phase'))).toBeGreaterThan(3);
  await api('/mock/event', { ruleId: 'ronaldo_5', quantity: 100 });
  expect(await c.getAttribute('data-object-count')).toBe(objects);
  expect(Number(await c.getAttribute('data-active-particles'))).toBeLessThanOrEqual(120);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(c).toHaveAttribute('data-reduced-motion', 'true');
  await expect(c).toHaveAttribute('data-active-particles', '0');
  await expect(c).toHaveAttribute('data-messi-lightning', '0');
  await expect(c).toHaveAttribute('data-ronaldo-beams', '0');
  await api('/mock/event', { ruleId: 'messi_5' });
  await expect(c).toHaveAttribute('data-animating', 'false');
  await expect(c).toHaveAttribute('data-messi-falling', 'false');
  await page.setViewportSize({ width: 390, height: 693 });
  await page.screenshot({ path: `${qaDir}/reduced-motion-390x693.png` });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const step of [20, 80, 45]) {
    await api('/round/reset', { confirm: true });
    await api('/settings', { visual: { brickStepPx: step }, initialBricks: 1 }, 'PATCH'); await api('/round/start');
    await expect(c).toHaveAttribute('data-brick-face-height', String(step));
    await expect(c).toHaveAttribute('data-glass-texture-count', '2');
    for (const team of ['messi', 'ronaldo']) {
      const deck = Number(await c.getAttribute(`data-${team}-pedestal-contact-y`));
      const bottom = Number(await c.getAttribute(`data-${team}-bottom-brick-contact-y`));
      expect(Math.abs(deck - bottom)).toBeLessThanOrEqual(.5);
    }
    await page.screenshot({ path: `docs/qa/04b-admin-redesign/contact-step-${step}.png` });
  }
  await api('/settings', { visual: { maxParticles: 0 } }, 'PATCH');
  await api('/mock/event', { ruleId: 'messi_5' });
  await expect(c).toHaveAttribute('data-active-particles', '0');
  await expect.poll(async () => Number(await c.getAttribute('data-messi-lightning'))).toBeGreaterThan(0);
  await api('/round/reset', { confirm: true });
  await expect(c).toHaveAttribute('data-effects-active', 'false');
  await expect(c).toHaveAttribute('data-messi-lightning', '0');
  await api('/settings', { visual: { maxParticles: 120 } }, 'PATCH');
  await writeFile(`${qaDir}/polish-budget.json`, JSON.stringify({ objects,
    graphics: await c.getAttribute('data-energy-graphics'), projection: await c.getAttribute('data-glass-projection') }, null, 2));
});
