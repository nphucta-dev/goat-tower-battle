import Phaser from 'phaser';
import type { GameSnapshot, Team } from '@goat/shared';

const VIEWPORT_Y = 780;
const VIEWPORT_HEIGHT = 790;
const MAX_BRICKS = 20;
const GROUND_Y = 270;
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
  private step = 45;

  constructor() { super('play'); }

  create() {
    this.drawFixedStage();
    const fixedObjects = [...this.children.list];
    for (const [index, team] of teams.entries()) {
      this.makeBrickTexture(team, team === 'messi' ? 0x39dcff : 0xff4867);
      const camera = this.cameras.add(index * 540, VIEWPORT_Y, 540, VIEWPORT_HEIGHT, false, team);
      camera.setZoom(1).setScroll(0, 0).ignore(fixedObjects);
      const bricks = Array.from({ length: MAX_BRICKS }, () => this.add.image(270, 0, `glass-${team}`)
        .setOrigin(0.5, 1).setVisible(false));
      this.lanes[team] = { camera, bricks, score: 0, displayScore: 0, base: 0, batchUntil: 0, tween: null, buildTween: null };
      this.cameras.main.ignore(bricks);
    }
    this.lanes.messi?.camera.ignore(this.lanes.ronaldo?.bricks ?? []);
    this.lanes.ronaldo?.camera.ignore(this.lanes.messi?.bricks ?? []);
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
    const stage = this.add.graphics();
    stage.fillStyle(0x091221).fillRect(0, 0, 1080, 1920);
    stage.fillStyle(0x102c3e).fillRect(0, 190, 540, 1380);
    stage.fillStyle(0x321a30).fillRect(540, 190, 540, 1380);
    // Original geometric placeholders; these are deliberately static, separate layers.
    for (const [index, team] of teams.entries()) {
      const x = index * 540;
      const color = team === 'messi' ? 0x39dcff : 0xff4867;
      stage.lineStyle(3, color, 0.2);
      for (let beam = 0; beam < 6; beam++) {
        stage.lineBetween(x + 30 + beam * 90, 220, x + 270, 760);
      }
      stage.lineStyle(2, color, 0.35).strokeRect(x + 20, VIEWPORT_Y + 12, 500, VIEWPORT_HEIGHT - 24);
      stage.fillStyle(0x081522, 0.8).fillRoundedRect(x + 70, 240, 400, 480, 28);
      stage.fillStyle(0xd7b6a1).fillCircle(x + 270, 380, 63);
      stage.fillStyle(color, 0.8).fillRoundedRect(x + 185, 450, 170, 160, 24);
      this.label(x + 270, 530, team === 'messi' ? '10' : '7', 68, '#091221');
      this.label(x + 270, 653, 'CHIBI PLACEHOLDER', 23, '#d6e2ef');
      this.label(x + 270, 735, team === 'messi' ? 'MESSI' : 'RONALDO', 38, team === 'messi' ? '#69e6ff' : '#ff8ba0');
      this.scoreTexts[team] = this.label(x + 270, 1620, '0', 72);
      this.winTexts[team] = this.label(x + 270, 137, 'THẮNG 0', 27);
    }
    stage.lineStyle(2, 0xc0d0df, 0.25).lineBetween(540, 210, 540, 1695);
    this.label(270, 60, 'TEAM M10', 43, '#69e6ff');
    this.label(810, 60, 'TEAM CR7', 43, '#ff8ba0');
    this.label(540, 87, 'VS', 33, '#ffd486');
    this.targetText = this.label(540, 180, 'MỤC TIÊU —', 24);
    this.statusText = this.label(540, 1730, 'ĐANG CHỜ SNAPSHOT SERVER', 26, '#c0d0df');
    this.resultText = this.label(540, 1800, '', 32, '#ffd486');
    this.label(540, 1880, 'PLACEHOLDER • MỐC 02 • CHƯA DUYỆT MỸ THUẬT', 20, '#b6c2d2');
  }

  private makeBrickTexture(team: Team, color: number) {
    if (this.textures.exists(`glass-${team}`)) return;
    const glass = this.make.graphics({ x: 0, y: 0 });
    // One shared 2.5D geometry, only the lane colour changes. Anchor: centre-bottom.
    glass.fillStyle(color, 0.27).fillPoints([
      { x: 1, y: 26 }, { x: 301, y: 26 }, { x: 301, y: 70 }, { x: 1, y: 70 },
    ], true);
    glass.fillStyle(color, 0.68).fillPoints([
      { x: 1, y: 26 }, { x: 22, y: 1 }, { x: 322, y: 1 }, { x: 301, y: 26 },
    ], true);
    glass.fillStyle(color, 0.45).fillPoints([
      { x: 301, y: 26 }, { x: 322, y: 1 }, { x: 322, y: 45 }, { x: 301, y: 70 },
    ], true);
    glass.lineStyle(2, color, 0.95).strokePoints([
      { x: 1, y: 26 }, { x: 22, y: 1 }, { x: 322, y: 1 }, { x: 322, y: 45 },
      { x: 301, y: 70 }, { x: 1, y: 70 }, { x: 1, y: 26 }, { x: 301, y: 26 },
      { x: 322, y: 1 },
    ], false);
    glass.lineStyle(2, 0xffffff, 0.55).lineBetween(19, 35, 278, 35);
    glass.fillStyle(0xffffff, 0.12).fillRect(18, 42, 50, 19);
    glass.generateTexture(`glass-${team}`, 324, 72);
    glass.destroy();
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
    this.game.canvas.setAttribute('aria-label', `GOAT Tower Battle, placeholder mốc 02. ${snapshot.state.source}. ${snapshot.state.status}. Messi ${round?.bricks.messi ?? 0} gạch, ${snapshot.state.wins.messi} trận thắng. Ronaldo ${round?.bricks.ronaldo ?? 0} gạch, ${snapshot.state.wins.ronaldo} trận thắng. Mục tiêu ${round?.targetBricks ?? 'chưa có'}.`);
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
      const first = Math.max(1, displayScore - limit + 1, Math.floor((GROUND_Y - logicalScroll - VIEWPORT_HEIGHT) / this.step));
      for (const [index, brick] of lane.bricks.entries()) {
        const brickNumber = first + index;
        const visible = index < limit && brickNumber <= displayScore;
        brick.setVisible(visible);
        if (visible) brick.setPosition(270, GROUND_Y - (brickNumber - lane.base) * this.step);
      }
      this.game.canvas.dataset[`${team}Camera`] = String(logicalScroll);
      this.game.canvas.dataset[`${team}Score`] = String(lane.score);
      this.game.canvas.dataset[`${team}DisplayScore`] = String(displayScore);
      this.game.canvas.dataset[`${team}VisibleBricks`] = String(lane.bricks.filter((brick) => brick.visible).length);
    }
    this.game.canvas.dataset['objectCount'] = String(this.children.length);
    this.game.canvas.dataset['animating'] = String(teams.some((team) => this.lanes[team]?.tween?.isPlaying() === true
      || this.lanes[team]?.buildTween?.isPlaying() === true));
  }
}
