import { seededRandom } from '../rng';

/**
 * 새로 달리기 스테이지 데이터와 점수 규칙(순수 로직). 서버 ScoreRules.RUN_* 와 값이 같아야 한다.
 * 1스테이지는 손으로 만든 지도, 2스테이지부터는 시드로 만드는 지도(뒤로 갈수록 길고 세균·구멍이 많다).
 *
 * 지도 기호(한 칸 = 32px, 12줄):
 *   # 땅   = 벽돌 발판   ? 비타민 상자(아래에서 치면 비타민 1개)
 *   o 비타민(점수)   M 마스크(한 번 보호)   g 세균(밟으면 퇴치)
 *   T 시계(+10초)   H 특별 약봉투(목숨 +1)   S 스피드 물약(잠깐 빨리 달리기)
 *   B 낮은 막대(슬라이드로 밑을 지나가야 한다. 서서 닿으면 목숨 −1)
 *   P 시작 위치   F 약국 문(다음 스테이지로)
 */
export const STAGE_1: string[] = [
  "",
  "",
  "",
  "                                                                    ooHo",
  "                                                                    ==?=",
  "           oo oo    ooo                       oo o o",
  "           ==?==    ===        oooo           ==?=?=          oooo                  oo o       oo",
  "                           ooo ====      ooo     T      ooo   ====                  ==?=      o##",
  "                                         ###                                                  ###",
  "  P   ooo         g    B            Mg  ####    B   g       S     g       ogo            g   ####   g     F",
  "###########################   ##########################   #####################  ##############################",
  "###########################   ##########################   #####################  ##############################",
];

export const TILE = 32;
/** 기본 시간·목숨. 시계(T) +10초, 약봉투(H) 목숨 +1. 서버 ScoreRules.RUN_* 와 같은 값 */
export const START_TIME_MS = 120_000;
export const TIMER_BONUS_MS = 10_000;
export const START_LIVES = 3;
export const POINTS = { coin: 10, stomp: 30, clear: 300 } as const;
/** 스테이지 하나에 놓는 개수 상한(서버 상한보다 작게) */
export const STAGE_CAPS = { coins: 60, enemies: 20 } as const;

export type Cell = '#' | '=' | '?' | 'o' | 'M' | 'g' | 'T' | 'H' | 'S' | 'B' | 'P' | 'F' | ' ';

export interface StageLayout {
  cols: number;
  rows: number;
  solids: { c: number; r: number; kind: '#' | '=' | '?' }[];
  coins: { c: number; r: number }[];
  masks: { c: number; r: number }[];
  timers: { c: number; r: number }[];
  pouches: { c: number; r: number }[];
  speeds: { c: number; r: number }[];
  bars: { c: number; r: number }[];
  enemies: { c: number; r: number }[];
  start: { c: number; r: number };
  goal: { c: number; r: number };
}

/** 지도 문자열을 칸 목록으로 */
export function parseStage(rows: string[]): StageLayout {
  const cols = Math.max(...rows.map((r) => r.length));
  const out: StageLayout = { cols, rows: rows.length, solids: [], coins: [], masks: [], timers: [], pouches: [], speeds: [], bars: [], enemies: [],
    start: { c: 1, r: 9 }, goal: { c: cols - 2, r: 9 } };
  rows.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c] as Cell;
      if (ch === '#' || ch === '=' || ch === '?') out.solids.push({ c, r, kind: ch });
      else if (ch === 'o') out.coins.push({ c, r });
      else if (ch === 'M') out.masks.push({ c, r });
      else if (ch === 'T') out.timers.push({ c, r });
      else if (ch === 'H') out.pouches.push({ c, r });
      else if (ch === 'S') out.speeds.push({ c, r });
      else if (ch === 'B') out.bars.push({ c, r });
      else if (ch === 'g') out.enemies.push({ c, r });
      else if (ch === 'P') out.start = { c, r };
      else if (ch === 'F') out.goal = { c, r };
    }
  });
  return out;
}

/** 이 칸이 발판(밟을 수 있는 곳)인지 */
export function isSolid(rows: string[], c: number, r: number): boolean {
  const ch = rows[r]?.[c];
  return ch === '#' || ch === '=' || ch === '?';
}

/** 최종 점수(서버 ScoreRules.runScore 와 같은 공식): 비타민 + 밟기 + 깬 스테이지 */
export function runScore(coins: number, stomps: number, clears: number): number {
  return coins * POINTS.coin + stomps * POINTS.stomp + clears * POINTS.clear;
}

export interface RunTally {
  score: number;
  coins: number;
  stomps: number;
  /** 실제로 달린 시간(스테이지 사이 쉬는 시간 제외) */
  timeMs: number;
  clears: number;
  timers: number;
  pouches: number;
}

/** level번째 스테이지 지도(1부터) */
export function stageRows(level: number, seed: number): string[] {
  return level <= 1 ? STAGE_1 : buildStage(level, seed);
}

/**
 * 2스테이지부터 쓰는 지도 생성기. 같은 시드·단계면 같은 지도.
 * 땅 구간(발판·상자·계단·비타민·세균)과 구멍(점프 2~4칸)을 번갈아 놓고, 시계 1개를 꼭 넣는다.
 * 짝수 단계엔 특별 약봉투, 3의 배수 단계엔 마스크.
 */
