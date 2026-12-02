# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: animation.spec.ts >> 03B effects, commit metadata, net-zero bursts, budgets and reconnect without replay
- Location: tests\e2e\animation.spec.ts:4:1

# Error details

```
Error: expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 5000ms exceeded while waiting on the predicate
```

# Page snapshot

```yaml
- main [ref=e3]:
  - button "AUDIO BLOCKED — ENABLE AUDIO" [ref=e4]
  - status: CONNECTED
  - img "GOAT Tower Battle. TEST MODE • BATTLE IN PROGRESS. Messi 999 BRICKS, 0 WINS. Ronaldo 998 BRICKS, 1 WINS. TARGET 100,000." [ref=e6]
```

# Test source

```ts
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
  98  |     await expect(canvas).toHaveAttribute('data-break-effects', '1');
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
  169 |   await api('/mock/event', { ruleId: 'messi_1' });
  170 |   await expect(canvas).toHaveAttribute('data-animating', 'false');
> 171 |   await expect.poll(() => count('messi-particles'), { intervals: [10, 20] }).toBeGreaterThan(0);
      |                                                                              ^ Error: expect(received).toBeGreaterThan(expected)
  172 |   await api('/mock/event', { ruleId: 'messi_1' });
  173 |   await expect(canvas).toHaveAttribute('data-messi-score', '1000');
  174 |   await expect.poll(() => count('messi-particle-min-y')).toBeGreaterThan(800);
  175 |   expect(await count('messi-particle-min-y')).toBeLessThan(2000);
  176 |   await settled();
  177 |   await page.emulateMedia({ reducedMotion: 'reduce' });
  178 |   await api('/mock/event', { ruleId: 'messi_5' });
  179 |   await expect(canvas).toHaveAttribute('data-messi-score', '1100');
  180 |   await expect(canvas).toHaveAttribute('data-messi-falling', 'false');
  181 |   expect(await count('active-particles')).toBe(0);
  182 |   await page.emulateMedia({ reducedMotion: 'no-preference' });
  183 |   await start();
  184 |   await api('/mock/event', { ruleId: 'messi_5' });
  185 |   await expect(canvas).toHaveAttribute('data-effects-active', 'true');
  186 |   await api('/round/reset', { confirm: true });
  187 |   await expect(canvas).toHaveAttribute('data-messi-score', '0'); await settled();
  188 |   expect(await count('active-particles')).toBe(0);
  189 |   await page.setViewportSize({ width: 390, height: 693 });
  190 |   await page.screenshot({ path: `${dir}/reset-mobile.png` });
  191 |   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  192 |   expect(errors).toEqual([]);
  193 | });
  194 | 
```