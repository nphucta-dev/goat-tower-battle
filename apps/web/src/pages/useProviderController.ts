import { useEffect, useRef, useState } from 'react';
import type { Source } from '@goat/shared';

interface ProviderState { socket: string; source: string; live: string; endpoint: string; fixtureMode: boolean;
  received: number; gifts: number; errors: number; duplicates: number; unmapped: number; unsupported: number;
  lastEventAt: string | null; lastError: string; retryMs: number; operatorVersion: string; }
interface Gift { giftId: string; giftName: string | null; quantity: number; lastReceivedAt: string }
interface Revenue { gifts: number; missingCoinQuantity: number; coinTotal: number | null; estimatedNetVnd: number | null }
interface Summary { total: Revenue; messi: Revenue; ronaldo: Revenue; unattributed: Revenue; coverageComplete: boolean }
async function api(path: string, data?: unknown) {
  const r = await fetch(`/api${path}`, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const body: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    const reason = body !== null && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : r.statusText || 'Phản hồi không hợp lệ';
    throw new Error(`HTTP ${r.status}: ${reason}`);
  }
  if (body === null) throw new Error(`HTTP ${r.status}: Phản hồi JSON không hợp lệ`);
  return body;
}
export function useProviderController({ onSourceChange, onBusyChange, revision }: {
  onSourceChange: (source: Source) => void; onBusyChange: (busy: boolean) => void; revision: number | undefined;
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
  const callbacks = useRef({ onSourceChange, onBusyChange }); callbacks.current = { onSourceChange, onBusyChange };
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
        const r = await fetch('/api/provider', { signal: abort.signal });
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
  useEffect(() => { refreshNow.current(); }, [revision]);
  useEffect(() => {
    const abort = new AbortController(); let busy = false;
    const refresh = async () => {
      if (busy) return; busy = true;
      try {
        const paths = [`/provider/unmapped?limit=50&offset=${offset}`, '/provider/stats'];
        const results = await Promise.allSettled(paths.map(async (p, index) => {
          const r = await fetch(`/api${p}`, { signal: abort.signal });
          if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
          const data: unknown = await r.json();
          if (!abort.signal.aborted) {
            if (index === 0) setGifts(data as Gift[]);
            if (index === 1) setSummary(data as Summary);
          }
        }));
        if (!abort.signal.aborted) setDataError(results.flatMap((r) => r.status === 'rejected' ? [String(r.reason)] : []).join('; '));
      } catch { if (!abort.signal.aborted) setDataError('Không đọc được dữ liệu quà/thống kê'); }
      finally { busy = false; }
    };
    void refresh(); const timer = setInterval(() => void refresh(), 1000);
    return () => { clearInterval(timer); abort.abort(); };
  }, [offset]);
  const act = async (path: string, data: unknown, message: string, providerResponse = true) => {
    if (mutating.current) return;
    mutating.current = true; epoch.current++; setBusy(true); callbacks.current.onBusyChange(true); setError(''); setNotice('');
    try {
      const result = await api(path, data);
      if (!mounted.current) return;
      if (providerResponse) { acceptRef.current(result as ProviderState); setReadError(''); }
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
