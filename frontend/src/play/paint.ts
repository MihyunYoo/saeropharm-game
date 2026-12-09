import { RUN, css } from './palette';
/**
 * "말랑한 3D 캐주얼" 그림 엔진. Canvas 2D로 입체 음영·광택·그림자를 그린다.
 * 같은 그림을 DOM(<img src=dataURL>)과 Phaser(텍스처)가 함께 쓴다.
 * 정식 아트가 나오면 콘솔에서 칸별 이미지를 올리면 그 이미지가 우선한다.
 */

export type Mood = 'happy' | 'sleepy' | 'gold' | 'silhouette';

const INK = '#17302A';

/* ---------- 색 도우미 ---------- */

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** amt > 0 밝게, < 0 어둡게(-1~1) */
export function shade(hex: string, amt: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = (c: number) => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function numToHex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

/* ---------- 캔버스 만들기·캐시 ---------- */

/** dpr: DOM 이미지는 선명하게 2배, Phaser 텍스처는 크기가 곧 물리 몸체라 1배 */
export function makeCanvas(w: number, h: number, dpr = 2): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * dpr);
  canvas.height = Math.ceil(h * dpr);
  let ctx: CanvasRenderingContext2D | null = null;
  // 테스트 환경(jsdom)에는 캔버스가 없다: 시도하지 않고 대체 그림을 쓰게 한다
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return { canvas, ctx: null };
  }
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null; // 테스트 환경(jsdom)에는 캔버스가 없다
  }
  ctx?.scale(dpr, dpr);
  return { canvas, ctx };
}

const urlCache = new Map<string, string>();

/** 그린 결과를 data URL로(같은 키는 한 번만 그린다). 캔버스가 없으면 빈 문자열. */
export function paintedUrl(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string {
  const hit = urlCache.get(key);
  if (hit !== undefined) return hit;
  const { canvas, ctx } = makeCanvas(w, h);
  let url = '';
  if (ctx) {
    draw(ctx);
    try {
      url = canvas.toDataURL('image/png');
    } catch {
      url = '';
    }
  }
  urlCache.set(key, url);
  return url;
}

/* ---------- 기본 붓 ---------- */

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 바닥 그림자(타원) */
function groundShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, a = 0.22) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
  g.addColorStop(0, `rgba(23, 48, 42, ${a})`);
  g.addColorStop(1, 'rgba(23, 48, 42, 0)');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 말랑한 덩어리 채우기: 왼쪽 위 밝게, 오른쪽 아래 어둡게 + 테두리 반사광 */
function softFill(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.15);
  g.addColorStop(0, shade(color, 0.45));
  g.addColorStop(0.45, color);
  g.addColorStop(1, shade(color, -0.32));
  ctx.fillStyle = g;
}

