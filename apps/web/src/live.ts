import { useEffect, useRef, useState } from 'react';
import { presentationSchema, snapshotSchema } from '@goat/shared';
import type { GameSnapshot, PresentationEvent } from '@goat/shared';
import { PresentationGate } from './presentation.ts';
import { benchmarkEnabled, benchmarkMark, benchmarkSetDisconnect } from './benchmark.ts';

export function isNewSnapshot(previous: GameSnapshot | null, next: GameSnapshot) {
  return previous === null || previous.sessionId !== next.sessionId || next.revision > previous.revision;
}

export function useLiveState(handlers: {
  snapshot?: (snapshot: GameSnapshot, first: boolean) => void;
  presentation?: (event: PresentationEvent) => void;
  disconnect?: () => void;
} = {}) {
  const callbacks = useRef(handlers);
  callbacks.current = handlers;
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [connection, setConnection] = useState('connecting');
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let active = true;
    let socket: WebSocket;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let previous: GameSnapshot | null = null;
    const gate = new PresentationGate();
    const connect = () => {
      if (!active) return;
      const current = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`);
      socket = current;
      benchmarkSetDisconnect(() => current.close(1000, 'Local benchmark reconnect'));
      current.onopen = () => {
        if (!active || socket !== current) return;
        attempt = 0; previous = null;
        setGeneration((value) => value + 1); setConnection('connected');
      };
      current.onmessage = (event) => {
        if (!active || socket !== current) return;
        const receivedAt = benchmarkEnabled ? performance.now() : undefined;
        try {
          if (typeof event.data !== 'string' || event.data.length > 16 * 1024) throw new Error('Invalid snapshot');
          const raw: unknown = JSON.parse(event.data);
          if (typeof raw === 'object' && raw !== null && 'type' in raw && raw.type === 'game.presentation') {
            const effect = presentationSchema.parse(raw);
            benchmarkMark(effect, 'presentationReceived', receivedAt);
            const accepted = gate.accept(effect);
            benchmarkMark(effect, accepted ? 'gateAccepted' : 'gateRejected');
            if (accepted) callbacks.current.presentation?.(effect);
          } else {
            const next = snapshotSchema.parse(raw);
            benchmarkMark(next, 'snapshotReceived', receivedAt);
            if (isNewSnapshot(previous, next)) {
              const first = previous === null;
              previous = next; gate.snapshot(next, first);
              callbacks.current.snapshot?.(next, first);
              setSnapshot(next);
            }
          }
        } catch { current.close(); }
      };
      current.onerror = () => current.close();
      current.onclose = () => {
        if (!active || socket !== current) return;
        setConnection('disconnected'); setSnapshot(null);
        callbacks.current.disconnect?.();
        timer = setTimeout(connect, Math.min(5000, 250 * 2 ** Math.min(attempt++, 5)));
      };
    };
    connect();
    return () => { active = false; clearTimeout(timer); benchmarkSetDisconnect(); socket?.close(); };
  }, []);
  return { snapshot, connection, generation };
}
