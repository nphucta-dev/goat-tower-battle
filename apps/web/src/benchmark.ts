/** Local opt-in probe. All timestamps below use this browser's performance clock. */
type Identity = { sessionId: string; revision: number; eventId?: string };
type Mark = Identity & { stages: Record<string, number> };
type Frame = { at: number; ms: number; objects: number; activeObjects: number; particles: number; tweens: number; textures: number; animating: boolean; effectsActive: boolean };
export interface BrowserBenchmark {
  reset(): void;
  read(): { marks: Mark[]; frames: Frame[]; droppedMarks: number; droppedFrames: number };
  disconnect?: (() => void) | undefined;
}
const enabled = typeof window !== 'undefined' && ['127.0.0.1', 'localhost'].includes(location.hostname)
  && new URLSearchParams(location.search).get('benchmark') === '1';
export function createBrowserBenchmark(enabled: boolean) {
  const marks = new Map<string, Mark>();
  const frames: Frame[] = [];
  let droppedMarks = 0; let droppedFrames = 0; let previousFrame: number | null = null;
  const pendingFrames = new Set<string>();
  return {
    reset() { marks.clear(); frames.length = 0; pendingFrames.clear(); droppedMarks = droppedFrames = 0; previousFrame = null; },
    read() { return { marks: [...marks.values()], frames: [...frames], droppedMarks, droppedFrames }; },
    mark(identity: Identity, stage: string, at?: number) {
      if (!enabled) return;
      const key = `${identity.sessionId}:${identity.revision}`;
      let mark = marks.get(key);
      if (!mark) {
        if (marks.size >= 2048) { droppedMarks++; return; }
        mark = { sessionId: identity.sessionId, revision: identity.revision, stages: {} }; marks.set(key, mark);
      }
      if (identity.eventId) mark.eventId = identity.eventId;
      mark.stages[stage] ??= at ?? performance.now();
      if (stage === 'rendererApplied' || stage === 'rendererPresented') pendingFrames.add(key);
    },
    postRender(sample: Omit<Frame, 'at' | 'ms'>, at = performance.now()) {
      if (!enabled) return;
      for (const key of pendingFrames) {
        const mark = marks.get(key);
        if (mark) {
          if (mark.stages['rendererApplied'] !== undefined) mark.stages['firstSnapshotPostRender'] ??= at;
          if (mark.stages['rendererPresented'] !== undefined) mark.stages['firstPresentationPostRender'] ??= at;
        }
      }
      pendingFrames.clear();
      if (previousFrame !== null) {
        if (frames.length < 12000) frames.push({ ...sample, at, ms: at - previousFrame });
        else droppedFrames++;
      }
      previousFrame = at;
    },
  };
}
const collector: BrowserBenchmark & ReturnType<typeof createBrowserBenchmark> = createBrowserBenchmark(enabled);
if (enabled) (window as Window & { __goatBenchmark?: BrowserBenchmark }).__goatBenchmark = collector;
export const benchmarkMark = collector.mark;
export const benchmarkPostRender = collector.postRender;
export function benchmarkSetDisconnect(disconnect?: () => void) { if (enabled) collector.disconnect = disconnect; }
export const benchmarkEnabled = enabled;
