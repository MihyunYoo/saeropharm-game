import Phaser from 'phaser';
import type { DrawResult } from '../types';
import { armSpread, clawX, GRAB_STEPS, pickCapsule, type GrabStage } from './clawMotion';

const W = 360;
const H = 520;
const GLASS = { x: 34, y: 126, w: 292, h: 254 };
const RAIL_Y = GLASS.y + 14;
const CLAW_TOP = RAIL_Y + 34;
const CHUTE = { x: 34, y: 400, w: 100, h: 92 };
const CHUTE_X = CHUTE.x + CHUTE.w / 2;
const CAPSULE_R = 21;
const CAPSULE_COLORS = [0xffcf4a, 0x6fcfb4, 0xf28b82, 0xa98be0, 0x7fb8f0];
const INK = 0x17302a;

type Phase = 'idle' | GrabStage | 'done';

/**
 * 인형뽑기 장면(기획안 SB-04). 버튼을 누르면 서버에 뽑기를 요청하고(결과는 서버가 결정),
 * 집게가 벌린 채 내려가 → 캡슐 하나를 오므려 집고("잡았다!") → 들어 올려 출구로 옮겨 → 떨어뜨린다("획득!").
 * 꽝은 없다: 매번 캡슐 하나를 받는다. 응답이 늦으면 캡슐을 집은 채 기다린다. 반환값은 정리 함수.
 */
