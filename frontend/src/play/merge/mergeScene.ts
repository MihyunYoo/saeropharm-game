import Phaser from 'phaser';
import { dropSequence, mergeResult, TIERS, type MergeTally, type PillTier } from './mergeRules';

const W = 360;
const H = 540;
const WALL = 14;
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
      TIERS.forEach((t, i) => drawPillTexture(this, `pill-${i}`, t));
      hooks.onTextures?.(TIERS.map((_, i) => this.textures.getBase64(`pill-${i}`)));
      const g = this.add.graphics();
      g.fillStyle(0xe9f6f2, 1).fillRoundedRect(JAR.left, 20, JAR.right - JAR.left, JAR.bottom - 20, 24);
      g.lineStyle(WALL, 0x1f6f5c, 1).strokeRoundedRect(WALL / 2, 20, W - WALL, H - 20 - WALL / 2, 28);
      this.add.text(W - 96, 28, '다음', { fontSize: '13px', color: '#4a5a55', fontStyle: 'bold' });
      this.line = this.add.rectangle(W / 2, LINE_Y, JAR.right - JAR.left - 8, 3, 0xf07a3a, 0.5);

      this.matter.world.setBounds(JAR.left, -400, JAR.right - JAR.left, JAR.bottom + 400, 64, true, true, false, true);
      this.preview = this.add.image(this.aimX, DROP_Y, `pill-${current}`).setAlpha(0.9);
      this.nextIcon = this.add.image(W - 44, 40, `pill-${upcoming}`).setScale(0.55);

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
      const body = t.shape === 'circle'
        ? { shape: { type: 'circle', radius: t.w / 2 } }
        : { shape: { type: 'rectangle', width: t.w, height: t.h }, chamfer: { radius: t.corner } };
      const pill = this.matter.add.image(x, y, `pill-${tier}`, undefined, {
        ...body,
        restitution: 0.12,
        friction: 0.08,
        frictionAir: 0.012,
        density: 0.0015,
      } as Phaser.Types.Physics.Matter.MatterBodyConfig) as Pill;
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
      if (next !== null) {
        this.spawn(next, x, y);
        tally.maxTier = Math.max(tally.maxTier, next);
        // 물리 몸체 크기는 건드리지 않고, 따로 그린 고리로 합쳐지는 효과를 낸다.
        const size = Math.max(TIERS[next].w, TIERS[next].h) / 2;
        const ring = this.add.circle(x, y, size, 0xffffff, 0).setStrokeStyle(4, 0xffcf4a, 1);
        this.tweens.add({ targets: ring, scale: 1.4, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
      }
      const pop = this.add.text(x, y, `+${points}`, { fontSize: '18px', color: '#f07a3a', fontStyle: 'bold' })
        .setOrigin(0.5);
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
        this.line.setFillStyle(0xe8584f, 1);
        if (time - this.overSince > OVER_MS) {
          end();
        }
      } else {
        this.overSince = null;
        this.line.setFillStyle(0xf07a3a, 0.5);
      }
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: W,
    height: H,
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
      game.destroy(true);
    },
    end,
  };
}

const INK = 0x17302a;

