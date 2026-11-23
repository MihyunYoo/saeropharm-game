import Phaser from 'phaser';
import type * as THREE from 'three';
import { bake } from '../three3d/bake';
import { door, germ, mask, saero, tile, vitamin } from '../three3d/models';
import { drawBackdrop, drawCharacter, drawDoor, drawGerm, drawMask, drawTile, drawVitamin, makeCanvas, sparkle } from '../paint';
import { isSolid, parseStage, runScore, STAGE_1, TILE, TIME_LIMIT_MS, type RunTally } from './runStage';

const VIEW_W = 360;
const VIEW_H = TILE * 12;
const GRAVITY = 1250;
const RUN_SPEED = 175;
/** 최고 높이 약 144px(4.5칸): 6줄 발판까지 닿는다 */
const JUMP_V = -600;
const STOMP_BOUNCE = -330;
const COYOTE_MS = 90;
const JUMP_BUFFER_MS = 110;
const ENEMY_SPEED = 45;
/** 기기 해상도로 선명하게: 캔버스는 2배 크기, 카메라를 2배 확대해 같은 세계를 보여 준다 */
const RES = 2;
/** 화면 고정(scrollFactor 0) 물체의 위치: 카메라가 가운데 기준으로 확대되므로 그만큼 옮긴다 */
const ui = (x: number, y: number): [number, number] => [x + (VIEW_W * (RES - 1)) / 2, y + (VIEW_H * (RES - 1)) / 2];

export interface RunHooks {
  onTick: (t: { coins: number; stomps: number; leftMs: number; shield: boolean }) => void;
  onDone: (t: RunTally) => void;
}

/** 버튼·키보드가 함께 쓰는 입력 상태 */
interface Pad {
  left: boolean;
  right: boolean;
  jump: boolean;
  jumpPressedAt: number;
}

/**
 * 새로 달리기(플랫포머 맛보기 1스테이지).
 * 달리기·점프로 비타민을 모으고, 세균은 위에서 밟아 퇴치, 옆에서 닿거나 구멍에 빠지면 끝(마스크가 있으면 한 번 보호).
 * 끝의 약국 문에 도착하면 클리어. 제한 시간 90초.
 * 조작: 화면 아래 ◀ ▶ 점프 버튼(터치), 키보드 ← → / A D, 스페이스·↑·W.
 */