export function startClaw(
  container: HTMLElement,
  onPress: () => Promise<DrawResult>,
  onDone: (result: DrawResult) => void,
  onError: (error: unknown) => void,
): () => void {
  let phase: Phase = 'idle';
  let stageStart = 0;
  let startedAt = 0;
  let frozenX = 0;
  let result: DrawResult | null = null;
  let failed = false;

  const canvasHost = document.createElement('div');
  canvasHost.className = 'claw-canvas';
  const button = document.createElement('button');
  button.className = 'claw-btn';
  button.textContent = '뽑기!';
  button.setAttribute('data-action', 'press');
  const note = document.createElement('p');
  note.className = 'claw-note';
  note.textContent = '꽝 없이 매번 캡슐 하나를 받아요 · 어떤 인형이 나올지는 열어 봐야 알아요';
  container.append(canvasHost, button, note);

  type Capsule = Phaser.GameObjects.Container;

  class ClawScene extends Phaser.Scene {
    private arms!: Phaser.GameObjects.Graphics;
    private claw!: Phaser.GameObjects.Container;
    private carriage!: Phaser.GameObjects.Rectangle;
    private rope!: Phaser.GameObjects.Rectangle;
    private capsules: Capsule[] = [];
    private held: Capsule | null = null;
    private chuteGlow!: Phaser.GameObjects.Rectangle;

    create() {
      startedAt = this.time.now;
      const g = this.add.graphics();
      g.fillStyle(INK, 0.18).fillEllipse(W / 2, H - 6, 320, 16);
      // 몸체(초록) + 노란 아치 간판
      g.fillGradientStyle(0x2e9479, 0x2e9479, 0x17624f, 0x17624f, 1).fillRoundedRect(12, 40, W - 24, H - 52, 30);
      g.fillGradientStyle(0xffe07a, 0xffe07a, 0xf2b705, 0xf2b705, 1)
        .fillRoundedRect(12, 8, W - 24, 104, { tl: 80, tr: 80, bl: 0, br: 0 });
      this.add.text(W / 2, 54, '새로팜 뽑기', { fontSize: '28px', fontStyle: '900', color: '#17302A', fontFamily: 'sans-serif' })
        .setOrigin(0.5);
      // 깜빡이는 전구
      const bulbs: [number, number][] = [[34, 92], [52, 58], [86, 32], [130, 18], [180, 14], [230, 18], [274, 32], [308, 58], [326, 92]];
      bulbs.forEach(([bx, by], i) => {
        const bulb = this.add.circle(bx, by, 5, 0xfffdf8).setStrokeStyle(3, 0xffe9a8);
        this.tweens.add({ targets: bulb, alpha: 0.35, duration: 500, yoyo: true, repeat: -1, delay: (i % 2) * 500 });
      });
      // 유리창
      g.fillStyle(INK, 1).fillRoundedRect(GLASS.x - 8, GLASS.y - 8, GLASS.w + 16, GLASS.h + 16, 18);
      g.fillGradientStyle(0xf2fbf8, 0xf2fbf8, 0xbfe3d8, 0xbfe3d8, 1).fillRoundedRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h, 12);
      g.fillStyle(0x6e7e79, 1).fillRoundedRect(GLASS.x + 12, RAIL_Y, GLASS.w - 24, 8, 4);
      // 캡슐 더미(아래 줄부터)
      const rows = [GLASS.y + GLASS.h - 26, GLASS.y + GLASS.h - 60, GLASS.y + GLASS.h - 94];
      rows.forEach((cy, row) => {
        const count = row === 2 ? 4 : 6 - (row % 2);
        for (let col = 0; col < count; col++) {
          const offset = row === 2 ? 70 : (row % 2) * 23;
          const cx = GLASS.x + 30 + offset + col * 46;
          this.capsules.push(this.makeCapsule(cx, cy, CAPSULE_COLORS[(row * 3 + col) % CAPSULE_COLORS.length], (col * 37) % 60 - 30));
        }
      });
      // 아래: 출구(왼쪽)와 안내판(오른쪽)
      g.fillStyle(INK, 1).fillRoundedRect(CHUTE.x, CHUTE.y, CHUTE.w, CHUTE.h, 14);
      g.fillStyle(0x0d1d19, 1).fillRoundedRect(CHUTE.x + 10, CHUTE.y + 10, CHUTE.w - 20, CHUTE.h - 30, 10);
      g.fillStyle(0xffcf4a, 0.9).fillRoundedRect(CHUTE.x + 10, CHUTE.y + 10, CHUTE.w - 20, 10, 5);
      this.chuteGlow = this.add.rectangle(CHUTE_X, CHUTE.y + 40, CHUTE.w - 20, CHUTE.h - 30, 0xffcf4a, 0);
      this.add.text(CHUTE_X, CHUTE.y + CHUTE.h - 12, '출구', { fontSize: '13px', color: '#CFE3DC', fontFamily: 'sans-serif' }).setOrigin(0.5);
      g.fillStyle(0xf7f5ef, 1).fillRoundedRect(148, CHUTE.y, W - 148 - 26, CHUTE.h, 18);
      this.add.text(148 + (W - 174) / 2, CHUTE.y + CHUTE.h / 2, '꽝 없음!\n매번 캡슐 1개', {
        fontSize: '18px', fontStyle: '800', color: '#1F6F5C', align: 'center', fontFamily: 'sans-serif', lineSpacing: 4,
      }).setOrigin(0.5);

      // 집게: 레일 위 수레 + 줄 + 몸통 + 팔(매 프레임 다시 그림)
      this.carriage = this.add.rectangle(0, RAIL_Y + 4, 52, 20, 0x4e5e59).setStrokeStyle(2, INK, 0.3);
      this.rope = this.add.rectangle(0, RAIL_Y + 12, 5, 20, 0x4e5e59).setOrigin(0.5, 0);
      this.arms = this.add.graphics();
      const hub = this.add.rectangle(0, 0, 42, 22, 0xd5dcda).setStrokeStyle(2, 0x6e7e79);
      const shine = this.add.rectangle(-8, -5, 14, 4, 0xffffff, 0.8);
      this.claw = this.add.container(0, CLAW_TOP, [this.arms, hub, shine]);
      // 유리 반사광(맨 위)
      this.add.triangle(0, 0, GLASS.x + 34, GLASS.y, GLASS.x + 70, GLASS.y, GLASS.x, GLASS.y + 150, 0xffffff, 0.22).setOrigin(0);
      this.drawArms(armSpread('idle', 0));
    }

    private makeCapsule(x: number, y: number, color: number, angle: number): Capsule {
      const top = this.add.circle(0, 0, CAPSULE_R, color);
      const bottom = this.add.graphics();
      bottom.fillStyle(0xfffdf8, 1).slice(0, 0, CAPSULE_R, 0, Math.PI, false).fillPath();
      const rim = this.add.circle(0, 0, CAPSULE_R).setStrokeStyle(2, INK, 0.16);
      const hl = this.add.ellipse(-7, -9, 13, 7, 0xffffff, 0.7);
      return this.add.container(x, y, [top, bottom, rim, hl]).setAngle(angle);
    }

    /** 팔 두 개 + 가운데 갈고리. spread 0 = 오므림, 1 = 활짝 */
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

    /** 배경 없이 글자만: 색 글자에 흰 테두리와 옅은 그림자를 둘러 어떤 배경 위에서도 읽히게 한다. */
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

    update(time: number) {
      const left = GLASS.x + 40;
      const right = GLASS.x + GLASS.w - 40;
      const ms = (name: GrabStage) => GRAB_STEPS.find((s) => s.name === name)!.ms;
      const p = phase === 'idle' || phase === 'done' ? 0 : Math.min(1, (time - stageStart) / ms(phase));
      const bottomY = GLASS.y + GLASS.h - 150;

      if (phase === 'idle') {
        this.claw.x = clawX(time - startedAt, left, right);
        this.claw.y = CLAW_TOP;
      } else if (phase === 'lower') {
        this.claw.x = frozenX;
        this.claw.y = CLAW_TOP + (bottomY - CLAW_TOP) * p;
        if (p >= 1) {
          // 집게 바로 아래 캡슐을 고른다
          const i = pickCapsule(this.capsules.map((c) => ({ x: c.x, y: c.y })), this.claw.x);
          this.held = this.capsules.splice(i, 1)[0] ?? null;
          if (this.held) {
            this.tweens.add({ targets: this.held, x: this.claw.x, y: bottomY + 48, angle: 0, duration: ms('grab') * 0.6 });
            this.held.setDepth(5);
          }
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
        this.claw.y = bottomY - (bottomY - CLAW_TOP) * p;
        if (p >= 1) this.go('carry');
      } else if (phase === 'carry') {
        this.claw.x = frozenX + (CHUTE_X - frozenX) * p;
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

      if (this.held && (phase === 'grab' || phase === 'lift' || phase === 'carry')) {
        if (phase !== 'grab' || p > 0.6) {
          this.held.x = this.claw.x;
          this.held.y = this.claw.y + 48;
        }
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
    const scene = game.scene.getScenes(true)[0] as (Phaser.Scene & { go?: (p: Phase) => void }) | undefined;
    if (!scene) {
      return;
    }
    button.disabled = true;
    button.textContent = '뽑는 중...';
    frozenX = clawX(scene.time.now - startedAt, GLASS.x + 40, GLASS.x + GLASS.w - 40);
    phase = 'lower';
    stageStart = scene.time.now;
    onPress().then((r) => {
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
