import { seededRandom } from '../rng';

/**
 * 새로빵 굽기 규칙(화면과 무관한 순수 계산). 서버 ScoreRules.bake* 와 같은 값을 쓴다.
 * 틀에 반죽을 붓고 → 한 면이 익으면 뒤집고 → 다른 면도 익으면 꺼낸다.
 * 한 면의 익은 정도(doneness)는 0에서 시작해 SIDE_MS 동안 1.0이 된다.
 */
/** 기본 시간. 시계 아이템 +10초, 탄 빵·덜 익은 빵 −3초 */
export const BAKE_START_MS = 120_000;
export const CLOCK_BONUS_MS = 10_000;
export const MISS_PENALTY_MS = 3_000;
/** 시계가 나와 있는 시간 */
export const CLOCK_VISIBLE_MS = 3_500;
export const MOLDS = 6;
/** 한 면이 '딱 좋게'(1.0) 익는 데 걸리는 시간 */
export const SIDE_MS = 2_800;
/** 그대로 두면 이 정도에서 새카맣게 타 버린다 */
export const AUTO_BURN = 1.8;
export const POINTS = { perfect: 30, good: 15, burntPenalty: 10, order: 50 } as const;

/** 익은 정도 구간: 덜 익음 < 0.55 ≤ 좋음 < 0.8 ≤ 완벽 ≤ 1.15 < 좋음(진한) ≤ 1.45 < 탐 */
export const ZONE = { raw: 0.55, perfectFrom: 0.8, perfectTo: 1.15, burnt: 1.45 } as const;

export type SideGrade = 'raw' | 'good' | 'perfect' | 'burnt';
export type Filling = 'bean' | 'cream' | 'potato';
export const FILLINGS: Filling[] = ['bean', 'cream', 'potato'];
export const FILLING_NAME: Record<Filling, string> = { bean: '팥', cream: '슈크림', potato: '고구마' };

export function doneness(elapsedMs: number): number {
  return Math.max(0, elapsedMs) / SIDE_MS;
}

export function sideGrade(d: number): SideGrade {
  if (d < ZONE.raw) return 'raw';
  if (d < ZONE.perfectFrom) return 'good';
  if (d <= ZONE.perfectTo) return 'perfect';
  if (d <= ZONE.burnt) return 'good';
  return 'burnt';
}

/** 빵 하나의 등급: 한 면이라도 타면 탐, 덜 익으면 덜 익음, 두 면 모두 완벽해야 완벽 */
export function breadGrade(a: SideGrade, b: SideGrade): SideGrade {
  if (a === 'burnt' || b === 'burnt') return 'burnt';
  if (a === 'raw' || b === 'raw') return 'raw';
  if (a === 'perfect' && b === 'perfect') return 'perfect';
  return 'good';
}

/** 한 판의 길이(서버 ScoreRules.bakePlayMs 와 같은 공식) */
export function bakePlayMs(clocks: number, misses: number): number {
  return Math.max(0, BAKE_START_MS + clocks * CLOCK_BONUS_MS - misses * MISS_PENALTY_MS);
}

export interface ClockDrop {
  /** 판 시작 뒤 몇 ms에 나오는지 */
  atMs: number;
  /** 철판 위 위치(0~1 비율) */
  x: number;
  y: number;
}

/** 시계 아이템 등장 계획(시드로 재현). 15초부터 14~20초 간격 — 서버 상한(12초에 1개)보다 드물다 */
export function buildClocks(seed: number, untilMs = 600_000): ClockDrop[] {
  const rand = seededRandom(seed ^ 0x2c1b3c6d);
  const list: ClockDrop[] = [];
  for (let t = 15_000; t < untilMs; t += 14_000 + Math.floor(rand() * 6_000)) {
    list.push({ atMs: t, x: 0.15 + rand() * 0.7, y: 0.2 + rand() * 0.6 });
  }
  return list;
}

export interface BakeTally {
  perfect: number;
  good: number;
  raw: number;
  burnt: number;
  orders: number;
  clocks: number;
}

export function bakeScore(t: Pick<BakeTally, 'perfect' | 'good' | 'burnt' | 'orders'>): number {
  return Math.max(0, t.perfect * POINTS.perfect + t.good * POINTS.good + t.orders * POINTS.order
    - t.burnt * POINTS.burntPenalty);
}

export interface Order {
  filling: Filling;
  count: number;
}

/** 손님 주문 순서(시드로 재현). 처음엔 1~2개, 뒤로 갈수록 3개짜리도 나온다 */
export function buildOrders(seed: number, n = 40): Order[] {
  const rand = seededRandom(seed ^ 0x5bd1e995);
  const list: Order[] = [];
  let last: Filling | null = null;
  for (let i = 0; i < n; i++) {
    let f = FILLINGS[Math.floor(rand() * FILLINGS.length)];
    if (f === last && rand() < 0.6) f = FILLINGS[(FILLINGS.indexOf(f) + 1) % FILLINGS.length];
    last = f;
    const max = i < 2 ? 2 : 3;
    list.push({ filling: f, count: 1 + Math.floor(rand() * max) });
  }
  return list;
}

/** 꺼낸 빵이 지금 주문에 들어가는지: 소가 같고, 잘 구운 빵(좋음 이상)이어야 한다 */
export function fitsOrder(order: Order | undefined, filling: Filling, grade: SideGrade): boolean {
  return !!order && order.filling === filling && (grade === 'perfect' || grade === 'good');
}
