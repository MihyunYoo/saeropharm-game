import { seededRandom } from '../rng';

/**
 * 알약 합치기 단계. 같은 단계 둘이 닿으면 다음 단계 하나가 된다.
 * 서버 ScoreRules.MERGE_POINTS와 점수가 같아야 한다.
 */
export interface PillTier {
  name: string;
  radius: number;
  /** 왼쪽·오른쪽 반쪽 색(같으면 정제, 다르면 캡슐) */
  colors: [number, number];
  style: 'tablet' | 'capsule' | 'softgel' | 'gold';
}

export const TIERS: PillTier[] = [
  { name: '미니 정제', radius: 14, colors: [0xffffff, 0xffffff], style: 'tablet' },
  { name: '당의정', radius: 19, colors: [0xf7a8c4, 0xf7a8c4], style: 'tablet' },
  { name: '연질캡슐', radius: 25, colors: [0xffd45c, 0xffd45c], style: 'softgel' },
  { name: '경질캡슐', radius: 31, colors: [0x5aa9e6, 0xffffff], style: 'capsule' },
  { name: '장용정', radius: 38, colors: [0xf59b42, 0xf59b42], style: 'tablet' },
  { name: '발포정', radius: 46, colors: [0x9fe0b8, 0x9fe0b8], style: 'tablet' },
  { name: '츄어블정', radius: 55, colors: [0xb48be6, 0xb48be6], style: 'tablet' },
  { name: '빅 캡슐', radius: 64, colors: [0xe8584f, 0xfff4d1], style: 'capsule' },
  { name: '서방정', radius: 74, colors: [0x2e9479, 0x2e9479], style: 'tablet' },
  { name: '새로 캡슐', radius: 86, colors: [0xffcf4a, 0xf2b705], style: 'gold' },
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

export interface MergeTally {
  score: number;
  drops: number;
  merges: number;
  maxTier: number;
}
