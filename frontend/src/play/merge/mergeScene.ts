import Phaser from 'phaser';
import { attachJuice, comboCounter } from '../fx/juice';
import { dropSequence, mergeResult, TIERS, type MergeTally, type PillTier } from './mergeRules';
import { drawPill, makeCanvas, sparkle } from '../paint';
import { bake } from '../three3d/bake';
import { pill } from '../three3d/models';

const W = 360;
const H = 540;
const WALL = 14;
/** 기기 해상도로 선명하게(캔버스·그림 2배, 카메라 2배 확대) */
const RES = 2;
/** 알약 그림 배율: 3D로 구운 2배 그림이면 0.5, 2D 대체 그림이면 1 */
let pillScale = 1;
const JAR = { left: WALL, right: W - WALL, bottom: H - WALL };
const LINE_Y = 120;
const DROP_Y = 66;
const DROP_COOLDOWN_MS = 500;
const OVER_MS = 2000;

export interface MergeHooks {
  /** 점수·횟수가 바뀔 때. reached = 지금까지 본 가장 높은 단계 */
  onScore: (t: MergeTally, reached: number) => void;
  onDone: (t: MergeTally) => void;
  /** 단계별 그림(data URL)이 준비되면 한 번 */
  onTextures?: (images: string[]) => void;
}

/**
 * 알약 합치기 장면. 위에서 알약을 떨어뜨리고, 같은 단계끼리 닿으면 합쳐져 다음 단계가 된다.
 * 단계마다 모양이 다르다(원형 정제, 긴 정제, 캡슐, 약봉투, 시럽병 …). 물리 몸체도 모양에 맞춘다.
 * 멈춘 알약이 위쪽 선을 2초 넘게 넘어 있으면 끝. "끝내기"로 직접 끝낼 수도 있다.
 * 입력은 Phaser 입력 대신 DOM 포인터 이벤트로 받는다(마우스·터치 공통).
 */