export function buildStage(level: number, seed: number): string[] {
  const rand = seededRandom((seed ^ Math.imul(level, 0x9e3779b1)) >>> 0);
  const len = 96 + Math.min(level, 6) * 8;
  const g: string[][] = Array.from({ length: 12 }, () => Array<string>(len).fill(' '));
  const at = (c: number, r: number) => g[r]?.[c] ?? '#';
  const set = (c: number, r: number, ch: string) => { if (c >= 0 && c < len && r >= 0 && r < 12) g[r][c] = ch; };
  const ground = (c: number) => { set(c, 10, '#'); set(c, 11, '#'); };
  let coins = 0;
  let enemies = 0;
  const coin = (c: number, r: number) => {
    if (coins < STAGE_CAPS.coins && at(c, r) === ' ') { set(c, r, 'o'); coins++; }
  };

  for (let c = 0; c < 8; c++) ground(c);
  set(2, 9, 'P');
  const enemyChance = Math.min(0.8, 0.35 + level * 0.07);
  const barChance = Math.min(0.55, 0.2 + level * 0.05);
  const maxGap = level >= 3 ? 4 : 3;
  let c = 8;
  let lastGap = false;
  while (c < len - 16) {
    if (!lastGap && rand() < 0.28) {
      const w = 2 + Math.floor(rand() * (maxGap - 1));
      for (let i = 0; i < w; i++) coin(c + i, 7);
      c += w;
      lastGap = true;
      continue;
    }
    const w = 6 + Math.floor(rand() * 6);
    for (let i = 0; i < w; i++) ground(c + i);
    const f = rand();
    if (f < 0.4) {
      // 벽돌 발판 + 비타민 상자, 위에 비타민
      const pw = Math.min(w - 2, 3 + Math.floor(rand() * 3));
      const pr = rand() < 0.5 ? 6 : 7;
      for (let i = 0; i < pw; i++) set(c + 1 + i, pr, '=');
      if (coins < STAGE_CAPS.coins) { set(c + 1 + Math.floor(pw / 2), pr, '?'); coins++; }
      for (let i = 0; i < pw; i++) coin(c + 1 + i, pr - 1);
    } else if (f < 0.6) {
      // 계단 블록
      set(c + 2, 9, '#'); set(c + 3, 9, '#'); set(c + 3, 8, '#');
      coin(c + 3, 6);
    } else {
      for (let i = 1; i < Math.min(w - 1, 5); i++) coin(c + i, 8);
    }
    const ex = c + w - 2;
    let hasEnemy = false;
    if (enemies < STAGE_CAPS.enemies && rand() < enemyChance && at(ex, 9) === ' ' && at(ex, 8) === ' ') {
      set(ex, 9, 'g');
      enemies++;
      hasEnemy = true;
    }
    // 낮은 막대(슬라이드): 세균·계단과 떨어진 평평한 곳에. 뒤로 갈수록 자주
    const bx = c + 2 + Math.floor(rand() * Math.max(1, w - 6));
    const clear = [-1, 0, 1].every((d) => at(bx + d, 9) === ' ' && at(bx + d, 8) !== '#' && at(bx + d, 10) === '#')
      && (!hasEnemy || Math.abs(ex - bx) >= 3);
    if (clear && rand() < barChance) {
      set(bx, 9, 'B');
      if (at(bx, 8) === 'o') { set(bx, 8, ' '); coins--; }
    }
    c += w;
    lastGap = false;
  }
  for (; c < len; c++) ground(c);
  set(len - 4, 9, 'F');

  // 땅 위 빈 칸 찾기(from부터 오른쪽으로)
  const openAbove = (from: number, r: number) => {
    for (let x = Math.max(9, from); x < len - 6; x++) {
      if (at(x, 10) === '#' && at(x, 9) === ' ' && at(x, 8) === ' ' && at(x, r) === ' ') return x;
    }
    return -1;
  };
  const tx = openAbove(Math.floor(len * (0.3 + rand() * 0.3)), 7);
  if (tx > 0) set(tx, 7, 'T');
  // 스피드 물약: 앞쪽(10~30%)에 하나, 길이 긴 스테이지는 뒤쪽에 하나 더
  const sx = openAbove(Math.floor(len * (0.1 + rand() * 0.2)), 9);
  if (sx > 0) set(sx, 9, 'S');
  if (level >= 4) {
    const sx2 = openAbove(Math.floor(len * (0.65 + rand() * 0.15)), 9);
    if (sx2 > 0) set(sx2, 9, 'S');
  }
  if (level % 2 === 0) {
    // 약봉투: 가장 높은 벽돌 발판 위(없으면 공중)
    let hx = -1;
    let hr = -1;
    for (let x = Math.floor(len * 0.4); x < len - 6 && hx < 0; x++) {
      for (const r of [6, 7]) if (at(x, r) === '=' && at(x, r - 1) === ' ') { hx = x; hr = r - 1; }
    }
    if (hx < 0) { hx = openAbove(Math.floor(len * 0.6), 6); hr = 6; }
    if (hx > 0) set(hx, hr, 'H');
  }
  if (level % 3 === 0) {
    const mx = openAbove(Math.floor(len * 0.2), 9);
    if (mx > 0) set(mx, 9, 'M');
  }
  return g.map((row) => row.join('').replace(/\s+$/, ''));
}

/** 스피드 물약: 잠깐 더 빨리 달리고(대시), 그동안 부딪힌 세균은 튕겨 낸다 */
export const BOOST = { ms: 5_000, multiplier: 1.5 } as const;

/**
 * 자동 달리기 속도(px/초). 약사님은 저절로 앞으로 달리고 화면도 같은 속도로 흐른다.
 * 스테이지가 오를수록 확 빨라진다(170 → 스테이지마다 +22, 최고 300). 벽에 막혀 멈추면 화면 왼쪽 끝에 밀려 목숨 −1.
 */
export function runSpeed(level: number): number {
  return Math.min(MAX_RUN_SPEED, 170 + (Math.max(1, level) - 1) * 22);
}
/** 가장 빠른 자동 달리기 속도 */
export const MAX_RUN_SPEED = 300;
