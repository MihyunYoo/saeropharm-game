import Phaser from 'phaser';
import type { Capsule, DrawResult } from '../types';
import { armSpread, capsuleUnder, clawX, GRAB_STEPS, type GrabStage } from './clawMotion';

const W = 360;
const H = 540;
const GLASS = { x: 34, y: 126, w: 292, h: 274 };
const RAIL_Y = GLASS.y + 14;
const CLAW_TOP = RAIL_Y + 34;
const CHUTE = { x: 34, y: 420, w: 100, h: 92 };
const CHUTE_X = CHUTE.x + CHUTE.w / 2;
const CAPSULE_R = 22;
const ROW_Y = GLASS.y + GLASS.h - 70;
const INK = 0x17302a;
/** 집게가 끝에서 끝까지 한 번 왕복하는 시간. 원하는 캡슐을 노릴 수 있게 너무 빠르지 않게 */
const SWEEP_MS = 3400;
const RARITY_RING: Record<string, number> = { COMMON: 0xffffff, RARE: 0xa98be0, LEGEND: 0xf2b705 };

type Phase = 'idle' | GrabStage | 'done';

/**
 * 인형뽑기 장면(기획안 SB-04 + 보이는 캡슐).
 * 서버가 확률표로 정한 캡슐 후보(capsules)가 투명 캡슐로 한 줄에 놓이고, 안의 인형과 NEW(내 도감에 없음)가 보인다.
 * 집게가 좌우로 움직이며 바로 아래 캡슐을 강조하고, 버튼을 누르는 순간 그 캡슐을 집는다(onPress(pick)).
 * 집게가 내려가 캡슐을 집고("잡았다!") 출구로 옮겨 떨어뜨린다("획득!"). 반환값은 정리 함수.
 */
