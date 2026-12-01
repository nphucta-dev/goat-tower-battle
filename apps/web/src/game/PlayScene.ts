import Phaser from 'phaser';
import type { GameSnapshot, PresentationEvent, Team } from '@goat/shared';
import { BattleEffects } from './BattleEffects';

const VIEWPORT_Y = 860;
const VIEWPORT_HEIGHT = 710;
const MAX_BRICKS = 20;
const DECK_Y = 400;
const GLASS_HEIGHT = 75;
// Contact landmarks in the textures, excluding transparent bottom padding.
const GLASS_BOTTOM_PADDING = 5 / 81 * GLASS_HEIGHT;
const PEDESTAL_HEIGHT = 165;
const PEDESTAL_DECK_OFFSET = (140 / 341 - 0.5) * PEDESTAL_HEIGHT;
const FIRST_BRICK_Y = DECK_Y + GLASS_BOTTOM_PADDING;
const teams = ['messi', 'ronaldo'] as const;

interface Lane {
  camera: Phaser.Cameras.Scene2D.Camera;
  bricks: Phaser.GameObjects.Image[];
  drop: Phaser.GameObjects.Image;
  edges: Phaser.GameObjects.Graphics;
  score: number;
  displayScore: number;
  lastLanded: number;
  base: number;
  batchUntil: number;
  tween: Phaser.Tweens.Tween | null;
  buildTween: Phaser.Tweens.Tween | null;
}

/** Presentation only: the server snapshot is the only source of scores and results. */
export class PlayScene extends Phaser.Scene {
  private ready = false;
  private latest: GameSnapshot | null = null;
  private lanes: Partial<Record<Team, Lane>> = {};
  private statusText!: Phaser.GameObjects.Text;
  private targetText!: Phaser.GameObjects.Text;
  private resultText!: Phaser.GameObjects.Text;
  private scoreTexts: Partial<Record<Team, Phaser.GameObjects.Text>> = {};
  private winTexts: Partial<Record<Team, Phaser.GameObjects.Text>> = {};
  private pedestals: Partial<Record<Team, Phaser.GameObjects.Image>> = {};
  private step = 45;
  private effects: BattleEffects | null = null;

  constructor() { super('play'); }

  preload() {
    for (const key of ['stadium', 'glass', 'pedestal', 'hud', 'messi-chibi', 'ronaldo-chibi']) {
      this.load.image(`art-${key}`, `/assets/03a/${key}.png`);
    }
  }

