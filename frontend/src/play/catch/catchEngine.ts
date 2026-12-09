import { seededRandom } from '../rng';

/** 서버 ScoreRules와 같은 값이어야 한다. */
export const CATCH_DURATION_MS = 30_000;
export const POINTS = { normal: 10, special: 50, sleepyPenalty: 5 } as const;
export const SPECIAL_VISIBLE_MS = 600;

export type FriendKind = 'normal' | 'sleepy' | 'special';

export interface Spawn {
  atMs: number;
  hole: number;
  kind: FriendKind;
  visibleMs: number;
}

export interface CatchTally {
  hits: number;
  specialHits: number;
  sleepyHits: number;
}

/**
 * 한 판의 등장 계획. 시간이 갈수록 더 자주, 더 짧게 나온다.
 * 특별한 친구는 서버가 정한 시각·구멍에 끼워 넣는다(서버가 개수를 검증한다).
 */
export function buildSchedule(seed: number, specials: { atMs: number; hole: number }[]): Spawn[] {
  const rand = seededRandom(seed);
  const spawns: Spawn[] = [];
  const busyUntil = new Array<number>(9).fill(0);
  for (const s of specials) {
    spawns.push({ atMs: s.atMs, hole: s.hole, kind: 'special', visibleMs: SPECIAL_VISIBLE_MS });
    busyUntil[s.hole] = Math.max(busyUntil[s.hole], s.atMs + SPECIAL_VISIBLE_MS);
  }
  let t = 600;
  while (t < CATCH_DURATION_MS - 400) {
    const progress = t / CATCH_DURATION_MS;
    const interval = 900 - 450 * progress; // 900ms → 450ms
    const visible = 1100 - 500 * progress; // 1.1초 → 0.6초
    const free = [...Array(9).keys()].filter((h) => busyUntil[h] <= t
      && !specials.some((s) => s.hole === h && s.atMs < t + visible && s.atMs + SPECIAL_VISIBLE_MS > t));
    if (free.length > 0) {
      const hole = free[Math.floor(rand() * free.length)];
      const kind: FriendKind = rand() < 0.15 ? 'sleepy' : 'normal';
      const v = Math.min(visible, CATCH_DURATION_MS - t);
      spawns.push({ atMs: Math.round(t), hole, kind, visibleMs: Math.round(v) });
      busyUntil[hole] = t + v + 150;
    }
    t += interval * (0.8 + rand() * 0.4);
  }
  return spawns.sort((a, b) => a.atMs - b.atMs);
}

/** 지금 그 구멍에 보이는(아직 안 잡힌) 친구의 번호. 없으면 -1. */
/** 누를 때만: 친구가 막 들어가는 순간(내려가는 모습이 보이는 동안)도 잡힌 걸로 쳐 준다 */
export const TAP_GRACE_MS = 150;

export function visibleAt(spawns: Spawn[], hit: Set<number>, hole: number, tMs: number, graceMs = 0): number {
  for (let i = 0; i < spawns.length; i++) {
    const s = spawns[i];
    if (s.hole === hole && !hit.has(i) && tMs >= s.atMs && tMs < s.atMs + s.visibleMs + graceMs) {
      return i;
    }
  }
  return -1;
}

export function tally(spawns: Spawn[], hit: Set<number>): CatchTally {
  const t: CatchTally = { hits: 0, specialHits: 0, sleepyHits: 0 };
  for (const i of hit) {
    const kind = spawns[i].kind;
    if (kind === 'normal') t.hits++;
    else if (kind === 'special') t.specialHits++;
    else t.sleepyHits++;
  }
  return t;
}

export function score(t: CatchTally): number {
  return Math.max(0, t.hits * POINTS.normal + t.specialHits * POINTS.special - t.sleepyHits * POINTS.sleepyPenalty);
}
