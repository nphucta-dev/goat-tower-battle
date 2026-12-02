import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { configImportSchema, giftRuleSchema, roundSchema, settingsSchema } from '@goat/shared';
import type { GiftRule, Round, Settings, Source } from '@goat/shared';
import { useLiveState } from '../live.ts';
import { useProviderController } from './useProviderController';

interface LedgerRow { event: { id: string; source: Source; giftName?: string; username?: string; timestamp?: string }; rule: GiftRule | null; status: string; reason: string; quantityDelta: number; brickDelta: number; receivedAt: string }
interface Stats { giftQuantity: number; appliedQuantity: number; coinTotal: number | null; estimatedNetVnd: number | null; wins: { messi: number; ronaldo: number } }
type StatsBySource = Record<Source, Stats>;

async function request(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`/api${path}`, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), ...(signal ? { signal } : {}) });
  if (response.status === 204) return null;
  const data: unknown = await response.json();
  if (!response.ok) {
    const detail = typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string' ? data.error : 'Server không hoàn tất yêu cầu.';
    throw new Error(`${detail} (HTTP ${response.status})`);
  }
  return data;
}
export function useAdminController() {
  const { snapshot, connection } = useLiveState();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [settingsKey, setSettingsKey] = useState(0);
  const [rules, setRules] = useState<GiftRule[]>([]);
  const [stats, setStats] = useState<StatsBySource | null>(null);
  const [events, setEvents] = useState<LedgerRow[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [offset, setOffset] = useState(0);
  const [roundOffset, setRoundOffset] = useState(0);
  const [historySource, setHistorySource] = useState<Source>('mock');
  const [editor, setEditor] = useState<GiftRule | null>(null);
  const [isNewRule, setIsNewRule] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [mockRule, setMockRule] = useState('');
  const [secondRule, setSecondRule] = useState('');
  const [importText, setImportText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [providerBusy, setProviderBusy] = useState(false);
  const [configuredSource, setConfiguredSource] = useState<Source | null>(null);
  const [readError, setReadError] = useState('');
  const configuredRef = useRef<Source | null>(null);
  const sourceChanged = useCallback((source: Source) => {
    configuredRef.current = source; setConfiguredSource(source);
    setSettings((current) => current ? { ...current, provider: source } : current);
  }, []);
  const dirty = useRef(true);
  const inFlight = useRef(false);

  const state = snapshot?.state;
  const round = state?.round;
  const online = connection === 'connected' && snapshot !== null;
  const [editorOpen, setEditorOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const provider = useProviderController({ onSourceChange: sourceChanged, onBusyChange: setProviderBusy, revision: snapshot?.revision });

  const refresh = useCallback(async (signal: AbortSignal) => {
    if (inFlight.current) { dirty.current = true; return; }
    inFlight.current = true; dirty.current = false; setLoading(true);
    try {
      const reads: [string, (data: unknown) => void][] = [
        ['/settings', (data) => { const next = settingsSchema.parse(data); setSettings({ ...next, provider: configuredRef.current ?? next.provider }); }],
        ['/rules', (data) => setRules(giftRuleSchema.array().parse(data))],
        ['/stats', (data) => setStats(data as StatsBySource)],
        [`/events?limit=20&offset=${offset}&source=${historySource}`, (data) => setEvents(data as LedgerRow[])],
        [`/rounds?limit=10&offset=${roundOffset}&source=${historySource}`, (data) => setRounds(roundSchema.array().parse(data))],
      ];
      const results = await Promise.allSettled(reads.map(async ([path, apply]) => {
        const data = await request(path, 'GET', undefined, signal);
        if (!signal.aborted) apply(data);
      }));
      if (!signal.aborted) setReadError(results.flatMap((r, index) => r.status === 'rejected' ? [`${reads[index]![0]}: ${String(r.reason)}`] : []).join('; '));
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : 'Không đọc được dữ liệu. Hãy thử tải lại.');
    } finally { inFlight.current = false; if (!signal.aborted) setLoading(false); }
  }, [offset, roundOffset, historySource]);
  useEffect(() => { dirty.current = true; }, [snapshot?.revision, snapshot?.sessionId]);
  useEffect(() => {
    const controller = new AbortController(); dirty.current = true; void refresh(controller.signal);
    // Coalesce revision bursts; only one bounded REST batch can be active.
    const timer = setInterval(() => { if (dirty.current && !inFlight.current) void refresh(controller.signal); }, 350);
    return () => { clearInterval(timer); controller.abort(); };
  }, [refresh]);

  async function act(work: () => Promise<unknown>, message: string) {
    setBusy(true); setError(''); setNotice('');
    try { await work(); dirty.current = true; setNotice(message); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Yêu cầu thất bại. Hãy thử lại.'); }
    finally { setBusy(false); }
  }
  function command(action: string) {
    if (action === 'reset' && !window.confirm('Reset trận về trạng thái chờ? Lịch sử và số trận thắng được giữ lại.')) return;
    void act(() => request(`/round/${action}`, 'POST', action === 'reset' ? { confirm: true } : {}), 'Server đã nhận lệnh điều khiển.');
  }
  function saveSettings(event: FormEvent<HTMLFormElement>, group: 'game' | 'visual' | 'revenue' = 'game') {
    event.preventDefault(); const form = new FormData(event.currentTarget); const numeric = (key: string) => Number(form.get(key));
    if (group === 'game' && numeric('initialBricks') >= numeric('targetBricks')) {
      setError('Gạch khởi đầu phải nhỏ hơn mục tiêu gạch. Sửa một trong hai trường rồi lưu lại.'); return;
    }
    void act(async () => {
      const patch = group === 'visual' ? { visual: { cameraMs: numeric('cameraMs'), singleDropMs: numeric('singleDropMs'), comboStepMs: numeric('comboStepMs'), maxBatchMs: numeric('maxBatchMs') } }
        : group === 'revenue' ? { revenueVndPerCoin: numeric('revenueVndPerCoin') } : {
        targetBricks: numeric('targetBricks'), initialBricks: numeric('initialBricks'), autoNext: form.has('autoNext'), celebrationMs: numeric('celebrationMs'),
      };
      const next = await request('/settings', 'PATCH', patch);
      setSettings(settingsSchema.parse(next));
    }, 'Đã lưu cấu hình. Mục tiêu và gạch khởi đầu áp dụng từ trận kế tiếp.');
  }
  function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editor) return;
    void act(async () => {
      const valid = giftRuleSchema.parse(editor);
      if (isNewRule) await request('/rules', 'POST', valid);
      else { const { id, ...patch } = valid; await request(`/rules/${encodeURIComponent(id)}`, 'PATCH', patch); }
      setEditor(null); setEditorOpen(false);
    }, 'Đã lưu rule. Event mới dùng mapping mới.');
  }
  function sendMock(ruleId: string, count = quantity) { return request('/mock/event', 'POST', { ruleId, quantity: count }); }
  function combo() {
    if (!mockRule) return;
    void act(async () => {
      const key = `admin-${crypto.randomUUID()}`;
      for (const [index, cumulative] of [1, 2, 5, 5].entries()) await request('/mock/event', 'POST', { ruleId: mockRule, quantity: 1, streak: { key, cumulative, final: index === 3, finalTrusted: true } });
    }, 'Đã gửi combo MOCK 1 → 2 → 5 → 5 final. Tổng tối đa 5 quà, không cộng lặp.');
  }
  function importConfig() {
    let config: ReturnType<typeof configImportSchema.parse>;
    try { config = configImportSchema.parse({ ...JSON.parse(importText) as object, confirm: true }); }
    catch { setError('JSON cấu hình không hợp lệ. Dùng file xuất từ dashboard và kiểm tra các trường trước khi nhập.'); return; }
    if (!window.confirm(`Thay cấu hình và ${config.rules.length} rule bằng JSON này? Các rule bị loại sẽ được archive.`)) return;
    void act(async () => {
      await request('/config/import', 'POST', config); setSettings(config.settings); setSettingsKey((value) => value + 1); setEditor(null);
    }, 'Đã nhập cấu hình. Lịch sử và số trận thắng được giữ lại.');
  }
  function exportConfig() {
    void act(async () => {
      const config = await request('/config/export'); const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = 'goat-tower-config.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'Đã xuất cấu hình JSON.');
  }
  const disabled = busy || providerBusy || !online;
  const mockDisabled = disabled || configuredSource !== 'mock' || state?.status !== 'RUNNING' || round?.source !== 'mock';
  const validQuantity = Number.isInteger(quantity) && quantity >= 1 && quantity <= 1_000_000;

  return { snapshot, state, round, online, connection, settings, setSettings, settingsKey, setSettingsKey, rules, stats, events, rounds,
    offset, setOffset, roundOffset, setRoundOffset, historySource, setHistorySource, editor, setEditor, editorOpen, setEditorOpen, isNewRule, setIsNewRule,
    quantity, setQuantity, mockRule, setMockRule, secondRule, setSecondRule, importText, setImportText, error, setError,
    notice, busy, disabled, mockDisabled, validQuantity, configuredSource, readError, loading, provider,
    act, command, saveSettings, saveRule, sendMock, combo, importConfig, exportConfig, request,
    retry: () => { dirty.current = true; },
  };
}
export type AdminController = ReturnType<typeof useAdminController>;
