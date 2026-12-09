/**
 * 새로팜 약사님: 게임 주인공(오리지널 그림).
 * 흰 가운 + 빨간 십자 명찰, 동그란 안경, 손에는 소독 스프레이.
 * 같은 모양 목록으로 SVG 그림(DOM 화면용)과 캔버스 그림(Phaser 텍스처용)을 둘 다 만든다.
 * 그림 크기 기준: 가로 120 × 세로 140.
 */
const INK = '#1A1A1A';
const RED = '#E8003D';
const SKIN = '#FFE2CC';
const HAIR = '#2B2B2B';
const COAT = '#FFFFFF';
const SHADE = '#E3E5E9';
const PANTS = '#5F6670';

export const PHARMACIST_W = 120;
export const PHARMACIST_H = 140;

interface Shape {
  d: string;
  fill?: string;
  /** 채우기 투명도 */
  fop?: number;
  stroke?: string;
  w?: number;
  /** 전체 투명도 */
  op?: number;
}

const circle = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);
function ellipse(cx: number, cy: number, rx: number, ry: number) {
  return `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;
}
function rrect(x: number, y: number, w: number, h: number, r: number) {
  return `M${x + r} ${y} h${w - 2 * r} a${r} ${r} 0 0 1 ${r} ${r} v${h - 2 * r} a${r} ${r} 0 0 1 ${-r} ${r} `
    + `h${-(w - 2 * r)} a${r} ${r} 0 0 1 ${-r} ${-r} v${-(h - 2 * r)} a${r} ${r} 0 0 1 ${r} ${-r} Z`;
}
const line = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} L${x2} ${y2}`;

const SHADOW: Shape = { d: ellipse(60, 134, 34, 5), fill: '#000000', op: 0.12 };

const BODY: Shape[] = [
  // 다리
  { d: rrect(44, 112, 12, 18, 5), fill: PANTS, stroke: INK, w: 3 },
  { d: rrect(64, 112, 12, 18, 5), fill: PANTS, stroke: INK, w: 3 },
  // 가운
  { d: 'M34 74 Q36 64 48 62 L72 62 Q84 64 86 74 L90 116 Q60 122 30 116 Z', fill: COAT, stroke: INK, w: 3 },
  // 셔츠·옷깃
  { d: 'M50 62 L60 80 L70 62 Z', fill: SHADE, stroke: INK, w: 2.5 },
  { d: 'M48 62 L56 84 L52 88 Z', fill: COAT, stroke: INK, w: 2.5 },
  { d: 'M72 62 L64 84 L68 88 Z', fill: COAT, stroke: INK, w: 2.5 },
  { d: line(60, 86, 60, 118), stroke: INK, w: 2 },
  // 명찰(빨간 십자)
  { d: rrect(66, 90, 14, 10, 2), fill: COAT, stroke: INK, w: 2 },
  { d: 'M71.5 92 h3 v2.5 h2.5 v3 h-2.5 v2.5 h-3 v-2.5 h-2.5 v-3 h2.5 Z', fill: RED },
  // 왼팔(허리)
  { d: 'M36 76 Q24 92 34 104', stroke: INK, w: 11 },
  { d: 'M36 76 Q24 92 34 104', stroke: COAT, w: 6 },
  { d: circle(35, 105, 5), fill: SKIN, stroke: INK, w: 2.5 },
  // 오른팔(스프레이 들고 위로)
  { d: 'M84 76 Q98 70 100 56', stroke: INK, w: 11 },
  { d: 'M84 76 Q98 70 100 56', stroke: COAT, w: 6 },
  // 소독 스프레이
  { d: rrect(94, 34, 13, 22, 3), fill: COAT, stroke: INK, w: 2.5 },
  { d: rrect(96, 27, 9, 8, 1.5), fill: RED, stroke: INK, w: 2.5 },
  { d: line(105, 29, 111, 29), stroke: INK, w: 2.5 },
  { d: line(97, 44, 104, 44), stroke: RED, w: 2.5 },
  { d: circle(100, 57, 5), fill: SKIN, stroke: INK, w: 2.5 },
  // 머리
  { d: circle(60, 38, 25), fill: SKIN, stroke: INK, w: 3 },
  { d: 'M35 38 Q34 13 60 12 Q86 13 85 36 Q76 24 62 26 Q54 20 46 27 Q40 30 35 38 Z', fill: HAIR, stroke: INK, w: 3 },
  // 안경
  { d: circle(50, 42, 7.5), fill: '#FFFFFF', fop: 0.55, stroke: INK, w: 2.5 },
  { d: circle(70, 42, 7.5), fill: '#FFFFFF', fop: 0.55, stroke: INK, w: 2.5 },
  { d: line(57.5, 42, 62.5, 42), stroke: INK, w: 2.5 },
  { d: circle(50, 43, 2.4), fill: INK },
  { d: circle(70, 43, 2.4), fill: INK },
  // 볼·입
  { d: ellipse(41, 52, 4, 2.5), fill: '#FF8FA8', op: 0.7 },
  { d: ellipse(79, 52, 4, 2.5), fill: '#FF8FA8', op: 0.7 },
  { d: 'M54 54 Q60 60 66 54', stroke: INK, w: 2.5 },
];

const shapes = (shadow: boolean) => (shadow ? [SHADOW, ...BODY] : BODY);

function toSvg(list: Shape[]): string {
  const parts = list.map((s) => `<path d="${s.d}" fill="${s.fill ?? 'none'}"`
    + (s.fop != null ? ` fill-opacity="${s.fop}"` : '')
    + (s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.w ?? 1}" stroke-linecap="round" stroke-linejoin="round"` : '')
    + (s.op != null ? ` opacity="${s.op}"` : '')
    + '/>');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PHARMACIST_W} ${PHARMACIST_H}">${parts.join('')}</svg>`;
}

