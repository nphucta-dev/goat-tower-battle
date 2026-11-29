import Phaser from 'phaser';

export class BootstrapScene extends Phaser.Scene {
  constructor() { super('bootstrap'); }

  create() {
    const frame = this.add.graphics();
    frame.lineStyle(2, 0x40546c, 1);
    frame.strokeRect(56, 56, 968, 1808);
    this.add.text(540, 810, 'GOAT TOWER BATTLE', {
      fontFamily: 'Arial, sans-serif', fontSize: '48px', color: '#f4f7fb',
    }).setOrigin(0.5);
    this.add.text(540, 925, 'BOOTSTRAP 00', {
      fontFamily: 'Arial, sans-serif', fontSize: '32px', color: '#9cc9ef',
    }).setOrigin(0.5);
    this.add.text(540, 1025, 'Placeholder · Chưa có giao diện game', {
      fontFamily: 'Arial, sans-serif', fontSize: '28px', color: '#b6c2d2',
    }).setOrigin(0.5);
    this.game.canvas.dataset['scene'] = 'bootstrap';
    this.game.canvas.dataset['phaserVersion'] = Phaser.VERSION;
    this.game.canvas.dataset['renderer'] = this.game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas';
  }
}
