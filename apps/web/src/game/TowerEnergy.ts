import type Phaser from 'phaser';
import type { Team } from '@goat/shared';

/** One reused Graphics per lane. No sprites, tweens, queues or frame-time object creation. */
export class TowerEnergy {
  private start = 0;
  private until = 0;
  private impactAt = -Infinity;
  private impactEnd = 0;
  private deadline = 0;
  private kind = '';
  private strong = false;
  private dropY = 0;
  private dropping = false;
  private step = 45;
  private reduced = false;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly color: number;
  private readonly team: Team;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  constructor(g: Phaser.GameObjects.Graphics, color: number, team: Team, camera: Phaser.Cameras.Scene2D.Camera) {
    this.g = g; this.color = color; this.team = team; this.camera = camera;
  }

  configure(step: number, reduced: boolean) { this.step = step; this.reduced = reduced; }
  trigger(kind: string, large: boolean, now: number, deadline: number) {
    this.deadline = deadline;
    if (kind === 'combo' || kind === 'super' || large) {
      // Continuous receipts extend the bounded effect without freezing its moving phase.
      if (this.until <= now) this.start = now;
      this.kind = kind;
      this.until = Math.min(deadline, now + (kind === 'super' ? 1800 : kind === 'combo' ? 1250 : 600));
    }
    this.strong = kind === 'super' || large;
    if (kind === 'break') this.impact(now);
  }
  impact(now: number) { this.impactAt = now; this.impactEnd = Math.min(now + 260, this.deadline); }
  drop(y: number, visible: boolean) { this.dropY = y; this.dropping = visible; }
  clear() { this.until = this.impactEnd = 0; this.dropping = false; this.kind = ''; this.g.clear(); this.publish(0, 0, 0); }
  private publish(bolts: number, beams: number, phase: number) {
    const d = this.g.scene.game.canvas.dataset;
    d[`${this.team}Lightning`] = String(bolts); d[`${this.team}Beams`] = String(beams);
    d[`${this.team}EnergyPhase`] = String(phase);
  }
  private rim(y: number, alpha: number) {
    const g = this.g;
    for (let pass = 0; pass < 2; pass++) {
      g.lineStyle(pass ? 1.5 : 9, pass ? 0xeeffff : this.color, alpha * (pass ? .8 : .2));
      g.beginPath().moveTo(270, y - 148).lineTo(445, y - 74).lineTo(270, y).lineTo(95, y - 74).closePath().strokePath();
    }
  }
  update(now: number, brickBottom: number, foundation: number) {
    const g = this.g; g.clear();
    if (this.reduced) { this.publish(0, 0, 0); return false; }
    const live = now < this.until;
    const impact = now < this.impactEnd;
    const dropping = this.dropping && now < this.deadline;
    const top = brickBottom - this.step - 74;
    const bottom = Math.max(top + 70, Math.min(foundation, this.camera.scrollY + this.camera.height - 8));
    const height = Math.min(680, bottom - top);
    const phase = Math.floor((now - this.start) / 38);
    const bolts = live ? this.kind === 'super' ? 3 : 2 : 0;
    const beams = live && this.kind === 'super' ? 1 : 0;
    const fade = live ? Math.max(0, Math.min(1, (now - this.start) / 60, (this.until - now) / 200)) : 0;
    if (live) {
      this.rim(brickBottom - this.step, fade * .8);
      // Three moving waves follow the V-shaped seams through the visible layers.
      for (let wave = 0; wave < 3; wave++) {
        const y = top + ((now - this.start) * .45 + wave * height / 3) % height;
        g.lineStyle(7, this.color, .10 * fade).beginPath().moveTo(96, y - 74).lineTo(270, y).lineTo(444, y - 74).strokePath();
        g.lineStyle(1.4, this.color, .68 * fade).beginPath().moveTo(96, y - 74).lineTo(270, y).lineTo(444, y - 74).strokePath();
      }
      g.lineStyle(5, this.color, .23 * fade).lineBetween(95, top, 95, bottom - 74)
        .lineBetween(445, top, 445, bottom - 74).lineBetween(270, top + 74, 270, bottom);
      if (beams) {
        // Broad energy volume, narrower luminous core, traveling inner ribbon.
        const x = 270 + Math.sin((now - this.start) / 130) * 13;
        g.lineStyle(76, this.color, .045 * fade).lineBetween(270, top - 160, 270, bottom);
        g.lineStyle(30, this.color, .12 * fade).lineBetween(x, top - 160, x, bottom);
        g.lineStyle(5, 0xedffff, .5 * fade).lineBetween(x, top - 160, x, bottom);
        const ring = ((now - this.start) % 550) / 550;
        g.lineStyle(4, this.color, (1 - ring) * .8 * fade).strokeEllipse(270, top, 110 + ring * 350, 40 + ring * 110);
      }
      for (let bolt = 0; bolt < bolts; bolt++) {
        const root = 270 + (bolt - (bolts - 1) / 2) * 105;
        for (let pass = 0; pass < 3; pass++) {
          g.lineStyle(pass === 0 ? 12 : pass === 1 ? 3.5 : 1.3, pass === 2 ? 0xf4ffff : this.color,
            fade * (pass === 0 ? .12 : pass === 1 ? .85 : .95));
          g.beginPath().moveTo(root, top - 60);
          for (let j = 1; j <= 16; j++) {
            const x = root + Math.sin(j * 4.7 + phase * 1.3 + bolt) * 18 + Math.sin(j * 1.6 + phase) * 9;
            g.lineTo(x, top - 60 + j / 16 * (height + 60));
          }
          g.strokePath();
        }
        // Two short branches per main bolt; all paths change coherently at ~26Hz.
        for (let branch = 0; branch < 2; branch++) {
          const y = top + height * (.28 + branch * .37);
          const direction = branch ? 1 : -1;
          g.lineStyle(2, this.color, fade * .8).beginPath().moveTo(root, y)
            .lineTo(root + direction * (32 + Math.sin(phase + branch) * 14), y - 25)
            .lineTo(root + direction * 60, y - 55).strokePath();
        }
      }
    }
    if (dropping) {
      const y = this.dropY - this.step - 74;
      for (let trail = -1; trail <= 1; trail++) {
        g.lineStyle(trail === 0 ? 6 : 2, this.color, trail === 0 ? .35 : .55)
          .lineBetween(270 + trail * 65, y - 110, 270 + trail * 65, y - 5);
      }
    }
    if (impact) {
      const progress = (now - this.impactAt) / 260;
      this.rim(brickBottom - this.step, (1 - progress) * (this.strong ? 1 : .65));
      g.lineStyle(this.strong ? 8 : 3, this.color, (1 - progress) * .7)
        .strokeEllipse(270, top, 90 + progress * (this.strong ? 370 : 220), 30 + progress * 90);
      g.fillStyle(0xe8ffff, (1 - progress) * (this.strong ? .4 : .18)).fillEllipse(270, top, 170, 50);
    }
    this.publish(bolts, beams, live ? phase : 0);
    return live || impact || dropping;
  }
}
