export interface SnapshotPeer {
  readyState: number;
  bufferedAmount: number;
  terminate(): void;
  send(data: string): void;
}

export function sendSnapshot(peer: SnapshotPeer, data: string) {
  if (peer.readyState !== 1) return;
  if (peer.bufferedAmount > 64 * 1024) { peer.terminate(); return; }
  peer.send(data);
}
