import Phaser from 'phaser';
import type { PresentationEvent, Team } from '@goat/shared';
import { TowerEnergy } from './TowerEnergy';

type Cameras = Record<Team, Phaser.Cameras.Scene2D.Camera>;
type Particle = { image: Phaser.GameObjects.Image; vx: number; vy: number; spin: number; born: number; end: number };
type Accent = { glow: Phaser.GameObjects.Graphics; crack: Phaser.GameObjects.Graphics; badge: Phaser.GameObjects.Text;
  energy: TowerEnergy;
  glowUntil: number; crackUntil: number; badgeUntil: number; batchStart: number; total: number; kind: string };
const teams = ['messi', 'ronaldo'] as const;
const colors = { messi: 0x69edff, ronaldo: 0xff557b };

/** Cosmetic objects only. No score writes, timers that change rounds, or per-gift queues. */
export class BattleEffects {
  private readonly scene: Phaser.Scene;
  private readonly cameras: Cameras;
  private readonly anchor: (team: Team) => { x: number; y: number; foundationY: number };
  private readonly particles: Particle[];
  private readonly accents: Record<Team, Accent>;
  private readonly trophy: Phaser.GameObjects.Container;
  private victoryUntil = 0;
  private victoryStart = 0;
  private particleLimit = 120;
  private batchMs = 2000;
  private count = 0;
  private builds = 0;
  private breaks = 0;
  private supers = 0;
  private step = 45;
  private reduced = false;