/** 약사님 그림(data URL). 바닥 그림자 포함 */
export function pharmacistUrl(shadow = true): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toSvg(shapes(shadow)))}`;
}

/** 캔버스에 약사님을 (0,0)~(w,h) 크기로 그린다. Phaser 텍스처처럼 바로(동기로) 그려야 할 때 */
export function drawPharmacist(ctx: CanvasRenderingContext2D, w: number, h: number, shadow = false) {
  drawShapes(ctx, shapes(shadow), w / PHARMACIST_W, h / PHARMACIST_H);
}

/*
 * 슬라이드 자세(가로 160 × 세로 80, 땅 높이 y=74): 몸을 뒤로 젖히고 다리를 앞으로 쭉 뻗어 미끄러진다.
 * 달리기 장면에서는 슬라이드 동안 몸체가 가로로 넓고 낮아지므로(가로 ×1.25, 세로 ×0.55),
 * 이 그림을 원래 텍스처 칸에 늘려 그려 두면 화면에서는 제 비율로 보인다.
 */
export const SLIDE_W = 160;
export const SLIDE_H = 80;

const SLIDE: Shape[] = [
  // 뒤로 남는 속도선
  { d: line(2, 44, 18, 44), stroke: '#BDBDBD', w: 3 },
  { d: line(6, 56, 20, 56), stroke: '#BDBDBD', w: 3 },
  // 뒤쪽 팔(땅 짚기)
  { d: 'M46 44 Q36 58 30 70', stroke: INK, w: 11 },
  { d: 'M46 44 Q36 58 30 70', stroke: COAT, w: 6 },
  { d: circle(30, 71, 4.5), fill: SKIN, stroke: INK, w: 2.5 },
  // 다리(앞으로 쭉)
  { d: 'M72 62 L120 66', stroke: INK, w: 15 },
  { d: 'M72 62 L120 66', stroke: PANTS, w: 9 },
  { d: 'M70 54 L116 58', stroke: INK, w: 15 },
  { d: 'M70 54 L116 58', stroke: PANTS, w: 9 },
  { d: rrect(116, 52, 14, 9, 4), fill: INK },
  { d: rrect(120, 60, 14, 9, 4), fill: INK },
  // 가운(뒤로 젖힌 몸 + 휘날리는 자락)
  { d: 'M40 34 Q50 26 62 32 L86 60 Q74 72 54 70 L22 70 L30 58 Z', fill: COAT, stroke: INK, w: 3 },
  { d: 'M50 32 L58 46 L64 34 Z', fill: SHADE, stroke: INK, w: 2.5 },
  // 명찰
  { d: rrect(62, 48, 11, 8, 2), fill: COAT, stroke: INK, w: 2 },
  { d: 'M66.5 49.5 h2 v2 h2 v2 h-2 v2 h-2 v-2 h-2 v-2 h2 Z', fill: RED },
  // 앞쪽 팔(스프레이 들고 앞으로)
  { d: 'M58 38 Q70 34 80 28', stroke: INK, w: 11 },
  { d: 'M58 38 Q70 34 80 28', stroke: COAT, w: 6 },
  { d: rrect(78, 10, 11, 17, 3), fill: COAT, stroke: INK, w: 2.5 },
  { d: rrect(80, 4, 7, 7, 1.5), fill: RED, stroke: INK, w: 2.5 },
  { d: line(87, 6, 92, 6), stroke: INK, w: 2.5 },
  { d: circle(82, 28, 4.5), fill: SKIN, stroke: INK, w: 2.5 },
  // 머리
  { d: circle(40, 24, 18), fill: SKIN, stroke: INK, w: 3 },
  { d: 'M22 26 Q20 5 40 5 Q60 5 58 22 Q50 14 41 16 Q30 13 22 26 Z', fill: HAIR, stroke: INK, w: 3 },
  // 안경(앞을 본다)
  { d: circle(37, 27, 5.5), fill: '#FFFFFF', fop: 0.55, stroke: INK, w: 2.2 },
  { d: circle(51, 27, 5.5), fill: '#FFFFFF', fop: 0.55, stroke: INK, w: 2.2 },
  { d: line(42.5, 27, 45.5, 27), stroke: INK, w: 2.2 },
  { d: circle(38.5, 27.5, 1.9), fill: INK },
  { d: circle(52.5, 27.5, 1.9), fill: INK },
  { d: ellipse(30, 34, 3, 2), fill: '#FF8FA8', op: 0.7 },
  { d: 'M42 35 Q46 39 51 35', stroke: INK, w: 2.2 },
];

function drawShapes(ctx: CanvasRenderingContext2D, list: Shape[], sx: number, sy: number) {
  ctx.save();
  ctx.scale(sx, sy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of list) {
    const p = new Path2D(s.d);
    if (s.fill) {
      ctx.globalAlpha = (s.op ?? 1) * (s.fop ?? 1);
      ctx.fillStyle = s.fill;
      ctx.fill(p);
    }
    if (s.stroke) {
      ctx.globalAlpha = s.op ?? 1;
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.w ?? 1;
      ctx.stroke(p);
    }
  }
  ctx.restore();
}

/** 슬라이드 자세를 (0,0)~(w,h) 칸에 늘려 그린다 */
export function drawPharmacistSlide(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawShapes(ctx, SLIDE, w / SLIDE_W, h / SLIDE_H);
}

/** 슬라이드 자세 그림(data URL, 제 비율) */
export function pharmacistSlideUrl(): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toSvg(SLIDE).replace(`0 0 ${PHARMACIST_W} ${PHARMACIST_H}`, `0 0 ${SLIDE_W} ${SLIDE_H}`))}`;
}