/** 광택(위쪽 흰 반사) */
function gloss(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, a = 0.7) {
  const g = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  g.addColorStop(0, `rgba(255,255,255,${a})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, -0.35, 0, Math.PI * 2);
  ctx.fill();
}

/** 반짝이 별(4갈래) */
export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color = '#FFFFFF') {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x + s * 0.18, y - s * 0.18, x + s, y);
  ctx.quadraticCurveTo(x + s * 0.18, y + s * 0.18, x, y + s);
  ctx.quadraticCurveTo(x - s * 0.18, y + s * 0.18, x - s, y);
  ctx.quadraticCurveTo(x - s * 0.18, y - s * 0.18, x, y - s);
  ctx.fill();
}

/* ---------- 캐릭터 '새로' ---------- */

/**
 * 말랑한 새로 캐릭터. size × size 영역 가운데에 그린다.
 * 둥근 몸통(입체 음영), 머리의 새싹, 반짝이는 눈, 볼터치. 기분에 따라 졸린 눈·황금빛.
 */
export function drawCharacter(ctx: CanvasRenderingContext2D, size: number, color: string, mood: Mood = 'happy',
                              opts: { shadow?: boolean; sprout?: boolean } = {}) {
  const s = size;
  const cx = s / 2;
  const cy = s * 0.56;
  const rx = s * 0.36;
  const ry = s * 0.33;
  const body = mood === 'gold' ? '#F6C431' : mood === 'silhouette' ? '#4E8C79' : mood === 'sleepy' ? '#BFC9C6' : color;

  if (opts.shadow !== false) groundShadow(ctx, cx, s * 0.91, rx * 0.95, s * 0.06);

  if (mood === 'gold') {
    const halo = ctx.createRadialGradient(cx, cy, rx * 0.6, cx, cy, s * 0.5);
    halo.addColorStop(0, 'rgba(255, 230, 120, 0.85)');
    halo.addColorStop(1, 'rgba(255, 230, 120, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, s, s);
  }

  // 새싹(머리 위 두 잎)
  if (opts.sprout !== false) {
    const leaf = mood === 'silhouette' ? '#3E7564' : mood === 'gold' ? '#E0A800' : '#4CB57F';
    ctx.strokeStyle = shade(leaf, -0.25);
    ctx.lineWidth = s * 0.025;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry + s * 0.02);
    ctx.quadraticCurveTo(cx + s * 0.01, cy - ry - s * 0.07, cx, cy - ry - s * 0.1);
    ctx.stroke();
    for (const dir of [-1, 1]) {
      const lx = cx + dir * s * 0.07;
      const ly = cy - ry - s * 0.11;
      const g = ctx.createLinearGradient(lx - s * 0.06, ly - s * 0.04, lx + s * 0.06, ly + s * 0.04);
      g.addColorStop(0, shade(leaf, 0.35));
      g.addColorStop(1, shade(leaf, -0.15));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(lx, ly, s * 0.075, s * 0.04, dir * -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 몸통
  softFill(ctx, cx, cy, Math.max(rx, ry), body);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // 아래쪽 반사광(바닥에서 튀는 빛)
  const bounce = ctx.createLinearGradient(cx, cy + ry * 0.4, cx, cy + ry);
  bounce.addColorStop(0, 'rgba(255,255,255,0)');
  bounce.addColorStop(1, 'rgba(255,255,255,0.18)');
  ctx.fillStyle = bounce;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // 윗부분 광택
  gloss(ctx, cx - rx * 0.35, cy - ry * 0.55, rx * 0.38, ry * 0.2, mood === 'silhouette' ? 0.25 : 0.75);

  if (mood === 'silhouette') {
    // 아직 못 모은 칸: 물음표만
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `900 ${Math.round(s * 0.3)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, cy + s * 0.02);
    return;
  }

  // 볼터치
  for (const dir of [-1, 1]) {
    const bx = cx + dir * rx * 0.58;
    const by = cy + ry * 0.2;
    const blush = ctx.createRadialGradient(bx, by, 0, bx, by, s * 0.07);
    blush.addColorStop(0, mood === 'sleepy' ? 'rgba(242,139,130,0.35)' : 'rgba(242,120,110,0.65)');
    blush.addColorStop(1, 'rgba(242,120,110,0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(bx, by, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }

  // 눈
  const ey = cy - ry * 0.05;
  for (const dir of [-1, 1]) {
    const ex = cx + dir * rx * 0.36;
    if (mood === 'sleepy') {
      ctx.strokeStyle = '#4A5A55';
      ctx.lineWidth = s * 0.028;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey - s * 0.01, s * 0.045, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(ex, ey, s * 0.045, s * 0.058, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - s * 0.014, ey - s * 0.02, s * 0.017, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + s * 0.015, ey + s * 0.018, s * 0.008, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 입
  ctx.strokeStyle = INK;
  ctx.lineWidth = s * 0.022;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (mood === 'sleepy') {
    ctx.ellipse(cx, cy + ry * 0.28, s * 0.025, s * 0.018, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Zz
    ctx.fillStyle = '#7D8C87';
    ctx.font = `900 ${Math.round(s * 0.14)}px sans-serif`;
    ctx.fillText('z', cx + rx * 0.9, cy - ry * 0.85);
  } else {
    ctx.arc(cx, cy + ry * 0.12, s * 0.05, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  if (mood === 'gold') {
    sparkle(ctx, cx + rx * 0.95, cy - ry * 0.9, s * 0.07);
    sparkle(ctx, cx - rx * 1.0, cy - ry * 0.2, s * 0.045);
    sparkle(ctx, cx + rx * 0.7, cy + ry * 0.9, s * 0.04);
  }
}

/** 캐릭터 그림 URL(크기·색·기분별로 캐시) */
export function characterUrl(color: string | null, size: number, mood: Mood = 'happy'): string {
  const c = color && /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#FFCF4A';
  return paintedUrl(`char:${c}:${size}:${mood}`, size, size, (ctx) => drawCharacter(ctx, size, c, mood));
}

/* ---------- 유리 캡슐(인형뽑기) ---------- */

/**
 * 투명 캡슐: 뒤쪽 유리 → 안의 캐릭터 → 앞 유리 광택·테두리. 등급이 높으면 빛나는 테두리.
 * size × size. 캐릭터 색은 tint.
 */
export function drawCapsule(ctx: CanvasRenderingContext2D, size: number, tint: string, rarity: string) {
  const s = size;
  const c = s / 2;
  const r = s * 0.44;
  const ring = rarity === 'LEGEND' ? '#F2B705' : rarity === 'RARE' ? '#A98BE0' : null;
  if (ring) {
    const glow = ctx.createRadialGradient(c, c, r * 0.8, c, c, s * 0.5);
    glow.addColorStop(0, rgba(ring, 0.7));
    glow.addColorStop(1, rgba(ring, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, s, s);
  }
  // 뒤 유리(옅은 청록)
  const back = ctx.createRadialGradient(c, c - r * 0.2, r * 0.2, c, c, r);
  back.addColorStop(0, 'rgba(235, 250, 246, 0.55)');
  back.addColorStop(1, 'rgba(160, 210, 200, 0.55)');
  ctx.fillStyle = back;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
  // 안의 캐릭터
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r * 0.97, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(c - r * 0.8, c - r * 0.78);
  drawCharacter(ctx, r * 1.6, tint, 'happy', { shadow: false });
  ctx.restore();
  // 아래 반쪽 색 껍질(반투명)
  const shell = ctx.createLinearGradient(c, c, c, c + r);
  shell.addColorStop(0, rgba(ring ?? '#FFFFFF', 0.12));
  shell.addColorStop(1, rgba(ring ?? '#FFFFFF', 0.35));
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI);
  ctx.fill();
  // 이음선
  ctx.strokeStyle = 'rgba(23,48,42,0.18)';
  ctx.lineWidth = s * 0.015;
  ctx.beginPath();
  ctx.moveTo(c - r, c);
  ctx.lineTo(c + r, c);
  ctx.stroke();
  // 앞 유리 광택
  gloss(ctx, c - r * 0.35, c - r * 0.55, r * 0.42, r * 0.2, 0.85);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(c + r * 0.55, c + r * 0.45, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
  // 테두리
  ctx.strokeStyle = ring ?? 'rgba(23,48,42,0.28)';
  ctx.lineWidth = ring ? s * 0.045 : s * 0.025;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.stroke();
}

/* ---------- 알약(알약 합치기) ---------- */

export interface PillLook {
  style: string;
  shape: 'circle' | 'rect';
  w: number;
  h: number;
  corner: number;
  colors: [number, number];
}

/** 알약 한 개를 (pad, pad)부터 w×h 안에 그린다. 입체 음영과 광택, 단계별 소품 모양. */
export function drawPill(ctx: CanvasRenderingContext2D, t: PillLook, pad: number) {
  const { w, h } = t;
  const x = pad;
  const y = pad;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const c1 = numToHex(t.colors[0]);
  const c2 = numToHex(t.colors[1]);
  const outline = 'rgba(23,48,42,0.55)';
  const lw = Math.max(1.5, Math.min(w, h) / 20);

  const bodyPath = () => {
    if (t.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(cx, cy, w / 2 - lw / 2, 0, Math.PI * 2);
    } else {
      roundRectPath(ctx, x + lw / 2, y + lw / 2, w - lw, h - lw, t.corner);
    }
  };
  const fillSoft = (color: string) => {
    const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
    g.addColorStop(0, shade(color, 0.4));
    g.addColorStop(0.5, color);
    g.addColorStop(1, shade(color, -0.28));
    return g;
  };

  switch (t.style) {
    case 'syrup': {
      // 시럽병: 흰 뚜껑 + 목 + 갈색 유리병 + 라벨
      const capW = w * 0.46;
      const capH = h * 0.17;
      const neckH = h * 0.07;
      ctx.fillStyle = fillSoft('#FFFFFF');
      roundRectPath(ctx, cx - capW / 2, y, capW, capH, 5);
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.fillStyle = fillSoft(c1);
      ctx.fillRect(cx - capW * 0.36, y + capH, capW * 0.72, neckH + 2);
      roundRectPath(ctx, x + lw / 2, y + capH + neckH, w - lw, h - capH - neckH - lw / 2, t.corner);
      ctx.fillStyle = fillSoft(c1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c2;
      roundRectPath(ctx, x + w * 0.14, y + h * 0.5, w * 0.72, h * 0.3, 6);
      ctx.fill();
      ctx.fillStyle = '#2E9479';
      ctx.fillRect(x + w * 0.24, y + h * 0.56, w * 0.52, h * 0.05);
      ctx.fillStyle = 'rgba(23,48,42,0.3)';
      ctx.fillRect(x + w * 0.24, y + h * 0.66, w * 0.38, h * 0.03);
      gloss(ctx, x + w * 0.26, y + h * 0.42, w * 0.1, h * 0.12, 0.6);
      return;
    }
    case 'jar': {
      // 알약병: 반투명 주황 병 + 흰 뚜껑 + 라벨 + 안에 보이는 알약
      const capH = h * 0.22;
      roundRectPath(ctx, x + lw / 2, y + capH - 4, w - lw, h - capH + 4 - lw / 2, t.corner);
      ctx.fillStyle = fillSoft(c1);
      ctx.globalAlpha = 0.92;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.stroke();
      ['#F7A8C4', '#9FD3F2', '#FFFFFF', '#FFD45C'].forEach((pc, i) => {
        ctx.fillStyle = pc;
        ctx.beginPath();
        ctx.arc(x + w * (0.25 + i * 0.17), y + h * 0.88, h * 0.05, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = fillSoft(c2);
      roundRectPath(ctx, x + w * 0.05, y, w * 0.9, capH, 9);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(23,48,42,0.18)';
      ctx.lineWidth = 1.5;
      for (let i = 1; i < 9; i++) {
        const lx = x + w * 0.05 + ((w * 0.9) / 9) * i;
        ctx.beginPath();
        ctx.moveTo(lx, y + 4);
        ctx.lineTo(lx, y + capH - 4);
        ctx.stroke();
      }
      ctx.fillStyle = '#FFFDF8';
      roundRectPath(ctx, x + w * 0.14, y + h * 0.42, w * 0.72, h * 0.3, 8);
      ctx.fill();
      ctx.fillStyle = '#2E9479';
      roundRectPath(ctx, x + w * 0.24, y + h * 0.48, w * 0.52, h * 0.07, 3);
      ctx.fill();
      ctx.fillStyle = '#F07A3A';
      ctx.beginPath();
      ctx.arc(cx, y + h * 0.63, h * 0.04, 0, Math.PI * 2);
      ctx.fill();
      gloss(ctx, x + w * 0.22, y + h * 0.36, w * 0.1, h * 0.08, 0.6);
      return;
    }
    case 'sachet': {
      // 약봉투: 흰 봉투 + 초록 띠 + 안에 비치는 알약 + 톱니 끝
      bodyPath();
      ctx.fillStyle = fillSoft(c1);
      ctx.fill();
      ctx.save();
      bodyPath();
      ctx.clip();
      ctx.fillStyle = fillSoft(c2);
      ctx.fillRect(x, y, w, h * 0.26);
      ctx.restore();
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      bodyPath();
      ctx.stroke();
      ctx.fillStyle = '#FFFDF8';
      ctx.font = `900 ${Math.round(h * 0.15)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('약', cx, y + h * 0.13);
      ctx.fillStyle = '#F7A8C4';
      ctx.beginPath();
      ctx.arc(cx - w * 0.16, cy + h * 0.14, h * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9FD3F2';
      roundRectPath(ctx, cx + w * 0.02, cy + h * 0.04, w * 0.28, h * 0.2, h * 0.1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(23,48,42,0.3)';
      ctx.lineWidth = 1.5;
      for (let i = 1; i < 10; i++) {
        const lx = x + (w / 10) * i;
        ctx.beginPath();
        ctx.moveTo(lx, y + h - 7);
        ctx.lineTo(lx, y + h - 2);
        ctx.stroke();
      }
      gloss(ctx, x + w * 0.3, y + h * 0.38, w * 0.2, h * 0.08, 0.5);
      return;
    }
    default:
      break;
  }

  // 정제·캡슐류
  bodyPath();
  ctx.fillStyle = fillSoft(c1);
  ctx.fill();
  if (t.style === 'capsule' || t.style === 'gold') {
    ctx.save();
    bodyPath();
    ctx.clip();
    ctx.fillStyle = fillSoft(c2);
    ctx.fillRect(cx, y, w / 2 + 1, h);
    ctx.strokeStyle = 'rgba(23,48,42,0.35)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, y + h);
    ctx.stroke();
    ctx.restore();
  }
  if (t.style === 'fizz') {
    ctx.fillStyle = fillSoft(c2);
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.33, 0, Math.PI * 2);
    ctx.fill();
    [[-0.3, -0.18, 0.08], [0.22, -0.28, 0.06], [0.12, 0.22, 0.1], [-0.2, 0.28, 0.05], [0.32, 0.08, 0.05]]
      .forEach(([dx, dy, dr]) => {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(cx + dx * w, cy + dy * w, dr * w, 0, Math.PI * 2);
        ctx.fill();
      });
  }
  if (t.style === 'scored' || t.style === 'oval') {
    ctx.strokeStyle = 'rgba(23,48,42,0.28)';
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.28, cy);
    ctx.lineTo(cx + w * 0.28, cy);
    ctx.stroke();
  }
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  bodyPath();
  ctx.stroke();
  // 광택: 연질캡슐은 젤리처럼 크게
  const big = t.style === 'softgel' || t.style === 'gold';
  gloss(ctx, x + w * 0.32, y + h * 0.3, w * (big ? 0.26 : 0.2), h * (big ? 0.16 : 0.12), big ? 0.9 : 0.7);
  if (t.style === 'gold') {
    // 새로 캐릭터 얼굴 + 반짝이
    for (const dir of [-1, 1]) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(cx + dir * w * 0.13, cy + h * 0.02, h * 0.06, h * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx + dir * w * 0.13 - h * 0.02, cy - h * 0.02, h * 0.022, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(242,120,110,0.6)';
      ctx.beginPath();
      ctx.arc(cx + dir * w * 0.24, cy + h * 0.16, h * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy + h * 0.12, h * 0.08, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    sparkle(ctx, x + w * 0.85, y + h * 0.2, h * 0.12);
  }
}

/** 흙더미(세균 잡기 구멍 앞) */
export function moundUrl(width: number): string {
  const h = width * 0.42;
  return paintedUrl(`mound:${width}`, width, h, (ctx) => {
    const cx = width / 2;
    // 구멍(어두운 타원)
    const hole = ctx.createRadialGradient(cx, h * 0.3, 2, cx, h * 0.3, width * 0.4);
    hole.addColorStop(0, '#120C08');
    hole.addColorStop(1, '#3A2716');
    ctx.fillStyle = hole;
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.3, width * 0.38, h * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    // 앞쪽 흙 둔덕(입체)
    const g = ctx.createLinearGradient(0, h * 0.3, 0, h);
    g.addColorStop(0, '#B38A5E');
    g.addColorStop(0.55, '#8C6A4A');
    g.addColorStop(1, '#6B4E33');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(width * 0.04, h * 0.32);
    ctx.quadraticCurveTo(cx, h * 0.62, width * 0.96, h * 0.32);
    ctx.quadraticCurveTo(width * 1.0, h * 0.9, cx, h * 0.98);
    ctx.quadraticCurveTo(0, h * 0.9, width * 0.04, h * 0.32);
    ctx.fill();
    // 윗면 하이라이트와 흙 알갱이
    ctx.strokeStyle = 'rgba(255,230,190,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(width * 0.12, h * 0.4);
    ctx.quadraticCurveTo(cx, h * 0.66, width * 0.88, h * 0.4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(60,40,20,0.35)';
    [[0.25, 0.75], [0.62, 0.8], [0.45, 0.88], [0.78, 0.66]].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(width * px, h * py, width * 0.018, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

/* ---------- 새로 달리기(플랫포머) 그림 ---------- */

/** 세균(적): 초록 말랑이 + 돌기 + 찡그린 눈. squashed면 납작하게 눌린 모습 */
export function drawGerm(ctx: CanvasRenderingContext2D, s: number, squashed = false) {
  const cx = s / 2;
  const cy = squashed ? s * 0.8 : s * 0.56;
  const rx = s * 0.36;
  const ry = squashed ? s * 0.12 : s * 0.32;
  groundShadow(ctx, cx, s * 0.93, rx, s * 0.05, 0.25);
  const body = '#7BC96F';
  // 돌기
  ctx.fillStyle = shade(body, -0.15);
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rx * 1.02, cy + Math.sin(a) * ry * 1.02, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  softFill(ctx, cx, cy, Math.max(rx, ry), body);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  gloss(ctx, cx - rx * 0.3, cy - ry * 0.5, rx * 0.35, ry * 0.2, 0.6);
  if (squashed) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.03;
    for (const dir of [-1, 1]) {
      const ex = cx + dir * rx * 0.35;
      ctx.beginPath();
      ctx.moveTo(ex - s * 0.04, cy - s * 0.03);
      ctx.lineTo(ex + s * 0.04, cy + s * 0.03);
      ctx.moveTo(ex + s * 0.04, cy - s * 0.03);
      ctx.lineTo(ex - s * 0.04, cy + s * 0.03);
      ctx.stroke();
    }
    return;
  }
  // 찡그린 눈썹과 눈, 뾰족한 이
  for (const dir of [-1, 1]) {
    const ex = cx + dir * rx * 0.36;
    const ey = cy - ry * 0.05;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ex, ey, s * 0.07, s * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(ex + dir * -s * 0.015, ey + s * 0.01, s * 0.035, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.035;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - dir * s * 0.08, ey - s * 0.11);
    ctx.lineTo(ex + dir * s * 0.05, ey - s * 0.07);
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.45, s * 0.09, s * 0.05, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  for (const dx of [-0.05, 0.03]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * s, cy + ry * 0.45);
    ctx.lineTo(cx + (dx + 0.025) * s, cy + ry * 0.45 + s * 0.03);
    ctx.lineTo(cx + (dx + 0.05) * s, cy + ry * 0.45);
    ctx.fill();
  }
}

/** 비타민(점수 아이템): 반짝이는 노랑·주황 캡슐 */
export function drawVitamin(ctx: CanvasRenderingContext2D, s: number) {
  const w = s * 0.76;
  const h = s * 0.42;
  const x = (s - w) / 2;
  const y = (s - h) / 2;
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.rotate(-0.5);
  ctx.translate(-s / 2, -s / 2);
  const left = ctx.createLinearGradient(x, y, x, y + h);
  left.addColorStop(0, '#FFE899');
  left.addColorStop(1, '#F2B705');
  ctx.fillStyle = left;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.clip();
  const right = ctx.createLinearGradient(x, y, x, y + h);
  right.addColorStop(0, '#FFB27A');
  right.addColorStop(1, '#E2662A');
  ctx.fillStyle = right;
  ctx.fillRect(s / 2, y, w, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(23,48,42,0.45)';
  ctx.lineWidth = s * 0.04;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.stroke();
  gloss(ctx, x + w * 0.3, y + h * 0.3, w * 0.22, h * 0.15, 0.9);
  ctx.restore();
}

/** 땅·벽돌·상자 타일. kind: ground(위가 잔디), dirt(속 흙), brick, box, used */
export function drawTile(ctx: CanvasRenderingContext2D, s: number, kind: 'ground' | 'dirt' | 'brick' | 'box' | 'used') {
  if (kind === 'ground' || kind === 'dirt') {
    const dirt = ctx.createLinearGradient(0, 0, 0, s);
    dirt.addColorStop(0, css(RUN.dirt));
    dirt.addColorStop(1, css(RUN.dirtDark));
    ctx.fillStyle = dirt;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(70,45,25,0.35)';
    [[0.2, 0.55], [0.65, 0.75], [0.45, 0.35], [0.85, 0.45]].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(s * px, s * py, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
    });
    if (kind === 'ground') {
      const grass = ctx.createLinearGradient(0, 0, 0, s * 0.34);
      grass.addColorStop(0, css(RUN.grassLight));
      grass.addColorStop(1, css(RUN.grass));
      ctx.fillStyle = grass;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(s, 0);
      ctx.lineTo(s, s * 0.28);
      for (let i = 4; i >= 0; i--) {
        ctx.quadraticCurveTo(s * (i / 4 + 0.125), s * 0.4, s * (i / 4), s * 0.28);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(0, 0, s, s * 0.06);
    }
    return;
  }
  const base = kind === 'brick' ? css(RUN.brick) : kind === 'box' ? css(RUN.box) : css(RUN.used);
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, shade(base, 0.3));
  g.addColorStop(1, shade(base, -0.2));
  ctx.fillStyle = g;
  roundRectPath(ctx, 1, 1, s - 2, s - 2, s * 0.14);
  ctx.fill();
  ctx.strokeStyle = shade(base, -0.45);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRectPath(ctx, 4, 3, s - 8, s * 0.18, s * 0.08);
  ctx.fill();
  if (kind === 'brick') {
    ctx.strokeStyle = shade(base, -0.35);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2, s / 2);
    ctx.lineTo(s - 2, s / 2);
    ctx.moveTo(s / 2, 2);
    ctx.lineTo(s / 2, s / 2);
    ctx.moveTo(s * 0.25, s / 2);
    ctx.lineTo(s * 0.25, s - 2);
    ctx.moveTo(s * 0.75, s / 2);
    ctx.lineTo(s * 0.75, s - 2);
    ctx.stroke();
  } else if (kind === 'box') {
    // 약국 십자
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(s * 0.42, s * 0.24, s * 0.16, s * 0.52);
    ctx.fillRect(s * 0.24, s * 0.42, s * 0.52, s * 0.16);
    ctx.strokeStyle = 'rgba(23,48,42,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(s * 0.42, s * 0.24, s * 0.16, s * 0.52);
  }
}

/** 마스크(한 번 보호) */
export function drawMask(ctx: CanvasRenderingContext2D, s: number) {
  groundShadow(ctx, s / 2, s * 0.9, s * 0.3, s * 0.05);
  ctx.strokeStyle = '#9FB3AD';
  ctx.lineWidth = s * 0.05;
  ctx.beginPath();
  ctx.ellipse(s * 0.18, s * 0.5, s * 0.1, s * 0.16, 0, 0, Math.PI * 2);
  ctx.ellipse(s * 0.82, s * 0.5, s * 0.1, s * 0.16, 0, 0, Math.PI * 2);
  ctx.stroke();
  const g = ctx.createLinearGradient(0, s * 0.3, 0, s * 0.75);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(1, '#CFE7F5');
  ctx.fillStyle = g;
  roundRectPath(ctx, s * 0.2, s * 0.3, s * 0.6, s * 0.42, s * 0.12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(23,48,42,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.24, s * 0.44);
  ctx.lineTo(s * 0.76, s * 0.44);
  ctx.moveTo(s * 0.24, s * 0.56);
  ctx.lineTo(s * 0.76, s * 0.56);
  ctx.stroke();
  sparkle(ctx, s * 0.78, s * 0.22, s * 0.08);
}

/** 골인: 초록 십자 간판이 달린 약국 문 (w×h) */
export function drawDoor(ctx: CanvasRenderingContext2D, w: number, h: number) {
  groundShadow(ctx, w / 2, h - 3, w * 0.45, 5);
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#FFF4D1');
  wall.addColorStop(1, '#F0DFB0');
  ctx.fillStyle = wall;
  roundRectPath(ctx, 2, h * 0.22, w - 4, h * 0.78 - 2, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(23,48,42,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 지붕
  ctx.fillStyle = '#1F6F5C';
  roundRectPath(ctx, 0, h * 0.16, w, h * 0.1, 6);
  ctx.fill();
  // 간판(초록 십자)
  ctx.fillStyle = '#2E9479';
  roundRectPath(ctx, w * 0.3, 0, w * 0.4, h * 0.2, 6);
  ctx.fill();
  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(w * 0.46, h * 0.03, w * 0.08, h * 0.14);
  ctx.fillRect(w * 0.39, h * 0.07, w * 0.22, h * 0.06);
  // 문
  const door = ctx.createLinearGradient(0, h * 0.4, 0, h);
  door.addColorStop(0, '#2E9479');
  door.addColorStop(1, '#17624F');
  ctx.fillStyle = door;
  roundRectPath(ctx, w * 0.3, h * 0.42, w * 0.4, h * 0.58 - 2, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRectPath(ctx, w * 0.36, h * 0.48, w * 0.28, h * 0.16, 4);
  ctx.fill();
  ctx.fillStyle = '#FFCF4A';
  ctx.beginPath();
  ctx.arc(w * 0.62, h * 0.74, w * 0.03, 0, Math.PI * 2);
  ctx.fill();
}

/** 배경: 하늘 + 구름 + 겹겹이 언덕 (w×h, 가로로 이어 붙여 쓴다) */
export function drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, css(RUN.skyTop));
  sky.addColorStop(0.7, css(RUN.skyMid));
  sky.addColorStop(1, css(RUN.skyLow));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const cloud = (x: number, y: number, k: number) => {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const [dx, dy, r] of [[0, 0, 18], [20, -8, 22], [42, 0, 18], [22, 6, 18]]) {
      ctx.beginPath();
      ctx.arc(x + dx * k, y + dy * k, r * k, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  cloud(w * 0.12, h * 0.18, 1);
  cloud(w * 0.55, h * 0.12, 0.8);
  cloud(w * 0.82, h * 0.25, 1.1);
  const hills = [[css(RUN.hillFar), 0.72, 0.18], [css(RUN.hillNear), 0.82, 0.14]] as const;
  hills.forEach(([color, base, amp], i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      ctx.lineTo(x, h * base - Math.sin((x / w) * Math.PI * (2 + 2 * i) + i) * h * amp * 0.5 - h * amp * 0.3);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  });
}
