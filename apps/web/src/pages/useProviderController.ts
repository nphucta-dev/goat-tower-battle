import { useEffect, useRef, useState } from 'react';
import type { Source } from '@goat/shared';
import type { AdminView } from './useAdminController';

interface ProviderState { socket: string; source: string; live: string; endpoint: string; fixtureMode: boolean;
  received: number; gifts: number; errors: number; duplicates: number; unmapped: number; unsupported: number;
  lastEventAt: string | null; lastError: string; retryMs: number; operatorVersion: string; }
interface Gift { giftId: string; giftName: string | null; quantity: number; lastReceivedAt: string }
interface Revenue { gifts: number; missingCoinQuantity: number; coinTotal: number | null; estimatedNetVnd: number | null }
interface Summary { total: Revenue; messi: Revenue; ronaldo: Revenue; unattributed: Revenue; coverageComplete: boolean }
async function api(path: string, data?: unknown) {
  const r = await fetch(`/api${path}`, { signal: AbortSignal.timeout(5000), ...(data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }) });
  const body: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    const reason = body !== null && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : r.statusText || 'Phản hồi không hợp lệ';
    throw new Error(`HTTP ${r.status}: ${reason}`);
  }
  if (body === null) throw new Error(`HTTP ${r.status}: Phản hồi JSON không hợp lệ`);
  return body;
}
export function useProviderController({ onSourceChange, onBusyChange, onMutation, view }: {
  onSourceChange: (source: Source) => void; onBusyChange: (busy: boolean) => void; onMutation: () => void; view: AdminView;
}) {
  const [state, setState] = useState<ProviderState | null>(null);
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [version, setVersion] = useState('1.7.0'); const [coins, setCoins] = useState(false);
  const [selected, setSelected] = useState<Record<string, string>>({}); const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false); const [notice, setNotice] = useState('');
  const [readError, setReadError] = useState(''); const [dataError, setDataError] = useState('');
  const epoch = useRef(0); const mutating = useRef(false);
  const callbacks = useRef({ onSourceChange, onBusyChange, onMutation }); callbacks.current = { onSourceChange, onBusyChange, onMutation };
  const dataCache = useRef(new Map<string, { path: string; at: number }>());
  const refreshNow = useRef<() => void>(() => {});
  const mounted = useRef(false);
  const accept = (next: ProviderState) => { setState(next); callbacks.current.onSourceChange(next.source as Source); };
  const acceptRef = useRef(accept); acceptRef.current = accept;
  // Source/socket status never waits for income/catalog APIs. Fence reads started before a mutation.
  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController(); let reading = false;
    const refresh = async () => {
      if (reading || mutating.current) return;
      reading = true; const generation = epoch.current;
      try {
        const r = await fetch('/api/provider', { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5000)]) });
        if (!r.ok) throw new Error(`HTTP ${r.status}: Không đọc được nguồn/kết nối`);
        const next = await r.json() as ProviderState;
        if (!abort.signal.aborted && generation === epoch.current) { acceptRef.current(next); setReadError(''); }
      } catch (e) {
        if (!abort.signal.aborted && generation === epoch.current) setReadError(e instanceof Error ? e.message : 'Không đọc được nguồn');
      } finally { reading = false; }
    };
    refreshNow.current = () => { void refresh(); };
    void refresh(); const timer = setInterval(() => void refresh(), 1000);
    return () => { mounted.current = false; clearInterval(timer); abort.abort(); refreshNow.current = () => {}; };
  }, []);
  useEffect(() => {
    const abort = new AbortController(); let busy = false;
    const refresh = async () => {
      if (busy || mutating.current || document.hidden) return;
      const paths = view === 'tikfinity' ? [`/provider/unmapped?limit=50&offset=${offset}`] : view === 'statistics' ? ['/provider/stats'] : [];
      const due = paths.filter((path) => { const last = dataCache.current.get(path.split('?')[0]!); return last?.path !== path || Date.now() - last.at >= (view === 'tikfinity' ? 5000 : 2000); });
      if (!due.length) return;
      busy = true; const generation = epoch.current;
      try {
        const results = await Promise.allSettled(due.map(async (p) => {
          const key = p.split('?')[0]!; const entry = { path: p, at: Date.now() }; dataCache.current.set(key, entry);
          try {
            const r = await fetch(`/api${p}`, { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5000)]) });
            if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
            const data: unknown = await r.json();
            if (!abort.signal.aborted && generation === epoch.current) {
              if (p.startsWith('/provider/unmapped')) setGifts(data as Gift[]);
              else setSummary(data as Summary);
            }
          } finally {
            if ((abort.signal.aborted || generation !== epoch.current) && dataCache.current.get(key) === entry) dataCache.current.delete(key);
          }
        }));
        if (!abort.signal.aborted && generation === epoch.current) setDataError(results.flatMap((r) => r.status === 'rejected' ? [String(r.reason)] : []).join('; '));
      } catch { if (!abort.signal.aborted) setDataError('Không đọc được dữ liệu quà/thống kê'); }
      finally { busy = false; }
    };
    void refresh(); const timer = setInterval(() => void refresh(), 1000);
    return () => { clearInterval(timer); abort.abort(); };
  }, [offset, view]);
  const act = async (path: string, data: unknown, message: string, providerResponse = true) => {
    if (mutating.current) return;
    mutating.current = true; epoch.current++; setBusy(true); callbacks.current.onBusyChange(true); setError(''); setNotice('');
    try {
      const result = await api(path, data);
      if (!mounted.current) return;
      if (providerResponse) { acceptRef.current(result as ProviderState); setReadError(''); }
      epoch.current++; dataCache.current.clear(); callbacks.current.onMutation();
      setNotice(message);
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Thao tác thất bại'); }
    finally {
      mutating.current = false;
      if (mounted.current) { setBusy(false); callbacks.current.onBusyChange(false); refreshNow.current(); }
    }
  };
  return { state, gifts, summary, version, setVersion, coins, setCoins, selected, setSelected, offset, setOffset, busy, notice, error, readError, dataError, act };
}

export type ProviderController = ReturnType<typeof useProviderController>;
