import Phaser from 'phaser';
import type { GameSnapshot, Team } from '@goat/shared';

const VIEWPORT_Y = 780;
const VIEWPORT_HEIGHT = 790;
const MAX_BRICKS = 20;
const DECK_Y = 540;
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
  score: number;
  displayScore: number;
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
        .setDisplaySize(350, GLASS_HEIGHT).setTint(team === 'messi' ? 0x39dcff : 0xff4867).setOrigin(0.5, 1).setVisible(false));
      this.lanes[team] = { camera, bricks, score: 0, displayScore: 0, base: 0, batchUntil: 0, tween: null, buildTween: null };
      this.cameras.main.ignore([pedestal, ...bricks]);
    }
    this.lanes.messi?.camera.ignore([this.pedestals.ronaldo!, ...this.lanes.ronaldo!.bricks]);
    this.lanes.ronaldo?.camera.ignore([this.pedestals.messi!, ...this.lanes.messi!.bricks]);
    this.ready = true;
    const canvas = this.game.canvas;
    canvas.dataset['scene'] = 'play';
    canvas.dataset['phaserVersion'] = Phaser.VERSION;
    canvas.dataset['renderer'] = this.game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas';
    canvas.dataset['brickObjectCount'] = String(MAX_BRICKS * 2);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.ready = false;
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
      const character = this.add.image(x, 722, `art-${team}-chibi`).setOrigin(0.5, 1);
      character.setScale(Math.min(480 / character.width, 470 / character.height));
      this.game.canvas.dataset[`${team}Character`] = JSON.stringify({
        x: character.x, y: character.y, width: character.displayWidth, height: character.displayHeight,
        scaleX: character.scaleX, scaleY: character.scaleY, flipX: character.flipX,
      });
      this.add.image(x, 735, 'art-hud', wing).setDisplaySize(480, 105);
      this.label(x, 738, team === 'messi' ? 'MESSI' : 'RONALDO', 36).setFontStyle('bold italic');
      this.add.image(x, 1640, 'art-hud', wing).setDisplaySize(480, 115);
      this.label(x - 152, 1642, 'BRICKS', 22, '#dceaff').setFontStyle('bold italic');
      this.scoreTexts[team] = this.label(x + 35, 1642, '0', 52, team === 'messi' ? '#5ce8ff' : '#ff6f8b').setFontStyle('bold');
      this.winTexts[team] = this.label(x, 238, 'WINS 0', 24);
    }
    this.targetText = this.label(540, 238, 'TARGET --', 22, '#f3dfb0');
    this.statusText = this.label(540, 1730, 'WAITING FOR SERVER', 24, '#e2edfa');
    this.resultText = this.label(540, 1790, '', 30, '#ffd486');
    this.label(540, 1870, '03A · CHỜ CHỦ DỰ ÁN NGHIỆM THU', 20, '#f4d49a');
  }
  applySnapshot(snapshot: GameSnapshot, snap: boolean) {
    const previous = this.latest;
    this.latest = snapshot;
    if (!this.ready) return;
    const round = snapshot.state.round;
    const stepChanged = this.step !== snapshot.visual.brickStepPx;
    this.step = snapshot.visual.brickStepPx;
    const reset = snap || !previous || previous.sessionId !== snapshot.sessionId
      || previous.roundId !== snapshot.roundId || stepChanged;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const team of teams) {
      const lane = this.lanes[team];
      if (!lane) continue;
      const score = round?.bricks[team] ?? 0;
      const changed = lane.score !== score;
      lane.score = score;
      this.scoreTexts[team]?.setText(score.toLocaleString('vi-VN'));
      this.winTexts[team]?.setText(`THẮNG ${snapshot.state.wins[team].toLocaleString('vi-VN')}`);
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
    this.targetText.setText(`MỤC TIÊU ${round?.targetBricks.toLocaleString('vi-VN') ?? '—'}`);
    this.statusText.setText(`${snapshot.state.source === 'mock' ? 'MOCK • DỮ LIỆU THỬ' : 'TIKFINITY • CHƯA XÁC MINH LIVE'} • ${snapshot.state.status}`);
    this.resultText.setText(round?.winner ? `${round.winner === 'messi' ? 'MESSI' : 'RONALDO'} THẮNG` : '');
    this.game.canvas.dataset['revision'] = String(snapshot.revision);
    this.game.canvas.dataset['roundId'] = snapshot.roundId ?? '';
    this.game.canvas.dataset['status'] = snapshot.state.status;
    this.game.canvas.setAttribute('aria-label', `GOAT Tower Battle, 03A chờ nghiệm thu giao diện. ${snapshot.state.source}. ${snapshot.state.status}. Messi ${round?.bricks.messi ?? 0} gạch, ${snapshot.state.wins.messi} trận thắng. Ronaldo ${round?.bricks.ronaldo ?? 0} gạch, ${snapshot.state.wins.ronaldo} trận thắng. Mục tiêu ${round?.targetBricks ?? 'chưa có'}.`);
    this.update();
  }

  override update() {
    if (!this.ready) return;
    for (const team of teams) {
      const lane = this.lanes[team];
      if (!lane) continue;
      const logicalScroll = lane.camera.scrollY - lane.base * this.step;
      const displayScore = Math.floor(lane.displayScore);
      // Pick only the bricks that intersect this camera; reuse the same twenty images.
      const limit = Math.min(MAX_BRICKS, this.latest?.visual.maxVisibleBricksPerTeam ?? MAX_BRICKS);
      const first = Math.max(1, displayScore - limit + 1, Math.floor((FIRST_BRICK_Y - logicalScroll - VIEWPORT_HEIGHT) / this.step));
      for (const [index, brick] of lane.bricks.entries()) {
        const brickNumber = first + index;
        const visible = index < limit && brickNumber <= displayScore;
        brick.setVisible(visible);
        if (visible) brick.setPosition(270, FIRST_BRICK_Y - (brickNumber - 1 - lane.base) * this.step);
      }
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
    this.game.canvas.dataset['objectCount'] = String(this.children.length);
    this.game.canvas.dataset['animating'] = String(teams.some((team) => this.lanes[team]?.tween?.isPlaying() === true
      || this.lanes[team]?.buildTween?.isPlaying() === true));
  }
}
