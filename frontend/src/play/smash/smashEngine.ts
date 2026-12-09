import { seededRandom } from '../rng';

/**
 * 세균 팡팡 규칙(화면과 무관한 순수 계산). 서버 ScoreRules.SMASH_* 와 같은 값.
 * 왼쪽·오른쪽 두 줄로 떨어지는 것들이 아래 선에 닿는 순간 ← → 를 누른다.
 * 세균(·황금 세균)은 때리고, 비타민 캡슐도 때리면 먹는다(목숨 +1). 세균을 놓치면 목숨 −1.
 * 폭탄은 누르면 안 된다(누르면 목숨 −1, 그냥 보내면 괜찮다). 줄줄이(짧은 간격으로, 더 빨리 쏟아지는 세균)도 나온다.
 */
export const START_LIVES = 3;
export const POINTS = { perfect: 20, good: 10, gold: 50, vitamin: 5 } as const;
/**
 * 판정 폭: 선에 닿는 순간과의 차이(ms).
 * early: 이보다 일찍(good 밖, early 안) 누르면 '너무 빨라요' 실수로 그 세균을 놓친 것과 같다(마구 누르기 방지).
 */
export const WINDOW = { perfect: 65, good: 135, early: 240 } as const;
/** 같이 누르기(두 줄 동시) 나오기 시작하는 시각 */
export const PAIR_FROM_MS = 5_000;
/** 줄줄이가 나오기 시작하는 시각 */
export const BURST_FROM_MS = 9_000;
/** 폭탄이 나오기 시작하는 시각 */
export const BOMB_FROM_MS = 7_000;
/** 줄줄이 안의 최소 간격(서버 평균 간격 상한 150ms보다 넓게) */
export const BURST_MIN_GAP_MS = 170;
/** 줄줄이 세균은 보통보다 이만큼 빨리 떨어진다 */
export const BURST_SPEEDUP = 1.5;
/** 줄줄이 세균이 떨어지는 가장 짧은 시간 */
export const BURST_MIN_FALL_MS = 340;

export type Lane = 0 | 1;
export type FallKind = 'germ' | 'gold' | 'vitamin' | 'bomb';

export interface Fall {
  /** 선에 닿는 시각(판 시작 뒤 ms) */
  hitAt: number;
  /** 위에서 선까지 떨어지는 데 걸리는 시간 */
  fallMs: number;
  lane: Lane;
  kind: FallKind;
  /** 같이 누르기: 같은 시각 반대 줄에도 세균이 있어 ← → 를 함께 눌러야 한다 */
  pair?: boolean;
  /** 줄줄이 묶음의 첫 번째(화면에 '줄줄이!' 표시) */
  burstStart?: boolean;
  /** 줄줄이 묶음에 속함(보통보다 빨리 떨어진다) */
  burst?: boolean;
}

/** 12초마다 한 단계씩 빨라진다(눈에 띄게 계단식으로) */
export const SPEED_STEP_MS = 12_000;
export function speedLevel(tMs: number): number {
  return Math.floor(Math.max(0, tMs) / SPEED_STEP_MS);
}
/** 단계마다 간격 ×0.86(650 → 240ms), 떨어지는 시간 ×0.84(1350 → 480ms) */
export function gapAt(tMs: number): number {
  return Math.max(240, 650 * 0.86 ** speedLevel(tMs));
}
export function fallMsAt(tMs: number): number {
  return Math.max(480, 1350 * 0.84 ** speedLevel(tMs));
}
/** 같이 누르기 확률: 14%에서 단계마다 +3.5%(최대 30%) */
export function pairChanceAt(tMs: number): number {
  return tMs < PAIR_FROM_MS ? 0 : Math.min(0.3, 0.14 + speedLevel(tMs) * 0.035);
}
/** 줄줄이 확률: 7%에서 단계마다 +2.5%(최대 20%) */
export function burstChanceAt(tMs: number): number {
  return tMs < BURST_FROM_MS ? 0 : Math.min(0.2, 0.07 + speedLevel(tMs) * 0.025);
}
/** 폭탄 확률: 8%에서 단계마다 +2%(최대 18%) */
export function bombChanceAt(tMs: number): number {
  return tMs < BOMB_FROM_MS ? 0 : Math.min(0.18, 0.08 + speedLevel(tMs) * 0.02);
}

/**
 * 떨어지는 순서(시드로 재현).
 * - 같이 누르기: 5초 뒤부터 두 줄 같은 시각 세균 둘(띠로 이어짐)
 * - 줄줄이: 9초 뒤부터 3~6개가 짧은 간격으로, 보통보다 1.5배 빨리 떨어진다(한 줄 연속·번갈아·섞어서)
 * - 폭탄: 7초 뒤부터. 20초 뒤에는 '함정'(한 줄은 세균, 반대 줄은 폭탄이 같은 시각)도 나온다
 */
