import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { PlayScene } from '../game/PlayScene';
import { useLiveState } from '../live';
import { GameAudio } from '../audio';
import { benchmarkEnabled, benchmarkPostRender } from '../benchmark';

export default function GamePage({ overlay }: { overlay: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<PlayScene | null>(null);
  const audio = useRef<GameAudio | null>(null);
  const identity = useRef('');
  const [audioStatus, setAudioStatus] = useState('AUDIO BLOCKED — ENABLE AUDIO');
  const { connection, generation } = useLiveState({
    snapshot: (snapshot, first) => {
      const next = `${snapshot.sessionId}:${snapshot.roundId}`;
      if (first || next !== identity.current || snapshot.state.status === 'IDLE') audio.current?.stop();
      identity.current = next; audio.current?.configure(snapshot.audio);
      scene.current?.applySnapshot(snapshot, first);
    },
    presentation: (event) => { scene.current?.present(event); audio.current?.present(event);
      const canvas = container.current?.querySelector('canvas'); if (canvas) {
        canvas.dataset['audioPlayed'] = String(audio.current?.played ?? 0);
        canvas.dataset['audioLastSound'] = audio.current?.lastSound ?? '';
        canvas.dataset['audioPeakVoices'] = String(audio.current?.peakVoices ?? 0);
      }
    },
    disconnect: () => { scene.current?.clearEffects(); audio.current?.stop(); },
  });
  useEffect(() => {
    if (!container.current) return;
    audio.current = new GameAudio();
    audio.current.onStatus = setAudioStatus;
    const play = new PlayScene();
    scene.current = play;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container.current,
      width: 1080,
      height: 1920,
      backgroundColor: '#0b1422',
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [play],
    });
    game.canvas.setAttribute('role', 'img');
    if (benchmarkEnabled) game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      if (game.canvas.dataset['scene'] !== 'play') return;
      benchmarkPostRender({ objects: play.children.length,
        activeObjects: play.children.list.filter((object) => object.active).length,
        particles: Number(game.canvas.dataset['activeParticles'] ?? 0),
        tweens: play.tweens.getTweens().length, textures: game.textures.getTextureKeys().length,
        animating: game.canvas.dataset['animating'] === 'true', effectsActive: game.canvas.dataset['effectsActive'] === 'true' });
    });
    game.canvas.setAttribute('aria-label', 'GOAT Tower Battle — CONNECTING, two independent towers');
    return () => { scene.current = null; audio.current?.close(); game.destroy(true); };
  }, []);

  useEffect(() => {
    const canvas = container.current?.querySelector('canvas');
    if (canvas) canvas.dataset['generation'] = String(generation);
  }, [generation]);

  const connectionLabel = connection === 'connected' ? 'CONNECTED'
    : connection === 'disconnected' ? 'CONNECTION LOST — RECONNECTING' : 'CONNECTING';

  return <main className={overlay ? 'game-page overlay-page' : 'game-page'}>
    {!overlay && <nav className="game-nav" aria-label="Navigation"><a href="/admin">Admin</a><a href="/overlay">Overlay</a></nav>}
    {(!overlay || audioStatus !== 'AUDIO ENABLED') && <button style={{ position: 'absolute', zIndex: 4, top: 4, right: 4, fontSize: 11 }} onClick={() => { void audio.current?.enable().then(() => {
      setAudioStatus(audio.current!.status);
      const canvas = container.current?.querySelector('canvas');
      const stream = audio.current?.stream;
      if (canvas && stream) (canvas as HTMLCanvasElement & { audioStream?: MediaStream }).audioStream = stream;
    }); }}>{audioStatus}</button>}
    <div role="status" aria-live="polite" data-connection={connection}
      style={{ position: 'absolute', zIndex: 2, top: 0, left: 0, width: connection === 'connected' ? 1 : '100%',
        height: connection === 'connected' ? 1 : undefined, overflow: 'hidden', clipPath: connection === 'connected' ? 'inset(50%)' : undefined,
        textAlign: 'center', fontSize: 12, color: '#d5e5f5', background: '#0b1422', pointerEvents: 'none' }}>
      {connectionLabel}
    </div>
    <div className="game-container" ref={container} />
  </main>;
}