export function startClaw(
  container: HTMLElement,
  capsules: Capsule[],
  onPress: (pick: number) => Promise<DrawResult>,
  onDone: (result: DrawResult) => void,
  onError: (error: unknown) => void,
  onAim: (capsule: Capsule) => void = () => {},
): () => void {
  let phase: Phase = 'idle';
  let stageStart = 0;
  let startedAt = 0;
  let frozenX = 0;
  let pick = 0;
  let lastAim = -1;
  let result: DrawResult | null = null;
  let failed = false;

  // 두 줄로 엇갈려 진열(짝수 = 앞줄, 홀수 = 뒷줄). 모든 캡슐 윗부분이 드러나 어느 것이든 집을 수 있다.
  const step = (GLASS.w - 2 * (CAPSULE_R + 14)) / Math.max(1, capsules.length - 1);
  const slotX = capsules.map((_, i) => GLASS.x + CAPSULE_R + 14 + i * step);
  const slotY = capsules.map((_, i) => (i % 2 === 0 ? ROW_Y : ROW_Y - 30));
  const minX = slotX[0];
  const maxX = slotX[slotX.length - 1];

  const canvasHost = document.createElement('div');
  canvasHost.className = 'claw-canvas';
  const button = document.createElement('button');
  button.className = 'claw-btn';
  button.textContent = '지금!';
  button.setAttribute('data-action', 'press');
  const note = document.createElement('p');
  note.className = 'claw-note';
  note.textContent = '원하는 캡슐 위에 집게가 왔을 때 누르세요 · NEW는 내 도감에 없는 인형이에요 · 꽝 없이 매번 하나!';
  container.append(canvasHost, button, note);

  type CapsuleObj = Phaser.GameObjects.Container;

  class ClawScene extends Phaser.Scene {
    private arms!: Phaser.GameObjects.Graphics;
    private claw!: Phaser.GameObjects.Container;
    private carriage!: Phaser.GameObjects.Rectangle;
    private rope!: Phaser.GameObjects.Rectangle;
    private caps: CapsuleObj[] = [];
    private aimRing!: Phaser.GameObjects.Arc;
    private held: CapsuleObj | null = null;
    private chuteGlow!: Phaser.GameObjects.Rectangle;

    create() {
      startedAt = this.time.now;
      const g = this.add.graphics();
      g.fillStyle(INK, 0.18).fillEllipse(W / 2, H - 6, 320, 16);
      g.fillGradientStyle(0x2e9479, 0x2e9479, 0x17624f, 0x17624f, 1).fillRoundedRect(12, 40, W - 24, H - 52, 30);
      g.fillGradientStyle(0xffe07a, 0xffe07a, 0xf2b705, 0xf2b705, 1)
        .fillRoundedRect(12, 8, W - 24, 104, { tl: 80, tr: 80, bl: 0, br: 0 });
      this.add.text(W / 2, 54, '새로팜 뽑기', { fontSize: '28px', fontStyle: '900', color: '#17302A', fontFamily: 'sans-serif' })
        .setOrigin(0.5);
      const bulbs: [number, number][] = [[34, 92], [52, 58], [86, 32], [130, 18], [180, 14], [230, 18], [274, 32], [308, 58], [326, 92]];
      bulbs.forEach(([bx, by], i) => {
        const bulb = this.add.circle(bx, by, 5, 0xfffdf8).setStrokeStyle(3, 0xffe9a8);
        this.tweens.add({ targets: bulb, alpha: 0.35, duration: 500, yoyo: true, repeat: -1, delay: (i % 2) * 500 });
      });
      // 유리창과 진열대
      g.fillStyle(INK, 1).fillRoundedRect(GLASS.x - 8, GLASS.y - 8, GLASS.w + 16, GLASS.h + 16, 18);
      g.fillGradientStyle(0xf2fbf8, 0xf2fbf8, 0xbfe3d8, 0xbfe3d8, 1).fillRoundedRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h, 12);
      g.fillStyle(0x6e7e79, 1).fillRoundedRect(GLASS.x + 12, RAIL_Y, GLASS.w - 24, 8, 4);
      g.fillStyle(0x9ccbbd, 1).fillRoundedRect(GLASS.x + 8, ROW_Y + CAPSULE_R + 2, GLASS.w - 16, 10, 5);

      // 집게 아래 조준 표시(바로 아래 캡슐을 둘러싼 고리)
      this.aimRing = this.add.circle(slotX[0], slotY[0], CAPSULE_R + 6).setStrokeStyle(4, 0xf07a3a, 1).setFillStyle(0xffffff, 0);
      this.tweens.add({ targets: this.aimRing, scale: 1.08, duration: 400, yoyo: true, repeat: -1 });

      // 뒷줄을 먼저 그려서 앞줄이 위에 보이게
      const order = capsules.map((_, i) => i).sort((a, b) => (b % 2) - (a % 2));
      const objs: CapsuleObj[] = [];
      order.forEach((i) => { objs[i] = this.makeCapsule(slotX[i], slotY[i], capsules[i]); });
      this.caps = objs;

      g.fillStyle(INK, 1).fillRoundedRect(CHUTE.x, CHUTE.y, CHUTE.w, CHUTE.h, 14);
      g.fillStyle(0x0d1d19, 1).fillRoundedRect(CHUTE.x + 10, CHUTE.y + 10, CHUTE.w - 20, CHUTE.h - 30, 10);
      g.fillStyle(0xffcf4a, 0.9).fillRoundedRect(CHUTE.x + 10, CHUTE.y + 10, CHUTE.w - 20, 10, 5);
      this.chuteGlow = this.add.rectangle(CHUTE_X, CHUTE.y + 40, CHUTE.w - 20, CHUTE.h - 30, 0xffcf4a, 0);
      this.add.text(CHUTE_X, CHUTE.y + CHUTE.h - 12, '출구', { fontSize: '13px', color: '#CFE3DC', fontFamily: 'sans-serif' }).setOrigin(0.5);
      g.fillStyle(0xf7f5ef, 1).fillRoundedRect(148, CHUTE.y, W - 148 - 26, CHUTE.h, 18);
      this.add.text(148 + (W - 174) / 2, CHUTE.y + CHUTE.h / 2, 'NEW = 도감에 없는 인형\n꽝 없음 · 매번 1개', {
        fontSize: '15px', fontStyle: '800', color: '#1F6F5C', align: 'center', fontFamily: 'sans-serif', lineSpacing: 6,
      }).setOrigin(0.5);

      this.carriage = this.add.rectangle(0, RAIL_Y + 4, 52, 20, 0x4e5e59).setStrokeStyle(2, INK, 0.3);
      this.rope = this.add.rectangle(0, RAIL_Y + 12, 5, 20, 0x4e5e59).setOrigin(0.5, 0);
      this.arms = this.add.graphics();
      const hub = this.add.rectangle(0, 0, 42, 22, 0xd5dcda).setStrokeStyle(2, 0x6e7e79);
      const shine = this.add.rectangle(-8, -5, 14, 4, 0xffffff, 0.8);
      this.claw = this.add.container(0, CLAW_TOP, [this.arms, hub, shine]).setDepth(6);
      this.add.triangle(0, 0, GLASS.x + 34, GLASS.y, GLASS.x + 70, GLASS.y, GLASS.x, GLASS.y + 150, 0xffffff, 0.22).setOrigin(0);
      this.drawArms(armSpread('idle', 0));
    }

    /** 투명 캡슐: 안의 인형(색·눈)이 보이고, 등급 테두리, NEW 표시, 이름표 */
    private makeCapsule(x: number, y: number, c: Capsule): CapsuleObj {
      const tint = c.tint && /^#[0-9A-Fa-f]{6}$/.test(c.tint) ? parseInt(c.tint.slice(1), 16) : 0xffcf4a;
      const parts: Phaser.GameObjects.GameObject[] = [];
      parts.push(this.add.circle(0, 0, CAPSULE_R, 0xffffff, 0.35));
      parts.push(this.add.circle(0, 2, CAPSULE_R * 0.62, tint));
      parts.push(this.add.circle(-6, -1, 2.6, INK), this.add.circle(6, -1, 2.6, INK));
      const lower = this.add.graphics();
      lower.fillStyle(0xffffff, 0.28).slice(0, 0, CAPSULE_R, 0, Math.PI, false).fillPath();
      parts.push(lower);
      parts.push(this.add.circle(0, 0, CAPSULE_R).setStrokeStyle(c.rarity === 'COMMON' ? 2 : 4,
        c.rarity === 'COMMON' ? INK : RARITY_RING[c.rarity], c.rarity === 'COMMON' ? 0.25 : 1));
      parts.push(this.add.ellipse(-9, -11, 12, 6, 0xffffff, 0.8));
      if (c.isNew) {
        parts.push(this.add.text(0, -CAPSULE_R - 6, 'NEW', {
          fontSize: '11px', fontStyle: '900', color: '#F07A3A', stroke: '#FFFDF8', strokeThickness: 4, fontFamily: 'sans-serif',
        }).setOrigin(0.5));
      }
      return this.add.container(x, y, parts);
    }

    private drawArms(spread: number) {
      const a = this.arms;
      const open = 8 + spread * 18;
      a.clear().lineStyle(7, 0x7d8c87, 1);
      a.beginPath();
      a.moveTo(-12, 8);
      a.lineTo(-12 - open, 28);
      a.lineTo(-12 - open + 10 + (1 - spread) * 6, 46);
      a.strokePath();
      a.beginPath();
      a.moveTo(12, 8);
      a.lineTo(12 + open, 28);
      a.lineTo(12 + open - 10 - (1 - spread) * 6, 46);
      a.strokePath();
      a.lineStyle(6, 0x6e7e79, 1).lineBetween(0, 10, 0, 36);
    }

    /** 배경 없이 글자만: 색 글자에 흰 테두리와 옅은 그림자 */
    private badge(x: number, y: number, text: string, color: string) {
      const t = this.add.text(x, y, text, {
        fontSize: '26px', fontStyle: '900', color, stroke: '#FFFDF8', strokeThickness: 6,
        fontFamily: 'sans-serif',
        shadow: { offsetX: 0, offsetY: 2, color: 'rgba(23,48,42,0.35)', blur: 3, stroke: true, fill: false },
      }).setOrigin(0.5).setScale(0.4).setDepth(10);
      this.tweens.add({ targets: t, scale: 1, duration: 180, ease: 'Back.Out' });
      this.tweens.add({ targets: t, alpha: 0, y: y - 18, delay: 900, duration: 300, onComplete: () => t.destroy() });
    }

    private go(next: Phase) {
      phase = next;
      stageStart = this.time.now;
    }

    /** 지금 집게 아래 캡슐(누르면 집을 캡슐) */
    aimed(): number {
      return capsuleUnder(slotX, this.claw.x);
    }

    update(time: number) {
      const ms = (name: GrabStage) => GRAB_STEPS.find((s) => s.name === name)!.ms;
      const p = phase === 'idle' || phase === 'done' ? 0 : Math.min(1, (time - stageStart) / ms(phase));
      const grabY = slotY[pick] - 46;

      if (phase === 'idle') {
        this.claw.x = clawX(time - startedAt, minX - 6, maxX + 6, SWEEP_MS);
        this.claw.y = CLAW_TOP;
        const i = this.aimed();
        this.aimRing.setPosition(slotX[i], slotY[i]).setVisible(true);
        if (i !== lastAim) {
          lastAim = i;
          onAim(capsules[i]);
        }
      } else if (phase === 'lower') {
        this.aimRing.setVisible(false);
        this.claw.x = frozenX + (slotX[pick] - frozenX) * p;
        this.claw.y = CLAW_TOP + (grabY - CLAW_TOP) * p;
        if (p >= 1) {
          this.held = this.caps[pick] ?? null;
          this.held?.setDepth(5);
          this.go('grab');
        }
      } else if (phase === 'grab') {
        if (failed) {
          this.go('done');
          return;
        }
        if (p >= 1 && result) {
          this.badge(this.claw.x, this.claw.y - 30, '잡았다!', '#2E9479');
          this.cameras.main.shake(120, 0.004);
          this.go('lift');
        }
      } else if (phase === 'lift') {
        this.claw.y = grabY - (grabY - CLAW_TOP) * p;
        if (p >= 1) this.go('carry');
      } else if (phase === 'carry') {
        this.claw.x = slotX[pick] + (CHUTE_X - slotX[pick]) * p;
        if (p >= 1) {
          if (this.held) {
            const cap = this.held;
            this.held = null;
            this.tweens.add({
              targets: cap, y: CHUTE.y + 40, duration: 380, ease: 'Quad.In',
              onComplete: () => {
                cap.setVisible(false);
                this.chuteGlow.setFillStyle(0xffcf4a, 0.9);
                this.tweens.add({ targets: this.chuteGlow, fillAlpha: 0, duration: 500 });
                this.badge(CHUTE_X, CHUTE.y - 18, '획득!', '#F07A3A');
              },
            });
          }
          this.go('release');
        }
      } else if (phase === 'release') {
        if (p >= 1 && result) {
          this.go('done');
          this.time.delayedCall(450, () => onDone(result!));
        }
      }

      if (this.held && (phase === 'lift' || phase === 'carry' || (phase === 'grab' && p > 0.5))) {
        this.held.x = this.claw.x;
        this.held.y = this.claw.y + 48;
      }
      const spreadStage: GrabStage | 'idle' = phase === 'idle' || phase === 'done' ? 'idle' : phase;
      this.drawArms(phase === 'done' ? 1 : armSpread(spreadStage, p));
      this.carriage.x = this.claw.x;
      this.rope.x = this.claw.x;
      this.rope.height = Math.max(4, this.claw.y - RAIL_Y - 22);
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: W,
    height: H,
    parent: canvasHost,
    transparent: true,
    scene: ClawScene,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    audio: { noAudio: true },
  });

  button.addEventListener('click', () => {
    if (phase !== 'idle') {
      return; // 연타 무시
    }
    const scene = game.scene.getScenes(true)[0] as ClawScene | undefined;
    if (!scene) {
      return;
    }
    // 누르는 순간 집게 아래 캡슐로 확정
    frozenX = clawX(scene.time.now - startedAt, minX - 6, maxX + 6, SWEEP_MS);
    pick = capsuleUnder(slotX, frozenX);
    button.disabled = true;
    button.textContent = '집는 중...';
    phase = 'lower';
    stageStart = scene.time.now;
    onPress(pick).then((r) => {
      result = r;
    }).catch((e) => {
      failed = true;
      onError(e);
    });
  });

  return () => {
    game.destroy(true);
    canvasHost.remove();
    button.remove();
    note.remove();
  };
}
