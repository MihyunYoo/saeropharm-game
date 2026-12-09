import { seededRandom } from '../rng';

/**
 * 약 바구니 규칙(화면과 무관한 순수 계산). 서버 ScoreRules.BASKET_* 와 같은 값.
 * 약사님이 머리에 인 바구니로 떨어지는 약을 받고, 세균은 피한다.
 * 목숨은 2개로 시작하고 하트를 받으면 +1(최대 5). 세균을 받으면 −1. 20초마다 스테이지가 올라 빨라진다.
 */
export const START_LIVES = 2;
export const MAX_LIVES = 5;
export const POINTS = { pill: 10, gold: 30 } as const;
export const STAGE_MS = 20_000;
/** 바구니로 받는 가로 폭(판 너비 대비, 가운데에서 양옆으로) */
export const CATCH_HALF = 0.12;
/** 떨어지는 자리(판 너비 대비 가운데 x): 다섯 줄 */
export const COLUMNS = [0.1, 0.3, 0.5, 0.7, 0.9] as const;

export type DropKind = 'pill' | 'gold' | 'germ' | 'heart';

export interface Drop {
  /** 위에 나타나는 시각(판 시작 뒤 ms) */
  at: number;
  /** 위에서 바닥까지 떨어지는 데 걸리는 시간 */
  fallMs: number;
  /** 가로 위치(0~1) */
  x: number;
  kind: DropKind;
}

export function stageAt(tMs: number): number {
  return Math.floor(Math.max(0, tMs) / STAGE_MS);
}
/** 스테이지마다 떨어지는 시간 ×0.88(2600 → 900ms) */
export function fallMsAt(tMs: number): number {
  return Math.max(900, Math.round(2600 * 0.88 ** stageAt(tMs)));
}
/** 스테이지마다 나오는 간격 ×0.9(720 → 300ms) */
export function gapAt(tMs: number): number {
  return Math.max(300, 720 * 0.9 ** stageAt(tMs));
}
/** 세균 비율: 처음 25%, 스테이지마다 +3%(최대 45%) */
export function germRateAt(tMs: number): number {
  return Math.min(0.45, 0.25 + stageAt(tMs) * 0.03);
}

/** 떨어지는 순서(시드로 재현). 하트는 18~26초마다 하나 */
export function buildDrops(seed: number, count = 1500): Drop[] {
  const rand = seededRandom(seed ^ 0x2b1c7e55);
  const list: Drop[] = [];
  let t = 1_200;
  let nextHeart = 18_000 + rand() * 8_000;
  let lastCol = 2;
  while (list.length < count) {
    // 바로 옆 줄로만 너무 몰리지 않게, 직전 자리와 다른 줄을 고른다
    let col = Math.floor(rand() * COLUMNS.length);
    if (col === lastCol) col = (col + 1 + Math.floor(rand() * (COLUMNS.length - 1))) % COLUMNS.length;
    lastCol = col;
    let kind: DropKind;
    if (t >= nextHeart) {
      kind = 'heart';
      nextHeart = t + 18_000 + rand() * 8_000;
    } else {
      const r = rand();
      kind = r < germRateAt(t) ? 'germ' : r < germRateAt(t) + 0.06 ? 'gold' : 'pill';
    }
    list.push({ at: Math.round(t), fallMs: fallMsAt(t), x: COLUMNS[col], kind });
    t += gapAt(t) * (0.85 + rand() * 0.35);
  }
  return list;
}

/** 바구니(가운데 x)로 받을 수 있는 자리인가 */
export function inBasket(dropX: number, basketX: number): boolean {
  return Math.abs(dropX - basketX) <= CATCH_HALF;
}

export interface BasketTally {
  pills: number;
  golds: number;
  hearts: number;
}

export function basketScore(t: BasketTally): number {
  return t.pills * POINTS.pill + t.golds * POINTS.gold;
}