export function startMerge(container: HTMLElement, seed: number, hooks: MergeHooks): { stop: () => void; end: () => void } {
  const nextTier = dropSequence(seed);
  const tally: MergeTally = { score: 0, drops: 0, merges: 0, maxTier: 0 };
  let reached = 0;
  let current = nextTier();
  let upcoming = nextTier();
  let ended = false;
  let sceneRef: MergeScene | null = null;

  const canvasHost = document.createElement('div');
  canvasHost.className = 'merge-canvas';
  container.append(canvasHost);
  // 손맛 연출(점수와 무관): 연속 합치기 콤보, 처음 만든 높은 단계는 LEVEL UP, 크게 이어지면 피버
  const fx = attachJuice(canvasHost, { comboSide: 'left', comboTop: 36 });
  const chain = comboCounter(1200);
  let bestMade = 0;

  type Pill = Phaser.Physics.Matter.Image & { tier: number; bornAt: number; gone?: boolean };

  class MergeScene extends Phaser.Scene {
    private preview!: Phaser.GameObjects.Image;
    private nextIcon!: Phaser.GameObjects.Image;
    private aimX = W / 2;
    private lastDrop = -DROP_COOLDOWN_MS;
    private overSince: number | null = null;
    private line!: Phaser.GameObjects.Rectangle;

    create() {
      sceneRef = this;
      // 기기 해상도로 선명하게: 캔버스 2배, 카메라 2배 확대(물리·좌표는 그대로)
      this.cameras.main.setZoom(RES).centerOn(W / 2, H / 2);
      pillScale = 1;
      TIERS.forEach((t, i) => drawPillTexture(this, `pill-${i}`, t));
      hooks.onTextures?.(TIERS.map((_, i) => this.textures.getBase64(`pill-${i}`)));
      drawJarTexture(this);
      this.add.image(W / 2, H / 2, 'jar-back').setDisplaySize(W, H);
      this.add.image(W - 44, 40, 'next-bubble').setDisplaySize(56, 56);
      this.add.text(W - 76, 42, '다음', { fontSize: '13px', color: '#1A1A1A', fontStyle: 'bold' }).setOrigin(1, 0.5).setResolution(RES);
      makeSparkTexture(this);
      this.line = this.add.rectangle(W / 2, LINE_Y, JAR.right - JAR.left - 8, 3, 0x9e9e9e, 0.6);

      this.matter.world.setBounds(JAR.left, -400, JAR.right - JAR.left, JAR.bottom + 400, 64, true, true, false, true);
      this.preview = this.add.image(this.aimX, DROP_Y, `pill-${current}`).setAlpha(0.9).setScale(pillScale);
      this.nextIcon = this.add.image(W - 44, 42, `pill-${upcoming}`).setScale(0.5 * pillScale).setDepth(3);
      this.add.image(W / 2, H / 2, 'jar-front').setDepth(4).setDisplaySize(W, H);

      this.matter.world.on('collisionstart', (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
        for (const pair of event.pairs) {
          const a = pair.bodyA.gameObject as Pill | null;
          const b = pair.bodyB.gameObject as Pill | null;
          if (a && b && a.tier !== undefined && a.tier === b.tier && !a.gone && !b.gone) {
            this.merge(a, b);
          }
        }
      });
    }

    aim(x: number) {
      const half = TIERS[current].w / 2;
      this.aimX = Phaser.Math.Clamp(x, JAR.left + half + 2, JAR.right - half - 2);
      this.preview?.setX(this.aimX);
    }

    drop() {
      if (ended || this.time.now - this.lastDrop < DROP_COOLDOWN_MS) return;
      this.lastDrop = this.time.now;
      this.spawn(current, this.aimX, DROP_Y);
      tally.drops++;
      current = upcoming;
      upcoming = nextTier();
      this.preview.setTexture(`pill-${current}`).setVisible(false);
      this.aim(this.aimX);
      this.time.delayedCall(DROP_COOLDOWN_MS, () => this.preview.setVisible(!ended));
      this.nextIcon.setTexture(`pill-${upcoming}`);
      hooks.onScore({ ...tally }, reached);
    }

    spawn(tier: number, x: number, y: number): Pill {
      const t = TIERS[tier];
      // 그림이 2배면 몸체도 2배로 만든 뒤 함께 0.5배로 줄인다(실제 몸체 크기는 단계 크기 그대로)
      const k = 1 / pillScale;
      const body = t.shape === 'circle'
        ? { shape: { type: 'circle', radius: (t.w / 2) * k } }
        : { shape: { type: 'rectangle', width: t.w * k, height: t.h * k }, chamfer: { radius: t.corner * k } };
      const pill = this.matter.add.image(x, y, `pill-${tier}`, undefined, {
        ...body,
        restitution: 0.12,
        friction: 0.08,
        frictionAir: 0.012,
        density: 0.0015,
      } as Phaser.Types.Physics.Matter.MatterBodyConfig) as Pill;
      if (pillScale !== 1) pill.setScale(pillScale);
      pill.tier = tier;
      pill.bornAt = this.time.now;
      reached = Math.max(reached, tier);
      return pill;
    }

    merge(a: Pill, b: Pill) {
      a.gone = true;
      b.gone = true;
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      const { next, points } = mergeResult(a.tier);
      // 진행 중인 효과가 사라진 알약을 건드리면 게임 루프가 멈추므로 먼저 정리한다.
      this.tweens.killTweensOf([a, b]);
      a.destroy();
      b.destroy();
      tally.merges++;
      tally.score += points;
      const c = chain.hit(this.time.now);
      fx.combo(c);
      const levelUp = next !== null && next > bestMade && next >= 3;
      if (next !== null) bestMade = Math.max(bestMade, next);
      if (levelUp) { fx.pop('LEVEL UP!', 'level', 0.5, 0.4); fx.shake(next >= 6 ? 2 : 1); }
      else if (c === 3) fx.pop('GREAT!', 'great', 0.5, 0.36);
      if (c >= 5 && c % 5 === 0) { fx.pop('FEVER!', 'fever', 0.5, 0.36); fx.fever(3500); }
      if (next !== null) {
        this.spawn(next, x, y);
        tally.maxTier = Math.max(tally.maxTier, next);
        // 물리 몸체 크기는 건드리지 않고, 따로 그린 고리로 합쳐지는 효과를 낸다.
        const size = Math.max(TIERS[next].w, TIERS[next].h) / 2;
        const ring = this.add.circle(x, y, size, 0xffffff, 0).setStrokeStyle(4, 0xe8003d, 1);
        this.tweens.add({ targets: ring, scale: 1.4, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
      }
      // 합쳐질 때 반짝이 파티클과 화면 살짝 흔들림(높은 단계일수록 크게)
      const burst = this.add.particles(x, y, 'spark', {
        speed: { min: 60, max: 160 + (next ?? 9) * 14 }, lifespan: 520, scale: { start: 0.9, end: 0 },
        rotate: { min: 0, max: 360 }, tint: [0xffffff, 0xe8003d, 0xe8003d, 0xd5d7db], emitting: false,
      }).setDepth(5);
      burst.explode(10 + (next ?? 9) * 2);
      this.time.delayedCall(700, () => burst.destroy());
      if ((next ?? 9) >= 5) {
        this.cameras.main.shake(140, 0.003 + (next ?? 9) * 0.0006);
      }
      const pop = this.add.text(x, y, `+${points}`, {
        fontSize: '20px', color: '#E8003D', fontStyle: '900', stroke: '#FFFFFF', strokeThickness: 5,
      }).setDepth(6)
        .setOrigin(0.5).setResolution(RES);
      this.tweens.add({ targets: pop, y: y - 30, alpha: 0, duration: 600, onComplete: () => pop.destroy() });
      hooks.onScore({ ...tally }, reached);
    }

    update(time: number) {
      if (ended) return;
      // 막 떨어뜨린 알약(1초 이내)과 아직 움직이는 알약은 빼고, 멈춘 채 위쪽 선을 넘은 알약이 있는지 본다.
      const over = this.children.list.some((o) => {
        const p = o as Pill;
        if (p.tier === undefined || p.gone || time - p.bornAt < 1000) return false;
        const body = p.body as MatterJS.BodyType;
        return Math.abs(body.velocity.y) < 0.5 && body.bounds.min.y < LINE_Y;
      });
      if (over) {
        this.overSince ??= time;
        this.line.setFillStyle(0xe8003d, 1);
        if (time - this.overSince > OVER_MS) {
          end();
        }
      } else {
        this.overSince = null;
        this.line.setFillStyle(0x9e9e9e, 0.6);
      }
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: W * RES,
    height: H * RES,
    parent: canvasHost,
    transparent: true,
    physics: { default: 'matter', matter: { gravity: { x: 0, y: 1.2 }, enableSleeping: false } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    scene: MergeScene,
  });

  const toGameX = (e: PointerEvent) => {
    const rect = canvasHost.querySelector('canvas')?.getBoundingClientRect();
    return rect && rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * W : W / 2;
  };
  canvasHost.addEventListener('pointermove', (e) => sceneRef?.aim(toGameX(e)));
  canvasHost.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sceneRef?.aim(toGameX(e));
  });
  canvasHost.addEventListener('pointerup', (e) => {
    sceneRef?.aim(toGameX(e));
    sceneRef?.drop();
  });

  function end() {
    if (ended) return;
    ended = true;
    sceneRef?.matter.world.pause();
    hooks.onDone({ ...tally });
  }

  return {
    stop: () => {
      ended = true;
      fx.dispose();
      game.destroy(true);
    },
    end,
  };
}

/** 유리 약병 용기: 뒤판(유리·눈금)과 앞판(반사광)으로 나눠 알약이 유리 안에 있는 것처럼 보이게 한다. */
function drawJarTexture(scene: Phaser.Scene) {
  const back = makeCanvas(W, H, RES);
  const front = makeCanvas(W, H, RES);
  if (!back.ctx || !front.ctx) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xf5f6f8, 1).fillRoundedRect(JAR.left, 20, JAR.right - JAR.left, JAR.bottom - 20, 24);
    g.lineStyle(WALL, 0x1a1a1a, 1).strokeRoundedRect(WALL / 2, 20, W - WALL, H - 20 - WALL / 2, 28);
    g.generateTexture('jar-back', W, H);
    g.clear().generateTexture('jar-front', W, H);
    g.fillStyle(0xffffff, 1).fillCircle(26, 26, 24).generateTexture('next-bubble', 52, 52);
    g.destroy();
    return;
  }
  const b = back.ctx;
  // 바닥 그림자
  const sh = b.createRadialGradient(W / 2, H - 4, 10, W / 2, H - 4, W * 0.5);
  sh.addColorStop(0, 'rgba(23,48,42,0.25)');
  sh.addColorStop(1, 'rgba(23,48,42,0)');
  b.fillStyle = sh;
  b.fillRect(0, H - 30, W, 30);
  // 유리 안쪽(위는 밝고 아래로 갈수록 민트)
  const glass = b.createLinearGradient(0, 20, 0, H);
  glass.addColorStop(0, '#FFFFFF');
  glass.addColorStop(1, '#ECEDF0');
  b.fillStyle = glass;
  roundRect(b, JAR.left, 20, JAR.right - JAR.left, JAR.bottom - 20, 24);
  b.fill();
  // 눈금
  b.strokeStyle = 'rgba(31,111,92,0.18)';
  b.lineWidth = 2;
  for (let yy = 160; yy < JAR.bottom - 20; yy += 60) {
    b.beginPath();
    b.moveTo(JAR.left + 10, yy);
    b.lineTo(JAR.left + 34, yy);
    b.stroke();
  }
  // 초록 테두리(두께감)
  const rim = b.createLinearGradient(0, 0, W, 0);
  rim.addColorStop(0, '#4A4A4A');
  rim.addColorStop(0.5, '#1A1A1A');
  rim.addColorStop(1, '#000000');
  b.strokeStyle = rim;
  b.lineWidth = WALL;
  roundRect(b, WALL / 2, 20, W - WALL, H - 20 - WALL / 2, 28);
  b.stroke();
  scene.textures.addCanvas('jar-back', back.canvas);

  const f = front.ctx;
  // 왼쪽 세로 반사광과 오른쪽 가는 반사
  const shine = f.createLinearGradient(JAR.left + 8, 0, JAR.left + 40, 0);
  shine.addColorStop(0, 'rgba(255,255,255,0.0)');
  shine.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  shine.addColorStop(1, 'rgba(255,255,255,0.0)');
  f.fillStyle = shine;
  roundRect(f, JAR.left + 8, 60, 32, JAR.bottom - 110, 16);
  f.fill();
  f.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(f, JAR.right - 22, 90, 8, 120, 4);
  f.fill();
  scene.textures.addCanvas('jar-front', front.canvas);

  // "다음" 알약 말풍선
  const bub = makeCanvas(56, 56, RES);
  if (bub.ctx) {
    const c = bub.ctx;
    c.fillStyle = 'rgba(23,48,42,0.15)';
    c.beginPath();
    c.arc(28, 30, 25, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(28, 28, 25, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#1A1A1A';
    c.lineWidth = 3;
    c.stroke();
    scene.textures.addCanvas('next-bubble', bub.canvas);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 파티클용 작은 반짝이 별 */
function makeSparkTexture(scene: Phaser.Scene) {
  if (scene.textures.exists('spark')) return;
  const { canvas, ctx } = makeCanvas(16, 16, 1);
  if (ctx) {
    sparkle(ctx, 8, 8, 7);
    scene.textures.addCanvas('spark', canvas);
  } else {
    scene.make.graphics({ x: 0, y: 0 }, false).fillStyle(0xffffff, 1).fillCircle(4, 4, 4).generateTexture('spark', 8, 8);
  }
}

/** 단계별 알약 그림: 그림 엔진(입체 음영·광택)으로 그린 캔버스를 텍스처로 쓴다. 캔버스가 없으면 단색 원. */
function drawPillTexture(scene: Phaser.Scene, key: string, t: PillTier) {
  const pad = 4;
  // 3D 모델을 구워 쓴다(몸체 크기 그대로, 2배 해상도 → 화면에서 0.5배로)
  const baked = bake(t.w + pad * 2, t.h + pad * 2, () => pill(t));
  if (baked) {
    scene.textures.addCanvas(key, baked);
    pillScale = 0.5;
    return;
  }
  const { canvas, ctx } = makeCanvas(t.w + pad * 2, t.h + pad * 2, 1);
  if (ctx) {
    drawPill(ctx, t, pad);
    scene.textures.addCanvas(key, canvas);
    return;
  }
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(t.colors[0], 1).fillCircle(t.w / 2 + pad, t.h / 2 + pad, Math.min(t.w, t.h) / 2);
  g.generateTexture(key, t.w + pad * 2, t.h + pad * 2);
  g.destroy();
}
