import Phaser from 'phaser';
import type * as THREE from 'three';
import { bake } from '../three3d/bake';
import { alarmClock, door, germ, mask, pill, speedPotion, tile, vitamin } from '../three3d/models';
import { TIERS } from '../merge/mergeRules';
import { drawBackdrop, drawDoor, drawGerm, drawMask, drawTile, drawVitamin, makeCanvas, sparkle } from '../paint';
import {
  BOOST, isSolid, parseStage, runScore, runSpeed, stageRows, START_LIVES, START_TIME_MS, TILE, TIMER_BONUS_MS,
  type RunTally,
} from './runStage';
import { BRAND, RUN, css } from '../palette';
import { drawPharmacist, drawPharmacistSlide } from '../pharmacist';
import { attachJuice, comboCounter } from '../fx/juice';

const VIEW_W = 360;
const VIEW_H = TILE * 12;
const GRAVITY = 1250;
/** 약사님이 서 있으려는 화면 위치(왼쪽에서 비율). 벽에 막혀 뒤처지면 다시 따라잡으려 조금 더 빨리 달린다 */
const ANCHOR = 0.3;
/** 낮은 막대: 땅에서 막대 아래까지 틈(서 있으면 닿고, 슬라이드하면 지나간다) */
const BAR_CLEAR = 16;
const BAR_H = 14;
/** 슬라이드할 때 키를 이만큼 줄인다 */
const SLIDE_SQUASH = 0.55;
/** 주인공(약사님) 화면 크기. 몸체(부딪힘 상자)는 예전 새로와 같은 크기로 맞춘다 */
const HERO_W = 36;
const HERO_H = 42;
/** 그림 가운데에서 발바닥까지(그림 높이 대비) */
const HERO_FEET = 0.43;
/** 출발·다시 시작 뒤 화면이 흐르기 시작할 때까지 */
const SCROLL_GRACE_MS = 700;
/** 최고 높이 약 144px(4.5칸): 6줄 발판까지 닿는다 */
const JUMP_V = -600;
const STOMP_BOUNCE = -330;
const COYOTE_MS = 90;
const JUMP_BUFFER_MS = 110;
/** 공중에서 한 번 더 뛰는 이단 점프 세기(첫 점프보다 살짝 낮게) */
const DOUBLE_JUMP_V = -540;
const ENEMY_SPEED = 45;
/** 기기 해상도로 선명하게: 캔버스는 2배 크기, 카메라를 2배 확대해 같은 세계를 보여 준다 */
const RES = 2;
/** 화면 고정(scrollFactor 0) 물체의 위치: 카메라가 가운데 기준으로 확대되므로 그만큼 옮긴다 */
const ui = (x: number, y: number): [number, number] => [x + (VIEW_W * (RES - 1)) / 2, y + (VIEW_H * (RES - 1)) / 2];

export interface RunTick {
  score: number;
  lives: number;
  level: number;
  leftMs: number;
  shield: boolean;
  boost: boolean;
}

export interface RunHooks {
  onTick: (t: RunTick) => void;
  onDone: (t: RunTally) => void;
}

/** 키보드·터치가 함께 쓰는 입력 상태 */
interface Pad {
  jump: boolean;
  jumpPressedAt: number;
  slide: boolean;
}

/**
 * 새로 달리기. 목숨 3개로 스테이지를 계속 이어 가며 점수를 더한다.
 * 화면은 가만히 있어도 오른쪽으로 흘러간다(스테이지가 오를수록 빨라짐). 화면 왼쪽 끝에 밀리면 목숨 −1.
 * 스피드 물약을 먹으면 잠깐 빨리 달린다.
 * 비타민을 모으고, 세균은 위에서 밟아 퇴치. 옆에서 닿거나 구멍에 빠지면 목숨 −1(마스크가 있으면 한 번 보호)하고 그 자리 근처에서 다시.
 * 약국 문에 닿으면 다음 스테이지. 기본 120초, 시계 +10초, 특별 약봉투는 목숨 +1. 목숨이 다 떨어지거나 시간이 끝나면 끝.
 * 조작: 화면 아래 ◀ ▶ 점프 버튼(터치), 키보드 ← → / A D, 스페이스·↑·W.
 */