export function buildFalls(seed: number, count = 1200): Fall[] {
  const rand = seededRandom(seed ^ 0x51ed270b);
  const list: Fall[] = [];
  let t = 1_800;
  const push = (f: Fall) => { if (list.length < count) list.push(f); };
  while (list.length < count) {
    const lane: Lane = rand() < 0.5 ? 0 : 1;
    const fallMs = Math.round(fallMsAt(t));
    const r = rand();
    const pairC = pairChanceAt(t);
    const burstC = burstChanceAt(t);
    if (r < pairC && list.length + 2 <= count) {
      // 같이 누르기: 두 줄 모두 세균, 같은 시각
      const at = { hitAt: Math.round(t), fallMs, kind: 'germ' as const, pair: true };
      push({ ...at, lane: 0 });
      push({ ...at, lane: 1 });
      t += gapAt(t) * 1.25; // 같이 누른 뒤엔 한숨 돌리게
      continue;
    }
    if (r < pairC + burstC) {
      // 줄줄이: 단계가 오를수록 길어진다(3~6개). 위에서 쏟아지듯 더 빨리 떨어진다
      const n = Math.min(6, 3 + Math.floor(rand() * (2 + speedLevel(t) / 2)));
      const step = Math.max(BURST_MIN_GAP_MS, gapAt(t) * 0.55);
      const burstFall = Math.max(BURST_MIN_FALL_MS, Math.round(fallMs / BURST_SPEEDUP));
      const pattern = rand(); // <0.4 한 줄 연속, <0.75 번갈아, 나머지 섞어서
      let ln: Lane = lane;
      for (let k = 0; k < n; k++) {
        if (k > 0) ln = pattern < 0.4 ? ln : pattern < 0.75 ? ((1 - ln) as Lane) : rand() < 0.5 ? 0 : 1;
        push({ hitAt: Math.round(t + k * step), fallMs: burstFall, lane: ln, kind: 'germ', burst: true, burstStart: k === 0 });
      }
      t += (n - 1) * step + gapAt(t) * 1.4; // 줄줄이 뒤엔 한숨
      continue;
    }
    const bombC = bombChanceAt(t);
    const b = rand();
    if (b < bombC) {
      if (t >= 20_000 && b < bombC * 0.4 && list.length + 2 <= count) {
        // 함정: 같은 시각, 한 줄은 세균 · 반대 줄은 폭탄(둘 다 누르면 펑)
        const at = { hitAt: Math.round(t), fallMs };
        push({ ...at, lane, kind: 'germ' });
        push({ ...at, lane: (1 - lane) as Lane, kind: 'bomb' });
      } else {
        push({ hitAt: Math.round(t), fallMs, lane, kind: 'bomb' });
      }
      t += gapAt(t) * (0.9 + rand() * 0.4);
      continue;
    }
    push({ hitAt: Math.round(t), fallMs, lane, kind: pickKind(rand, t) });
    t += gapAt(t) * (0.85 + rand() * 0.4);
  }
  return list;
}

function pickKind(rand: () => number, t: number): FallKind {
  const r = rand();
  if (r < 0.06) return 'gold';
  if (t > 8_000 && r < 0.16) return 'vitamin';
  return 'germ';
}

export type Judge = 'perfect' | 'good';

/** 누른 시각과 선에 닿는 시각의 차이로 판정. 폭(good) 밖이면 null */
export function judge(diffMs: number): Judge | null {
  const d = Math.abs(diffMs);
  if (d <= WINDOW.perfect) return 'perfect';
  if (d <= WINDOW.good) return 'good';
  return null;
}

/**
 * 이 줄에서 지금 누르면 맞는 것: 아직 처리 안 됐고, 판정 폭 안에 있는 것 중 선에 가장 가까운 것.
 * done은 이미 처리된(맞힘·놓침·받음) 번호.
 */
export function targetFor(falls: Fall[], done: Set<number>, lane: Lane, tMs: number): number {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < falls.length; i++) {
    const f = falls[i];
    if (f.hitAt - tMs > WINDOW.good) break; // 뒤는 더 늦게 온다
    if (done.has(i) || f.lane !== lane) continue;
    const d = Math.abs(f.hitAt - tMs);
    if (d <= WINDOW.good && d < bestD) { best = i; bestD = d; }
  }
  return best;
}

/**
 * 너무 일찍 누른 것: 판정 폭(good) 밖이지만 early 안에서 곧 닿을 것(폭탄 제외).
 * 이걸 누르면 그 세균은 '너무 빨라요'로 놓친 것이 된다.
 */
export function earlyFor(falls: Fall[], done: Set<number>, lane: Lane, tMs: number): number {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < falls.length; i++) {
    const f = falls[i];
    const d = f.hitAt - tMs;
    if (d > WINDOW.early) break;
    if (done.has(i) || f.lane !== lane || f.kind === 'bomb' || d <= WINDOW.good) continue;
    if (d < bestD) { best = i; bestD = d; }
  }
  return best;
}

export interface SmashTally {
  perfect: number;
  good: number;
  gold: number;
  vitamins: number;
}

export function smashScore(t: SmashTally): number {
  return t.perfect * POINTS.perfect + t.good * POINTS.good + t.gold * POINTS.gold + t.vitamins * POINTS.vitamin;
}
