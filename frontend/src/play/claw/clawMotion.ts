/** 인형뽑기 움직임 계산(순수 함수). */

/** 집게의 가로 위치: 왼쪽 끝에서 시작해 반 주기에 오른쪽 끝, 한 주기에 다시 왼쪽(삼각파). */
export function clawX(tMs: number, left: number, right: number, periodMs = 1500): number {
  const phase = (((tMs % periodMs) + periodMs) % periodMs) / periodMs;
  const span = right - left;
  return phase < 0.5 ? left + span * phase * 2 : right - span * (phase - 0.5) * 2;
}

export interface DropTimeline {
  lowerMs: number;
  grabMs: number;
  liftMs: number;
  toChuteMs: number;
}

/** 버튼을 누른 뒤 연출 단계별 시간. 합은 totalMs. */
export function dropTimeline(totalMs = 3000): DropTimeline {
  const lowerMs = Math.round(totalMs * 0.35);
  const grabMs = Math.round(totalMs * 0.15);
  const liftMs = Math.round(totalMs * 0.25);
  return { lowerMs, grabMs, liftMs, toChuteMs: totalMs - lowerMs - grabMs - liftMs };
}

/**
 * 버튼을 누른 뒤의 집게 연출 단계. 순서대로 진행하고, 서버 응답이 늦으면 grab 끝에서 기다린다.
 * lower: 벌린 채 내려감 → grab: 오므려 캡슐을 집음("잡았다!") → lift: 들고 올라감
 * → carry: 출구 위로 이동 → release: 벌려서 출구로 떨어뜨림("획득!")
 */
export const GRAB_STEPS = [
  { name: 'lower', ms: 900 },
  { name: 'grab', ms: 450 },
  { name: 'lift', ms: 700 },
  { name: 'carry', ms: 800 },
  { name: 'release', ms: 600 },
] as const;

export type GrabStage = (typeof GRAB_STEPS)[number]['name'];

/** 집게 벌어진 정도(0 = 오므림, 1 = 활짝). 대기 중에는 살짝 벌린 상태. */
export function armSpread(stage: GrabStage | 'idle', p: number): number {
  const q = Math.min(1, Math.max(0, p));
  switch (stage) {
    case 'idle': return 0.35;
    case 'lower': return 0.35 + 0.65 * q;
    case 'grab': return 1 - q;
    case 'lift':
    case 'carry': return 0;
    case 'release': return q;
  }
}

/** 집게 아래에서 집을 캡슐: 집게 x에서 가로 34px 안의 가장 위쪽 캡슐, 없으면 가장 가까운 캡슐. */
export function pickCapsule(capsules: { x: number; y: number }[], x: number): number {
  let best = -1;
  for (let i = 0; i < capsules.length; i++) {
    const c = capsules[i];
    if (Math.abs(c.x - x) <= 34 && (best < 0 || c.y < capsules[best].y)) {
      best = i;
    }
  }
  if (best >= 0) return best;
  for (let i = 0; i < capsules.length; i++) {
    if (best < 0 || Math.abs(capsules[i].x - x) < Math.abs(capsules[best].x - x)) {
      best = i;
    }
  }
  return best;
}

/** 집게 바로 아래(가로로 가장 가까운) 캡슐 번호. 누르는 순간 이 캡슐을 집는다. */
export function capsuleUnder(xs: number[], clawX: number): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) {
    if (Math.abs(xs[i] - clawX) < Math.abs(xs[best] - clawX)) best = i;
  }
  return best;
}

/** 뽑기 요청 id(같은 요청 재시도 시 중복 차감 방지). */
export function newRequestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** 등급별 캡슐 색. */
export const RARITY_COLOR: Record<string, number> = {
  COMMON: 0x6fcfb4,
  RARE: 0xa98be0,
  LEGEND: 0xf2b705,
};