export function startRun(container: HTMLElement, hooks: RunHooks): { stop: () => void } {
  const stage = parseStage(STAGE_1);
  const pad: Pad = { left: false, right: false, jump: false, jumpPressedAt: -9999 };
  let ended = false;

  const canvasHost = document.createElement('div');
  canvasHost.className = 'run-canvas';
  const controls = document.createElement('div');
  controls.className = 'run-controls';
  const mkBtn = (label: string, cls: string, aria: string) => {
    const b = document.createElement('button');
    b.className = `run-btn ${cls}`;
    b.textContent = label;
    b.setAttribute('aria-label', aria);
    return b;
  };
  const leftBtn = mkBtn('◀', 'dir', '왼쪽');
  const rightBtn = mkBtn('▶', 'dir', '오른쪽');
  const jumpBtn = mkBtn('점프', 'jump', '점프');
  const dirs = document.createElement('div');
  dirs.className = 'run-dirs';
  dirs.append(leftBtn, rightBtn);
  controls.append(dirs, jumpBtn);
  container.append(canvasHost, controls);

  const hold = (btn: HTMLElement, on: () => void, off: () => void) => {
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.classList.add('on'); on(); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) {
      btn.addEventListener(ev, () => { btn.classList.remove('on'); off(); });
    }
  };
  const now = () => performance.now();
  hold(leftBtn, () => { pad.left = true; }, () => { pad.left = false; });
  hold(rightBtn, () => { pad.right = true; }, () => { pad.right = false; });
  hold(jumpBtn, () => { pad.jump = true; pad.jumpPressedAt = now(); }, () => { pad.jump = false; });

  const keyDown = (e: KeyboardEvent) => {
    if (['ArrowLeft', 'a', 'A'].includes(e.key)) pad.left = true;
    else if (['ArrowRight', 'd', 'D'].includes(e.key)) pad.right = true;
    else if ([' ', 'ArrowUp', 'w', 'W'].includes(e.key)) {
      if (!pad.jump) pad.jumpPressedAt = now();
      pad.jump = true;
    } else return;
    e.preventDefault();
  };
  const keyUp = (e: KeyboardEvent) => {
    if (['ArrowLeft', 'a', 'A'].includes(e.key)) pad.left = false;
    else if (['ArrowRight', 'd', 'D'].includes(e.key)) pad.right = false;
    else if ([' ', 'ArrowUp', 'w', 'W'].includes(e.key)) pad.jump = false;
  };
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);

  type Body = Phaser.Physics.Arcade.Body;
  type Sprite = Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;

  class RunScene extends Phaser.Scene {
    private hero!: Sprite;
    private solids!: Phaser.Physics.Arcade.StaticGroup;
    private coins!: Phaser.Physics.Arcade.StaticGroup;
    private masks!: Phaser.Physics.Arcade.StaticGroup;
    private enemies!: Phaser.Physics.Arcade.Group;
    private door!: Phaser.Physics.Arcade.Image;
    private backdrop!: Phaser.GameObjects.TileSprite;
    private coinsGot = 0;
    private stomps = 0;
    private shield = false;
    private invulnUntil = 0;
    private lastGrounded = -9999;
    private startedAt = 0;
    private running = false;

    create() {
      makeTextures(this);
      const worldW = stage.cols * TILE;
      this.physics.world.setBounds(0, -TILE * 4, worldW, VIEW_H + TILE * 8);
      this.physics.world.gravity.y = GRAVITY;
      this.cameras.main.setZoom(RES).setBounds(0, 0, worldW, VIEW_H);

      // 배경 그림은 2배 해상도로 그렸으므로 절반 크기로 깐다
      this.backdrop = this.add.tileSprite(...ui(0, 0), VIEW_W, VIEW_H, 'run-bg').setOrigin(0).setScrollFactor(0).setTileScale(0.5);

      this.solids = this.physics.add.staticGroup();
      for (const s of stage.solids) {
        const above = isSolid(STAGE_1, s.c, s.r - 1);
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

      this.door = this.physics.add.staticImage(stage.goal.c * TILE + TILE / 2, (stage.goal.r + 1) * TILE - 40, 'door');
      this.door.setDisplaySize(64, 80).refreshBody();

      this.enemies = this.physics.add.group();
      for (const e of stage.enemies) {
        const g = this.enemies.create(e.c * TILE + TILE / 2, e.r * TILE + TILE / 2, 'germ') as Sprite;
        g.setDisplaySize(30, 30);
        g.body.setSize(g.width * 0.7, g.height * 0.7).setOffset(g.width * 0.15, g.height * 0.25);
        g.setVelocityX(-ENEMY_SPEED);
        g.setCollideWorldBounds(true);
        g.setData('alive', true);
      }

      this.hero = this.physics.add.sprite(stage.start.c * TILE + TILE / 2, stage.start.r * TILE, 'hero') as Sprite;
      this.hero.setDisplaySize(38, 38);
      this.hero.body.setSize(this.hero.width * 0.56, this.hero.height * 0.62)
        .setOffset(this.hero.width * 0.22, this.hero.height * 0.34);
      this.hero.setCollideWorldBounds(true);
      this.hero.setDepth(5);

      this.physics.add.collider(this.hero, this.solids, (_h, tile) => this.bump(tile as Phaser.Physics.Arcade.Sprite));
      this.physics.add.collider(this.enemies, this.solids);
      this.physics.add.overlap(this.hero, this.coins, (_h, coin) => this.collect(coin as Phaser.Physics.Arcade.Sprite));
      this.physics.add.overlap(this.hero, this.masks, (_h, m) => this.wear(m as Phaser.Physics.Arcade.Sprite));
      this.physics.add.overlap(this.hero, this.enemies, (_h, e) => this.touchEnemy(e as Sprite));
      this.physics.add.overlap(this.hero, this.door, () => this.finish(true));

      this.cameras.main.startFollow(this.hero, true, 0.12, 0.12, -40, 0);
      this.physics.pause();
      this.countdown();
    }

    private countdown() {
      const label = this.add.text(...ui(VIEW_W / 2, VIEW_H / 2 - 20), '3', {
        fontSize: '72px', fontStyle: '900', color: '#FFFDF8', stroke: '#17302A', strokeThickness: 8, fontFamily: 'sans-serif',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(20).setResolution(RES);
      let n = 3;
      this.time.addEvent({
        delay: 650, repeat: 3, callback: () => {
          n--;
          if (n > 0) label.setText(String(n));
          else if (n === 0) label.setText('출발!');
          else {
            label.destroy();
            this.physics.resume();
            this.running = true;
            this.startedAt = this.time.now;
          }
        },
      });
    }

    private collect(coin: Phaser.Physics.Arcade.Sprite) {
      this.tweens.killTweensOf(coin);
      coin.disableBody(true, false);
      this.tweens.add({ targets: coin, y: coin.y - 24, alpha: 0, scale: coin.scale * 1.4, duration: 260,
        onComplete: () => coin.destroy() });
      this.coinsGot++;
      this.burst(coin.x, coin.y, 6, [0xffcf4a, 0xffffff]);
    }

    private wear(mask: Phaser.Physics.Arcade.Sprite) {
      mask.destroy();
      this.shield = true;
      this.hero.setTint(0xdff3ff);
      this.floatText(this.hero.x, this.hero.y - 30, '마스크 착용!', '#2E9479');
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
      this.coinsGot++;
      this.burst(tile.x, tile.y - TILE / 2, 6, [0xffcf4a, 0xffffff]);
    }

    private touchEnemy(e: Sprite) {
      if (!e.getData('alive') || !this.running) return;
      const heroBody = this.hero.body as Body;
      const falling = heroBody.velocity.y > 40;
      if (falling && heroBody.bottom <= e.body.top + 14) {
        // 밟기: 납작해지며 퇴치, 새로는 통 튀어 오른다
        e.setData('alive', false);
        e.body.enable = false;
        e.setTexture('germ-flat');
        this.tweens.add({ targets: e, alpha: 0, delay: 300, duration: 250, onComplete: () => e.destroy() });
        this.hero.setVelocityY(pad.jump ? STOMP_BOUNCE * 1.35 : STOMP_BOUNCE);
        this.stomps++;
        this.burst(e.x, e.y, 10, [0x7bc96f, 0xffffff, 0xffcf4a]);
        this.floatText(e.x, e.y - 20, `+${30}`, '#F07A3A');
        return;
      }
      if (this.time.now < this.invulnUntil) return;
      if (this.shield) {
        this.shield = false;
        this.hero.clearTint();
        this.invulnUntil = this.time.now + 1200;
        this.hero.setVelocity(this.hero.x < e.x ? -200 : 200, -250);
        this.tweens.add({ targets: this.hero, alpha: 0.3, duration: 100, yoyo: true, repeat: 5 });
        this.floatText(this.hero.x, this.hero.y - 30, '마스크가 막아 줬어요!', '#2E9479');
        return;
      }
      this.finish(false, 'germ');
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
        fontSize: '16px', fontStyle: '900', color, stroke: '#FFFDF8', strokeThickness: 5, fontFamily: 'sans-serif',
      }).setOrigin(0.5).setDepth(9).setResolution(RES);
      this.tweens.add({ targets: t, y: y - 28, alpha: 0, duration: 800, onComplete: () => t.destroy() });
    }

    update(time: number) {
      if (ended) return;
      this.backdrop.tilePositionX = this.cameras.main.scrollX * 0.6; // 느린 배경(원근감)
      if (!this.running) return;
      const body = this.hero.body as Body;
      const grounded = body.blocked.down;
      if (grounded) this.lastGrounded = time;

      // 좌우
      const dir = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
      this.hero.setVelocityX(dir * RUN_SPEED);
      if (dir !== 0) this.hero.setFlipX(dir < 0);

      // 점프: 땅을 떠난 직후 잠깐(코요테 타임)과 미리 누른 점프(버퍼)도 받아 준다
      const wantJump = now() - pad.jumpPressedAt < JUMP_BUFFER_MS;
      if (wantJump && time - this.lastGrounded < COYOTE_MS) {
        this.hero.setVelocityY(JUMP_V);
        this.lastGrounded = -9999;
        pad.jumpPressedAt = -9999;
        this.tweens.add({ targets: this.hero, scaleX: this.hero.scaleX * 0.85, scaleY: this.hero.scaleY * 1.15,
          duration: 90, yoyo: true });
      }
      // 버튼을 일찍 떼면 낮게 뛴다
      if (!pad.jump && body.velocity.y < -180) this.hero.setVelocityY(body.velocity.y * 0.86);

      // 걷는 통통 연출
      this.hero.setAngle(grounded && dir !== 0 ? Math.sin(time / 60) * 6 : 0);

      // 세균: 벽에 막히거나 앞이 낭떠러지면 돌아선다
      this.enemies.children.each((obj) => {
        const e = obj as Sprite;
        if (!e.active || !e.getData('alive')) return true;
        const vx = e.body.velocity.x;
        const ahead = Math.floor((e.x + Math.sign(vx || -1) * 16) / TILE);
        const below = Math.floor((e.y + 20) / TILE);
        if (e.body.blocked.left) e.setVelocityX(ENEMY_SPEED);
        else if (e.body.blocked.right) e.setVelocityX(-ENEMY_SPEED);
        else if (e.body.blocked.down && !isSolid(STAGE_1, ahead, below)) e.setVelocityX(-vx || ENEMY_SPEED);
        e.setFlipX(e.body.velocity.x > 0);
        return true;
      });

      const elapsed = time - this.startedAt;
      if (this.hero.y > VIEW_H + TILE) this.finish(false, 'fall');
      else if (elapsed >= TIME_LIMIT_MS) this.finish(false, 'time');
      hooks.onTick({ coins: this.coinsGot, stomps: this.stomps, leftMs: Math.max(0, TIME_LIMIT_MS - elapsed),
        shield: this.shield });
    }

    finish(cleared: boolean, why?: 'germ' | 'fall' | 'time') {
      if (ended || !this.running) return;
      ended = true;
      this.running = false;
      const timeMs = Math.min(TIME_LIMIT_MS, Math.round(this.time.now - this.startedAt));
      this.physics.pause();
      const msg = cleared ? '약국 도착!' : why === 'fall' ? '앗, 떨어졌어요!' : why === 'time' ? '시간 끝!' : '세균에 닿았어요!';
      this.add.text(...ui(VIEW_W / 2, VIEW_H / 2 - 20), msg, {
        fontSize: '34px', fontStyle: '900', color: cleared ? '#F07A3A' : '#FFFDF8', stroke: '#17302A', strokeThickness: 7,
        fontFamily: 'sans-serif',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(20).setResolution(RES);
      if (cleared) {
        this.burst(this.door.x, this.door.y - 20, 30, [0xffcf4a, 0xf07a3a, 0x6fcfb4, 0xffffff]);
        this.tweens.add({ targets: this.hero, y: this.hero.y - 30, duration: 200, yoyo: true, repeat: 1 });
      } else {
        this.hero.setTint(0x9aa8a4);
      }
      const tally: RunTally = {
        coins: this.coinsGot, stomps: this.stomps, timeMs, cleared,
        score: runScore(this.coinsGot, this.stomps, timeMs, cleared),
      };
      this.time.delayedCall(1300, () => hooks.onDone(tally));
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: VIEW_W * RES,
    height: VIEW_H * RES,
    parent: canvasHost,
    backgroundColor: '#9ED8F0',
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
  add('tile-ground', TILE, TILE, (c) => drawTile(c, TILE, 'ground'), 0x4cb57f, () => tile(TILE, 'ground'));
  add('tile-dirt', TILE, TILE, (c) => drawTile(c, TILE, 'dirt'), 0x8c6a4a, () => tile(TILE, 'dirt'));
  add('tile-brick', TILE, TILE, (c) => drawTile(c, TILE, 'brick'), 0xe08a4f, () => tile(TILE, 'brick'));
  add('tile-box', TILE, TILE, (c) => drawTile(c, TILE, 'box'), 0xffcf4a, () => tile(TILE, 'box'));
  add('tile-used', TILE, TILE, (c) => drawTile(c, TILE, 'used'), 0xc9b79c, () => tile(TILE, 'used'));
  add('vitamin', 32, 32, (c) => drawVitamin(c, 32), 0xffcf4a, () => vitamin(32));
  add('germ', 48, 48, (c) => drawGerm(c, 48), 0x7bc96f, () => germ(48));
  add('germ-flat', 48, 48, (c) => drawGerm(c, 48, true), 0x7bc96f, () => germ(48, true));
  add('mask', 40, 40, (c) => drawMask(c, 40), 0xffffff, () => mask(40));
  add('door', 64, 80, (c) => drawDoor(c, 64, 80), 0x2e9479, () => door(64, 80));
  add('run-bg', 720, VIEW_H, (c) => drawBackdrop(c, 720, VIEW_H), 0x9ed8f0);
  add('spark', 16, 16, (c) => sparkle(c, 8, 8, 7), 0xffffff);
  add('hero', 48, 48, (c) => drawCharacter(c, 48, '#FFCF4A', 'happy'), 0xffcf4a, () => {
    const g = saero(0xffcf4a, 34);
    g.position.y = -4;
    return g;
  });
}
