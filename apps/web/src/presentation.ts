import type { PresentationEvent } from '@goat/shared';

type Identity = { sessionId: string; roundId: string | null; revision: number };

/** O(1) memory: server commit revisions are unique and socket delivery is ordered. */
export class PresentationGate {
  private current: Identity | null = null;
  private consumed = -1;

  snapshot(next: Identity, first: boolean) {
    if (first || this.current?.sessionId !== next.sessionId || this.current.roundId !== next.roundId) this.consumed = next.revision;
    this.current = next;
  }
  accept(event: PresentationEvent) {
    if (!this.current || event.sessionId !== this.current.sessionId || event.roundId !== this.current.roundId
      || event.revision <= this.consumed || event.revision > this.current.revision) return false;
    this.consumed = event.revision;
    return true;
  }
}