/** 단계별 알약 그림(정식 아트가 나오면 이미지로 바꾼다). 몸체 크기(w×h) 안에 그린다. */
function drawPillTexture(scene: Phaser.Scene, key: string, t: PillTier) {
  const pad = 4;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const x = pad;
  const y = pad;
  const { w, h } = t;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const line = Math.max(2, Math.min(w, h) / 14);
  const [c1, c2] = t.colors;
  const shine = (ex: number, ey: number, rw: number, rh: number, a = 0.5) =>
    g.fillStyle(0xffffff, a).fillEllipse(ex, ey, rw, rh);

  switch (t.style) {
    case 'tablet':
    case 'scored':
    case 'fizz': {
      const r = w / 2;
      g.fillStyle(c1, 1).fillCircle(cx, cy, r);
      if (t.style === 'fizz') {
        g.fillStyle(c2, 1).fillCircle(cx, cy, r * 0.72);
        g.fillStyle(0xffffff, 0.85);
        [[-0.3, -0.2, 0.09], [0.25, -0.3, 0.07], [0.1, 0.25, 0.11], [-0.25, 0.3, 0.06], [0.35, 0.1, 0.05]]
          .forEach(([dx, dy, dr]) => g.fillCircle(cx + dx * r, cy + dy * r, dr * r));
      }
      g.lineStyle(line, INK, 0.8).strokeCircle(cx, cy, r - line / 2);
      if (t.style === 'scored') {
        g.lineStyle(line * 0.8, INK, 0.4).lineBetween(cx - r * 0.6, cy, cx + r * 0.6, cy);
      }
      shine(cx - r * 0.35, cy - r * 0.4, r * 0.55, r * 0.3);
      break;
    }
    case 'oval':
    case 'softgel':
    case 'capsule':
    case 'gold': {
      const r = t.corner;
      g.fillStyle(c1, 1).fillRoundedRect(x, y, w, h, r);
      if (t.style === 'capsule' || t.style === 'gold') {
        g.fillStyle(c2, 1).fillRoundedRect(cx, y, w / 2, h, { tl: 0, bl: 0, tr: r, br: r });
        g.lineStyle(line * 0.8, INK, 0.5).lineBetween(cx, y + 2, cx, y + h - 2);
      }
      if (t.style === 'oval') {
        g.lineStyle(line * 0.8, INK, 0.35).lineBetween(x + w * 0.25, cy, x + w * 0.75, cy);
      }
      g.lineStyle(line, INK, 0.8).strokeRoundedRect(x + line / 2, y + line / 2, w - line, h - line, r - line / 2);
      shine(x + w * 0.3, y + h * 0.3, w * 0.35, h * 0.22, t.style === 'softgel' ? 0.75 : 0.45);
      if (t.style === 'gold') {
        g.fillStyle(INK, 1).fillCircle(cx - w * 0.14, cy + h * 0.05, h * 0.08).fillCircle(cx + w * 0.14, cy + h * 0.05, h * 0.08);
        g.lineStyle(line, INK, 0.9).beginPath();
        g.arc(cx, cy + h * 0.12, h * 0.1, Phaser.Math.DegToRad(20), Phaser.Math.DegToRad(160));
        g.strokePath();
      }
      break;
    }
    case 'sachet': {
      g.fillStyle(c1, 1).fillRoundedRect(x, y, w, h, t.corner);
      g.fillStyle(c2, 1).fillRoundedRect(x, y, w, h * 0.26, { tl: t.corner, tr: t.corner, bl: 0, br: 0 });
      g.lineStyle(line * 0.6, INK, 0.35);
      for (let i = 1; i < 9; i++) {
        g.lineBetween(x + (w / 9) * i, y + h - 6, x + (w / 9) * i, y + h - 1);
      }
      g.fillStyle(0xf7a8c4, 1).fillCircle(cx - w * 0.14, cy + h * 0.12, h * 0.12);
      g.fillStyle(0x9fd3f2, 1).fillRoundedRect(cx + w * 0.02, cy, w * 0.26, h * 0.22, h * 0.11);
      g.lineStyle(line, INK, 0.8).strokeRoundedRect(x + line / 2, y + line / 2, w - line, h - line, t.corner);
      break;
    }
    case 'syrup': {
      const capW = w * 0.42;
      const capH = h * 0.16;
      const neckH = h * 0.08;
      g.fillStyle(0xffffff, 1).fillRoundedRect(cx - capW / 2, y, capW, capH, 4);
      g.fillStyle(c1, 1).fillRect(cx - capW * 0.4, y + capH, capW * 0.8, neckH);
      g.fillStyle(c1, 1).fillRoundedRect(x, y + capH + neckH, w, h - capH - neckH, t.corner);
      g.fillStyle(c2, 1).fillRoundedRect(x + w * 0.14, y + h * 0.48, w * 0.72, h * 0.3, 6);
      g.lineStyle(line * 0.8, INK, 0.35).lineBetween(x + w * 0.24, y + h * 0.58, x + w * 0.76, y + h * 0.58)
        .lineBetween(x + w * 0.24, y + h * 0.67, x + w * 0.6, y + h * 0.67);
      g.lineStyle(line, INK, 0.8).strokeRoundedRect(x + line / 2, y + capH + neckH, w - line, h - capH - neckH - line / 2, t.corner);
      g.strokeRoundedRect(cx - capW / 2, y + line / 2, capW, capH, 4);
      shine(x + w * 0.25, y + h * 0.4, w * 0.18, h * 0.16, 0.35);
      break;
    }
    case 'jar': {
      const capH = h * 0.22;
      g.fillStyle(c1, 0.9).fillRoundedRect(x, y + capH - 4, w, h - capH + 4, t.corner);
      g.fillStyle(c2, 1).fillRoundedRect(x + w * 0.06, y, w * 0.88, capH, 8);
      g.lineStyle(line * 0.6, INK, 0.25);
      for (let i = 1; i < 8; i++) {
        g.lineBetween(x + w * 0.06 + (w * 0.88 / 8) * i, y + 3, x + w * 0.06 + (w * 0.88 / 8) * i, y + capH - 3);
      }
      g.fillStyle(0xfffdf8, 1).fillRoundedRect(x + w * 0.15, y + h * 0.45, w * 0.7, h * 0.32, 8);
      g.fillStyle(0x2e9479, 1).fillRoundedRect(x + w * 0.24, y + h * 0.52, w * 0.52, h * 0.06, 3);
      g.fillStyle(0xf7a8c4, 1).fillCircle(x + w * 0.36, y + h * 0.68, h * 0.045);
      g.fillStyle(0x9fd3f2, 1).fillCircle(x + w * 0.5, y + h * 0.68, h * 0.045);
      g.fillStyle(0xffd45c, 1).fillCircle(x + w * 0.64, y + h * 0.68, h * 0.045);
      g.lineStyle(line, INK, 0.8).strokeRoundedRect(x + line / 2, y + capH - 4, w - line, h - capH + 4 - line / 2, t.corner);
      g.strokeRoundedRect(x + w * 0.06, y + line / 2, w * 0.88, capH, 8);
      shine(x + w * 0.2, y + h * 0.36, w * 0.14, h * 0.1, 0.4);
      break;
    }
  }
  g.generateTexture(key, w + pad * 2, h + pad * 2);
  g.destroy();
}
