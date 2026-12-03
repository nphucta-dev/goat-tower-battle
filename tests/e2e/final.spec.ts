import { mkdir, writeFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { adminNav } from './admin-navigation.ts';
const qaDir = process.env['QA_ARTIFACT_DIR'] ?? 'docs/qa/05a-performance-baseline/regression';
test('03C English HUD sizes, exclusive audio, settings, mute and recording', async ({ page, context, request }) => {
  test.setTimeout(120000);
  const dir = qaDir; await mkdir(dir, { recursive: true });
  await page.addInitScript(() => {
    const Native = window.AudioContext;
    const target = window as Window & { qaAudioContexts?: AudioContext[] };
    target.qaAudioContexts = [];
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) { super(options); target.qaAudioContexts!.push(this); }
    };
  });
  const api = async (path: string, data: unknown, method = 'POST') => {
    const r = await request.fetch(`http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}/api${path}`, { method, data, headers: { Origin: `http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}` } }); expect(r.ok()).toBeTruthy();
  };
  await api('/round/reset', { confirm: true });
  await api('/settings', { targetBricks: 1000000, initialBricks: 0, autoNext: false, audio: { master: 70, sfx: 70, muted: false, victory: true } }, 'PATCH');
  let disconnect: (() => void) | undefined;
  await page.routeWebSocket('**/ws', (ws) => { ws.connectToServer(); disconnect = () => ws.close({ code: 1001 }); });
  await page.goto('/overlay'); const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-scene', 'play');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: /ENABLE AUDIO/ }).click();
  await expect(page.getByRole('button', { name: 'AUDIO ENABLED' })).toHaveCount(0);
  await page.evaluate(async () => { await (window as Window & { qaAudioContexts?: AudioContext[] }).qaAudioContexts![0]!.suspend(); });
  await expect(page.getByRole('button', { name: /ENABLE AUDIO/ })).toBeVisible();
  await page.getByRole('button', { name: /ENABLE AUDIO/ }).click();
  await expect(page.getByRole('button', { name: 'AUDIO ENABLED' })).toHaveCount(0);
  const second = await context.newPage(); await second.goto('/game');
  await second.getByRole('button', { name: /ENABLE AUDIO/ }).click();
  await expect(second.getByRole('button', { name: 'AUDIO ACTIVE IN ANOTHER TAB' })).toBeVisible(); await second.close();
  await api('/settings', { targetBricks: 40 }, 'PATCH'); await api('/round/start', {});
  for (let i = 0; i < 4; i++) { await api('/mock/event', { ruleId: 'messi_2' }); await page.waitForTimeout(95); }
  await expect(canvas).toHaveAttribute('data-audio-last-sound', 'victory');
  await expect(canvas).toHaveAttribute('data-audio-peak-voices', '4');
  await api('/round/reset', { confirm: true }); await api('/settings', { targetBricks: 1000000 }, 'PATCH');
  for (const score of [0, 1, 999, 10000, 100000, 1000000]) {
    await api('/round/reset', { confirm: true });
    await api('/settings', { initialBricks: Math.min(score, 999999) }, 'PATCH'); await api('/round/start', {});
    if (score === 1000000) await api('/mock/event', { ruleId: 'messi_1' });
    await expect(canvas).toHaveAttribute('data-messi-score', String(score));
    await expect(canvas).toHaveAttribute('data-animating', 'false');
    await expect(canvas).toHaveAttribute('data-effects-active', 'false');
    if (score === 1000000) await expect(canvas).toHaveAttribute('data-audio-last-sound', 'victory');
    for (const team of ['messi', 'ronaldo']) expect(Number(await canvas.getAttribute(`data-${team}-score-width`))).toBeLessThanOrEqual(152);
    expect(await canvas.getAttribute('aria-label')).toContain(score.toLocaleString('en-US'));
    for (const size of [{ width: 1080, height: 1920 }, { width: 390, height: 693 }]) {
      await page.setViewportSize(size); await page.screenshot({ path: `${dir}/hud-${score}-${size.width}.png` });
    }
  }
  await api('/round/reset', { confirm: true }); await api('/settings', { initialBricks: 999999 }, 'PATCH'); await api('/round/start', {});
  await api('/mock/event', { ruleId: 'ronaldo_4', quantity: 20000 });
  await expect(canvas).toHaveAttribute('data-messi-score', '0');
  expect(Number(await canvas.getAttribute('data-messi-badge-width'))).toBeLessThanOrEqual(452);
  await page.screenshot({ path: `${dir}/attack-large-count.png` });
  await api('/round/reset', { confirm: true }); await api('/round/start', {});
  await api('/mock/event', { ruleId: 'ronaldo_1' });
  await expect(canvas).toHaveAttribute('data-ronaldo-score', '1000000');
  await expect(canvas).toHaveAttribute('data-effects-active', 'false');
  await page.screenshot({ path: `${dir}/hud-ronaldo-1000000-390.png` });
  await api('/round/reset', { confirm: true }); await api('/settings', { initialBricks: 100 }, 'PATCH'); await api('/round/start', {});
  const recording = page.evaluate(async () => {
    const c = document.querySelector('canvas')! as HTMLCanvasElement & { audioStream: MediaStream };
    const stream = c.captureStream(30); c.audioStream.getAudioTracks().forEach((t) => stream.addTrack(t.clone()));
    const chunks: Blob[] = []; const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const done = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
    recorder.ondataavailable = (e) => chunks.push(e.data); recorder.start(); c.dataset['audioRecording'] = 'true';
    await new Promise((r) => setTimeout(r, 4000)); recorder.stop(); await done; stream.getTracks().forEach((t) => t.stop());
    const blob = new Blob(chunks); return await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]!); reader.readAsDataURL(blob); });
  });
  await expect(canvas).toHaveAttribute('data-audio-recording', 'true');
  const before = Number(await canvas.getAttribute('data-audio-played'));
  for (const [ruleId, sound] of [['messi_1', 'build_single'], ['messi_2', 'build_combo'], ['messi_5', 'build_super'], ['ronaldo_3', 'break_small'], ['ronaldo_4', 'break_large']]) {
    await api('/mock/event', { ruleId }); await page.waitForTimeout(150);
    await expect(canvas).toHaveAttribute('data-audio-last-sound', sound!);
  }
  expect(Number(await canvas.getAttribute('data-audio-played'))).toBeGreaterThan(before);
  await writeFile(`${dir}/gameplay-with-audio.webm`, Buffer.from(await recording, 'base64'));
  expect(Number(await canvas.getAttribute('data-audio-peak-voices'))).toBeLessThanOrEqual(4);
  const played = await canvas.getAttribute('data-audio-played');
  const generation = await canvas.getAttribute('data-generation'); disconnect?.();
  await expect(canvas).not.toHaveAttribute('data-generation', generation!);
  await expect(canvas).toHaveAttribute('data-audio-played', played!);
  await api('/settings', { audio: { muted: true } }, 'PATCH'); await page.waitForTimeout(100);
  const muted = await canvas.getAttribute('data-audio-played');
  await api('/mock/event', { ruleId: 'messi_5', quantity: 1000 });
  await expect(canvas).toHaveAttribute('data-audio-played', muted!);
  for (const audio of [{ muted: false, master: 0, sfx: 70 }, { muted: false, master: 70, sfx: 0 }]) {
    await api('/settings', { audio }, 'PATCH'); await page.waitForTimeout(100);
    await api('/mock/event', { ruleId: 'ronaldo_3' });
    await expect(canvas).toHaveAttribute('data-audio-played', muted!);
  }
  await api('/settings', { audio: { muted: true, master: 70, sfx: 70 } }, 'PATCH');
  expect(await page.locator('body').innerText()).not.toMatch(/[à-ỹ]/);
  await page.goto('/admin'); await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await adminNav(page, 'Âm thanh');
  await expect(page.getByLabel('Tắt tiếng (Mute)', { exact: true })).toBeChecked();
  await api('/settings', { audio: { muted: false } }, 'PATCH');
});
