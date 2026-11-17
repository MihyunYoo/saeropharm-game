import { describe, expect, it } from 'vitest';
import { area, dropSequence, MERGE_POINTS, mergeResult, TIERS, TOP_BONUS, TOP_TIER } from '../src/play/merge/mergeRules';

describe('알약 합치기 규칙', () => {
  it('단계가 오를수록 커지고, 가장 큰 것도 용기(폭 332)에 들어간다', () => {
    for (let i = 1; i < TIERS.length; i++) {
      expect(area(TIERS[i])).toBeGreaterThan(area(TIERS[i - 1]));
    }
    for (const t of TIERS) {
      expect(Math.max(t.w, t.h)).toBeLessThan(332);
      if (t.shape === 'rect') {
        expect(t.corner * 2).toBeLessThanOrEqual(Math.min(t.w, t.h));
      }
    }
    expect(MERGE_POINTS).toHaveLength(TIERS.length);
  });

  it('단계가 오를 때마다 가로와 세로가 모두 커진다(모양이 바뀌어도 작아 보이지 않게)', () => {
    for (let i = 1; i < TIERS.length; i++) {
      expect(TIERS[i].w, `${TIERS[i].name} 가로`).toBeGreaterThan(TIERS[i - 1].w);
      expect(TIERS[i].h, `${TIERS[i].name} 세로`).toBeGreaterThanOrEqual(TIERS[i - 1].h);
      expect(area(TIERS[i]) / area(TIERS[i - 1])).toBeGreaterThan(1.2);
    }
  });

  it('모양이 여러 가지다(원형·긴 알약·캡슐·약봉투·시럽병·알약병)', () => {
    expect(new Set(TIERS.map((t) => t.style)).size).toBe(TIERS.length);
    expect(TIERS.map((t) => t.style)).toEqual(expect.arrayContaining(['oval', 'capsule', 'sachet', 'syrup', 'jar']));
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
