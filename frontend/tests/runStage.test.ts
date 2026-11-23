import { describe, expect, it } from 'vitest';
import { isSolid, parseStage, runScore, STAGE_1, TIME_LIMIT_MS } from '../src/play/run/runStage';

describe('새로 달리기 1스테이지', () => {
  const stage = parseStage(STAGE_1);

  it('시작·골인·세균·비타민이 있고, 서버 상한(비타민 60·세균 20) 안이다', () => {
    expect(stage.start.c).toBeLessThan(stage.goal.c);
    expect(stage.enemies.length).toBeGreaterThan(3);
    const boxes = stage.solids.filter((s) => s.kind === '?').length;
    expect(stage.coins.length + boxes).toBeLessThanOrEqual(60);
    expect(stage.enemies.length).toBeLessThanOrEqual(20);
  });

  it('시작과 골인 아래에는 땅이 있다', () => {
    expect(isSolid(STAGE_1, stage.start.c, stage.start.r + 1)).toBe(true);
    expect(isSolid(STAGE_1, stage.goal.c, stage.goal.r + 1)).toBe(true);
  });

  it('구멍은 점프로 넘을 수 있는 폭(4칸 이하)이다', () => {
    let gap = 0;
    let maxGap = 0;
    for (let c = 0; c < stage.cols; c++) {
      gap = isSolid(STAGE_1, c, 10) ? 0 : gap + 1;
      maxGap = Math.max(maxGap, gap);
    }
    expect(maxGap).toBeGreaterThan(0);
    expect(maxGap).toBeLessThanOrEqual(4);
  });

  it('점수 공식은 서버와 같다', () => {
    expect(runScore(10, 2, 40_000, true)).toBe(100 + 60 + 300 + 50 * 5);
    expect(runScore(10, 2, 40_000, false)).toBe(160);
    expect(runScore(0, 0, TIME_LIMIT_MS + 5000, true)).toBe(300);
  });
});
