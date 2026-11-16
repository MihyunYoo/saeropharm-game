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
