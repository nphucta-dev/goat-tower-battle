import { useEffect, useState } from 'react';
import { snapshotSchema } from '@goat/shared';
import type { GameSnapshot } from '@goat/shared';

export function isNewSnapshot(previous: GameSnapshot | null, next: GameSnapshot) {
  return previous === null || previous.sessionId !== next.sessionId || next.revision > previous.revision;
}

export function useLiveState() {
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [connection, setConnection] = useState('connecting');
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let active = true;
    let socket: WebSocket;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let previous: GameSnapshot | null = null;
    const connect = () => {
      if (!active) return;
      const current = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`);
      socket = current;
      current.onopen = () => {
        if (!active || socket !== current) return;
        attempt = 0; previous = null;
        setGeneration((value) => value + 1); setConnection('connected');
      };
      current.onmessage = (event) => {
        if (!active || socket !== current) return;
        try {
          if (typeof event.data !== 'string' || event.data.length > 16 * 1024) throw new Error('Invalid snapshot');
          const next = snapshotSchema.parse(JSON.parse(event.data) as unknown);
          if (isNewSnapshot(previous, next)) { previous = next; setSnapshot(next); }
        } catch { current.close(); }
      };
      current.onerror = () => current.close();
      current.onclose = () => {
        if (!active || socket !== current) return;
        setConnection('disconnected'); setSnapshot(null);
        timer = setTimeout(connect, Math.min(5000, 250 * 2 ** Math.min(attempt++, 5)));
      };
    };
    connect();
    return () => { active = false; clearTimeout(timer); socket?.close(); };
  }, []);
  return { snapshot, connection, generation };
}
