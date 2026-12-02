import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('04B ten admin destinations share state, accessible shell, drafts and responsive layout', async ({ page }) => {
  const sockets: string[] = []; page.on('websocket', (ws) => sockets.push(ws.url()));
  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: 'Điều hướng quản trị' });
  await expect(nav).toBeVisible();
  const items = ['Tổng quan', 'Trận đấu', 'TikFinity', 'Mapping quà', 'Thử nghiệm', 'Lịch sử', 'Thống kê', 'Âm thanh', 'Cấu hình', 'Sao lưu'];
  for (const item of items) {
    await nav.getByRole('button', { name: item, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: item, exact: true })).toBeVisible();
    await expect(nav.getByRole('button', { name: item, exact: true })).toHaveAttribute('aria-current', 'page');
  }
  expect(sockets.filter((s) => s.endsWith('/ws'))).toHaveLength(1);
  expect(await page.locator('canvas').count()).toBe(0);
  await nav.getByRole('button', { name: 'Mapping quà', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm rule', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Thêm rule mới', exact: true });
  await expect(dialog).toBeVisible(); await expect(page.getByLabel('ID rule', { exact: true })).toBeFocused();
  await page.getByLabel('Tên hiển thị', { exact: true }).fill('Draft giữ nguyên');
  await page.keyboard.press('Escape'); await expect(dialog).not.toBeVisible();
  page.once('dialog', (confirmation) => void confirmation.dismiss());
  await page.getByRole('button', { name: 'Thêm rule', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục bản nháp', exact: true }).click();
  await expect(page.getByLabel('Tên hiển thị', { exact: true })).toHaveValue('Draft giữ nguyên');
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await nav.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  await mkdir('docs/qa/04b-admin-redesign', { recursive: true });
  await page.getByRole('button', { name: 'Thu gọn sidebar', exact: true }).click();
  await expect(page.locator('.admin-workspace')).toHaveCSS('margin-left', '80px');
  await page.screenshot({ animations: 'disabled', path: 'docs/qa/04b-admin-redesign/sidebar-collapsed.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Mở menu quản trị', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Menu quản trị', exact: true })).toBeVisible();
  await page.screenshot({ animations: 'disabled', path: 'docs/qa/04b-admin-redesign/mobile-drawer.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Mở menu quản trị', exact: true })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

// Rendered QA uses only an isolated in-memory backend and explicit MOCK events.
test('04B rendered QA for ten views, six viewports, spacing, forms and audio ownership', async ({ page, context, request }) => {
  test.setTimeout(120000);
  const { startServer } = await import('../../apps/server/src/server.ts');
  const { writeFile } = await import('node:fs/promises');
  const { adminNav } = await import('./admin-navigation.ts');
  const app = await startServer({ port: 0, databasePath: ':memory:' });
  const base = `http://127.0.0.1:${app.address.port}`; const dir = 'docs/qa/04b-admin-redesign';
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  const sockets: string[] = []; page.on('websocket', (ws) => sockets.push(ws.url()));
  await page.addInitScript(() => {
    const w = window as Window & { qaIntervals?: Set<number>; qaListeners?: Map<string, Set<unknown>> }; const ids = new Set<number>(); w.qaIntervals = ids;
    window.setInterval = new Proxy(window.setInterval, { apply(target, self, args) { const id = Reflect.apply(target, self, args) as number; ids.add(id); return id; } });
    window.clearInterval = new Proxy(window.clearInterval, { apply(target, self, args) { ids.delete(args[0] as number); return Reflect.apply(target, self, args); } });
    const listeners = new Map<string, Set<unknown>>(); w.qaListeners = listeners;
    for (const method of ['addEventListener', 'removeEventListener'] as const) {
      EventTarget.prototype[method] = new Proxy(EventTarget.prototype[method], { apply(target, self, args) {
        if (self === window || self === document) {
          const options = args[2] as boolean | AddEventListenerOptions | undefined;
          const key = `${self === window ? 'window' : 'document'}:${String(args[0])}:${typeof options === 'boolean' ? options : options?.capture ?? false}`;
          const handlers = listeners.get(key) ?? new Set();
          if (method === 'addEventListener') handlers.add(args[1]); else handlers.delete(args[1]);
          listeners.set(key, handlers);
        }
        return Reflect.apply(target, self, args);
      } });
    }
  });
  const api = async (path: string, data: unknown, method = 'POST') => {
    const r = await request.fetch(base + '/api' + path, { method, headers: { Origin: base }, data }); expect(r.ok()).toBeTruthy(); return r.json();
  };
  try {
    await api('/settings', { targetBricks: 20000, initialBricks: 0, autoNext: false }, 'PATCH');
    await api('/round/start', {});
    for (const ruleId of ['messi_2', 'ronaldo_2', 'messi_3']) await api('/mock/event', { ruleId });
    await page.setViewportSize({ width: 1440, height: 900 }); await page.goto(base + '/admin');
    await expect(page.getByTestId('score-messi')).toHaveText('10');
    const intervals = () => page.evaluate(() => (window as Window & { qaIntervals?: Set<number> }).qaIntervals!.size);
    const intervalCount = await intervals();
    // Count application handlers separately from Playwright's own injected
    // hit-target interceptors; listener-debug.json preserves their exact code.
    const listeners = () => page.evaluate(() => [...(window as Window & { qaListeners?: Map<string, Set<unknown>> }).qaListeners!.entries()]
      .filter(([key]) => !key.includes('__playwright_global_listeners_check__'))
      .reduce((n, [, handlers]) => n + [...handlers].filter((handler) => !String(handler).includes('_hitTargetInterceptor')).length, 0));
    const listenerCount = await listeners();
    const views = [['overview','Tổng quan'],['battle','Trận đấu'],['tikfinity','TikFinity'],['mapping','Mapping quà'],['testing','Thử nghiệm'],['history','Lịch sử'],['statistics','Thống kê'],['audio','Âm thanh'],['settings','Cấu hình'],['backup','Sao lưu']] as const;
    const evidence: unknown[] = [];
    for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      for (const [id, name] of views) {
        await adminNav(page, name);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        const audit = await page.evaluate(() => {
          const root = document.querySelector('.dashboard')!;
          const buttons = [...root.querySelectorAll('button')].filter((e) => e.getClientRects().length && !e.closest('dialog:not([open])'));
          const undersized = buttons.filter((e) => e.getBoundingClientRect().height < 43.9).map((e) => e.textContent);
          const groups = [...root.querySelectorAll('.button-row,.row-actions,.source-buttons,.audio-preview-grid')].filter((e) => e.getClientRects().length);
          const gaps = groups.map((e) => ({ className: e.className, gap: getComputedStyle(e).gap }));
          const luminance = (color: string) => {
            const channels = color.match(/[\d.]+/g)!.slice(0, 3).map((v) => { const n = Number(v) / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; });
            return channels[0]! * .2126 + channels[1]! * .7152 + channels[2]! * .0722;
          };
          const contrastFailures: { text: string; ratio: number }[] = []; let minContrast = 21;
          for (const element of root.querySelectorAll('*')) {
            if (!element.getClientRects().length || element.closest('button:disabled,fieldset:disabled') || ![...element.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())) continue;
            const style = getComputedStyle(element); let ancestor: Element | null = element; let bg = 'rgb(8,14,25)';
            while (ancestor) { const color = getComputedStyle(ancestor).backgroundColor; if (color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent') { bg = color; break; } ancestor = ancestor.parentElement; }
            const a = luminance(style.color); const b = luminance(bg); const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
            minContrast = Math.min(minContrast, ratio);
            const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700);
            if (ratio < (large ? 3 : 4.5)) contrastFailures.push({ text: element.textContent!.trim().slice(0, 80), ratio });
          }
          return { undersized, gaps, minContrast, contrastFailures };
        });
        expect(audit.undersized).toEqual([]);
        expect(audit.contrastFailures).toEqual([]);
        evidence.push({ view: id, viewport: size, ...audit });
        await page.screenshot({ animations: 'disabled', path: `${dir}/${id}-${size.width === 1440 ? 'desktop' : 'mobile'}.png`, fullPage: true });
        const workspace = await page.locator('.admin-workspace').boundingBox();
        expect(workspace!.x).toBe(size.width === 1440 ? 248 : 0);
      }
    }
    for (const size of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }, { width: 768, height: 1024 }, { width: 390, height: 693 }]) {
      await page.setViewportSize(size); await adminNav(page, 'Tổng quan');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      await page.screenshot({ animations: 'disabled', path: `${dir}/overview-${size.width}x${size.height}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await writeFile(`${dir}/listener-debug.json`, JSON.stringify(await page.evaluate(() => [...(window as Window & { qaListeners?: Map<string, Set<unknown>> }).qaListeners!.entries()].map(([key, value]) => ({ key, handlers: [...value].map(String) }))), null, 2));
    const listenersAfterNavigation = await listeners();
    expect(await intervals()).toBe(intervalCount); expect(listenersAfterNavigation).toBe(listenerCount); expect(sockets.filter((s) => s.endsWith('/ws'))).toHaveLength(1);
    // Independent group saves and navigation preserve unsaved DOM/audio drafts.
    await adminNav(page, 'Cấu hình'); await page.getByLabel('Camera (ms)', { exact: true }).fill('777');
    await adminNav(page, 'Âm thanh');
    await page.getByLabel('Âm lượng tổng (Master Volume)', { exact: true }).fill('43');
    await page.locator('[data-sound-key=build_single]').click();
    await expect(page.getByRole('status').filter({ hasText: 'Nghe thử Xây thường' })).toBeVisible();
    await adminNav(page, 'Cấu hình');
    await expect(page.getByLabel('Camera (ms)', { exact: true })).toHaveValue('777');
    await page.getByLabel('Mục tiêu gạch', { exact: true }).fill('30000');
    await page.getByRole('button', { name: 'Lưu cấu hình', exact: true }).click();
    await expect(page.getByText('Đã lưu cấu hình.', { exact: false })).toBeVisible();
    await expect(page.getByLabel('Camera (ms)', { exact: true })).toHaveValue('777');
    const official = await (await request.get(base + '/api/settings')).json();
    expect(official.targetBricks).toBe(30000); expect(official.visual.cameraMs).not.toBe(777);
    const game = await context.newPage(); await game.goto(base + '/game');
    await game.getByRole('button', { name: /ENABLE AUDIO/ }).click();
    await expect(game.getByRole('button', { name: 'AUDIO ENABLED' })).toBeVisible();
    await game.close();
    await adminNav(page, 'Âm thanh');
    await expect(page.getByLabel('Âm lượng tổng (Master Volume)', { exact: true })).toHaveValue('43');
    for (const key of ['build_single','build_combo','build_super','break_small','break_large','victory']) await page.locator(`[data-sound-key=${key}]`).click();
    await page.getByRole('button', { name: 'Lưu âm thanh', exact: true }).click();
    await expect(page.getByText('Đã lưu âm thanh', { exact: true })).toBeVisible();
    expect((await (await request.get(base + '/api/settings')).json()).audio.master).toBe(43);
    await page.getByRole('button', { name: 'Dừng nghe thử', exact: true }).click();
    await adminNav(page, 'Lịch sử');
    await page.getByRole('tab', { name: 'Lịch sử quà', exact: true }).focus(); await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Lịch sử trận đấu', exact: true })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Lịch sử trận đấu', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home'); await expect(page.getByRole('tab', { name: 'Lịch sử quà', exact: true })).toBeFocused();
    await adminNav(page, 'Mapping quà');
    await page.getByLabel('Tìm rule hoặc Gift ID', { exact: true }).fill('messi_2');
    await expect(page.locator('tr[data-rule-id]')).toHaveCount(1);
    await page.getByLabel('Lọc phe', { exact: true }).selectOption('ronaldo');
    await expect(page.locator('tr[data-rule-id]')).toHaveCount(0);
    await page.screenshot({ animations: 'disabled', path: `${dir}/empty-state.png`, fullPage: true });
    await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
    await expect(page.locator('tr[data-rule-id]')).toHaveCount(10);
    await page.getByRole('button', { name: 'Thêm rule', exact: true }).click();
    await page.screenshot({ animations: 'disabled', path: `${dir}/rule-editor.png` });
    await page.keyboard.press('Tab'); await expect(page.getByLabel('Tên hiển thị', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.admin-workspace')).toHaveCSS('transition-duration', '0s');
    await writeFile(`${dir}/layout-audit.json`, JSON.stringify({ evidence, intervalCount, finalIntervals: await intervals(), listenerCount, listenersAfterNavigation, listenerScope: 'Application window/document handlers; Playwright interceptors identified in listener-debug.json excluded', sockets, errors }, null, 2));
    expect(errors).toEqual([]);
  } finally { for (const extra of context.pages()) if (extra !== page) await extra.close().catch(() => {}); await page.goto('about:blank').catch(() => {}); await app.close(); }
});

test('04B source loading, API errors and active state remain visible beside controls', async ({ page, request }) => {
  const { startServer } = await import('../../apps/server/src/server.ts');
  const app = await startServer({ port: 0, databasePath: ':memory:' });
  const base = `http://127.0.0.1:${app.address.port}`; const dir = 'docs/qa/04b-admin-redesign';
  let release = () => {};
  try {
    await page.goto(base + '/admin');
    const mock = page.getByRole('button', { name: 'Chọn MOCK', exact: true });
    const live = page.getByRole('button', { name: 'Chọn TIKFINITY', exact: true });
    const feedback = page.getByTestId('source-feedback');
    await expect(mock).toHaveAttribute('aria-pressed', 'true');
    let ready!: () => void; const held = new Promise<void>((resolve) => { ready = resolve; });
    await page.route('**/api/provider/source', async (route) => {
      const response = await route.fetch(); ready();
      await new Promise<void>((resolve) => { release = resolve; }); await route.fulfill({ response });
    });
    await live.click(); await held;
    await expect(mock).toBeDisabled(); await expect(live).toBeDisabled();
    await expect(feedback).toContainText('Đang gửi');
    await page.screenshot({ animations: 'disabled', path: `${dir}/loading-state.png`, fullPage: true });
    release(); await expect(live).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ animations: 'disabled', path: `${dir}/source-active.png`, fullPage: true });
    await page.unroute('**/api/provider/source');
    await page.route('**/api/provider/source', (route) => route.fulfill({ status: 503, json: { error: 'QA source API unavailable' } }));
    await mock.click(); await expect(feedback).toContainText('HTTP 503: QA source API unavailable');
    await expect(live).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ animations: 'disabled', path: `${dir}/error-state.png`, fullPage: true });
    await page.unroute('**/api/provider/source'); await mock.click();
    await expect(mock).toHaveAttribute('aria-pressed', 'true');
    const started = await request.post(base + '/api/round/start', { headers: { Origin: base }, data: {} }); expect(started.ok()).toBeTruthy();
    await live.click(); await expect(feedback).toContainText('HTTP 409'); await expect(feedback).toContainText('Dừng trận');
    await page.screenshot({ animations: 'disabled', path: `${dir}/http409.png`, fullPage: true });
  } finally { release(); await page.goto('about:blank').catch(() => {}); await app.close(); }
});
