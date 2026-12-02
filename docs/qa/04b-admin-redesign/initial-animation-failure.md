# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: animation.spec.ts >> 03B effects, commit metadata, net-zero bursts, budgets and reconnect without replay
- Location: tests\e2e\animation.spec.ts:4:1

# Error details

```
Test timeout of 120000ms exceeded.
```

```
Error: expect(locator).toHaveAttribute(expected) failed

Locator:  locator('canvas')
Expected: "1"
Received: "0"
Timeout:  5000ms

Call log:
  - Expect "toHaveAttribute" locator('canvas') with timeout 5000ms
  - waiting for locator('canvas')
    6 × locator resolved to <canvas role="img" width="1080" height="1920" data-scene="play" data-revision="6" data-generation="2" data-messi-beams="0" data-renderer="webgl" data-status="RUNNING" data-audio-played="0" data-glass-depth="148" data-ronaldo-beams="0" data-messi-score="114" data-ronaldo-score="3" data-animating="false" data-recording="break" data-build-effects="3" data-break-effects="0" data-super-effects="1" data-object-count="193" data-energy-graphics="2" data-messi-lightning="0" data-messi-particles="0" data-audio-…></canvas>
      - unexpected value "0"
    5 × locator resolved to <canvas role="img" width="1080" height="1920" data-scene="play" data-revision="7" data-generation="3" data-messi-beams="0" data-renderer="webgl" data-status="RUNNING" data-messi-score="64" data-audio-played="0" data-glass-depth="148" data-ronaldo-beams="0" data-ronaldo-score="3" data-animating="false" data-recording="break" data-build-effects="3" data-break-effects="0" data-super-effects="1" data-object-count="193" data-energy-graphics="2" data-messi-lightning="0" data-messi-particles="0" data-audio-l…></canvas>
      - unexpected value "0"

```

```yaml
- img "GOAT Tower Battle. TEST MODE • BATTLE IN PROGRESS. Messi 64 BRICKS, 0 WINS. Ronaldo 3 BRICKS, 0 WINS. TARGET 100,000."
```

# Test source

