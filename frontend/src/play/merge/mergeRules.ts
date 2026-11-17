import { seededRandom } from '../rng';

/**
 * 알약 합치기 단계. 같은 단계 둘이 닿으면 다음 단계 하나가 된다.
 * 모양이 단계마다 달라진다(작은 정제 → 긴 정제 → 캡슐 → 약봉투 → 시럽병 → 알약병 …).
 * 서버 ScoreRules.MERGE_POINTS와 점수가 같아야 한다.
 */
export type PillStyle =
  | 'tablet' | 'scored' | 'oval' | 'softgel' | 'capsule' | 'fizz' | 'sachet' | 'syrup' | 'jar' | 'gold';

export interface PillTier {
  name: string;
  style: PillStyle;
  /** 물리 몸체: 원(지름 = w) 또는 둥근 사각형 */
  shape: 'circle' | 'rect';
  w: number;
  h: number;
  /** 둥근 사각형 모서리 반지름 */
  corner: number;
  colors: [number, number];
}

/** 단계가 오를 때마다 가로·세로가 모두 커진다(약 1.2~1.4배). 모양은 바뀌어도 "커진다"가 눈에 보이게. */
export const TIERS: PillTier[] = [
  { name: '미니 정제', style: 'tablet', shape: 'circle', w: 24, h: 24, corner: 0, colors: [0xffffff, 0xffffff] },
  { name: '분할 정제', style: 'scored', shape: 'circle', w: 32, h: 32, corner: 0, colors: [0xf7a8c4, 0xf7a8c4] },
  { name: '긴 정제', style: 'oval', shape: 'rect', w: 46, h: 34, corner: 17, colors: [0x9fd3f2, 0x9fd3f2] },
  { name: '연질캡슐', style: 'softgel', shape: 'rect', w: 56, h: 42, corner: 21, colors: [0xffd45c, 0xf2b705] },
  { name: '투톤 캡슐', style: 'capsule', shape: 'rect', w: 70, h: 48, corner: 24, colors: [0xe8584f, 0xfff4d1] },
  { name: '발포정', style: 'fizz', shape: 'circle', w: 76, h: 76, corner: 0, colors: [0x9fe0b8, 0xd8f5e3] },
  { name: '약봉투', style: 'sachet', shape: 'rect', w: 94, h: 84, corner: 10, colors: [0xffffff, 0x2e9479] },
  { name: '시럽병', style: 'syrup', shape: 'rect', w: 104, h: 116, corner: 16, colors: [0xc0612b, 0xf3e3c3] },
  { name: '알약병', style: 'jar', shape: 'rect', w: 128, h: 140, corner: 18, colors: [0xf0a33a, 0xffffff] },
  { name: '새로 캡슐', style: 'gold', shape: 'rect', w: 184, h: 144, corner: 72, colors: [0xffcf4a, 0xf2b705] },
];

/** 인덱스 = 새로 만들어진 단계. 0단계는 떨어뜨리기만 하므로 0점. */
export const MERGE_POINTS = [0, 2, 5, 9, 14, 22, 32, 45, 62, 85];
export const TOP_TIER = TIERS.length - 1;
/** 마지막 단계 둘이 만나면 둘 다 사라지고 보너스 */
export const TOP_BONUS = 150;
/** 떨어뜨릴 수 있는 단계(작은 것 5종)와 비율 */
const DROP_WEIGHTS = [34, 28, 20, 12, 6];

export function dropSequence(seed: number): () => number {
  const rand = seededRandom(seed);
  const total = DROP_WEIGHTS.reduce((a, b) => a + b, 0);
  return () => {
    let r = rand() * total;
    for (let t = 0; t < DROP_WEIGHTS.length; t++) {
      r -= DROP_WEIGHTS[t];
      if (r < 0) return t;
    }
    return 0;
  };
}

/** 같은 단계 둘이 합쳐질 때의 결과: 새 단계(마지막이면 null)와 얻는 점수. */
export function mergeResult(tier: number): { next: number | null; points: number } {
  if (tier >= TOP_TIER) {
    return { next: null, points: TOP_BONUS };
  }
  return { next: tier + 1, points: MERGE_POINTS[tier + 1] };
}

/** 몸체 넓이(대략). 단계가 오를수록 커져야 한다. */
export function area(t: PillTier): number {
  return t.shape === 'circle' ? Math.PI * (t.w / 2) ** 2 : t.w * t.h - (4 - Math.PI) * t.corner ** 2;
}

export interface MergeTally {
  score: number;
  drops: number;
  merges: number;
  maxTier: number;
}
