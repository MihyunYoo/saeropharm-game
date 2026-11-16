import { describe, expect, it } from 'vitest';
import { dropSequence, MERGE_POINTS, mergeResult, TIERS, TOP_BONUS, TOP_TIER } from '../src/play/merge/mergeRules';

describe('알약 합치기 규칙', () => {
  it('단계는 커질수록 반지름이 커지고 용기(폭 332)에 들어간다', () => {
    for (let i = 1; i < TIERS.length; i++) {
      expect(TIERS[i].radius).toBeGreaterThan(TIERS[i - 1].radius);
    }
    expect(TIERS[TOP_TIER].radius * 2).toBeLessThan(332);
    expect(MERGE_POINTS).toHaveLength(TIERS.length);
  });

  it('서버 점수표와 같다', () => {
    expect(MERGE_POINTS).toEqual([0, 2, 5, 9, 14, 22, 32, 45, 62, 85]);
    expect(TOP_BONUS).toBe(150);
  });

  it('합치면 다음 단계, 마지막 단계끼리는 사라지며 보너스', () => {
    expect(mergeResult(0)).toEqual({ next: 1, points: 2 });
    expect(mergeResult(8)).toEqual({ next: 9, points: 85 });
    expect(mergeResult(TOP_TIER)).toEqual({ next: null, points: TOP_BONUS });
  });

  it('떨어뜨리는 알약은 작은 5단계 안에서, 시드가 같으면 순서도 같다', () => {
    const a = dropSequence(123);
    const b = dropSequence(123);
    const seqA = Array.from({ length: 200 }, a);
    expect(seqA).toEqual(Array.from({ length: 200 }, b));
    expect(Math.max(...seqA)).toBeLessThanOrEqual(4);
    expect(new Set(seqA).size).toBe(5);
  });
});
