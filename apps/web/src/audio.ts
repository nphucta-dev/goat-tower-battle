import type { AudioSettings, PresentationEvent } from '@goat/shared';
import { benchmarkMark } from './benchmark.ts';

export const soundKeys = ['build_single', 'build_combo', 'build_super', 'break_small', 'break_large', 'victory'] as const;
export type SoundKey = typeof soundKeys[number];
export function synthesize(key: SoundKey, rate = 44100) {
  const length = key === 'victory' ? .9 : key === 'build_combo' ? .55 : .4;
  const samples = new Float32Array(Math.ceil(length * rate));
  let seed = 17;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate; seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    let value = 0;
    const hits = key === 'victory' ? 4 : key === 'build_combo' ? 3 : 1;
    for (let hit = 0; hit < hits; hit++) {
      const age = t - hit * .12; if (age < 0) continue;
      const frequency = key === 'victory' ? [523.25, 659.25, 783.99, 1046.5][hit]!
        : key === 'build_super' ? 440 : 1250 + hit * 160;
      const envelope = Math.min(1, age * 900) * Math.exp(-age * (key === 'victory' ? 7 : 24));
      value += (Math.sin(2 * Math.PI * frequency * age) + .35 * Math.sin(2 * Math.PI * frequency * 2.73 * age)) * envelope * .075;
      if (key.startsWith('break')) value += (seed / 0xffffffff * 2 - 1) * Math.exp(-age * 18) * (key === 'break_large' ? .13 : .07);
    }
    samples[i] = value;
  }
  return samples;
}

/** Explicit user activation + exclusive same-origin Web Lock. No delayed event queue. */
export class GameAudio {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private release: (() => void) | null = null;
  private readonly buffers = new Map<SoundKey, AudioBuffer>();
  private readonly voices = new Set<AudioBufferSourceNode>();
  private last = -Infinity;
  private closed = false;
  private settings: AudioSettings = { master: 70, sfx: 70, muted: false, victory: true };
  played = 0;
  lastSound = '';
  peakVoices = 0;
  onStatus: ((status: string) => void) | null = null;
  get stream() { return this.capture?.stream; }
  private capture: MediaStreamAudioDestinationNode | null = null;
  status = 'AUDIO BLOCKED — ENABLE AUDIO';
  configure(settings: AudioSettings) {
    this.settings = settings;
    if (this.gain && this.context) this.gain.gain.setTargetAtTime(settings.muted ? 0 : (settings.master / 100) ** 2 * (settings.sfx / 100) ** 2, this.context.currentTime, .02);
    if (settings.muted) this.stop();
  }
  async enable() {
    if (this.closed) return false;
    if (location.hostname !== '127.0.0.1') { this.status = 'OPEN 127.0.0.1 TO ENABLE AUDIO'; return false; }
    if (this.release && this.context?.state === 'running') return true;
    if (!navigator.locks) { this.status = 'AUDIO UNAVAILABLE'; return false; }
    // Resume inside the click handler, before waiting on another asynchronous operation.
    this.context ??= new AudioContext();
    this.context.onstatechange = () => {
      if (!this.closed && this.release) {
        this.status = this.context?.state === 'running' ? 'AUDIO ENABLED' : 'AUDIO BLOCKED — ENABLE AUDIO';
        this.onStatus?.(this.status);
      }
    };
    try { await this.context.resume(); } catch { this.status = 'AUDIO BLOCKED — ENABLE AUDIO'; return false; }
    if (this.context.state !== 'running') return false;
    if (this.release) { this.status = 'AUDIO ENABLED'; return true; }
    return await new Promise<boolean>((resolve) => {
      void navigator.locks.request('goat-audio-output', { ifAvailable: true }, async (lock) => {
        if (this.closed) { resolve(false); return; }
        if (!lock) { this.status = 'AUDIO ACTIVE IN ANOTHER TAB'; resolve(false); return; }
        if (!this.gain) {
          this.gain = this.context!.createGain();
          const limiter = this.context!.createDynamicsCompressor(); limiter.threshold.value = -10; limiter.ratio.value = 12;
          this.gain.connect(limiter); limiter.connect(this.context!.destination);
          this.capture = this.context!.createMediaStreamDestination(); limiter.connect(this.capture);
          for (const key of soundKeys) {
            const data = synthesize(key, this.context!.sampleRate);
            const buffer = this.context!.createBuffer(1, data.length, this.context!.sampleRate);
            buffer.copyToChannel(data, 0); this.buffers.set(key, buffer);
          }
        }
        this.configure(this.settings); this.status = 'AUDIO ENABLED';
        await new Promise<void>((done) => { this.release = done; resolve(true); });
      });
    });
  }
  play(key: string, event?: PresentationEvent) {
    if (!this.release || !this.context || !this.gain || this.context.state !== 'running'
      || this.settings.muted || !this.settings.master || !this.settings.sfx) return;
    const buffer = this.buffers.get(key as SoundKey); if (!buffer || (key === 'victory' && !this.settings.victory)) return;
    if (this.voices.size >= 4) {
      if (key !== 'victory') return;
      const oldest = this.voices.values().next().value!;
      oldest.stop(); oldest.disconnect(); this.voices.delete(oldest);
    }
    if (key !== 'victory' && this.context.currentTime - this.last < .08) return;
    this.last = this.context.currentTime;
    const source = this.context.createBufferSource(); source.buffer = buffer; source.connect(this.gain);
    this.voices.add(source); source.onended = () => { this.voices.delete(source); source.disconnect(); };
    this.played++; this.lastSound = key; this.peakVoices = Math.max(this.peakVoices, this.voices.size); source.start();
    if (event) benchmarkMark(event, 'audioScheduled');
  }
  present(event: PresentationEvent) { this.play(event.soundKey, event); if (event.winner) this.play('victory', event); }
  stop() { for (const voice of this.voices) { voice.stop(); voice.disconnect(); } this.voices.clear(); }
  close() { this.closed = true; this.stop(); this.release?.(); this.release = null; void this.context?.close(); }
  diagnostics() { return { played: this.played, voices: this.voices.size, status: this.status }; }
}
