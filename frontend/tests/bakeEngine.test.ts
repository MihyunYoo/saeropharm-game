import { describe, expect, it } from 'vitest';
import {
  bakePlayMs, bakeScore, breadGrade, buildClocks, buildOrders, doneness, fitsOrder, SIDE_MS, sideGrade, ZONE,
} from '../src/play/bake/bakeEngine';

describe('새로빵 굽기 규칙', () => {
  it('익은 정도 구간: 덜 익음 → 좋음 → 완벽 → 좋음(진한) → 탐', () => {
    expect(sideGrade(0.3)).toBe('raw');
    expect(sideGrade(0.6)).toBe('good');
    expect(sideGrade(1.0)).toBe('perfect');
    expect(sideGrade(ZONE.perfectTo)).toBe('perfect');
    expect(sideGrade(1.3)).toBe('good');
    expect(sideGrade(1.5)).toBe('burnt');
    expect(doneness(SIDE_MS)).toBe(1);
  });

  it('빵 등급은 두 면 중 나쁜 쪽을 따른다', () => {
    expect(breadGrade('perfect', 'perfect')).toBe('perfect');
    expect(breadGrade('perfect', 'good')).toBe('good');
    expect(breadGrade('perfect', 'raw')).toBe('raw');
    expect(breadGrade('raw', 'burnt')).toBe('burnt');
  });

  it('점수는 서버 공식과 같고 0 아래로 내려가지 않는다', () => {
    expect(bakeScore({ perfect: 4, good: 3, burnt: 1, orders: 2 })).toBe(4 * 30 + 3 * 15 + 2 * 50 - 10);
    expect(bakeScore({ perfect: 0, good: 0, burnt: 5, orders: 0 })).toBe(0);
  });

  it('주문은 시드로 재현되고, 처음 두 주문은 2개 이하', () => {
    const a = buildOrders(42);
    expect(buildOrders(42)).toEqual(a);
    expect(a[0].count).toBeLessThanOrEqual(2);
    expect(a[1].count).toBeLessThanOrEqual(2);
    expect(a.every((o) => o.count >= 1 && o.count <= 3)).toBe(true);
  });

  it('소가 같고 잘 구운 빵만 주문에 들어간다', () => {
    const o = { filling: 'cream' as const, count: 2 };
    expect(fitsOrder(o, 'cream', 'perfect')).toBe(true);
    expect(fitsOrder(o, 'cream', 'good')).toBe(true);
    expect(fitsOrder(o, 'bean', 'perfect')).toBe(false);
    expect(fitsOrder(o, 'cream', 'raw')).toBe(false);
    expect(fitsOrder(undefined, 'cream', 'perfect')).toBe(false);
  });

  it('판 길이: 120초 + 시계 10초 − 실수 3초, 0 아래로는 안 내려간다', () => {
    expect(bakePlayMs(0, 0)).toBe(120_000);
    expect(bakePlayMs(2, 3)).toBe(131_000);
    expect(bakePlayMs(0, 100)).toBe(0);
  });

  it('시계는 시드로 재현되고 서버 상한(12초에 1개)보다 드물게 나온다', () => {
    const c = buildClocks(7);
    expect(buildClocks(7)).toEqual(c);
    expect(c[0].atMs).toBe(15_000);
    for (let i = 1; i < c.length; i++) expect(c[i].atMs - c[i - 1].atMs).toBeGreaterThanOrEqual(14_000);
    expect(c.every((d) => d.x > 0 && d.x < 1 && d.y > 0 && d.y < 1)).toBe(true);
  });
});
