import Phaser from 'phaser';
import type { Capsule, DrawResult } from '../types';
import { armSpread, capsuleUnder, clawX, GRAB_STEPS, type GrabStage } from './clawMotion';
import { drawCapsule, makeCanvas, sparkle } from '../paint';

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
      // 기계 몸통·간판·유리·출구는 그림 엔진으로 한 장에 그린다(입체 플라스틱·유리 느낌)
      drawMachineTextures(this);
      this.add.image(W / 2, H / 2, 'machine').setDisplaySize(W, H);
      this.add.text(W / 2, 56, '새로팜 뽑기', {
        fontSize: '28px', fontStyle: '900', color: '#17302A', fontFamily: 'sans-serif',
        stroke: '#FFF4C2', strokeThickness: 6,
      }).setOrigin(0.5);
      const bulbs: [number, number][] = [[34, 92], [52, 58], [86, 32], [130, 18], [180, 14], [230, 18], [274, 32], [308, 58], [326, 92]];
      bulbs.forEach(([bx, by], i) => {
        const bulb = this.add.image(bx, by, 'bulb').setDisplaySize(24, 24);
        this.tweens.add({ targets: bulb, alpha: 0.4, scale: bulb.scale * 0.8, duration: 520, yoyo: true, repeat: -1, delay: (i % 3) * 330 });
      });

      // 집게 아래 조준 표시(바로 아래 캡슐을 둘러싼 고리)
      this.aimRing = this.add.circle(slotX[0], slotY[0], CAPSULE_R + 6).setStrokeStyle(4, 0xf07a3a, 1).setFillStyle(0xffffff, 0);
      this.tweens.add({ targets: this.aimRing, scale: 1.08, duration: 400, yoyo: true, repeat: -1 });

      // 뒷줄을 먼저 그려서 앞줄이 위에 보이게
      const order = capsules.map((_, i) => i).sort((a, b) => (b % 2) - (a % 2));
      const objs: CapsuleObj[] = [];
      order.forEach((i) => { objs[i] = this.makeCapsule(slotX[i], slotY[i], capsules[i]); });
      this.caps = objs;

      this.chuteGlow = this.add.rectangle(CHUTE_X, CHUTE.y + 40, CHUTE.w - 20, CHUTE.h - 30, 0xffcf4a, 0);
      this.add.text(CHUTE_X, CHUTE.y + CHUTE.h - 12, '출구', { fontSize: '13px', color: '#CFE3DC', fontFamily: 'sans-serif' }).setOrigin(0.5);
      this.add.text(148 + (W - 174) / 2, CHUTE.y + CHUTE.h / 2, 'N = 도감에 없는 인형(NEW)\n꽝 없음 · 매번 1개', {
        fontSize: '15px', fontStyle: '800', color: '#1F6F5C', align: 'center', fontFamily: 'sans-serif', lineSpacing: 6,
      }).setOrigin(0.5);

      // 금속 집게: 레일 위 수레 + 줄 + 크롬 몸통 + 팔(매 프레임 다시 그림)
      this.carriage = this.add.rectangle(0, RAIL_Y + 4, 52, 20, 0x4e5e59).setStrokeStyle(2, INK, 0.3);
      this.rope = this.add.rectangle(0, RAIL_Y + 12, 5, 20, 0x4e5e59).setOrigin(0.5, 0);
      this.arms = this.add.graphics();
      const hub = this.add.image(0, 0, 'claw-hub').setDisplaySize(44, 24);
      this.claw = this.add.container(0, CLAW_TOP, [this.arms, hub]).setDepth(6);
      this.add.image(W / 2, H / 2, 'machine-glass').setDisplaySize(W, H).setDepth(7);
      this.drawArms(armSpread('idle', 0));
    }

    /** 투명 유리 캡슐(그림 엔진): 안의 인형이 보이고, 등급이 높으면 빛나는 테두리. NEW 표시 */
    private makeCapsule(x: number, y: number, c: Capsule): CapsuleObj {
      const tint = c.tint && /^#[0-9A-Fa-f]{6}$/.test(c.tint) ? c.tint : '#FFCF4A';
      const key = `capsule-${tint}-${c.rarity}`;
      if (!this.textures.exists(key)) {
        const size = CAPSULE_R * 2 + 10;
        const { canvas, ctx } = makeCanvas(size, size, 2);
        if (ctx) {
          drawCapsule(ctx, size, tint, c.rarity);
          this.textures.addCanvas(key, canvas);
        }
      }
      const parts: Phaser.GameObjects.GameObject[] = [];
      if (this.textures.exists(key)) {
        parts.push(this.add.image(0, 0, key).setScale(0.5));
      } else {
        parts.push(this.add.circle(0, 0, CAPSULE_R, parseInt(tint.slice(1), 16)));
      }
      if (c.isNew) {
        // NEW: 캡슐 오른쪽 위의 작은 주황 배지(글자가 겹쳐 지저분해지지 않게)
        parts.push(this.add.circle(CAPSULE_R * 0.72, -CAPSULE_R * 0.72, 8, 0xf07a3a).setStrokeStyle(2, 0xfffdf8));
        parts.push(this.add.text(CAPSULE_R * 0.72, -CAPSULE_R * 0.72, 'N', {
          fontSize: '11px', fontStyle: '900', color: '#FFFDF8', fontFamily: 'sans-serif',
        }).setOrigin(0.5));
      }
      return this.add.container(x, y, parts);
    }

    /** 금속 팔: 어두운 바깥선 → 밝은 금속 → 가는 반사광을 겹쳐 그린다. spread 0 = 오므림, 1 = 활짝 */
    private drawArms(spread: number) {
      const a = this.arms;
      const open = 8 + spread * 18;
      a.clear();
      for (const [width, color] of [[9, 0x4e5e59], [6, 0xaeb9b5], [2, 0xf4f7f6]] as const) {
        a.lineStyle(width, color, 1);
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
      }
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
          const pop = this.add.particles(this.claw.x, this.claw.y + 40, 'spark', {
            speed: { min: 40, max: 120 }, lifespan: 450, scale: { start: 0.7, end: 0 }, emitting: false,
          }).setDepth(8);
          pop.explode(10);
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
                const burst = this.add.particles(CHUTE_X, CHUTE.y + 20, 'spark', {
                  speed: { min: 80, max: 220 }, angle: { min: 200, max: 340 }, lifespan: 700,
                  scale: { start: 1, end: 0 }, gravityY: 300,
                  tint: [0xffcf4a, 0xffffff, 0xf07a3a, 0x6fcfb4], emitting: false,
                }).setDepth(9);
                burst.explode(26);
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

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** 기계 배경(몸통·간판·유리창·진열대·출구·안내판)과 앞 유리 반사, 전구, 크롬 집게 몸통, 반짝이 텍스처 */
function drawMachineTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('machine')) return;
  const bg = makeCanvas(W, H, 2);
  const glass = makeCanvas(W, H, 2);
  const b = bg.ctx;
  const gl = glass.ctx;
  if (!b || !gl) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x1f6f5c, 1).fillRoundedRect(12, 40, W - 24, H - 52, 30);
    g.fillStyle(0xe9f6f2, 1).fillRoundedRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h, 12);
    g.generateTexture('machine', W, H);
    g.clear().generateTexture('machine-glass', W, H);
    g.fillStyle(0xfffdf8, 1).fillCircle(6, 6, 6).generateTexture('bulb', 12, 12);
    g.clear().fillStyle(0xd5dcda, 1).fillRect(0, 0, 42, 22).generateTexture('claw-hub', 42, 22);
    g.clear().fillStyle(0xffffff, 1).fillCircle(4, 4, 4).generateTexture('spark', 8, 8);
    g.destroy();
    return;
  }
  // 바닥 그림자
  const sh = b.createRadialGradient(W / 2, H - 6, 10, W / 2, H - 6, 170);
  sh.addColorStop(0, 'rgba(23,48,42,0.3)');
  sh.addColorStop(1, 'rgba(23,48,42,0)');
  b.fillStyle = sh;
  b.fillRect(0, H - 26, W, 26);
  // 몸통: 초록 플라스틱(가운데 밝고 가장자리 어둡게)
  const body = b.createLinearGradient(12, 0, W - 12, 0);
  body.addColorStop(0, '#1A6553');
  body.addColorStop(0.15, '#2E9479');
  body.addColorStop(0.5, '#33A084');
  body.addColorStop(0.85, '#2E9479');
  body.addColorStop(1, '#155746');
  b.fillStyle = body;
  rr(b, 12, 40, W - 24, H - 52, 30);
  b.fill();
  const bodyShade = b.createLinearGradient(0, 40, 0, H);
  bodyShade.addColorStop(0, 'rgba(255,255,255,0.12)');
  bodyShade.addColorStop(1, 'rgba(0,0,0,0.18)');
  b.fillStyle = bodyShade;
  rr(b, 12, 40, W - 24, H - 52, 30);
  b.fill();
  // 간판: 노란 아치(광택)
  const sign = b.createLinearGradient(0, 8, 0, 112);
  sign.addColorStop(0, '#FFE899');
  sign.addColorStop(0.55, '#FFCF4A');
  sign.addColorStop(1, '#E8A800');
  b.fillStyle = sign;
  rr(b, 12, 8, W - 24, 104, [80, 80, 0, 0]);
  b.fill();
  b.fillStyle = 'rgba(255,255,255,0.45)';
  b.beginPath();
  b.ellipse(W / 2 - 60, 30, 70, 10, -0.08, 0, Math.PI * 2);
  b.fill();
  b.strokeStyle = 'rgba(160,110,0,0.35)';
  b.lineWidth = 3;
  rr(b, 12, 8, W - 24, 104, [80, 80, 0, 0]);
  b.stroke();
  // 유리창: 어두운 테두리 + 안쪽 깊이감
  b.fillStyle = '#17302A';
  rr(b, GLASS.x - 8, GLASS.y - 8, GLASS.w + 16, GLASS.h + 16, 18);
  b.fill();
  const inside = b.createLinearGradient(0, GLASS.y, 0, GLASS.y + GLASS.h);
  inside.addColorStop(0, '#F4FCF9');
  inside.addColorStop(1, '#B4DDD0');
  b.fillStyle = inside;
  rr(b, GLASS.x, GLASS.y, GLASS.w, GLASS.h, 12);
  b.fill();
  const depth = b.createLinearGradient(0, GLASS.y, 0, GLASS.y + 26);
  depth.addColorStop(0, 'rgba(23,48,42,0.25)');
  depth.addColorStop(1, 'rgba(23,48,42,0)');
  b.fillStyle = depth;
  rr(b, GLASS.x, GLASS.y, GLASS.w, 26, [12, 12, 0, 0]);
  b.fill();
  // 레일(금속)
  const rail = b.createLinearGradient(0, RAIL_Y, 0, RAIL_Y + 8);
  rail.addColorStop(0, '#C9D2CF');
  rail.addColorStop(1, '#6E7E79');
  b.fillStyle = rail;
  rr(b, GLASS.x + 12, RAIL_Y, GLASS.w - 24, 8, 4);
  b.fill();
  // 진열대(두 단)
  for (const [yy, a] of [[ROW_Y + CAPSULE_R - 2, 1], [ROW_Y - 30 + CAPSULE_R - 2, 0.6]] as const) {
    const shelf = b.createLinearGradient(0, yy, 0, yy + 10);
    shelf.addColorStop(0, `rgba(156,203,189,${a})`);
    shelf.addColorStop(1, `rgba(110,170,150,${a})`);
    b.fillStyle = shelf;
    rr(b, GLASS.x + 8, yy, GLASS.w - 16, 10, 5);
    b.fill();
  }
  // 출구
  b.fillStyle = '#17302A';
  rr(b, CHUTE.x, CHUTE.y, CHUTE.w, CHUTE.h, 14);
  b.fill();
  const hole = b.createLinearGradient(0, CHUTE.y + 10, 0, CHUTE.y + CHUTE.h - 20);
  hole.addColorStop(0, '#05100D');
  hole.addColorStop(1, '#1D3A33');
  b.fillStyle = hole;
  rr(b, CHUTE.x + 10, CHUTE.y + 10, CHUTE.w - 20, CHUTE.h - 30, 10);
  b.fill();
  b.fillStyle = 'rgba(255,207,74,0.9)';
  rr(b, CHUTE.x + 10, CHUTE.y + 10, CHUTE.w - 20, 8, 4);
  b.fill();
  // 안내판(크림 플라스틱)
  const panel = b.createLinearGradient(0, CHUTE.y, 0, CHUTE.y + CHUTE.h);
  panel.addColorStop(0, '#FFFDF8');
  panel.addColorStop(1, '#ECE7D9');
  b.fillStyle = panel;
  rr(b, 148, CHUTE.y, W - 148 - 26, CHUTE.h, 18);
  b.fill();
  scene.textures.addCanvas('machine', bg.canvas);

  // 앞 유리 반사(캡슐·집게 위에 겹침)
  gl.save();
  rr(gl, GLASS.x, GLASS.y, GLASS.w, GLASS.h, 12);
  gl.clip();
  const streak = gl.createLinearGradient(GLASS.x, GLASS.y, GLASS.x + 120, GLASS.y + 160);
  streak.addColorStop(0, 'rgba(255,255,255,0.32)');
  streak.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  streak.addColorStop(1, 'rgba(255,255,255,0)');
  gl.fillStyle = streak;
  gl.beginPath();
  gl.moveTo(GLASS.x + 30, GLASS.y);
  gl.lineTo(GLASS.x + 90, GLASS.y);
  gl.lineTo(GLASS.x, GLASS.y + 170);
  gl.lineTo(GLASS.x, GLASS.y + 90);
  gl.closePath();
  gl.fill();
  gl.fillStyle = 'rgba(255,255,255,0.18)';
  gl.fillRect(GLASS.x + GLASS.w - 26, GLASS.y + 10, 6, GLASS.h - 40);
  gl.restore();
  scene.textures.addCanvas('machine-glass', glass.canvas);

  // 전구(빛 번짐)
  const bulb = makeCanvas(24, 24, 2);
  if (bulb.ctx) {
    const c = bulb.ctx;
    const glow = c.createRadialGradient(12, 12, 1, 12, 12, 12);
    glow.addColorStop(0, '#FFFFFF');
    glow.addColorStop(0.35, '#FFF4C2');
    glow.addColorStop(1, 'rgba(255,230,120,0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, 24, 24);
    scene.textures.addCanvas('bulb', bulb.canvas);
  }
  // 집게 몸통(크롬)
  const hub = makeCanvas(44, 24, 2);
  if (hub.ctx) {
    const c = hub.ctx;
    const metal = c.createLinearGradient(0, 0, 44, 0);
    metal.addColorStop(0, '#8A9A95');
    metal.addColorStop(0.4, '#F1F4F3');
    metal.addColorStop(1, '#7D8C87');
    c.fillStyle = metal;
    rr(c, 1, 1, 42, 22, 8);
    c.fill();
    c.strokeStyle = '#5E6E69';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    c.fillRect(8, 5, 14, 3);
    scene.textures.addCanvas('claw-hub', hub.canvas);
  }
  // 반짝이 파티클
  const sp = makeCanvas(16, 16, 1);
  if (sp.ctx) {
    sparkle(sp.ctx, 8, 8, 7);
    scene.textures.addCanvas('spark', sp.canvas);
  }
}
