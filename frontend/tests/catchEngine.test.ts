import { describe, expect, it } from 'vitest';
import { buildSchedule, CATCH_DURATION_MS, score, tally, TAP_GRACE_MS, visibleAt } from '../src/play/catch/catchEngine';

describe('세균 잡기 엔진', () => {
  it('같은 시드면 같은 등장 계획, 30초 안에서 끝난다', () => {
    const a = buildSchedule(42, []);
    const b = buildSchedule(42, []);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(30);
    expect(a.length).toBeLessThanOrEqual(80);
    for (const s of a) {
      expect(s.atMs + s.visibleMs).toBeLessThanOrEqual(CATCH_DURATION_MS);
      expect(s.hole).toBeGreaterThanOrEqual(0);
      expect(s.hole).toBeLessThan(9);
    }
  });

  it('서버가 정한 특별한 친구는 정확히 그 수만큼 들어간다', () => {
    const s = buildSchedule(7, [{ atMs: 5000, hole: 4 }, { atMs: 20000, hole: 1 }]);
    expect(s.filter((x) => x.kind === 'special')).toHaveLength(2);
    expect(s.find((x) => x.kind === 'special' && x.hole === 4)?.atMs).toBe(5000);
  });

  it('같은 구멍에 두 친구가 겹쳐 보이지 않는다', () => {
    const s = buildSchedule(99, [{ atMs: 8000, hole: 2 }]);
    for (let h = 0; h < 9; h++) {
      const list = s.filter((x) => x.hole === h);
      for (let i = 1; i < list.length; i++) {
        expect(list[i].atMs).toBeGreaterThanOrEqual(list[i - 1].atMs + list[i - 1].visibleMs);
      }
    }
  });

  it('보이는 친구만 잡히고, 점수는 서버 공식과 같다', () => {
    const s = buildSchedule(1, []);
    const first = s[0];
    const hit = new Set<number>();
    expect(visibleAt(s, hit, first.hole, first.atMs - 1)).toBe(-1);
    const i = visibleAt(s, hit, first.hole, first.atMs + 10);
    expect(i).toBe(0);
    hit.add(i);
    expect(visibleAt(s, hit, first.hole, first.atMs + 10)).toBe(-1);
    expect(score({ hits: 10, specialHits: 1, sleepyHits: 2 })).toBe(140);
    expect(score({ hits: 0, specialHits: 0, sleepyHits: 3 })).toBe(0);
    expect(tally(s, hit).hits + tally(s, hit).sleepyHits).toBe(1);
  });

  it('막 들어가는 순간에 눌러도 잠깐(유예)은 잡힌다', () => {
    const s = buildSchedule(1, []);
    const first = s[0];
    const end = first.atMs + first.visibleMs;
    const hit = new Set<number>();
    expect(visibleAt(s, hit, first.hole, end + 50)).toBe(-1);
    expect(visibleAt(s, hit, first.hole, end + 50, TAP_GRACE_MS)).toBe(0);
    expect(visibleAt(s, hit, first.hole, end + TAP_GRACE_MS, TAP_GRACE_MS)).toBe(-1);
  });
});
