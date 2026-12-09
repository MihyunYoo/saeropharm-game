import { describe, expect, it } from 'vitest';
import { BOOST, buildStage, isSolid, parseStage, runScore, runSpeed, STAGE_1, stageRows, TILE } from '../src/play/run/runStage';

/** 서버 ScoreRules 의 스테이지당 상한 */
const SERVER = { coins: 70, stomps: 25, timers: 2, pouches: 1 };

function checkPlayable(rows: string[]) {
  const stage = parseStage(rows);
  expect(stage.start.c).toBeLessThan(stage.goal.c);
  expect(isSolid(rows, stage.start.c, stage.start.r + 1)).toBe(true);
  expect(isSolid(rows, stage.goal.c, stage.goal.r + 1)).toBe(true);
  // 구멍은 점프로 넘을 수 있는 폭(4칸 이하)
  let gap = 0;
  let maxGap = 0;
  for (let c = 0; c < stage.cols; c++) {
    gap = isSolid(rows, c, 10) ? 0 : gap + 1;
    maxGap = Math.max(maxGap, gap);
  }
  expect(maxGap).toBeLessThanOrEqual(4);
  // 서버 상한 안
  const boxes = stage.solids.filter((s) => s.kind === '?').length;
  expect(stage.coins.length + boxes).toBeLessThanOrEqual(SERVER.coins);
  expect(stage.enemies.length).toBeLessThanOrEqual(SERVER.stomps);
  expect(stage.timers.length).toBeGreaterThanOrEqual(1);
  expect(stage.timers.length).toBeLessThanOrEqual(SERVER.timers);
  expect(stage.pouches.length).toBeLessThanOrEqual(SERVER.pouches);
  expect(stage.speeds.length).toBeGreaterThanOrEqual(1);
  // 스피드 물약은 땅 위(달리면서 먹는 자리)
  for (const sp of stage.speeds) expect(isSolid(rows, sp.c, sp.r + 1)).toBe(true);
  // 낮은 막대는 평평한 땅 위, 세균과 2칸 넘게 떨어져 있다
  for (const b of stage.bars) {
    expect(isSolid(rows, b.c, b.r + 1)).toBe(true);
    for (const e of stage.enemies) if (e.r === b.r) expect(Math.abs(e.c - b.c)).toBeGreaterThanOrEqual(2);
  }
  // 세균은 땅 위에 선다
  for (const e of stage.enemies) expect(isSolid(rows, e.c, e.r + 1)).toBe(true);
  return stage;
}

describe('새로 달리기 스테이지', () => {
  it('1스테이지: 시계와 특별 약봉투가 있고 깰 수 있다', () => {
    const stage = checkPlayable(STAGE_1);
    expect(stage.enemies.length).toBeGreaterThan(3);
    expect(stage.pouches.length).toBe(1);
    expect(stage.bars.length).toBe(2);
    expect(stageRows(1, 99)).toBe(STAGE_1);
  });

  it('2스테이지부터는 시드로 만든 지도: 같은 시드면 같고, 여러 시드·단계에서 모두 깰 수 있다', () => {
    expect(buildStage(3, 1234)).toEqual(buildStage(3, 1234));
    expect(buildStage(3, 1234)).not.toEqual(buildStage(4, 1234));
    let bars = 0;
    for (const seed of [1, 42, 777, 2026, 99999]) {
      for (let level = 2; level <= 10; level++) {
        const stage = checkPlayable(buildStage(level, seed));
        expect(stage.pouches.length).toBe(level % 2 === 0 ? 1 : 0);
        bars += stage.bars.length;
      }
    }
    expect(bars).toBeGreaterThan(20);
  });

  it('뒤로 갈수록 스테이지가 길어진다(서버 최소 클리어 시간 12초 이상 걸리는 길이)', () => {
    const cols = (lv: number) => parseStage(buildStage(lv, 5)).cols;
    expect(cols(6)).toBeGreaterThan(cols(2));
    // 달리기 속도 175px/s, 한 칸 32px → 12초 = 약 66칸
    expect(parseStage(STAGE_1).cols).toBeGreaterThan(66);
    expect(cols(2)).toBeGreaterThan(66);
  });

  it('점수 공식은 서버와 같다(비타민 10 · 밟기 30 · 스테이지 300)', () => {
    expect(runScore(10, 2, 3)).toBe(100 + 60 + 900);
    expect(runScore(0, 0, 0)).toBe(0);
  });

  it('자동 달리기 속도는 스테이지마다 빨라지고(최고 300), 물약을 내내 먹어도 한 스테이지에 8초 넘게 걸린다(서버 최소 시간)', () => {
    expect(runSpeed(2)).toBeGreaterThan(runSpeed(1));
    expect(runSpeed(5)).toBeGreaterThan(runSpeed(3));
    expect(runSpeed(50)).toBe(300);
    expect(runSpeed(3) - runSpeed(2)).toBeGreaterThanOrEqual(20);
    const secs = (rows: string[], lv: number) => (parseStage(rows).cols * TILE) / (runSpeed(lv) * BOOST.multiplier);
    expect(secs(STAGE_1, 1)).toBeGreaterThan(8);
    for (let lv = 2; lv <= 20; lv++) expect(secs(buildStage(lv, 9), lv)).toBeGreaterThan(8);
  });
});