```ts
  1   | import { mkdir, writeFile } from 'node:fs/promises';
  2   | import { expect, test } from '@playwright/test';
  3   | 
  4   | test('03B effects, commit metadata, net-zero bursts, budgets and reconnect without replay', async ({ page, request, context }) => {
  5   |   test.setTimeout(120_000);
  6   |   const dir = 'docs/qa/04b-admin-redesign';
  7   |   const base = `http://127.0.0.1:${process.env['QA_PORT'] ?? '3001'}`;
  8   |   const api = async (path: string, data: unknown = {}, method = 'POST') => {
  9   |     const response = await request.fetch(`${base}/api${path}`, { method, headers: { Origin: base }, data });
  10  |     expect(response.ok(), await response.text()).toBeTruthy();
  11  |   };
  12  |   const start = async (initialBricks = 3, targetBricks = 100000) => {
  13  |     await api('/round/reset', { confirm: true });
  14  |     await api('/settings', { initialBricks, targetBricks, autoNext: false,
  15  |       visual: { singleDropMs: 350, cameraMs: 350, comboStepMs: 100, maxBatchMs: 2000, maxParticles: 120 } }, 'PATCH');
  16  |     await api('/round/start');
  17  |   };
  18  |   await mkdir(dir, { recursive: true });
  19  |   await start();
  20  |   let disconnect: (() => void) | undefined;
  21  |   await page.routeWebSocket('**/ws', (ws) => {
  22  |     ws.connectToServer(); disconnect = () => ws.close({ code: 1001, reason: 'QA reconnect' });
  23  |   });
  24  |   const errors: string[] = [];
  25  |   page.on('pageerror', (error) => errors.push(error.message));
  26  |   await page.setViewportSize({ width: 1080, height: 1920 });
  27  |   await page.goto('/overlay');
  28  |   const canvas = page.locator('canvas');
  29  |   await expect(canvas).toHaveAttribute('data-messi-score', '3');
  30  |   await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  31  |   const count = async (key: string) => Number(await canvas.getAttribute(`data-${key}`));
  32  |   const settled = async () => {
  33  |     await expect(canvas).toHaveAttribute('data-animating', 'false');
  34  |     await expect(canvas).toHaveAttribute('data-effects-active', 'false');
  35  |   };
  36  |   const header = await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 860 } });
  37  |   const rightCamera = await canvas.getAttribute('data-ronaldo-camera');
  38  |   const objectCount = await count('object-count');
  39  |   const video = async (name: string, action: () => Promise<void>) => {
  40  |     const recording = page.evaluate(async (name) => {
  41  |       const canvas = document.querySelector('canvas')!;
  42  |       const stream = canvas.captureStream(30);
  43  |       const recorder = new MediaRecorder(stream, { mimeType: 'video/webm', videoBitsPerSecond: 2000000 });
  44  |       const chunks: Blob[] = [];
  45  |       const finished = new Promise<Blob>((resolve) => {
  46  |         recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  47  |         recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  48  |       });
  49  |       recorder.start(); canvas.dataset['recording'] = name;
  50  |       await new Promise((resolve) => setTimeout(resolve, 2400));
  51  |       recorder.stop(); const blob = await finished; stream.getTracks().forEach((track) => track.stop());
  52  |       return await new Promise<string>((resolve) => {
  53  |         const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]!); reader.readAsDataURL(blob);
  54  |       });
  55  |     }, name);
  56  |     await expect(canvas).toHaveAttribute('data-recording', name);
  57  |     try { await action(); } finally {
  58  |       const data = await recording;
  59  |       await writeFile(`${dir}/${name}.webm`, Buffer.from(data, 'base64'));
  60  |       // Extract an exact early frame; a full-page screenshot may finish after a short burst expires.
  61  |       const frame = await page.evaluate(async (data) => {
  62  |         const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  63  |         const url = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }));
  64  |         const video = document.createElement('video'); video.muted = true;
  65  |         const ready = new Promise<void>((resolve, reject) => { video.onloadeddata = () => resolve(); video.onerror = () => reject(new Error('QA video decode failed')); });
  66  |         video.src = url; await ready;
  67  |         const seek = new Promise<void>((resolve) => { video.onseeked = () => resolve(); });
  68  |         video.currentTime = .3; await seek;
  69  |         const frame = document.createElement('canvas'); frame.width = video.videoWidth; frame.height = video.videoHeight;
  70  |         frame.getContext('2d')!.drawImage(video, 0, 0); URL.revokeObjectURL(url); video.removeAttribute('src'); video.load();
  71  |         return frame.toDataURL('image/png').split(',')[1]!;
  72  |       }, data);
  73  |       await writeFile(`${dir}/${name}-frame.png`, Buffer.from(frame, 'base64'));
  74  |     }
  75  |     await settled();
  76  |   };
  77  |   await video('single-build', async () => {
  78  |     await api('/mock/event', { id: 'single-demo', ruleId: 'messi_1' });
  79  |     await expect(canvas).toHaveAttribute('data-messi-falling', 'true');
  80  |     await expect.poll(() => count('messi-drop-alpha'), { intervals: [20, 30] }).toBeGreaterThan(0);
  81  |     await page.screenshot({ path: `${dir}/single-falling.png` });
  82  |   });
  83  |   expect(await canvas.getAttribute('data-ronaldo-camera')).toBe(rightCamera);
  84  |   expect(await count('messi-camera')).toBe(-180);
  85  |   expect(await count('messi-landings')).toBe(1);
  86  |   await video('combo-build', async () => {
  87  |     await api('/mock/event', { ruleId: 'messi_2' });
  88  |     await expect(canvas).toHaveAttribute('data-messi-effect-label', /COMBO \+10/);
  89  |     await page.waitForTimeout(180); await page.screenshot({ path: `${dir}/combo.png` });
  90  |   });
  91  |   await video('super-build', async () => {
  92  |     await api('/mock/event', { ruleId: 'messi_5' });
  93  |     await expect(canvas).toHaveAttribute('data-super-effects', '1');
  94  |     await page.waitForTimeout(100); await page.screenshot({ path: `${dir}/super.png` });
  95  |   });
  96  |   await video('break', async () => {
  97  |     await api('/mock/event', { ruleId: 'ronaldo_4' });
> 98  |     await expect(canvas).toHaveAttribute('data-break-effects', '1');
      |                          ^ Error: expect(locator).toHaveAttribute(expected) failed
  99  |     await page.screenshot({ path: `${dir}/break-crack.png` });
  100 |     await page.waitForTimeout(160); await page.screenshot({ path: `${dir}/break-shards.png` });
  101 |     const event = JSON.parse((await canvas.getAttribute('data-last-effect'))!);
  102 |     expect(event.actorTeam).toBe('ronaldo'); expect(event.targetTeam).toBe('messi');
  103 |     expect(event.brickDelta).toBe(-50); expect(event.effectKey).toBe('break_large'); expect(event.soundKey).toBe('break_large');
  104 |   });
  105 |   expect(await canvas.getAttribute('data-ronaldo-camera')).toBe(rightCamera);
  106 |   expect(await page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 860 } })).toEqual(header);
  107 | 
  108 |   await video('break-small', async () => {
  109 |     await api('/mock/event', { ruleId: 'ronaldo_3' });
  110 |     await expect(canvas).toHaveAttribute('data-last-effect', /break_small/);
  111 |     await page.waitForTimeout(100); await page.screenshot({ path: `${dir}/break-small.png` });
  112 |   });
  113 | 
  114 |   await start(100);
  115 |   await expect(canvas).toHaveAttribute('data-messi-score', '100');
  116 |   const before = await count('presentation-count');
  117 |   const beforeBuild = await count('build-effects'); const beforeBreak = await count('break-effects');
  118 |   await Promise.all(Array.from({ length: 4 }, (_, i) => Promise.all([
  119 |     api('/mock/event', { id: `rapid-build-${i}`, ruleId: 'messi_2', quantity: 2 }),
  120 |     api('/mock/event', { id: `rapid-break-${i}`, ruleId: 'ronaldo_3' }),
  121 |   ])));
  122 |   await expect.poll(() => count('presentation-count')).toBe(before + 8);
  123 |   expect(await count('build-effects')).toBe(beforeBuild + 4); expect(await count('break-effects')).toBe(beforeBreak + 4);
  124 |   await expect(canvas).toHaveAttribute('data-messi-score', '100');
  125 |   await settled();
  126 |   await Promise.all([api('/mock/event', { ruleId: 'messi_1', quantity: 10000 }), api('/mock/event', { ruleId: 'ronaldo_5' })]);
  127 |   await expect(canvas).toHaveAttribute('data-messi-score', '10100');
  128 |   const peak = await page.evaluate(() => new Promise<{ particles: number; frames: number[] }>((resolve) => {
  129 |     let particles = 0; const frames: number[] = []; let last = performance.now();
  130 |     function frame(now: number) {
  131 |       particles = Math.max(particles, Number(document.querySelector('canvas')!.dataset['activeParticles']));
  132 |       frames.push(now - last); last = now;
  133 |       if (frames.length >= 120) resolve({ particles, frames: frames.slice(1) }); else requestAnimationFrame(frame);
  134 |     }
  135 |     requestAnimationFrame(frame);
  136 |   }));
  137 |   expect(peak.particles).toBeLessThanOrEqual(120);
  138 |   expect(await count('object-count')).toBe(objectCount);
  139 |   expect(await count('brick-object-count')).toBe(40);
  140 |   await settled();
  141 |   await page.screenshot({ path: `${dir}/simultaneous-burst.png` });
  142 |   await writeFile(`${dir}/effect-budgets.json`, JSON.stringify({ ...peak, objectCount, normalBricks: 40, transientDrops: 2,
  143 |     mode: 'production headless Edge WebGL; short rAF sample during simultaneous burst, not OBS/GPU benchmark' }, null, 2));
  144 |   const after = await count('presentation-count');
  145 |   await api('/mock/event', { id: 'single-demo', ruleId: 'messi_1' });
  146 |   expect(await count('presentation-count')).toBe(after);
  147 |   const generation = await canvas.getAttribute('data-generation'); disconnect?.();
  148 |   await expect(canvas).not.toHaveAttribute('data-generation', generation ?? '');
  149 |   await settled(); expect(await count('presentation-count')).toBe(after);
  150 |   const fresh = await context.newPage(); await fresh.goto('/game');
  151 |   await expect(fresh.locator('canvas')).toHaveAttribute('data-messi-score', '10100');
  152 |   expect(Number(await fresh.locator('canvas').getAttribute('data-presentation-count'))).toBe(0); await fresh.close();
  153 | 
  154 |   await start(3, 4);
  155 |   await video('victory', async () => {
  156 |     await api('/mock/event', { ruleId: 'ronaldo_5' });
  157 |     await expect(canvas).toHaveAttribute('data-victory-effects', '1');
  158 |     await page.waitForTimeout(150); await page.screenshot({ path: `${dir}/victory.png` });
  159 |     expect(JSON.parse((await canvas.getAttribute('data-last-effect'))!).brickDelta).toBe(1);
  160 |   });
  161 |   // Valid slow single: contact flash must survive badge expiry at 1.1s.
  162 |   await start();
  163 |   await api('/settings', { visual: { singleDropMs: 1200 } }, 'PATCH');
  164 |   const landings = await count('messi-landings');
  165 |   await api('/mock/event', { ruleId: 'messi_1' });
  166 |   await expect.poll(() => count('messi-landings')).toBe(landings + 1);
  167 |   await settled();
  168 |   await start(998);
  169 |   await expect(canvas).toHaveAttribute('data-messi-score', '998');
  170 |   // Sparks live only220ms: observe the contact frame in the browser before sending the gift.
  171 |   // Waiting for tween completion with external polling can miss the entire particle lifetime.
  172 |   const contact = page.waitForFunction(() => {
  173 |     const d = document.querySelector('canvas')!.dataset;
  174 |     const particles = Number(d['messiParticles']);
  175 |     return particles > 0 ? { particles, score: Number(d['messiScore']), minY: Number(d['messiParticleMinY']) } : false;
  176 |   }, undefined, { polling: 'raf' });
  177 |   await api('/mock/event', { ruleId: 'messi_1' });
  178 |   const contactHandle = await contact;
  179 |   const firstContact = await contactHandle.jsonValue(); await contactHandle.dispose();
  180 |   if (!firstContact) throw new Error('Missing live particle contact frame');
  181 |   expect(firstContact.score).toBe(999);
  182 |   await api('/mock/event', { ruleId: 'messi_1' });
  183 |   await expect(canvas).toHaveAttribute('data-messi-score', '1000');
  184 |   await expect.poll(() => count('messi-particle-min-y')).toBeGreaterThan(800);
  185 |   expect(await count('messi-particle-min-y')).toBeLessThan(2000);
  186 |   await settled();
  187 |   await writeFile(`${dir}/particle-rebase-window.json`, JSON.stringify({ method: 'browser rAF before first gift', firstContact, afterScore: await count('messi-score') }, null, 2));
  188 |   await page.emulateMedia({ reducedMotion: 'reduce' });
  189 |   await api('/mock/event', { ruleId: 'messi_5' });
  190 |   await expect(canvas).toHaveAttribute('data-messi-score', '1100');
  191 |   await expect(canvas).toHaveAttribute('data-messi-falling', 'false');
  192 |   expect(await count('active-particles')).toBe(0);
  193 |   await page.emulateMedia({ reducedMotion: 'no-preference' });
  194 |   await start();
  195 |   await api('/mock/event', { ruleId: 'messi_5' });
  196 |   await expect(canvas).toHaveAttribute('data-effects-active', 'true');
  197 |   await api('/round/reset', { confirm: true });
  198 |   await expect(canvas).toHaveAttribute('data-messi-score', '0'); await settled();
```