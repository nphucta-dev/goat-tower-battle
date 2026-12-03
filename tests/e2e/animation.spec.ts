import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
const qaDir = process.env['QA_ARTIFACT_DIR'] ?? 'docs/qa/05a-performance-baseline/regression';

test('03B effects, commit metadata, net-zero bursts, budgets and reconnect without replay', async ({ page, request, context }) => {
  test.setTimeout(120_000);
  const dir = qaDir;
  const base = `http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}`;
  const api = async (path: string, data: unknown = {}, method = 'POST') => {
    const response = await request.fetch(`${base}/api${path}`, { method, headers: { Origin: base }, data });
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  const start = async (initialBricks = 3, targetBricks = 100000) => {
    await api('/round/reset', { confirm: true });
    await api('/settings', { initialBricks, targetBricks, autoNext: false,
      visual: { singleDropMs: 350, cameraMs: 350, comboStepMs: 100, maxBatchMs: 2000, maxParticles: 120 } }, 'PATCH');
    await api('/round/start');
  };
  await mkdir(dir, { recursive: true });
  await start();
  let disconnect: (() => void) | undefined;
  await page.routeWebSocket('**/ws', (ws) => {
    ws.connectToServer(); disconnect = () => ws.close({ code: 1001, reason: 'QA reconnect' });
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1080, height: 1920 });
  await page.goto('/overlay');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-messi-score', '3');
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const count = async (key: string) => Number(await canvas.getAttribute(`data-${key}`));
  const settled = async () => {
    await expect(canvas).toHaveAttribute('data-animating', 'false');
    await expect(canvas).toHaveAttribute('data-effects-active', 'false');
  };
  const header = await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 860 } });
  const rightCamera = await canvas.getAttribute('data-ronaldo-camera');
  const objectCount = await count('object-count');
  const video = async (name: string, action: () => Promise<void>) => {
    const recording = page.evaluate(async (name) => {
      const canvas = document.querySelector('canvas')!;
      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm', videoBitsPerSecond: 2000000 });
      const chunks: Blob[] = [];
      const finished = new Promise<Blob>((resolve) => {
        recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });
      recorder.start(); canvas.dataset['recording'] = name;
      await new Promise((resolve) => setTimeout(resolve, 2400));
      recorder.stop(); const blob = await finished; stream.getTracks().forEach((track) => track.stop());
      return await new Promise<string>((resolve) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]!); reader.readAsDataURL(blob);
      });
    }, name);
    await expect(canvas).toHaveAttribute('data-recording', name);
    try { await action(); } finally {
      const data = await recording;
      await writeFile(`${dir}/${name}.webm`, Buffer.from(data, 'base64'));
      // Extract an exact early frame; a full-page screenshot may finish after a short burst expires.
      const frame = await page.evaluate(async (data) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }));
        const video = document.createElement('video'); video.muted = true;
        const ready = new Promise<void>((resolve, reject) => { video.onloadeddata = () => resolve(); video.onerror = () => reject(new Error('QA video decode failed')); });
        video.src = url; await ready;
        const seek = new Promise<void>((resolve) => { video.onseeked = () => resolve(); });
        video.currentTime = .3; await seek;
        const frame = document.createElement('canvas'); frame.width = video.videoWidth; frame.height = video.videoHeight;
        frame.getContext('2d')!.drawImage(video, 0, 0); URL.revokeObjectURL(url); video.removeAttribute('src'); video.load();
        return frame.toDataURL('image/png').split(',')[1]!;
      }, data);
      await writeFile(`${dir}/${name}-frame.png`, Buffer.from(frame, 'base64'));
    }
    await settled();
  };
  await video('single-build', async () => {
    await api('/mock/event', { id: 'single-demo', ruleId: 'messi_1' });
    await expect(canvas).toHaveAttribute('data-messi-falling', 'true');
    await expect.poll(() => count('messi-drop-alpha'), { intervals: [20, 30] }).toBeGreaterThan(0);
    await page.screenshot({ path: `${dir}/single-falling.png` });
  });
  expect(await canvas.getAttribute('data-ronaldo-camera')).toBe(rightCamera);
  expect(await count('messi-camera')).toBe(-180);
  expect(await count('messi-landings')).toBe(1);
  await video('combo-build', async () => {
    await api('/mock/event', { ruleId: 'messi_2' });
    await expect(canvas).toHaveAttribute('data-messi-effect-label', /COMBO \+10/);
    await page.waitForTimeout(180); await page.screenshot({ path: `${dir}/combo.png` });
  });
  await video('super-build', async () => {
    await api('/mock/event', { ruleId: 'messi_5' });
    await expect(canvas).toHaveAttribute('data-super-effects', '1');
    await page.waitForTimeout(100); await page.screenshot({ path: `${dir}/super.png` });
  });
  await video('break', async () => {
    await api('/mock/event', { ruleId: 'ronaldo_4' });
    await expect(canvas).toHaveAttribute('data-break-effects', '1');
    await page.screenshot({ path: `${dir}/break-crack.png` });
    await page.waitForTimeout(160); await page.screenshot({ path: `${dir}/break-shards.png` });
    const event = JSON.parse((await canvas.getAttribute('data-last-effect'))!);
    expect(event.actorTeam).toBe('ronaldo'); expect(event.targetTeam).toBe('messi');
    expect(event.brickDelta).toBe(-50); expect(event.effectKey).toBe('break_large'); expect(event.soundKey).toBe('break_large');
  });
  expect(await canvas.getAttribute('data-ronaldo-camera')).toBe(rightCamera);
  expect(await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 860 } })).toEqual(header);

  await video('break-small', async () => {
    await api('/mock/event', { ruleId: 'ronaldo_3' });
    await expect(canvas).toHaveAttribute('data-last-effect', /break_small/);
    await page.waitForTimeout(100); await page.screenshot({ path: `${dir}/break-small.png` });
  });

  await start(100);
  await expect(canvas).toHaveAttribute('data-messi-score', '100');
  const before = await count('presentation-count');
  const beforeBuild = await count('build-effects'); const beforeBreak = await count('break-effects');
  await Promise.all(Array.from({ length: 4 }, (_, i) => Promise.all([
    api('/mock/event', { id: `rapid-build-${i}`, ruleId: 'messi_2', quantity: 2 }),
    api('/mock/event', { id: `rapid-break-${i}`, ruleId: 'ronaldo_3' }),
  ])));
  await expect.poll(() => count('presentation-count')).toBe(before + 8);
  expect(await count('build-effects')).toBe(beforeBuild + 4); expect(await count('break-effects')).toBe(beforeBreak + 4);
  await expect(canvas).toHaveAttribute('data-messi-score', '100');
  await settled();
  await Promise.all([api('/mock/event', { ruleId: 'messi_1', quantity: 10000 }), api('/mock/event', { ruleId: 'ronaldo_5' })]);
  await expect(canvas).toHaveAttribute('data-messi-score', '10100');
  const peak = await page.evaluate(() => new Promise<{ particles: number; frames: number[] }>((resolve) => {
    let particles = 0; const frames: number[] = []; let last = performance.now();
    function frame(now: number) {
      particles = Math.max(particles, Number(document.querySelector('canvas')!.dataset['activeParticles']));
      frames.push(now - last); last = now;
      if (frames.length >= 120) resolve({ particles, frames: frames.slice(1) }); else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }));
  expect(peak.particles).toBeLessThanOrEqual(120);
  expect(await count('object-count')).toBe(objectCount);
  expect(await count('brick-object-count')).toBe(40);
  await settled();
  await page.screenshot({ path: `${dir}/simultaneous-burst.png` });
  await writeFile(`${dir}/effect-budgets.json`, JSON.stringify({ ...peak, objectCount, normalBricks: 40, transientDrops: 2,
    mode: 'production headless Edge WebGL; short rAF sample during simultaneous burst, not OBS/GPU benchmark' }, null, 2));
  const after = await count('presentation-count');
  await api('/mock/event', { id: 'single-demo', ruleId: 'messi_1' });
  expect(await count('presentation-count')).toBe(after);
  const generation = await canvas.getAttribute('data-generation'); disconnect?.();
  await expect(canvas).not.toHaveAttribute('data-generation', generation ?? '');
  await settled(); expect(await count('presentation-count')).toBe(after);
  const fresh = await context.newPage(); await fresh.goto('/game');
  await expect(fresh.locator('canvas')).toHaveAttribute('data-messi-score', '10100');
  expect(Number(await fresh.locator('canvas').getAttribute('data-presentation-count'))).toBe(0); await fresh.close();

  await start(3, 4);
  await video('victory', async () => {
    await api('/mock/event', { ruleId: 'ronaldo_5' });
    await expect(canvas).toHaveAttribute('data-victory-effects', '1');
    await page.waitForTimeout(150); await page.screenshot({ path: `${dir}/victory.png` });
    expect(JSON.parse((await canvas.getAttribute('data-last-effect'))!).brickDelta).toBe(1);
  });
  // Valid slow single: contact flash must survive badge expiry at 1.1s.
  await start();
  await api('/settings', { visual: { singleDropMs: 1200 } }, 'PATCH');
  const landings = await count('messi-landings');
  await api('/mock/event', { ruleId: 'messi_1' });
  await expect.poll(() => count('messi-landings')).toBe(landings + 1);
  await settled();
  await start(998);
  await expect(canvas).toHaveAttribute('data-messi-score', '998');
  // Sparks live only220ms: observe the contact frame in the browser before sending the gift.
  // Waiting for tween completion with external polling can miss the entire particle lifetime.
  const contact = page.waitForFunction(() => {
    const d = document.querySelector('canvas')!.dataset;
    const particles = Number(d['messiParticles']);
    return particles > 0 ? { particles, score: Number(d['messiScore']), minY: Number(d['messiParticleMinY']) } : false;
  }, undefined, { polling: 'raf' });
  await api('/mock/event', { ruleId: 'messi_1' });
  const contactHandle = await contact;
  const firstContact = await contactHandle.jsonValue(); await contactHandle.dispose();
  if (!firstContact) throw new Error('Missing live particle contact frame');
  expect(firstContact.score).toBe(999);
  await api('/mock/event', { ruleId: 'messi_1' });
  await expect(canvas).toHaveAttribute('data-messi-score', '1000');
  await expect.poll(() => count('messi-particle-min-y')).toBeGreaterThan(800);
  expect(await count('messi-particle-min-y')).toBeLessThan(2000);
  await settled();
  await writeFile(`${dir}/particle-rebase-window.json`, JSON.stringify({ method: 'browser rAF before first gift', firstContact, afterScore: await count('messi-score') }, null, 2));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await api('/mock/event', { ruleId: 'messi_5' });
  await expect(canvas).toHaveAttribute('data-messi-score', '1100');
  await expect(canvas).toHaveAttribute('data-messi-falling', 'false');
  expect(await count('active-particles')).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await start();
  await api('/mock/event', { ruleId: 'messi_5' });
  await expect(canvas).toHaveAttribute('data-effects-active', 'true');
  await api('/round/reset', { confirm: true });
  await expect(canvas).toHaveAttribute('data-messi-score', '0'); await settled();
  expect(await count('active-particles')).toBe(0);
  await page.setViewportSize({ width: 390, height: 693 });
  await page.screenshot({ path: `${dir}/reset-mobile.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});
