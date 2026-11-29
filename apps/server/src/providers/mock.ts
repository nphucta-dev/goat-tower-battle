import { mockEventSchema, normalizedEventSchema } from '@goat/shared';
import type { GameEngine } from '../core/engine.ts';
import { CoreError } from '../core/errors.ts';

export class MockProvider {
  private readonly engine: GameEngine;
  private readonly seed: string;
  private readonly clock: () => Date;
  private sequence = 0;
  constructor(engine: GameEngine, { seed = engine.sessionId, clock = () => new Date() }: { seed?: string; clock?: () => Date } = {}) {
    this.engine = engine; this.seed = seed; this.clock = clock;
  }
  emit(input: unknown) {
    if (this.engine.store.settings().provider !== 'mock') throw new CoreError(403, 'Mock events require mock mode.');
    const event = mockEventSchema.parse(input);
    return this.engine.ingest(normalizedEventSchema.parse({ ...event, source: 'mock',
      id: event.id ?? `mock:${this.seed}:${++this.sequence}`, timestamp: event.timestamp ?? this.clock().toISOString() }));
  }
}