export function startRun(container: HTMLElement, hooks: RunHooks, seed = 1): { stop: () => void } {
  const pad: Pad = { jump: false, jumpPressedAt: -9999, slide: false };
  let ended = false;
  // 판 전체 기록(스테이지가 바뀌어도 이어진다)
  const run = { level: 1, lives: START_LIVES, coins: 0, stomps: 0, clears: 0, timers: 0, pouches: 0, playMs: 0, shield: false };
  const timeBudget = () => START_TIME_MS + run.timers * TIMER_BONUS_MS;
  const leftMs = () => Math.max(0, timeBudget() - run.playMs);
  const score = () => runScore(run.coins, run.stomps, run.clears);

  const canvasHost = document.createElement('div');
  canvasHost.className = 'run-canvas';
  // 버튼 없음: 키보드(스페이스·↑ 점프, ↓ 슬라이드), 휴대폰은 게임 화면 오른쪽 누르기 = 점프, 왼쪽 누르고 있기 = 슬라이드
  const touchHint = document.createElement('div');
  touchHint.className = 'run-touch-hint';
  touchHint.innerHTML = '<span>◀ 누르고 있기<b>슬라이드</b></span><span>누르기 ▶<b>점프</b></span>';
  canvasHost.append(touchHint);
  container.append(canvasHost);
  // 손맛 연출(점수와 무관): 비타민 연속 콤보, 밟기·마스크·도착 스티커 글자
  const fx = attachJuice(canvasHost);
  const coinChain = comboCounter(900);
  const stompChain = comboCounter(1500);

  const now = () => performance.now();
  // 터치: 손가락마다 왼쪽(슬라이드)/오른쪽(점프)을 기억해 동시에 눌러도 된다
  const touches = new Map<number, 'jump' | 'slide'>();
  const refreshPad = () => {
    const vals = [...touches.values()];
    pad.slide = keys.slide || vals.includes('slide');
    pad.jump = keys.jump || vals.includes('jump');
  };
  const keys = { jump: false, slide: false };
  canvasHost.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const r = canvasHost.getBoundingClientRect();
    const side = e.clientX - r.left < r.width * 0.4 ? 'slide' : 'jump';
    touches.set(e.pointerId, side);
    if (side === 'jump') pad.jumpPressedAt = now();
    refreshPad();
    touchHint.classList.add('gone');
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
    canvasHost.addEventListener(ev, (e) => { touches.delete(e.pointerId); refreshPad(); });
  }

  const keyDown = (e: KeyboardEvent) => {
    if ([' ', 'ArrowUp', 'w', 'W'].includes(e.key)) {
      if (!keys.jump) pad.jumpPressedAt = now();
      keys.jump = true;
    } else if (['ArrowDown', 's', 'S'].includes(e.key)) {
      keys.slide = true;
    } else return;
    refreshPad();
    touchHint.classList.add('gone');
    e.preventDefault();
  };
  const keyUp = (e: KeyboardEvent) => {
    if ([' ', 'ArrowUp', 'w', 'W'].includes(e.key)) keys.jump = false;
    else if (['ArrowDown', 's', 'S'].includes(e.key)) keys.slide = false;
    refreshPad();
  };
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);

  type Body = Phaser.Physics.Arcade.Body;
  type Sprite = Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;

  let boosting = false;
  const tick = () => hooks.onTick({ score: score(), lives: run.lives, level: run.level, leftMs: leftMs(), shield: run.shield, boost: boosting });

  class RunScene extends Phaser.Scene {
    private rows: string[] = [];
    private hero!: Sprite;
    private solids!: Phaser.Physics.Arcade.StaticGroup;
    private coins!: Phaser.Physics.Arcade.StaticGroup;
    private masks!: Phaser.Physics.Arcade.StaticGroup;
    private items!: Phaser.Physics.Arcade.StaticGroup;
    private bars!: Phaser.Physics.Arcade.StaticGroup;
    private sliding = false;
    private baseScale = { x: 1, y: 1 };
    private dustAt = 0;
    private streakAt = 0;
    private enemies!: Phaser.Physics.Arcade.Group;
    private door!: Phaser.Physics.Arcade.Image;
    private backdrop!: Phaser.GameObjects.TileSprite;
    private invulnUntil = 0;
    private lastGrounded = -9999;
    /** 남은 공중 점프 횟수(땅에 닿거나 세균을 밟으면 다시 1) */
    private airJumps = 1;
    private running = false;
    /** 마지막으로 안전하게 서 있던 곳(목숨을 잃으면 여기서 다시) */
    private safe = { x: 0, y: 0 };
    /** 지금 보이는 화면의 왼쪽 끝(세계 좌표). 저절로 오른쪽으로 흐른다 */
    private viewLeft = 0;
    private worldW = 0;
    private boostUntil = 0;
    /** 이 시각 전에는 화면이 흐르지 않는다(출발·다시 시작 직후 숨 돌릴 틈) */
    private scrollFrom = 0;
    private edge!: Phaser.GameObjects.Image;
    private trail = 0;

    constructor() {
      super('run');
    }

    create() {
      // scene.restart()는 같은 객체로 create만 다시 부르므로 스테이지별 값은 여기서 초기화한다
      this.invulnUntil = 0;
      this.lastGrounded = -9999;
      this.airJumps = 1;
      this.running = false;
      this.viewLeft = 0;
      this.boostUntil = 0;
      this.scrollFrom = Number.POSITIVE_INFINITY;
      boosting = false;
      this.rows = stageRows(run.level, seed);
      const stage = parseStage(this.rows);
      makeTextures(this);
      const worldW = stage.cols * TILE;
      this.worldW = worldW;
      this.physics.world.setBounds(0, -TILE * 4, worldW, VIEW_H + TILE * 8);
      this.physics.world.gravity.y = GRAVITY;
      this.cameras.main.setZoom(RES).setBounds(0, 0, worldW, VIEW_H);

      // 배경 그림은 2배 해상도로 그렸으므로 절반 크기로 깐다
      this.backdrop = this.add.tileSprite(...ui(0, 0), VIEW_W, VIEW_H, 'run-bg').setOrigin(0).setScrollFactor(0).setTileScale(0.5);

      this.solids = this.physics.add.staticGroup();
      for (const s of stage.solids) {
        const above = isSolid(this.rows, s.c, s.r - 1);
        const key = s.kind === '#' ? (above ? 'tile-dirt' : 'tile-ground') : s.kind === '=' ? 'tile-brick' : 'tile-box';
        const t = this.solids.create(s.c * TILE + TILE / 2, s.r * TILE + TILE / 2, key) as Phaser.Physics.Arcade.Sprite;
        t.setDisplaySize(TILE, TILE).refreshBody();
        t.setData('kind', s.kind);
      }

      this.coins = this.physics.add.staticGroup();
      for (const c of stage.coins) {
        const coin = this.coins.create(c.c * TILE + TILE / 2, c.r * TILE + TILE / 2, 'vitamin') as Phaser.Physics.Arcade.Sprite;
        coin.setDisplaySize(26, 26).refreshBody();
        this.tweens.add({ targets: coin, y: coin.y - 4, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.InOut',
          delay: (c.c % 5) * 90 });
      }
      this.masks = this.physics.add.staticGroup();
      for (const m of stage.masks) {
        const mask = this.masks.create(m.c * TILE + TILE / 2, m.r * TILE + TILE / 2, 'mask') as Phaser.Physics.Arcade.Sprite;
        mask.setDisplaySize(30, 30).refreshBody();
      }
      // 시계(+10초)와 특별 약봉투(목숨 +1): 반짝이며 둥실 뜬다
      this.items = this.physics.add.staticGroup();
      const addItem = (c: number, r: number, key: 'clock' | 'pouch' | 'speed') => {
        const x = c * TILE + TILE / 2;
        const y = r * TILE + TILE / 2;
        const tint = key === 'clock' ? BRAND.yellow : key === 'pouch' ? BRAND.pink : BRAND.mint;
        const glow = this.add.image(x, y, 'spark').setDisplaySize(52, 52).setTint(tint).setAlpha(0.7);
        this.tweens.add({ targets: glow, angle: 360, duration: 2400, repeat: -1 });
        const it = this.items.create(x, y, key) as Phaser.Physics.Arcade.Sprite;
        const [dw, dh] = key === 'clock' ? [30, 30] : key === 'pouch' ? [32, 29] : [30, 30];
        it.setDisplaySize(dw, dh).refreshBody();
        it.setData('kind', key).setData('glow', glow).setDepth(3);
        this.tweens.add({ targets: [it, glow], y: y - 5, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      };
      stage.timers.forEach((t) => addItem(t.c, t.r, 'clock'));
      stage.pouches.forEach((t) => addItem(t.c, t.r, 'pouch'));
      stage.speeds.forEach((t) => addItem(t.c, t.r, 'speed'));
      // 슬라이드 벽: 위에서 내려온 줄무늬 벽(점프로는 못 넘고, 아래 틈으로 슬라이드해야 지나간다).
      // 벽 위쪽은 그 칸 위의 발판 밑면까지, 발판이 없으면 화면 위 끝(더 위)까지 막는다.
      this.bars = this.physics.add.staticGroup();
      for (const b of stage.bars) {
        const x = b.c * TILE + TILE / 2;
        const groundTop = (b.r + 1) * TILE;
        const bottom = groundTop - BAR_CLEAR;
        let top = -TILE * 4;
        for (let r = b.r - 1; r >= 0; r--) {
          const ch = this.rows[r]?.[b.c];
          if (ch === '#' || ch === '=' || ch === '?') { top = (r + 1) * TILE; break; }
        }
        const wall = this.add.tileSprite(x, bottom - BAR_H + 2, 34, bottom - BAR_H + 2 - top, 'bar-wall').setOrigin(0.5, 1).setDepth(4);
        const deco = this.add.image(x, bottom, 'bar').setOrigin(0.5, 1).setDisplaySize(46, 70).setDepth(4);
        const zone = this.add.zone(x, (top + bottom) / 2, 38, bottom - top);
        this.bars.add(zone);
        zone.setData('deco', deco).setData('wall', wall).setData('bottom', bottom);
      }

      this.door = this.physics.add.staticImage(stage.goal.c * TILE + TILE / 2, (stage.goal.r + 1) * TILE - 40, 'door');
      this.door.setDisplaySize(64, 80).refreshBody();

      this.enemies = this.physics.add.group();
      const speed = ENEMY_SPEED + Math.min(30, (run.level - 1) * 5); // 뒤로 갈수록 조금 빨라진다
      for (const e of stage.enemies) {
        const g = this.enemies.create(e.c * TILE + TILE / 2, e.r * TILE + TILE / 2, 'germ') as Sprite;
        g.setDisplaySize(30, 30);
        g.body.setSize(g.width * 0.7, g.height * 0.7).setOffset(g.width * 0.15, g.height * 0.25);
        g.setVelocityX(-speed);
        g.setCollideWorldBounds(true);
        g.setData('alive', true).setData('speed', speed);
      }

      this.safe = { x: stage.start.c * TILE + TILE / 2, y: stage.start.r * TILE };
      this.hero = this.physics.add.sprite(this.safe.x, this.safe.y, 'hero') as Sprite;
      this.hero.setDisplaySize(HERO_W, HERO_H);
      this.baseScale = { x: this.hero.scaleX, y: this.hero.scaleY };
      this.sliding = false;
      // 몸체: 가로 59%·세로 56%, 발바닥이 그림 아래쪽(93%)에 닿게
      this.hero.body.setSize(this.hero.width * 0.59, this.hero.height * 0.56)
        .setOffset(this.hero.width * 0.205, this.hero.height * (0.5 + HERO_FEET - 0.56));
      this.hero.setCollideWorldBounds(true);
      this.hero.setDepth(5);
      if (run.shield) this.hero.setTint(RUN.maskTint);

      this.physics.add.collider(this.hero, this.solids, (_h, tile) => this.bump(tile as Phaser.Physics.Arcade.Sprite));
      this.physics.add.collider(this.enemies, this.solids);
      this.physics.add.overlap(this.hero, this.coins, (_h, coin) => this.collect(coin as Phaser.Physics.Arcade.Sprite));
      this.physics.add.overlap(this.hero, this.masks, (_h, m) => this.wear(m as Phaser.Physics.Arcade.Sprite));
      this.physics.add.overlap(this.hero, this.items, (_h, it) => this.pickItem(it as Phaser.Physics.Arcade.Sprite));
      this.physics.add.overlap(this.hero, this.bars, (_h, z) => this.hitBar(z as Phaser.GameObjects.Zone));
      this.physics.add.overlap(this.hero, this.enemies, (_h, e) => this.touchEnemy(e as Sprite));
      this.physics.add.overlap(this.hero, this.door, () => this.stageClear());

      // 카메라는 따라가지 않고 직접 흘린다(왼쪽 끝 = viewLeft)
      this.applyCamera();
      // 왼쪽 끝 위험 표시: 약사님이 가까워지면 붉게 번쩍
      this.edge = this.add.image(...ui(0, 0), 'edge').setOrigin(0).setScrollFactor(0).setDisplaySize(26, VIEW_H).setDepth(15).setAlpha(0);
      this.physics.pause();
      tick();
      if (run.level === 1) this.countdown();
      else this.stageIntro();
    }

    private bigText(text: string, color: string = css(BRAND.card), size = 34) {
      return this.add.text(...ui(VIEW_W / 2, VIEW_H / 2 - 20), text, {
        fontSize: `${size}px`, fontStyle: '900', color, stroke: css(BRAND.ink), strokeThickness: size > 50 ? 8 : 7, fontFamily: 'sans-serif',
        align: 'center',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(20).setResolution(RES);
    }

    /** 카메라 확대(RES배) 때문에 scrollX는 보이는 왼쪽 끝보다 VIEW_W*(RES-1)/2 만큼 작다 */
    private applyCamera() {
      const cam = this.cameras.main;
      cam.setScroll(this.viewLeft - (VIEW_W * (RES - 1)) / 2, -(VIEW_H * (RES - 1)) / 2);
    }

    /** 다시 시작할 자리: 마지막 안전한 곳과 화면 왼쪽+여유 중 더 앞쪽, 그 근처의 땅 위 */
    private respawnPoint(): { x: number; y: number } {
      const fromX = Math.max(this.safe.x, this.viewLeft + VIEW_W * ANCHOR);
      const c0 = Math.floor(fromX / TILE);
      // 발밑 양옆까지 넉넉한 땅(구멍 가장자리 피하기)
      const wide = (c: number, r: number) => [-1, 0, 1, 2].every((d) => isSolid(this.rows, c + d, r));
      for (let c = c0; c < c0 + 14; c++) {
        for (let r = 4; r <= 10; r++) {
          if (wide(c, r) && !isSolid(this.rows, c, r - 1) && !isSolid(this.rows, c, r - 2)) {
            return { x: c * TILE + TILE / 2, y: (r - 1) * TILE };
          }
        }
      }
      return { x: fromX, y: 0 };
    }

    private go() {
      this.physics.resume();
      this.running = true;
      this.scrollFrom = this.time.now + SCROLL_GRACE_MS;
    }

    private countdown() {
      const label = this.bigText('3', css(BRAND.card), 72);
      let n = 3;
      this.time.addEvent({
        delay: 650, repeat: 3, callback: () => {
          n--;
          if (n > 0) label.setText(String(n));
          else if (n === 0) label.setText('출발!');
          else {
            label.destroy();
            this.go();
          }
        },
      });
    }

    /** 2스테이지부터: 'STAGE n' 잠깐 보여 주고 바로 출발 */
    private stageIntro() {
      const label = this.bigText(`STAGE ${run.level}`, css(BRAND.yellow), 44);
      this.tweens.add({ targets: label, scale: { from: 0.4, to: 1 }, duration: 260, ease: 'Back.Out' });
      this.time.delayedCall(1000, () => {
        label.destroy();
        this.go();
      });
    }

    private collect(coin: Phaser.Physics.Arcade.Sprite) {
      this.tweens.killTweensOf(coin);
      coin.disableBody(true, false);
      this.tweens.add({ targets: coin, y: coin.y - 24, alpha: 0, scale: coin.scale * 1.4, duration: 260,
        onComplete: () => coin.destroy() });
      run.coins++;
      const c = coinChain.hit(this.time.now);
      fx.combo(c);
      if (c === 6) fx.pop('NICE!', 'good', 0.5, 0.28);
      this.burst(coin.x, coin.y, 6, [BRAND.yellow, BRAND.card]);
    }

    private wear(mask: Phaser.Physics.Arcade.Sprite) {
      mask.destroy();
      run.shield = true;
      this.hero.setTint(RUN.maskTint);
      this.floatText(this.hero.x, this.hero.y - 30, '마스크 착용!', css(BRAND.green2));
      fx.pop('POWER UP!', 'level', 0.5, 0.3);
    }

    /** 시계 +10초 / 특별 약봉투 목숨 +1 / 스피드 물약 잠깐 빨리 */
    private pickItem(it: Phaser.Physics.Arcade.Sprite) {
      if (!it.active) return;
      const kind = it.getData('kind') as 'clock' | 'pouch' | 'speed';
      (it.getData('glow') as Phaser.GameObjects.Image | undefined)?.destroy();
      this.tweens.killTweensOf(it);
      it.disableBody(true, false);
      this.tweens.add({ targets: it, y: it.y - 30, scale: it.scale * 1.6, alpha: 0, duration: 380, onComplete: () => it.destroy() });
      if (kind === 'speed') {
        this.boostUntil = this.time.now + BOOST.ms;
        boosting = true;
        fx.pop('SPEED UP!', 'great', 0.5, 0.3);
        fx.fever(BOOST.ms);
        this.floatText(it.x, it.y - 20, '빨라졌어요!', css(BRAND.green2));
        this.burst(it.x, it.y, 16, [BRAND.mint, BRAND.card, BRAND.yellow]);
      } else if (kind === 'clock') {
        run.timers++;
        fx.pop(`+${TIMER_BONUS_MS / 1000}초!`, 'level', 0.5, 0.3);
        this.floatText(it.x, it.y - 20, `+${TIMER_BONUS_MS / 1000}초`, css(BRAND.green2));
        this.burst(it.x, it.y, 14, [BRAND.yellow, BRAND.card, BRAND.mint]);
      } else {
        run.lives++;
        run.pouches++;
        fx.pop('1UP!', 'fever', 0.5, 0.3);
        this.floatText(it.x, it.y - 20, '목숨 +1', css(BRAND.accent));
        this.burst(it.x, it.y, 18, [BRAND.pink, BRAND.card, BRAND.yellow]);
      }
      tick();
    }

    /** 아래에서 비타민 상자를 치면 비타민 1개 */
    private bump(tile: Phaser.Physics.Arcade.Sprite) {
      const heroBody = this.hero.body as Body;
      if (tile.getData('kind') !== '?' || tile.getData('used') || !heroBody.blocked.up) return;
      if (Math.abs(tile.x - this.hero.x) > TILE * 0.8) return;
      tile.setData('used', true);
      tile.setTexture('tile-used').setDisplaySize(TILE, TILE);
      this.tweens.add({ targets: tile, y: tile.y - 6, duration: 80, yoyo: true });
      const pop = this.add.image(tile.x, tile.y - TILE, 'vitamin').setDisplaySize(24, 24);
      this.tweens.add({ targets: pop, y: pop.y - 30, alpha: 0, duration: 420, onComplete: () => pop.destroy() });
      run.coins++;
      this.burst(tile.x, tile.y - TILE / 2, 6, [BRAND.yellow, BRAND.card]);
    }

    private touchEnemy(e: Sprite) {
      if (!e.getData('alive') || !this.running) return;
      const heroBody = this.hero.body as Body;
      const falling = heroBody.velocity.y > 40;
      if (falling && heroBody.bottom <= e.body.top + 14) {
        // 밟기: 납작해지며 퇴치, 약사님은 통 튀어 오른다
        e.setData('alive', false);
        e.body.enable = false;
        e.setTexture('germ-flat');
        this.tweens.add({ targets: e, alpha: 0, delay: 300, duration: 250, onComplete: () => e.destroy() });
        this.hero.setVelocityY(pad.jump ? STOMP_BOUNCE * 1.35 : STOMP_BOUNCE);
        run.stomps++;
        const sc = stompChain.hit(this.time.now);
        fx.pop(sc >= 2 ? 'GREAT!' : 'STOMP!', sc >= 2 ? 'great' : 'good', 0.5, 0.28);
        fx.shake(1);
        this.airJumps = 1;
        this.burst(e.x, e.y, 10, [BRAND.mint, BRAND.card, BRAND.yellow]);
        this.floatText(e.x, e.y - 20, `+${30}`, css(BRAND.accent));
        return;
      }
      // 스피드 물약 중: 부딪힌 세균을 튕겨 낸다(밟기와 같은 점수)
      if (boosting) {
        e.setData('alive', false);
        e.body.enable = false;
        this.tweens.add({ targets: e, x: e.x + 120, y: e.y - 140, angle: 540, alpha: 0, duration: 520, onComplete: () => e.destroy() });
        run.stomps++;
        fx.pop('SMASH!', 'great', 0.5, 0.28);
        fx.shake(1);
        this.burst(e.x, e.y, 12, [BRAND.mint, BRAND.card, BRAND.yellow]);
        this.floatText(e.x, e.y - 20, `+${30}`, css(BRAND.accent));
        return;
      }
      if (this.time.now < this.invulnUntil) return;
      if (run.shield) {
        run.shield = false;
        this.hero.clearTint();
        this.invulnUntil = this.time.now + 1200;
        this.hero.setVelocity(this.hero.x < e.x ? -200 : 200, -250);
        this.tweens.add({ targets: this.hero, alpha: 0.3, duration: 100, yoyo: true, repeat: 5 });
        this.floatText(this.hero.x, this.hero.y - 30, '마스크가 막아 줬어요!', css(BRAND.green2));
        return;
      }
      this.loseLife('germ');
    }

    /** 목숨 −1. 남아 있으면 마지막 안전한 자리에서 잠깐 무적으로 다시 시작 */
    /** 슬라이드 켜기/끄기: 미끄러지는 자세 그림으로 바꾸고 몸체를 낮춘다. 끌 때는 땅에 파묻히지 않게 위로 올려 준다 */
    private setSlide(on: boolean) {
      if (on === this.sliding) return;
      this.sliding = on;
      this.tweens.killTweensOf(this.hero);
      this.hero.setAlpha(this.time.now < this.invulnUntil ? 0.6 : 1);
      const h = this.hero.height;
      if (on) {
        // 몸을 낮추면서 발바닥 높이는 그대로(땅에서 뜨지 않게)
        this.hero.y += HERO_FEET * h * this.baseScale.y * (1 - SLIDE_SQUASH);
        this.hero.setTexture('hero-slide');
        this.hero.setScale(this.baseScale.x * 1.25, this.baseScale.y * SLIDE_SQUASH);
        this.dust(10);
      } else {
        this.hero.y -= HERO_FEET * h * (this.baseScale.y - this.hero.scaleY) + 1;
        this.hero.setTexture('hero');
        this.hero.setScale(this.baseScale.x, this.baseScale.y);
      }
    }

    /** 발밑 먼지 */
    private dust(n = 1) {
      const body = this.hero.body as Body;
      for (let i = 0; i < n; i++) {
        const d = this.add.image(body.left + 4 - Math.random() * 6, body.bottom - 3, 'spark')
          .setDisplaySize(8 + Math.random() * 6, 8 + Math.random() * 6).setTint(Math.random() < 0.5 ? BRAND.cream : RUN.dirt).setAlpha(0.8).setDepth(4);
        this.tweens.add({ targets: d, x: d.x - 18 - Math.random() * 20, y: d.y - 6 - Math.random() * 10, alpha: 0, scale: d.scale * 0.4,
          duration: 320 + Math.random() * 160, onComplete: () => d.destroy() });
      }
    }

    /** 낮은 막대에 서서 부딪힘: 대시 중이면 부수고, 마스크면 막아 주고, 아니면 목숨 −1 */
    private hitBar(z: Phaser.GameObjects.Zone) {
      if (!this.running || !z.active) return;
      // 벽 아래 틈으로 몸 전체가 들어가 있으면(슬라이드) 통과
      if ((this.hero.body as Body).top >= (z.getData('bottom') as number) - 1) return;
      if (this.time.now < this.invulnUntil) return;
      const deco = z.getData('deco') as Phaser.GameObjects.Image | undefined;
      if (boosting) {
        (z.body as Phaser.Physics.Arcade.StaticBody).enable = false;
        z.destroy();
        if (deco) this.tweens.add({ targets: deco, y: deco.y - 80, angle: 200, alpha: 0, duration: 450, onComplete: () => deco.destroy() });
        const wall = z.getData('wall') as Phaser.GameObjects.TileSprite | undefined;
        if (wall) this.tweens.add({ targets: wall, y: wall.y - 160, alpha: 0, duration: 450, onComplete: () => wall.destroy() });
        fx.pop('SMASH!', 'great', 0.5, 0.28);
        fx.shake(1);
        return;
      }
      if (run.shield) {
        run.shield = false;
        this.hero.clearTint();
        this.invulnUntil = this.time.now + 1200;
        this.tweens.add({ targets: this.hero, alpha: 0.3, duration: 100, yoyo: true, repeat: 5 });
        this.floatText(this.hero.x, this.hero.y - 30, '마스크가 막아 줬어요!', css(BRAND.green2));
        return;
      }
      this.loseLife('bar');
    }

    private loseLife(why: 'germ' | 'fall' | 'edge' | 'bar') {
      if (!this.running) return;
      run.lives--;
      coinChain.reset();
      fx.combo(0);
      fx.shake(2);
      tick();
      if (run.lives <= 0) {
        this.gameOver(why);
        return;
      }
      this.running = false;
      this.physics.pause();
      this.hero.setTint(RUN.loseTint);
      fx.pop(why === 'fall' ? '앗, 떨어졌어요!' : why === 'edge' ? '앗, 밀렸어요!' : why === 'bar' ? '앗, 부딪혔어요!' : 'MISS!', 'bad', 0.5, 0.32);
      this.setSlide(false);
      this.boostUntil = 0;
      boosting = false;
      const left = this.bigText(`♥ × ${run.lives}`, css(BRAND.pink), 40);
      this.time.delayedCall(900, () => {
        left.destroy();
        this.hero.clearTint();
        if (run.shield) this.hero.setTint(RUN.maskTint);
        const p = this.respawnPoint();
        this.safe = p;
        this.hero.setPosition(p.x, p.y - 8).setVelocity(0, 0).setAlpha(1);
        this.invulnUntil = this.time.now + 2000;
        this.tweens.add({ targets: this.hero, alpha: 0.35, duration: 120, yoyo: true, repeat: 7, onComplete: () => this.hero.setAlpha(1) });
        this.go();
      });
    }

    private burst(x: number, y: number, n: number, tint: number[]) {
      const p = this.add.particles(x, y, 'spark', {
        speed: { min: 50, max: 150 }, lifespan: 450, scale: { start: 0.8, end: 0 }, tint, emitting: false,
      }).setDepth(8);
      p.explode(n);
      this.time.delayedCall(600, () => p.destroy());
    }

    private floatText(x: number, y: number, text: string, color: string) {
      const t = this.add.text(x, y, text, {
        fontSize: '16px', fontStyle: '900', color, stroke: css(BRAND.card), strokeThickness: 5, fontFamily: 'sans-serif',
      }).setOrigin(0.5).setDepth(9).setResolution(RES);
      this.tweens.add({ targets: t, y: y - 28, alpha: 0, duration: 800, onComplete: () => t.destroy() });
    }

    update(time: number, delta: number) {
      if (ended) return;
      this.backdrop.tilePositionX = this.cameras.main.scrollX * 0.6; // 느린 배경(원근감)
      if (!this.running) return;
      const dt = Math.min(delta, 100); // 탭을 숨겼다 돌아와도 한 번에 크게 줄지 않게
      run.playMs += dt;
      // 자동 달리기: 새로와 화면이 같은 속도로 앞으로(물약이면 더 빨리)
      const maxLeft = Math.max(0, this.worldW - VIEW_W);
      const boosted = time < this.boostUntil;
      if (boosting !== boosted) boosting = boosted;
      const moving = time >= this.scrollFrom;
      const speed = moving ? runSpeed(run.level) * (boosted ? BOOST.multiplier : 1) : 0;
      this.viewLeft = Math.min(maxLeft, this.viewLeft + speed * dt / 1000);
      this.applyCamera();
      if (boosted && (this.trail += dt) > 60) {
        this.trail = 0;
        const ghost = this.add.image(this.hero.x, this.hero.y, 'hero').setDisplaySize(HERO_W, HERO_H).setAlpha(0.45).setTint(BRAND.mint).setDepth(4)
          .setFlipX(this.hero.flipX);
        this.tweens.add({ targets: ghost, alpha: 0, scale: ghost.scale * 0.8, duration: 260, onComplete: () => ghost.destroy() });
      }
      const body = this.hero.body as Body;
      const grounded = body.blocked.down;
      if (grounded) {
        this.lastGrounded = time;
        this.airJumps = 1;
        // 안전한 자리 기억(발밑과 그 옆이 모두 땅일 때만)
        const c = Math.floor(this.hero.x / TILE);
        const r = Math.floor(body.bottom / TILE);
        if (isSolid(this.rows, c, r) && isSolid(this.rows, c - 1, r) && isSolid(this.rows, c + 1, r)) {
          this.safe = { x: this.hero.x, y: this.hero.y };
        }
      }

      // 앞으로 저절로 달린다. 벽에 막혀 뒤처졌다가 풀리면 원래 자리까지 조금 더 빨리 따라잡는다
      const anchor = this.viewLeft + VIEW_W * ANCHOR;
      const catchUp = this.viewLeft < maxLeft ? Phaser.Math.Clamp((anchor - this.hero.x) * 3, -speed * 0.3, 120) : 0;
      this.hero.setVelocityX(moving ? speed + catchUp : 0);
      this.hero.setFlipX(false);

      // 슬라이드: ↓(또는 화면 왼쪽)을 누르고 있는 동안 납작하게 미끄러진다. 공중에서 누르면 빨리 내려온다
      const wantJump = now() - pad.jumpPressedAt < JUMP_BUFFER_MS;
      if (pad.slide && !grounded && body.velocity.y < 560) this.hero.setVelocityY(Math.max(body.velocity.y, 560));
      this.setSlide(pad.slide && !wantJump && (grounded || (this.sliding && time - this.lastGrounded < 150)));

      // 점프: 땅을 떠난 직후 잠깐(코요테 타임)과 미리 누른 점프(버퍼)도 받아 준다
      if (wantJump && time - this.lastGrounded < COYOTE_MS) {
        this.setSlide(false);
        this.hero.setVelocityY(JUMP_V);
        this.lastGrounded = -9999;
        pad.jumpPressedAt = -9999;
        this.tweens.add({ targets: this.hero, scaleX: this.baseScale.x * 0.85, scaleY: this.baseScale.y * 1.15,
          duration: 90, yoyo: true, onComplete: () => { if (!this.sliding) this.hero.setScale(this.baseScale.x, this.baseScale.y); } });
        this.dust(5);
      }
      // 이단 점프: 공중에서 한 번 더 누르면 한 번 더 뛴다
      else if (wantJump && !grounded && this.airJumps > 0) {
        this.airJumps--;
        this.hero.setVelocityY(DOUBLE_JUMP_V);
        pad.jumpPressedAt = -9999;
        this.burst(this.hero.x, body.bottom, 8, [BRAND.card, BRAND.cream, BRAND.mint]);
      }
      // 버튼을 일찍 떼면 낮게 뛴다
      if (!pad.jump && body.velocity.y < -180) this.hero.setVelocityY(body.velocity.y * 0.86);

      // 달리기 연출: 통통 흔들림 + 발밑 먼지 + 속도선(빠를수록 많이)
      this.hero.setAngle(this.sliding ? 0 : grounded && moving ? Math.sin(time / (boosted ? 40 : 60)) * 7 : 0);
      if (grounded && moving && time > this.dustAt) {
        this.dustAt = time + (this.sliding ? 30 : boosted ? 45 : 80);
        this.dust(this.sliding ? 2 : 1);
      }
      if (moving && time > this.streakAt) {
        this.streakAt = time + 60000 / speed;
        const y = 24 + Math.random() * (VIEW_H - 110);
        const len = 30 + Math.random() * 50 * (speed / 200);
        const st = this.add.image(...ui(VIEW_W + 10, y), 'streak').setOrigin(0, 0.5).setScrollFactor(0).setDepth(2)
          .setDisplaySize(len, 3).setAlpha(boosted ? 0.85 : 0.55).setTint(boosted ? BRAND.mint : 0xffffff);
        this.tweens.add({ targets: st, x: st.x - VIEW_W - 80, duration: 90000 / speed, onComplete: () => st.destroy() });
      }

      // 세균: 벽에 막히거나 앞이 낭떠러지면 돌아선다
      this.enemies.children.each((obj) => {
        const e = obj as Sprite;
        if (!e.active || !e.getData('alive')) return true;
        const sp = e.getData('speed') as number;
        const vx = e.body.velocity.x;
        const ahead = Math.floor((e.x + Math.sign(vx || -1) * 16) / TILE);
        const below = Math.floor((e.y + 20) / TILE);
        if (e.body.blocked.left) e.setVelocityX(sp);
        else if (e.body.blocked.right) e.setVelocityX(-sp);
        else if (e.body.blocked.down && !isSolid(this.rows, ahead, below)) e.setVelocityX(-vx || sp);
        e.setFlipX(e.body.velocity.x > 0);
        return true;
      });

      // 왼쪽 끝 경고 + 밀리면 목숨 −1
      const gapToEdge = this.hero.x - 14 - this.viewLeft;
      this.edge.setAlpha(gapToEdge < 70 ? 0.25 + 0.55 * (1 - Math.max(0, gapToEdge) / 70) * (0.75 + 0.25 * Math.sin(time / 70)) : 0);
      // 약국 문: 문 위로 뛰어 넘어가도 문 줄에 닿으면 도착으로 친다
      if (this.hero.x >= this.door.x - 8) {
        this.stageClear();
        return;
      }
      if (this.hero.y > VIEW_H + TILE) this.loseLife('fall');
      else if (gapToEdge < 0 && this.viewLeft < maxLeft) {
        // 다시 시작한 직후(무적)에는 밀어 주기만 하고, 그 밖에는 목숨 −1
        if (this.time.now < this.invulnUntil) this.hero.x = this.viewLeft + 14;
        else this.loseLife('edge');
      }
      else if (leftMs() <= 0) this.gameOver('time');
      tick();
    }

    /** 약국 문 도착: 다음 스테이지로(점수·목숨·시간 이어짐) */
    private stageClear() {
      if (ended || !this.running) return;
      this.running = false;
      this.physics.pause();
      run.clears++;
      tick();
      fx.pop('CLEAR!', 'fever', 0.5, 0.32);
      fx.fever(1300);
      this.burst(this.door.x, this.door.y - 20, 30, [BRAND.yellow, BRAND.accent, BRAND.mint, BRAND.card]);
      this.tweens.add({ targets: this.hero, y: this.hero.y - 30, duration: 200, yoyo: true, repeat: 1 });
      this.time.delayedCall(1500, () => {
        if (ended) return;
        run.level++;
        this.scene.restart();
      });
    }

    /** 목숨을 다 잃었거나 시간이 끝남 */
    private gameOver(why: 'germ' | 'fall' | 'edge' | 'bar' | 'time') {
      if (ended) return;
      ended = true;
      this.running = false;
      this.physics.pause();
      this.hero.setTint(RUN.loseTint);
      fx.shake(2);
      this.bigText(why === 'time' ? '시간 끝!' : 'GAME OVER', css(BRAND.card), 36);
      this.add.text(...ui(VIEW_W / 2, VIEW_H / 2 + 24), `STAGE ${run.level} · ${score()}점`, {
        fontSize: '18px', fontStyle: '900', color: css(BRAND.yellow), stroke: css(BRAND.ink), strokeThickness: 5, fontFamily: 'sans-serif',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(20).setResolution(RES);
      const tally: RunTally = {
        score: score(), coins: run.coins, stomps: run.stomps, clears: run.clears, timers: run.timers, pouches: run.pouches,
        timeMs: Math.min(timeBudget(), Math.round(run.playMs)),
      };
      this.time.delayedCall(1500, () => hooks.onDone(tally));
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: VIEW_W * RES,
    height: VIEW_H * RES,
    parent: canvasHost,
    backgroundColor: css(RUN.skyTop),
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: GRAVITY }, debug: false } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    scene: RunScene,
    audio: { noAudio: true },
  });

  return {
    stop: () => {
      ended = true;
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      fx.dispose();
      game.destroy(true);
    },
  };
}

/**
 * 게임 텍스처: 3D 모델을 고해상도로 구워 쓰고(진짜 조명·광택), WebGL이 없으면 그림 엔진(2D)으로, 그것도 없으면 단색 도형.
 */
function makeTextures(scene: Phaser.Scene) {
  const add = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, fallback: number,
               model?: () => THREE.Object3D) => {
    if (scene.textures.exists(key)) return;
    const baked = model ? bake(w, h, model) : null;
    if (baked) {
      scene.textures.addCanvas(key, baked);
      return;
    }
    const { canvas, ctx } = makeCanvas(w, h, 2);
    if (ctx) {
      draw(ctx);
      scene.textures.addCanvas(key, canvas);
    } else {
      scene.make.graphics({ x: 0, y: 0 }, false).fillStyle(fallback, 1).fillRect(0, 0, w, h).generateTexture(key, w, h);
    }
  };
  add('tile-ground', TILE, TILE, (c) => drawTile(c, TILE, 'ground'), RUN.grass, () => tile(TILE, 'ground'));
  add('tile-dirt', TILE, TILE, (c) => drawTile(c, TILE, 'dirt'), RUN.dirt, () => tile(TILE, 'dirt'));
  add('tile-brick', TILE, TILE, (c) => drawTile(c, TILE, 'brick'), RUN.brick, () => tile(TILE, 'brick'));
  add('tile-box', TILE, TILE, (c) => drawTile(c, TILE, 'box'), RUN.box, () => tile(TILE, 'box'));
  add('tile-used', TILE, TILE, (c) => drawTile(c, TILE, 'used'), RUN.used, () => tile(TILE, 'used'));
  add('vitamin', 32, 32, (c) => drawVitamin(c, 32), 0xffcf4a, () => vitamin(32));
  add('germ', 48, 48, (c) => drawGerm(c, 48), 0x7bc96f, () => germ(48));
  add('germ-flat', 48, 48, (c) => drawGerm(c, 48, true), 0x7bc96f, () => germ(48, true));
  add('mask', 40, 40, (c) => drawMask(c, 40), 0xffffff, () => mask(40));
  add('door', 64, 80, (c) => drawDoor(c, 64, 80), BRAND.green2, () => door(64, 80));
  add('run-bg', 720, VIEW_H, (c) => drawBackdrop(c, 720, VIEW_H), RUN.skyTop);
  add('spark', 16, 16, (c) => sparkle(c, 8, 8, 7), 0xffffff);
  const disc = (color: string) => (c: CanvasRenderingContext2D) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(20, 20, 17, 0, Math.PI * 2);
    c.fill();
  };
  add('clock', 40, 40, disc('#FFCF4A'), 0xffcf4a, () => alarmClock(38));
  // 특별 약봉투: 알약 합치기의 약봉투 모델(94×84)을 그대로 구워 작게 쓴다
  const sachet = TIERS.find((t) => t.style === 'sachet') ?? TIERS[6];
  add('pouch', 100, 92, disc('#FFFFFF'), 0xffffff, () => pill(sachet));
  add('speed', 40, 40, disc('#3FD6C0'), 0x3fd6c0, () => speedPotion(38));
  // 슬라이드 벽 아래 끝 막대(빨강·흰 줄무늬) / 속도선
  add('bar', 46, 70, (c) => {
    c.save();
    c.beginPath();
    c.roundRect?.(1, 55, 44, 14, 7);
    if (!c.roundRect) c.rect(1, 55, 44, 14);
    c.clip();
    for (let i = -2; i < 8; i++) {
      c.fillStyle = i % 2 === 0 ? '#E8584F' : '#FFFDF8';
      c.beginPath(); c.moveTo(i * 8, 69); c.lineTo(i * 8 + 8, 55); c.lineTo(i * 8 + 16, 55); c.lineTo(i * 8 + 8, 69); c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fillRect(1, 56, 44, 3);
    c.restore();
    c.strokeStyle = '#17302A'; c.lineWidth = 1.5;
    c.beginPath(); c.roundRect?.(1, 55, 44, 14, 7); c.stroke();
  }, 0xe8584f);
  // 슬라이드 벽 무늬(세로로 이어 붙인다): 빨강·흰 사선 줄무늬 + 양옆 짙은 테
  add('bar-wall', 34, 34, (c) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, 34, 34);
    c.fillStyle = '#E8003D';
    for (let i = -2; i < 4; i++) {
      c.beginPath(); c.moveTo(i * 17, 34); c.lineTo(i * 17 + 9, 34); c.lineTo(i * 17 + 9 + 34, 0); c.lineTo(i * 17 + 34, 0); c.fill();
    }
    c.fillStyle = '#4A4F57';
    c.fillRect(0, 0, 3, 34);
    c.fillRect(31, 0, 3, 34);
  }, 0xe8003d);
  add('streak', 64, 4, (c) => {
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 4);
  }, 0xffffff);
  if (!scene.textures.exists('edge')) {
    // 왼쪽 끝 위험 띠: 진한 주황 → 투명
    const { canvas, ctx } = makeCanvas(26, 64, 2);
    if (ctx) {
      const gr = ctx.createLinearGradient(0, 0, 26, 0);
      gr.addColorStop(0, 'rgba(217,69,43,0.95)');
      gr.addColorStop(1, 'rgba(240,122,58,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 26, 64);
      scene.textures.addCanvas('edge', canvas);
    } else {
      scene.make.graphics({ x: 0, y: 0 }, false).fillStyle(0xd9452b, 0.6).fillRect(0, 0, 26, 64).generateTexture('edge', 26, 64);
    }
  }
  // 주인공: 약사님(세로로 조금 긴 그림)
  add('hero', 48, 56, (c) => drawPharmacist(c, 48, 56), 0xffffff);
  // 슬라이드 자세: 슬라이드 중엔 가로 ×1.25·세로 ×SLIDE_SQUASH로 보이니, 그만큼 반대로 늘려 그려 두면 제 비율로 보인다.
  // 그림 속 땅(y=74/80)이 몸체 발바닥(텍스처 93%)에 오도록 그대로 맞춰진다.
  add('hero-slide', 48, 56, (c) => drawPharmacistSlide(c, 48, 56), 0xffffff);
}
