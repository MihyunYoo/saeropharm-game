import Phaser from 'phaser';
import type { DrawResult } from '../types';
import { clawX, dropTimeline, RARITY_COLOR } from './clawMotion';

const W = 360;
const H = 420;
const GLASS = { x: 30, y: 70, w: 300, h: 280 };
const RAIL_Y = GLASS.y + 16;
const CLAW_TOP = RAIL_Y + 10;
const PILE_Y = GLASS.y + GLASS.h - 40;
const CHUTE = { x: 52, y: GLASS.y + GLASS.h + 6 };
const CAPSULE_COLORS = [0xffcf4a, 0x6fcfb4, 0xf28b82, 0xa98be0, 0x7fb8f0];

type Phase = 'idle' | 'dropping' | 'done';

/**
 * 인형뽑기 장면. 버튼을 누르는 즉시 서버에 뽑기를 요청하고(결과는 서버가 결정),
 * 응답을 기다리는 동안 집게가 내려간다. 결과 등급 색의 캡슐을 집어 출구로 옮긴 뒤 onDone.
 * 반환값은 정리 함수.
 */
export function startClaw(
  container: HTMLElement,
  onPress: () => Promise<DrawResult>,
  onDone: (result: DrawResult) => void,
  onError: (error: unknown) => void,
): () => void {
  let phase: Phase = 'idle';
  let pressedAt = 0;
  let startedAt = 0;
  let frozenX = 0;
  let result: DrawResult | null = null;
  let failed = false;

  const canvasHost = document.createElement('div');
  canvasHost.className = 'claw-canvas';
  const button = document.createElement('button');
  button.className = 'cta big';
  button.textContent = '지금! 뽑기';
  button.setAttribute('data-action', 'press');
  container.append(canvasHost, button);

  class ClawScene extends Phaser.Scene {
    private claw!: Phaser.GameObjects.Container;
    private rope!: Phaser.GameObjects.Rectangle;
    private grabbed!: Phaser.GameObjects.Arc;

    create() {
      startedAt = this.time.now;
      const g = this.add.graphics();
      // 몸체와 간판
      g.fillStyle(0x1f6f5c, 1).fillRoundedRect(10, 30, W - 20, H - 40, 26);
      g.fillStyle(0xffcf4a, 1).fillRoundedRect(10, 10, W - 20, 56, { tl: 26, tr: 26, bl: 0, br: 0 });
      for (let i = 0; i < 9; i++) {
        g.fillStyle(0xfffdf8, 1).fillCircle(40 + i * 35, 22, 5);
      }
      // 유리창
      g.fillStyle(0x17302a, 1).fillRoundedRect(GLASS.x - 8, GLASS.y - 8, GLASS.w + 16, GLASS.h + 16, 16);
      g.fillStyle(0xe9f6f2, 1).fillRoundedRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h, 12);
      g.fillStyle(0x6e7e79, 1).fillRoundedRect(GLASS.x + 10, RAIL_Y, GLASS.w - 20, 8, 4);
      // 캡슐 더미
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 6 - (row % 2); col++) {
          const cx = GLASS.x + 34 + col * 46 + (row % 2) * 23;
          const cy = PILE_Y - row * 30;
          this.capsule(cx, cy, CAPSULE_COLORS[(row * 3 + col) % CAPSULE_COLORS.length]);
        }
      }
      // 유리 반사광
      g.fillStyle(0xffffff, 0.25).fillTriangle(GLASS.x + 30, GLASS.y, GLASS.x + 70, GLASS.y, GLASS.x, GLASS.y + 160);
      // 출구
      g.fillStyle(0x17302a, 1).fillRoundedRect(CHUTE.x - 22, CHUTE.y, 84, 54, 10);

      this.rope = this.add.rectangle(0, CLAW_TOP, 4, 20, 0x4e5e59).setOrigin(0.5, 0);
      const body = this.add.rectangle(0, 0, 36, 18, 0xc9d2cf).setStrokeStyle(2, 0x6e7e79);
      const left = this.add.arc(-14, 18, 14, 90, 200, false).setStrokeStyle(5, 0x7d8c87).setClosePath(false);
      const right = this.add.arc(14, 18, 14, -20, 90, false).setStrokeStyle(5, 0x7d8c87).setClosePath(false);
      this.grabbed = this.add.circle(0, 34, 18, 0xffffff).setVisible(false);
      this.claw = this.add.container(0, CLAW_TOP + 20, [body, left, right, this.grabbed]);
    }

    private capsule(x: number, y: number, color: number) {
      this.add.circle(x, y, 20, color).setStrokeStyle(2, 0x17302a, 0.12);
      this.add.ellipse(x - 7, y - 9, 12, 7, 0xffffff, 0.6);
    }

    update(time: number) {
      const t = time - startedAt;
      const left = GLASS.x + 40;
      const right = GLASS.x + GLASS.w - 40;
      if (phase === 'idle') {
        this.claw.x = clawX(t, left, right);
        this.claw.y = CLAW_TOP + 20;
      } else if (phase === 'dropping') {
        const tl = dropTimeline(3000);
        const e = time - pressedAt;
        const bottom = PILE_Y - 40;
        if (e < tl.lowerMs) {
          this.claw.x = frozenX;
          this.claw.y = CLAW_TOP + 20 + (bottom - CLAW_TOP - 20) * (e / tl.lowerMs);
        } else if (e < tl.lowerMs + tl.grabMs || !result) {
          // 응답을 기다리는 동안 바닥에서 대기
          if (failed) {
            phase = 'done';
            return;
          }
          this.claw.y = bottom;
          if (result) {
            this.grabbed.setFillStyle(RARITY_COLOR[result.cell.rarity] ?? 0xffcf4a).setVisible(true);
          }
        } else if (e < tl.lowerMs + tl.grabMs + tl.liftMs) {
          const p = (e - tl.lowerMs - tl.grabMs) / tl.liftMs;
          this.grabbed.setFillStyle(RARITY_COLOR[result.cell.rarity] ?? 0xffcf4a).setVisible(true);
          this.claw.y = bottom - (bottom - CLAW_TOP - 20) * p;
        } else if (e < 3000) {
          const p = (e - tl.lowerMs - tl.grabMs - tl.liftMs) / tl.toChuteMs;
          this.claw.x = frozenX + (CHUTE.x + 20 - frozenX) * p;
          this.claw.y = CLAW_TOP + 20;
        } else {
          phase = 'done';
          onDone(result);
        }
      }
      this.rope.x = this.claw.x;
      this.rope.height = Math.max(4, this.claw.y - CLAW_TOP - 8);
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
    const scene = game.scene.getScenes(true)[0] as Phaser.Scene | undefined;
    if (!scene) {
      return;
    }
    phase = 'dropping';
    button.disabled = true;
    button.textContent = '뽑는 중...';
    pressedAt = scene.time.now;
    frozenX = clawX(pressedAt - startedAt, GLASS.x + 40, GLASS.x + GLASS.w - 40);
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
  };
}