/*
 * 바구니 자세(약 바구니 게임): 두 팔을 올려 머리 위 바구니를 잡고 있다.
 * 몸은 기본 그림을 아래로 34만큼 내려 그리고, 그 위에 바구니를 얹는다. 크기 120 × 174.
 */
export const BASKET_W = 120;
export const BASKET_H = 174;
const BASKET_DY = 34;
const WOOD = '#E9C891';
const WOOD_DARK = '#C99B57';

const BASKET_POSE: Shape[] = [
  ...BODY.slice(0, 9), // 다리·가운·옷깃·명찰
  // 두 팔(위로)
  { d: 'M38 74 Q20 52 30 18', stroke: INK, w: 11 },
  { d: 'M38 74 Q20 52 30 18', stroke: COAT, w: 6 },
  { d: 'M82 74 Q100 52 90 18', stroke: INK, w: 11 },
  { d: 'M82 74 Q100 52 90 18', stroke: COAT, w: 6 },
  ...BODY.slice(19), // 머리·안경·얼굴
  // 바구니(머리 위)
  { d: 'M16 -16 L104 -16 L94 16 L26 16 Z', fill: WOOD, stroke: INK, w: 3 },
  { d: line(22, -6, 98, -6), stroke: WOOD_DARK, w: 2.5 },
  { d: line(25, 5, 95, 5), stroke: WOOD_DARK, w: 2.5 },
  { d: line(40, -16, 44, 16), stroke: WOOD_DARK, w: 2 },
  { d: line(60, -16, 60, 16), stroke: WOOD_DARK, w: 2 },
  { d: line(80, -16, 76, 16), stroke: WOOD_DARK, w: 2 },
  { d: rrect(10, -24, 100, 10, 5), fill: WOOD_DARK, stroke: INK, w: 3 },
  // 바구니 잡은 손
  { d: circle(28, 14, 5.5), fill: SKIN, stroke: INK, w: 2.5 },
  { d: circle(92, 14, 5.5), fill: SKIN, stroke: INK, w: 2.5 },
];

/** 바구니 인 약사님(data URL). 바구니 입구가 그림 위쪽 약 6%(y≈10/174) */
export function pharmacistBasketUrl(): string {
  const parts = toSvg(BASKET_POSE)
    .replace(`viewBox="0 0 ${PHARMACIST_W} ${PHARMACIST_H}">`, `viewBox="0 0 ${BASKET_W} ${BASKET_H}"><g transform="translate(0 ${BASKET_DY})">`)
    .replace('</svg>', '</g></svg>');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(parts)}`;
}
