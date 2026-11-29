import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { BootstrapScene } from '../game/BootstrapScene';

export default function GamePage({ overlay }: { overlay: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!container.current) return;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container.current,
      width: 1080,
      height: 1920,
      backgroundColor: '#0b1422',
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [BootstrapScene],
    });
    game.canvas.setAttribute('role', 'img');
    game.canvas.setAttribute('aria-label', 'GOAT Tower Battle — placeholder Bootstrap 00, chưa có trận đấu');
    return () => { game.destroy(true); };
  }, []);

  return <main className={overlay ? 'game-page overlay-page' : 'game-page'}>
    {!overlay && <nav className="game-nav" aria-label="Điều hướng"><a href="/admin">Về admin</a><a href="/overlay">Overlay</a></nav>}
    <div className="game-container" ref={container} />
  </main>;
}
