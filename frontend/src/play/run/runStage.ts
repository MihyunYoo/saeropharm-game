/**
 * 새로 달리기(플랫포머 맛보기) 1스테이지 데이터와 점수 규칙(순수 로직).
 * 서버 ScoreRules.RUN_* 와 값이 같아야 한다.
 *
 * 지도 기호(한 칸 = 32px, 12줄):
 *   # 땅   = 벽돌 발판   ? 비타민 상자(아래에서 치면 비타민 1개)
 *   o 비타민(점수)   M 마스크(한 번 보호)   g 세균(밟으면 퇴치)
 *   P 시작 위치   F 약국 문(골인)
 */
export const STAGE_1: string[] = [
  "",
  "",
  "",
  "                                                                    oo o",
  "                                                                    ==?=",
  "           oo oo    ooo                       oo o o",
  "           ==?==    ===        oooo           ==?=?=          oooo                  oo o       oo",
  "                           ooo ====      ooo            ooo   ====                  ==?=      o##",
  "                                         ###                                                  ###",
  "  P   ooo         g                 Mg  ####        g             g       ogo            g   ####   g     F",
  "###########################   ##########################   #####################  ##############################",
  "###########################   ##########################   #####################  ##############################",
];

export const TILE = 32;
export const TIME_LIMIT_MS = 90_000;
export const POINTS = { coin: 10, stomp: 30, clear: 300, timeBonusPerSec: 5 } as const;

export type Cell = '#' | '=' | '?' | 'o' | 'M' | 'g' | 'P' | 'F' | ' ';

export interface StageLayout {
  cols: number;
  rows: number;
  solids: { c: number; r: number; kind: '#' | '=' | '?' }[];
  coins: { c: number; r: number }[];
  masks: { c: number; r: number }[];
  enemies: { c: number; r: number }[];
  start: { c: number; r: number };
  goal: { c: number; r: number };
}

/** 지도 문자열을 칸 목록으로 */
export function parseStage(rows: string[]): StageLayout {
  const cols = Math.max(...rows.map((r) => r.length));
  const out: StageLayout = { cols, rows: rows.length, solids: [], coins: [], masks: [], enemies: [],
    start: { c: 1, r: 9 }, goal: { c: cols - 2, r: 9 } };
  rows.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c] as Cell;
      if (ch === '#' || ch === '=' || ch === '?') out.solids.push({ c, r, kind: ch });
      else if (ch === 'o') out.coins.push({ c, r });
      else if (ch === 'M') out.masks.push({ c, r });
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

/** 최종 점수(서버 ScoreRules.runScore 와 같은 공식) */
export function runScore(coins: number, stomps: number, timeMs: number, cleared: boolean): number {
  let s = coins * POINTS.coin + stomps * POINTS.stomp;
  if (cleared) {
    const leftSec = Math.max(0, Math.floor((TIME_LIMIT_MS - timeMs) / 1000));
    s += POINTS.clear + leftSec * POINTS.timeBonusPerSec;
  }
  return s;
}

export interface RunTally {
  score: number;
  coins: number;
  stomps: number;
  timeMs: number;
  cleared: boolean;
}
