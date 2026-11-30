import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { PlayScene } from '../game/PlayScene';
import { useLiveState } from '../live';

export default function GamePage({ overlay }: { overlay: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<PlayScene | null>(null);
  const appliedGeneration = useRef(-1);
  const { snapshot, connection, generation } = useLiveState();
  useEffect(() => {
    if (!container.current) return;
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
    game.canvas.setAttribute('aria-label', 'GOAT Tower Battle — hai tháp độc lập, hình ảnh placeholder mốc 02');
    return () => { scene.current = null; appliedGeneration.current = -1; game.destroy(true); };
  }, []);

  useEffect(() => {
    if (!snapshot || !scene.current) return;
    scene.current.applySnapshot(snapshot, appliedGeneration.current !== generation);
    appliedGeneration.current = generation;
    const canvas = container.current?.querySelector('canvas');
    if (canvas) canvas.dataset['generation'] = String(generation);
  }, [snapshot, generation]);

  const connectionLabel = connection === 'connected' ? 'Đã kết nối server'
    : connection === 'disconnected' ? 'Mất kết nối — đang kết nối lại, dữ liệu có thể cũ' : 'Đang kết nối server';

  return <main className={overlay ? 'game-page overlay-page' : 'game-page'}>
    {!overlay && <nav className="game-nav" aria-label="Điều hướng"><a href="/admin">Về admin</a><a href="/overlay">Overlay</a></nav>}
    <div role="status" aria-live="polite" data-connection={connection}
      style={{ position: 'absolute', zIndex: 2, top: 0, left: 0, width: connection === 'connected' ? 1 : '100%',
        height: connection === 'connected' ? 1 : undefined, overflow: 'hidden', clipPath: connection === 'connected' ? 'inset(50%)' : undefined,
        textAlign: 'center', fontSize: 12, color: '#d5e5f5', background: '#0b1422', pointerEvents: 'none' }}>
      {connectionLabel}
    </div>
    <div className="game-container" ref={container} />
  </main>;
}
