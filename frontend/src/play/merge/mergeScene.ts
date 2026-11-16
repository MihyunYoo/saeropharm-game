import Phaser from 'phaser';
import { dropSequence, mergeResult, TIERS, type MergeTally } from './mergeRules';

const W = 360;
const H = 540;
const WALL = 14;
const JAR = { left: WALL, right: W - WALL, bottom: H - WALL };
const LINE_Y = 110;
const DROP_Y = 62;
const DROP_COOLDOWN_MS = 500;
const OVER_MS = 2000;

/**
 * 알약 합치기 장면. 위에서 알약을 떨어뜨리고, 같은 알약끼리 닿으면 합쳐져 다음 단계가 된다.
 * 알약이 위쪽 선을 2초 넘게 넘어 있으면 끝. "끝내기"로 직접 끝낼 수도 있다.
 * 반환값: { stop: 정리 함수, end: 지금 점수로 끝내기 }
 */
export function startMerge(
  container: HTMLElement,
  seed: number,
  onScore: (t: MergeTally) => void,
  onDone: (t: MergeTally) => void,
): { stop: () => void; end: () => void } {
  const nextTier = dropSequence(seed);
  const tally: MergeTally = { score: 0, drops: 0, merges: 0, maxTier: 0 };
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
      const g = this.add.graphics();
      // 약병 모양 용기
      g.fillStyle(0xe9f6f2, 1).fillRoundedRect(JAR.left, 20, JAR.right - JAR.left, JAR.bottom - 20, 24);
      g.lineStyle(WALL, 0x1f6f5c, 1).strokeRoundedRect(WALL / 2, 20, W - WALL, H - 20 - WALL / 2, 28);
      this.add.text(W - 92, 28, '다음', { fontSize: '13px', color: '#4a5a55', fontStyle: 'bold' });
      this.line = this.add.rectangle(W / 2, LINE_Y, JAR.right - JAR.left - 8, 3, 0xf07a3a, 0.5);

      this.matter.world.setBounds(JAR.left, -400, JAR.right - JAR.left, JAR.bottom + 400, 64, true, true, false, true);
      this.preview = this.add.image(this.aimX, DROP_Y, `pill-${current}`).setAlpha(0.9);
      this.nextIcon = this.add.image(W - 40, 36, `pill-${upcoming}`).setScale(0.6);

      this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.aim(p.x));
      this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.aim(p.x));
      this.input.on('pointerup', () => this.drop());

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
      const r = TIERS[current].radius;
      this.aimX = Phaser.Math.Clamp(x, JAR.left + r + 2, JAR.right - r - 2);
      this.preview.setX(this.aimX);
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
      onScore({ ...tally });
    }

    spawn(tier: number, x: number, y: number): Pill {
      const t = TIERS[tier];
      const pill = this.matter.add.image(x, y, `pill-${tier}`, undefined, {
        shape: { type: 'circle', radius: t.radius },
        restitution: 0.15,
        friction: 0.05,
        density: 0.0015,
      }) as Pill;
      pill.tier = tier;
      pill.bornAt = this.time.now;
      return pill;
    }

    merge(a: Pill, b: Pill) {
      a.gone = true;
      b.gone = true;
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      const { next, points } = mergeResult(a.tier);
      a.destroy();
      b.destroy();
      tally.merges++;
      tally.score += points;
      if (next !== null) {
        const born = this.spawn(next, x, y);
        born.setScale(0.6);
        this.tweens.add({ targets: born, scale: 1, duration: 140 });
        tally.maxTier = Math.max(tally.maxTier, next);
      }
      const pop = this.add.text(x, y, `+${points}`, { fontSize: '18px', color: '#f07a3a', fontStyle: 'bold' })
        .setOrigin(0.5);
      this.tweens.add({ targets: pop, y: y - 30, alpha: 0, duration: 600, onComplete: () => pop.destroy() });
      onScore({ ...tally });
    }

    update(time: number) {
      if (ended) return;
      // 막 떨어뜨린 알약(1초 이내)은 빼고, 위쪽 선을 넘은 알약이 있는지 본다.
      const over = this.children.list.some((o) => {
        const p = o as Pill;
        return p.tier !== undefined && !p.gone && time - p.bornAt > 1000
          && p.y - TIERS[p.tier].radius < LINE_Y;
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

  function end() {
    if (ended) return;
    ended = true;
    sceneRef?.matter.world.pause();
    onDone({ ...tally });
  }

  return {
    stop: () => {
      ended = true;
      game.destroy(true);
    },
    end,
  };
}

/** 알약 그림을 텍스처로 만든다(정식 아트가 나오면 이미지로 바꾼다). */
function drawPillTexture(scene: Phaser.Scene, key: string, t: PillTierLike) {
  const r = t.radius;
  const size = r * 2 + 4;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const c = r + 2;
  g.fillStyle(0x17302a, 0.18).fillCircle(c + 1.5, c + 2.5, r);
  g.fillStyle(t.colors[0], 1).fillCircle(c, c, r);
  if (t.style === 'capsule' || t.style === 'gold') {
    g.fillStyle(t.colors[1], 1).slice(c, c, r, Phaser.Math.DegToRad(-90), Phaser.Math.DegToRad(90), false).fillPath();
  }
  g.lineStyle(Math.max(2, r / 10), 0x17302a, 0.8).strokeCircle(c, c, r - 1);
  if (t.style === 'tablet') {
    g.lineStyle(Math.max(1.5, r / 14), 0x17302a, 0.35).lineBetween(c - r * 0.6, c, c + r * 0.6, c);
  }
  if (t.style === 'capsule' || t.style === 'gold') {
    g.lineStyle(Math.max(1.5, r / 14), 0x17302a, 0.5).lineBetween(c, c - r + 2, c, c + r - 2);
  }
  // 반짝임
  g.fillStyle(0xffffff, t.style === 'softgel' ? 0.7 : 0.45).fillEllipse(c - r * 0.35, c - r * 0.4, r * 0.55, r * 0.3);
  if (t.style === 'gold') {
    // 새로 캐릭터 눈
    g.fillStyle(0x17302a, 1).fillCircle(c - r * 0.28, c + r * 0.05, r * 0.1).fillCircle(c + r * 0.28, c + r * 0.05, r * 0.1);
  }
  g.generateTexture(key, size, size);
  g.destroy();
}

type PillTierLike = (typeof TIERS)[number];