  constructor(scene: Phaser.Scene, cameras: Cameras, anchor: (team: Team) => { x: number; y: number; foundationY: number }) {
    this.scene = scene; this.cameras = cameras; this.anchor = anchor;
    this.makeTextures();
    const all = scene.cameras.main.id | cameras.messi.id | cameras.ronaldo.id;
    this.accents = Object.fromEntries(teams.map((team, index) => {
      const glow = scene.add.graphics(); const crack = scene.add.graphics();
      glow.setBlendMode(Phaser.BlendModes.ADD);
      glow.cameraFilter = crack.cameraFilter = all ^ cameras[team].id;
      const badge = scene.add.text(270 + index * 540, 1110, '', { fontFamily: 'Arial, sans-serif', fontSize: '30px',
        fontStyle: 'bold', align: 'center', color: team === 'messi' ? '#98f4ff' : '#ffa3b8',
        stroke: '#071321', strokeThickness: 6 }).setOrigin(0.5).setVisible(false);
      badge.cameraFilter = cameras.messi.id | cameras.ronaldo.id;
      const energy = new TowerEnergy(glow, colors[team], team, cameras[team]);
      return [team, { glow, crack, badge, energy, glowUntil: 0, crackUntil: 0, badgeUntil: 0, batchStart: 0, total: 0, kind: '' }];
    })) as Record<Team, Accent>;
    this.particles = Array.from({ length: 120 }, () => ({ image: scene.add.image(0, 0, 'fx-shard').setScrollFactor(0).setVisible(false),
      vx: 0, vy: 0, spin: 0, born: 0, end: 0 }));
    const cup = scene.add.image(0, 0, 'fx-cup');
    const light = scene.add.graphics();
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      light.lineStyle(i % 2 ? 3 : 7, 0xffd66b, .3).lineBetween(Math.cos(angle) * 115, Math.sin(angle) * 115,
        Math.cos(angle) * 175, Math.sin(angle) * 175);
    }
    light.lineStyle(2, 0xffe39a, .25).strokeCircle(0, 0, 134);
    const title = scene.add.text(0, 145, '', { fontFamily: 'Arial, sans-serif', fontSize: '46px', fontStyle: 'bold',
      color: '#ffe5a0', stroke: '#301b05', strokeThickness: 8 }).setOrigin(0.5);
    this.trophy = scene.add.container(540, 1000, [light, cup, title]).setVisible(false);
    this.trophy.cameraFilter = cameras.messi.id | cameras.ronaldo.id;
    scene.game.canvas.dataset['energyGraphics'] = '2';
  }

  private makeTextures() {
    const g = this.scene.make.graphics({ x: 0, y: 0 });
    if (!this.scene.textures.exists('fx-shard')) {
      g.fillStyle(0xd5f9ff, 0.9).fillPoints([{ x: 1, y: 5 }, { x: 10, y: 0 }, { x: 8, y: 23 }, { x: 0, y: 14 }], true);
      g.lineStyle(1, 0xffffff).lineBetween(2, 6, 8, 3); g.generateTexture('fx-shard', 12, 24); g.clear();
      g.fillStyle(0xffffff).fillRect(0, 0, 7, 12); g.generateTexture('fx-confetti', 7, 12); g.clear();
      g.fillStyle(0xffffff).fillPoints([{ x: 4, y: 0 }, { x: 8, y: 4 }, { x: 4, y: 8 }, { x: 0, y: 4 }], true);
      g.generateTexture('fx-spark', 8, 8); g.clear();
      // Original vector trophy: luminous rim, handles, bowl, stem and layered plinth.
      g.lineStyle(12, 0xe8a827).strokeCircle(43, 65, 30).strokeCircle(157, 65, 30);
      g.lineStyle(4, 0xffefaa).strokeCircle(43, 65, 27).strokeCircle(157, 65, 27);
      // generateTexture uses the Canvas renderer, which cannot bake WebGL gradient commands.
      g.fillStyle(0xefbb42);
      g.fillPoints([{ x: 40, y: 25 }, { x: 160, y: 25 }, { x: 151, y: 91 }, { x: 126, y: 119 },
        { x: 110, y: 126 }, { x: 110, y: 161 }, { x: 139, y: 174 }, { x: 139, y: 187 },
        { x: 61, y: 187 }, { x: 61, y: 174 }, { x: 90, y: 161 }, { x: 90, y: 126 }, { x: 74, y: 119 }, { x: 49, y: 91 }], true);
      g.fillStyle(0xffe390).fillPoints([{ x: 51, y: 32 }, { x: 74, y: 32 }, { x: 87, y: 113 }, { x: 64, y: 94 }], true);
      g.fillStyle(0xc68a24).fillPoints([{ x: 140, y: 32 }, { x: 155, y: 32 }, { x: 147, y: 88 }, { x: 123, y: 115 }], true);
      g.lineStyle(4, 0xffedac).lineBetween(43, 27, 157, 27).lineBetween(54, 40, 61, 84);
      g.fillStyle(0x7e4911).fillRoundedRect(49, 188, 102, 20, 4);
      g.fillStyle(0xffd871).fillRoundedRect(45, 207, 110, 8, 3);
      g.generateTexture('fx-cup', 200, 220);
    }
    g.destroy();
  }

  configure(maxParticles: number, maxBatchMs: number, step: number) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reduced = reduced; this.step = step;
    this.scene.game.canvas.dataset['reducedMotion'] = String(reduced);
    for (const team of teams) this.accents[team].energy.configure(step, reduced);
    this.particleLimit = reduced ? 0 : Math.min(120, maxParticles);
    this.batchMs = Math.min(2000, maxBatchMs);
    for (let i = this.particleLimit; i < this.particles.length; i++) this.particles[i]!.image.setVisible(false);
  }

  present(event: PresentationEvent) {
    const now = this.scene.time.now;
    const accent = this.accents[event.targetTeam];
    const kind = event.action === 'break' ? 'break' : event.effectKey === 'build_super' ? 'super'
      : event.effectKey === 'build_combo' || event.brickDelta > 1 ? 'combo' : 'single';
    this.count++;
    if (event.action === 'break') this.breaks++; else this.builds++;
    if (kind === 'super') this.supers++;
    if (accent.badgeUntil <= now || accent.kind !== kind) { accent.total = 0; accent.batchStart = now; }
    accent.total += Math.abs(event.brickDelta); accent.kind = kind;
    accent.energy.trigger(kind, event.effectKey === 'break_large', now, accent.batchStart + this.batchMs);
    accent.badgeUntil = Math.min(now + 1100, accent.batchStart + this.batchMs);
    const prefix = kind === 'break' ? `${event.actorTeam.toUpperCase()} → ${event.targetTeam.toUpperCase()}\nATTACK`
      : kind === 'super' ? 'SUPER BUILD' : kind === 'combo' ? 'COMBO' : 'BUILD';
    accent.badge.setText(`${prefix} ${event.action === 'break' ? '−' : '+'}${accent.total.toLocaleString('en-US')} BRICKS`).setVisible(true);
    accent.badge.setFontSize(30); accent.badge.setFontSize(Math.min(30, 30 * 450 / Math.max(1, accent.badge.width)));
    this.scene.game.canvas.dataset[`${event.targetTeam}BadgeWidth`] = String(accent.badge.width);
    if (kind === 'break') {
      accent.crackUntil = Math.min(now + 220, accent.batchStart + this.batchMs);
      this.emit(event.targetTeam, 'fx-shard', event.effectKey === 'break_large' ? 24 : 14, 80);
    } else {
      accent.glowUntil = kind === 'single' ? 0 : Math.min(now + (kind === 'super' ? 700 : 320), accent.batchStart + this.batchMs);
      if (kind !== 'single') this.emit(event.targetTeam, 'fx-spark', kind === 'super' ? 26 : 10);
    }
    if (event.winner) this.victory(event.winner);
    const data = this.scene.game.canvas.dataset;
    data['presentationCount'] = String(this.count); data['buildEffects'] = String(this.builds);
    data['breakEffects'] = String(this.breaks); data['superEffects'] = String(this.supers);
    data['lastEffect'] = JSON.stringify(event);
  }

  private emit(team: Team | null, texture: string, count: number, delay = 0, lifetime = 700) {
    const now = this.scene.time.now;
    const anchor = team ? this.anchor(team) : { x: 540, y: 780 };
    // Lane-local screen coordinates keep debris falling downward even while that camera descends.
    // The owning camera still clips each shard; rebasing world coordinates cannot displace it.
    const position = { x: anchor.x, y: anchor.y - (team ? this.cameras[team].scrollY + this.step + 74 : 0) };
    const all = this.scene.cameras.main.id | this.cameras.messi.id | this.cameras.ronaldo.id;
    let spawned = 0;
    for (let i = 0; i < this.particleLimit && spawned < count; i++) {
      const p = this.particles[i]!;
      if (p.image.visible) continue;
      const confetti = team === null;
      p.born = now + delay;
      p.end = Math.min(now + delay + (confetti ? 1800 : lifetime), team ? this.accents[team].batchStart + this.batchMs : this.victoryUntil);
      if (p.end <= p.born) continue;
      p.vx = Phaser.Math.Between(confetti ? -310 : -180, confetti ? 310 : 180);
      p.vy = texture === 'fx-shard' ? Phaser.Math.Between(40, 140) : Phaser.Math.Between(-280, -70);
      p.spin = Phaser.Math.FloatBetween(-4, 4);
      p.image.setTexture(texture).setPosition(position.x + Phaser.Math.Between(-145, 145), position.y - 35)
        .setTint(confetti ? [0xffd66b, 0xfff0b6, 0xffffff][spawned % 3]! : colors[team!])
        .setScale(texture === 'fx-spark' ? Phaser.Math.FloatBetween(.5, 1.2) : Phaser.Math.FloatBetween(.65, 1.2))
        .setAlpha(delay ? 0 : 1).setRotation(0).setVisible(true);
      p.image.cameraFilter = all ^ (team ? this.cameras[team].id : this.scene.cameras.main.id);
      spawned++;
    }
  }

  private victory(team: Team) {
    this.victoryStart = this.scene.time.now;
    this.victoryUntil = this.victoryStart + this.batchMs;
    (this.trophy.list[2] as Phaser.GameObjects.Text).setText(`${team.toUpperCase()} WINS!`);
    this.trophy.setVisible(true).setAlpha(1);
    for (const accent of Object.values(this.accents)) { accent.badgeUntil = 0; accent.badge.setVisible(false); }
    this.emit(null, 'fx-confetti', 60);
    this.scene.game.canvas.dataset['victoryEffects'] = String(Number(this.scene.game.canvas.dataset['victoryEffects'] ?? 0) + 1);
  }

  land(team: Team) {
    const accent = this.accents[team];
    if (!accent.kind || accent.kind === 'break' || this.scene.time.now > accent.batchStart + this.batchMs) return;
    accent.glowUntil = Math.min(this.scene.time.now + 90, accent.batchStart + this.batchMs);
    accent.energy.impact(this.scene.time.now);
    this.emit(team, 'fx-spark', 6, 0, 220);
    const data = this.scene.game.canvas.dataset;
    data[`${team}Landings`] = String(Number(data[`${team}Landings`] ?? 0) + 1);
  }

  setDrop(team: Team, y: number, visible: boolean) { this.accents[team].energy.drop(y, visible); }

  update(delta: number) {
    const now = this.scene.time.now;
    const dt = Math.min(delta, 50) / 1000;
    let active = 0;
    let leftCount = 0; let rightCount = 0; let leftMinY = Infinity; let rightMinY = Infinity;
    for (const p of this.particles) {
      if (!p.image.visible) continue;
      if (p.end <= now) { p.image.setVisible(false); continue; }
      active++;
      if (!(p.image.cameraFilter & this.cameras.messi.id)) {
        leftCount++; leftMinY = Math.min(leftMinY, p.image.y + this.cameras.messi.y);
      } else if (!(p.image.cameraFilter & this.cameras.ronaldo.id)) {
        rightCount++; rightMinY = Math.min(rightMinY, p.image.y + this.cameras.ronaldo.y);
      }
      if (now < p.born) continue;
      p.vy += 650 * dt;
      p.image.x += p.vx * dt; p.image.y += p.vy * dt; p.image.rotation += p.spin * dt;
      p.image.setAlpha(Math.min(1, (p.end - now) / 180));
    }
    let visible = active > 0;
    for (const team of teams) {
      const a = this.accents[team]; const pos = this.anchor(team);
      a.crack.clear();
      a.badge.setVisible(now < a.badgeUntil);
      this.scene.game.canvas.dataset[`${team}EffectLabel`] = a.badge.visible ? a.badge.text : '';
      if (a.energy.update(now, pos.y - 4, pos.foundationY)) visible = true;
      if (now < a.crackUntil && !this.reduced) {
        const y = pos.y - this.step - 74;
        a.crack.lineStyle(3, 0xe9fbff, .95).beginPath().moveTo(150, y - 15)
          .lineTo(218, y + 5).lineTo(202, y + 30).lineTo(290, y + 8)
          .lineTo(340, y + 53).strokePath();
        a.crack.lineStyle(2, 0xffffff, .8).lineBetween(290, y + 8, 325, y - 20);
        visible = true;
      }
      visible ||= a.badge.visible;
    }
    this.trophy.setVisible(now < this.victoryUntil);
    if (this.trophy.visible) {
      const progress = (now - this.victoryStart) / Math.max(1, this.batchMs);
      this.trophy.setScale(this.reduced ? 1 : .9 + Math.min(.1, progress * .6));
      this.trophy.setAlpha(Math.min(1, (this.victoryUntil - now) / 200));
      visible = true;
    }
    this.scene.game.canvas.dataset['activeParticles'] = String(active);
    this.scene.game.canvas.dataset['messiParticles'] = String(leftCount);
    this.scene.game.canvas.dataset['ronaldoParticles'] = String(rightCount);
    this.scene.game.canvas.dataset['messiParticleMinY'] = String(leftMinY);
    this.scene.game.canvas.dataset['ronaldoParticleMinY'] = String(rightMinY);
    this.scene.game.canvas.dataset['effectsActive'] = String(visible);
  }

  clear() {
    for (const p of this.particles) p.image.setVisible(false);
    for (const a of Object.values(this.accents)) {
      a.glowUntil = a.crackUntil = a.badgeUntil = 0; a.glow.clear(); a.crack.clear(); a.badge.setVisible(false);
      a.energy.clear();
      a.kind = '';
    }
    this.victoryUntil = 0; this.trophy.setVisible(false);
    this.scene.game.canvas.dataset['effectsActive'] = 'false';
    this.scene.game.canvas.dataset['activeParticles'] = '0';
  }
}