  create() {
    this.drawFixedStage();
    const fixedObjects = [...this.children.list];
    for (const [index, team] of teams.entries()) {
      const camera = this.cameras.add(index * 540, VIEWPORT_Y, 540, VIEWPORT_HEIGHT, false, team);
      camera.setZoom(1).setScroll(0, 0).ignore(fixedObjects);
      const pedestal = this.add.image(270, DECK_Y - PEDESTAL_DECK_OFFSET, 'art-pedestal')
        .setDisplaySize(485, PEDESTAL_HEIGHT).setTint(team === 'messi' ? 0x40dfff : 0xff4068);
      this.pedestals[team] = pedestal;
      const bricks = Array.from({ length: MAX_BRICKS }, () => this.add.image(270, 0, 'art-glass')
        .setDisplaySize(350, GLASS_HEIGHT).setTint(team === 'messi' ? 0x39dcff : 0xff4867).setAlpha(.72).setOrigin(0.5, 1).setVisible(false));
      const edges = this.add.graphics();
      const drop = this.add.image(270, 0, 'art-glass').setDisplaySize(350, GLASS_HEIGHT)
        .setTint(team === 'messi' ? 0x7defff : 0xff6d91).setOrigin(.5, 1).setVisible(false);
      this.lanes[team] = { camera, bricks, drop, edges, score: 0, displayScore: 0, lastLanded: 0, base: 0, batchUntil: 0, tween: null, buildTween: null };
      this.cameras.main.ignore([pedestal, ...bricks, edges, drop]);
    }
    for (const team of teams) {
      const other = team === 'messi' ? 'ronaldo' : 'messi'; const lane = this.lanes[other]!;
      this.lanes[team]!.camera.ignore([this.pedestals[other]!, ...lane.bricks, lane.drop, lane.edges]);
    }
    this.effects = new BattleEffects(this, { messi: this.lanes.messi!.camera, ronaldo: this.lanes.ronaldo!.camera }, (team) => {
      const lane = this.lanes[team]!;
      return { x: 270, y: FIRST_BRICK_Y - (Math.max(1, Math.floor(lane.displayScore)) - 1 - lane.base) * this.step };
    });
    this.ready = true;
    const canvas = this.game.canvas;
    canvas.dataset['scene'] = 'play';
    canvas.dataset['phaserVersion'] = Phaser.VERSION;
    canvas.dataset['renderer'] = this.game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas';
    canvas.dataset['brickObjectCount'] = String(MAX_BRICKS * 2);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.ready = false;
      this.effects?.clear();
      for (const team of teams) {
        this.lanes[team]?.tween?.stop();
        this.lanes[team]?.buildTween?.stop();
      }
    });
    if (this.latest) this.applySnapshot(this.latest, true);
    this.update();
  }

  private label(x: number, y: number, value: string, size: number, color = '#f4f7fb') {
    return this.add.text(x, y, value, {
      fontFamily: 'Arial, sans-serif', fontSize: `${size}px`, color, align: 'center',
    }).setOrigin(0.5);
  }

  private drawFixedStage() {
    this.add.image(540, 960, 'art-stadium').setDisplaySize(1080, 1920);
    const hud = this.textures.get('art-hud');
    hud.add('left-wing', 0, 0, 65, 430, 165);
    hud.add('right-wing', 0, 650, 65, 430, 165);
    this.add.image(540, 126, 'art-hud', '__BASE').setDisplaySize(1030, 200);
    this.label(270, 146, 'MESSI', 44, '#ffffff').setFontStyle('bold italic');
    this.label(810, 146, 'RONALDO', 44, '#ffffff').setFontStyle('bold italic');
    this.label(540, 146, 'VS', 42, '#ffda7d').setFontStyle('bold');
    for (const [index, team] of teams.entries()) {
      const x = 270 + index * 540;
      const wing = team === 'messi' ? 'left-wing' : 'right-wing';
      // Both source PNGs already face inward. Use one uniform scale, never stretch or flip.
      const character = this.add.image(x, 793, `art-${team}-chibi`).setOrigin(0.5, 1);
      character.setScale(Math.min(480 / character.width, 541 / character.height));
      this.game.canvas.dataset[`${team}Character`] = JSON.stringify({
        x: character.x, y: character.y, width: character.displayWidth, height: character.displayHeight,
        scaleX: character.scaleX, scaleY: character.scaleY, flipX: character.flipX,
      });
      this.add.image(x, 805, 'art-hud', wing).setDisplaySize(480, 105);
      this.label(x, 808, team === 'messi' ? 'MESSI' : 'RONALDO', 36).setFontStyle('bold italic');
      this.add.image(x, 1640, 'art-hud', wing).setDisplaySize(480, 115);
      this.label(x - 82, 1642, 'BRICKS', 22, '#dceaff').setFontStyle('bold italic');
      this.scoreTexts[team] = this.label(x + 36, 1642, '0', 52, team === 'messi' ? '#5ce8ff' : '#ff6f8b').setFontStyle('bold');
      this.winTexts[team] = this.label(x, 238, 'WINS 0', 24);
    }
    this.targetText = this.label(540, 238, 'TARGET --', 22, '#f3dfb0');
    this.statusText = this.label(540, 1730, 'WAITING FOR SERVER', 24, '#e2edfa');
    this.resultText = this.label(540, 1790, '', 30, '#ffd486');
  }
  clearEffects() {
    this.effects?.clear();
    for (const team of teams) {
      const lane = this.lanes[team]; if (!lane) continue;
      lane.tween?.stop(); lane.buildTween?.stop(); lane.tween = lane.buildTween = null;
      lane.displayScore = lane.score; lane.lastLanded = lane.score; lane.batchUntil = 0;
      lane.camera.scrollY = -(lane.score - lane.base) * this.step;
      lane.drop.setVisible(false);
    }
  }
  present(event: PresentationEvent) {
    if (!this.ready || !this.latest || event.sessionId !== this.latest.sessionId || event.roundId !== this.latest.roundId
      || event.revision > this.latest.revision) return;
    this.effects?.present(event);
  }
  applySnapshot(snapshot: GameSnapshot, snap: boolean) {
    const previous = this.latest;
    if (previous?.sessionId === snapshot.sessionId && previous.revision > snapshot.revision) return;
    this.latest = snapshot;
    if (!this.ready) return;
    const round = snapshot.state.round;
    const stepChanged = this.step !== snapshot.visual.brickStepPx;
    this.step = snapshot.visual.brickStepPx;
    const reset = snap || !previous || previous.sessionId !== snapshot.sessionId
      || previous.roundId !== snapshot.roundId || stepChanged;
    if (reset) this.clearEffects();
    this.effects?.configure(snapshot.visual.maxParticles, snapshot.visual.maxBatchMs);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const team of teams) {
      const lane = this.lanes[team];
      if (!lane) continue;
      const score = round?.bricks[team] ?? 0;
      const changed = lane.score !== score;
      lane.score = score;
      const text = this.scoreTexts[team]!; text.setText(score.toLocaleString('en-US')).setFontSize(52); text.setFontSize(Math.min(52, 52 * 150 / Math.max(1, text.width))); text.setOrigin(0, .5).setX(team === 'messi' ? 274 : 814);
      this.game.canvas.dataset[`${team}ScoreWidth`] = String(text.width);
      this.winTexts[team]?.setText(`WINS ${snapshot.state.wins[team].toLocaleString('en-US')}`);
      if (!changed && !reset) continue;
      lane.tween?.stop();
      lane.buildTween?.stop();
      lane.tween = null;
      lane.buildTween = null;
      // Rebase near the latest score, preserving the camera's current logical position.
      const base = Math.floor(score / 1000) * 1000;
      lane.camera.scrollY += (base - lane.base) * this.step;
      lane.base = base;
      const target = -(score - lane.base) * this.step;
      const now = this.time.now;
      if (reset || reducedMotion || (lane.batchUntil > 0 && lane.batchUntil <= now)) {
        lane.camera.scrollY = target;
        lane.displayScore = score;
        lane.lastLanded = score;
        lane.batchUntil = 0;
      } else {
        // Large batches coalesce into a bounded final segment, never a sprite/event queue.
        const distance = MAX_BRICKS * this.step;
        lane.camera.scrollY = Phaser.Math.Clamp(lane.camera.scrollY, target - distance, target + distance);
        if (lane.batchUntil <= now) lane.batchUntil = now + Math.min(2000, snapshot.visual.maxBatchMs);
        const remainingMs = lane.batchUntil - now;
        // Only the final twenty changes are presented for a large server score jump.
        lane.displayScore = Phaser.Math.Clamp(lane.displayScore, Math.max(0, score - MAX_BRICKS), score + MAX_BRICKS);
        const displaySteps = Math.abs(score - lane.displayScore);
        const buildMs = displaySteps <= 1 ? snapshot.visual.singleDropMs : displaySteps * snapshot.visual.comboStepMs;
        const buildDuration = Math.min(buildMs, remainingMs);
        const cameraDuration = Math.min(Math.max(snapshot.visual.cameraMs, buildDuration), remainingMs);
        lane.buildTween = this.tweens.add({
          targets: lane, displayScore: score, duration: buildDuration, ease: 'Linear',
          onComplete: () => {
            lane.buildTween = null;
            if (!lane.tween) lane.batchUntil = 0;
          },
        });
        lane.tween = this.tweens.add({
          targets: lane.camera, scrollY: target, duration: cameraDuration,
          ease: buildDuration > snapshot.visual.cameraMs ? 'Linear' : 'Cubic.Out',
          onComplete: () => {
            lane.tween = null;
            if (!lane.buildTween) lane.batchUntil = 0;
          },
        });
      }
    }
    this.targetText.setText(`TARGET ${round?.targetBricks.toLocaleString('en-US') ?? '—'}`);
    this.statusText.setText(`${snapshot.testMode || snapshot.state.source === 'mock' ? 'TEST MODE • ' : ''}${{ IDLE: 'WAITING TO START', RUNNING: 'BATTLE IN PROGRESS', PAUSED: 'PAUSED', STOPPED: 'STOPPED', FINISHED: 'BATTLE FINISHED' }[snapshot.state.status]}`);
    this.resultText.setText(round?.winner ? `${round.winner.toUpperCase()} WINS!` : '');
    this.game.canvas.dataset['revision'] = String(snapshot.revision);
    this.game.canvas.dataset['roundId'] = snapshot.roundId ?? '';
    this.game.canvas.dataset['status'] = snapshot.state.status;
    this.game.canvas.setAttribute('aria-label', `GOAT Tower Battle. ${this.statusText.text}. Messi ${round?.bricks.messi.toLocaleString('en-US') ?? 0} BRICKS, ${snapshot.state.wins.messi} WINS. Ronaldo ${round?.bricks.ronaldo.toLocaleString('en-US') ?? 0} BRICKS, ${snapshot.state.wins.ronaldo} WINS. TARGET ${round?.targetBricks.toLocaleString('en-US') ?? 'not set'}.`);
    this.update();
  }

  override update(_time = 0, delta = 0) {
    void _time;
    if (!this.ready) return;
    for (const team of teams) {
      const lane = this.lanes[team];
      if (!lane) continue;
      const logicalScroll = lane.camera.scrollY - lane.base * this.step;
      const displayScore = Math.floor(lane.displayScore);
      if (displayScore > lane.lastLanded) this.effects?.land(team);
      lane.lastLanded = displayScore;
      // Pick only the bricks that intersect this camera; reuse the same twenty images.
      const limit = Math.min(MAX_BRICKS, this.latest?.visual.maxVisibleBricksPerTeam ?? MAX_BRICKS);
      const first = Math.max(1, displayScore - limit + 1, Math.floor((FIRST_BRICK_Y - logicalScroll - VIEWPORT_HEIGHT) / this.step));
      lane.edges.clear();
      for (const [index, brick] of lane.bricks.entries()) {
        const brickNumber = first + index;
        const visible = index < limit && brickNumber <= displayScore;
        brick.setVisible(visible);
        if (visible) {
          brick.setPosition(270, FIRST_BRICK_Y - (brickNumber - 1 - lane.base) * this.step);
          // Fine luminous rim and reflected top edge; texture remains the supplied whole glass slab.
          lane.edges.lineStyle(4, team === 'messi' ? 0x50e5ff : 0xff4e80, .22).strokePoints([
            { x: 95, y: brick.y - 20 }, { x: 125, y: brick.y - 65 }, { x: 415, y: brick.y - 65 },
            { x: 445, y: brick.y - 20 }, { x: 440, y: brick.y - 5 }, { x: 100, y: brick.y - 5 },
          ], true);
          lane.edges.lineStyle(1.2, 0xc8f8ff, .6).lineBetween(100, brick.y - 19, 440, brick.y - 19);
          lane.edges.lineStyle(1, 0xffffff, .2).lineBetween(125, brick.y - 60, 260, brick.y - 60);
        }
      }
      const falling = lane.buildTween?.isPlaying() === true && lane.displayScore < lane.score;
      lane.drop.setVisible(falling);
      if (falling) {
        const phase = lane.displayScore - displayScore;
        const destination = FIRST_BRICK_Y - (displayScore - lane.base) * this.step;
        lane.drop.setPosition(270, destination - 90 * (1 - phase * phase)).setAlpha(Math.min(.85, phase * 2.2));
      }
      this.game.canvas.dataset[`${team}Falling`] = String(falling);
      this.game.canvas.dataset[`${team}DropAlpha`] = String(lane.drop.alpha);
      this.game.canvas.dataset[`${team}DropY`] = String(lane.drop.y - lane.camera.scrollY + lane.camera.y);
      this.game.canvas.dataset[`${team}Camera`] = String(logicalScroll);
      this.game.canvas.dataset[`${team}Score`] = String(lane.score);
      this.game.canvas.dataset[`${team}DisplayScore`] = String(displayScore);
      this.game.canvas.dataset[`${team}VisibleBricks`] = String(lane.bricks.filter((brick) => brick.visible).length);
      const pedestal = this.pedestals[team]!;
      // Rebase the foundation with the bricks, so it leaves/returns to the viewport naturally.
      pedestal.y = DECK_Y - PEDESTAL_DECK_OFFSET + lane.base * this.step;
      const pedestalTop = pedestal.y - pedestal.displayHeight / 2 - lane.camera.scrollY;
      pedestal.setVisible(pedestalTop < VIEWPORT_HEIGHT && pedestalTop + pedestal.displayHeight > 0);
      this.game.canvas.dataset[`${team}PedestalContactY`] = String(pedestal.y + PEDESTAL_DECK_OFFSET
        - lane.camera.scrollY + lane.camera.y);
      this.game.canvas.dataset[`${team}BottomBrickContactY`] = first === 1 && displayScore > 0
        ? String(lane.bricks[0]!.y - GLASS_BOTTOM_PADDING - lane.camera.scrollY + lane.camera.y) : '';
    }
    this.effects?.update(delta);
    this.game.canvas.dataset['objectCount'] = String(this.children.length);
    this.game.canvas.dataset['animating'] = String(teams.some((team) => this.lanes[team]?.tween?.isPlaying() === true
      || this.lanes[team]?.buildTween?.isPlaying() === true));
  }
}
