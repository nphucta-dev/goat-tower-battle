import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('two camera lanes, multi-client score sync, burst/reset/reconnect and responsive overlay', async ({ page, context, request }) => {
  const base = `http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}`;
  const api = async (path: string, body: unknown = {}, method = 'POST') => {
    const response = await request.fetch(`${base}/api${path}`, { method, headers: { Origin: base }, data: body });
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  await api('/round/reset', { confirm: true });
  await api('/settings', { targetBricks: 100000, initialBricks: 0, autoNext: false, visual: { cameraMs: 300 } }, 'PATCH');
  await api('/round/start');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1080, height: 1920 });
  let disconnect: (() => void) | undefined;
  await page.routeWebSocket('**/ws', (ws) => {
    ws.connectToServer();
    disconnect = () => ws.close({ code: 1001, reason: 'QA reconnect' });
  });
  await page.goto('/overlay');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-scene', 'play');
  const second = await context.newPage();
  await second.goto('/game');
  await expect(second.locator('canvas')).toHaveAttribute('data-scene', 'play');
  const camera = async (team: string) => Number(await canvas.getAttribute(`data-${team}-camera`));
  const settled = async () => { await expect(canvas).toHaveAttribute('data-animating', 'false'); };
  await settled(); const right = await camera('ronaldo');
  await api('/mock/event', { id: 'left-build', ruleId: 'messi_2' });
  await expect(canvas).toHaveAttribute('data-messi-score', '10'); await settled();
  expect(await camera('ronaldo')).toBe(right); expect(await camera('messi')).toBeLessThan(0);
  const left = await camera('messi');
  await api('/mock/event', { id: 'right-build', ruleId: 'ronaldo_2' }); await settled();
  await expect(canvas).toHaveAttribute('data-ronaldo-score', '10');
  await expect.poll(() => camera('ronaldo')).toBeLessThan(0);
  expect(await camera('messi')).toBe(left);
  await Promise.all([api('/mock/event', { ruleId: 'messi_5' }), api('/mock/event', { ruleId: 'ronaldo_5' })]);
  await expect(canvas).toHaveAttribute('data-messi-score', '110');
  await page.waitForTimeout(500);
  expect(Number(await canvas.getAttribute('data-messi-visible-bricks'))).toBeGreaterThan(0);
  await expect(second.locator('canvas')).toHaveAttribute('data-ronaldo-score', '110'); await settled();
  const beforeBreak = await camera('messi');
  await api('/mock/event', { ruleId: 'ronaldo_4' });
  await expect(canvas).toHaveAttribute('data-messi-score', '60'); await settled();
  expect(await camera('messi')).toBeGreaterThan(beforeBreak);
  for (const quantity of [100, 1000, 10000]) {
    await api('/mock/event', { ruleId: 'messi_1', quantity });
  }
  await expect(canvas).toHaveAttribute('data-messi-score', '11160'); await settled();
  await mkdir('docs/qa/04b-admin-redesign', { recursive: true });
  await page.screenshot({ path: 'docs/qa/04b-admin-redesign/burst-1080x1920.png' });
  expect(Number(await canvas.getAttribute('data-brick-object-count'))).toBeLessThanOrEqual(40);
  const prior = await camera('messi');
  await api('/mock/event', { id: 'left-build', ruleId: 'messi_2' }); await settled();
  expect(await camera('messi')).toBe(prior);
  const generation = await canvas.getAttribute('data-generation');
  disconnect?.();
  await expect(canvas).not.toHaveAttribute('data-generation', generation ?? '');
  await expect(canvas).toHaveAttribute('data-messi-score', '11160'); await settled();
  expect(await camera('messi')).toBe(prior);
  await api('/mock/event', { ruleId: 'messi_1', quantity: 1000 });
  await expect(canvas).toHaveAttribute('data-messi-score', '12160');
  await api('/round/reset', { confirm: true });
  await expect(canvas).toHaveAttribute('data-messi-score', '0'); await settled();
  expect(await camera('messi')).toBe(0);
  await api('/settings', { targetBricks: 1, initialBricks: 0, autoNext: true, celebrationMs: 500 }, 'PATCH');
  await api('/round/start');
  const round = await canvas.getAttribute('data-round-id');
  await api('/mock/event', { ruleId: 'messi_1' });
  await expect(canvas).not.toHaveAttribute('data-round-id', round ?? '');
  await expect(canvas).toHaveAttribute('data-messi-score', '0');
  await api('/settings', { autoNext: false }, 'PATCH');
  await mkdir('docs/qa/04b-admin-redesign', { recursive: true });
  await page.screenshot({ path: 'docs/qa/04b-admin-redesign/overlay-1080x1920.png' });
  await page.setViewportSize({ width: 390, height: 693 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: 'docs/qa/04b-admin-redesign/overlay-390x693.png' });
  await page.bringToFront();
  const frames = await page.evaluate(() => new Promise<number[]>((resolve) => {
    const samples: number[] = []; let previous = performance.now();
    function frame(now: number) { samples.push(now - previous); previous = now; if (samples.length >= 90) resolve(samples.slice(1)); else requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
  }));
  frames.sort((a, b) => a - b);
  await writeFile('docs/qa/04b-admin-redesign/frame-sample.json', JSON.stringify({ mode: 'headless Edge WebGL, 390x693, idle after burst', samples: frames.length,
    meanMs: frames.reduce((a, b) => a + b, 0) / frames.length, p95Ms: frames[Math.floor(frames.length * .95)], objectCount: await canvas.getAttribute('data-object-count') }, null, 2));
  expect(errors).toEqual([]);
});

test('capture local placeholder gameplay demo without external video tools', async ({ page, request }) => {
  const base = `http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}`;
  const api = async (path: string, body: unknown = {}, method = 'POST') => {
    const response = await request.fetch(`${base}/api${path}`, { method, headers: { Origin: base }, data: body });
    expect(response.ok()).toBeTruthy();
  };
  await api('/round/reset', { confirm: true });
  await api('/settings', { targetBricks: 100000, initialBricks: 0, autoNext: false }, 'PATCH');
  await api('/round/start');
  await page.setViewportSize({ width: 540, height: 960 });
  await page.goto('/overlay'); await page.bringToFront();
  await expect(page.locator('canvas')).toHaveAttribute('data-scene', 'play');
  const recording = page.evaluate(async () => {
    const canvas = document.querySelector('canvas')!;
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm', videoBitsPerSecond: 900000 });
    const chunks: Blob[] = [];
    const finished = new Promise<Blob>((resolve) => {
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    });
    recorder.start(); canvas.dataset['recording'] = 'true';
    await new Promise((resolve) => setTimeout(resolve, 4500));
    recorder.stop(); const blob = await finished;
    stream.getTracks().forEach((track) => track.stop());
    return await new Promise<string>((resolve) => {
      const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]!); reader.readAsDataURL(blob);
    });
  });
  await expect(page.locator('canvas')).toHaveAttribute('data-recording', 'true');
  await api('/mock/event', { ruleId: 'messi_1' });
  await page.waitForTimeout(350);
  await Promise.all([api('/mock/event', { ruleId: 'messi_1', quantity: 1000 }), api('/mock/event', { ruleId: 'ronaldo_1', quantity: 100 })]);
  await page.waitForTimeout(1500);
  await api('/mock/event', { ruleId: 'ronaldo_4' });
  const video = await recording;
  expect(video.length).toBeGreaterThan(1000);
  await mkdir('docs/qa/04b-admin-redesign', { recursive: true });
  await writeFile('docs/qa/04b-admin-redesign/gameplay-demo.webm', Buffer.from(video, 'base64'));
});
