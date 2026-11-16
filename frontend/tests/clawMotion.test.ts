import { describe, expect, it } from 'vitest';
import { clawX, dropTimeline, newRequestId } from '../src/play/claw/clawMotion';

describe('clawMotion', () => {
  it('0ms에는 왼쪽 끝', () => {
    expect(clawX(0, 60, 360)).toBe(60);
  });

  it('반 주기에는 오른쪽 끝', () => {
    expect(clawX(750, 60, 360, 1500)).toBe(360);
  });

  it('주기마다 반복되고 항상 범위 안', () => {
    expect(clawX(1500 * 3 + 375, 60, 360, 1500)).toBeCloseTo(clawX(375, 60, 360, 1500));
    for (let t = 0; t < 5000; t += 37) {
      const x = clawX(t, 60, 360, 1500);
      expect(x).toBeGreaterThanOrEqual(60);
      expect(x).toBeLessThanOrEqual(360);
    }
  });

  it('하강 연출 단계 시간의 합은 전체 시간', () => {
    const t = dropTimeline(3000);
    expect(t.lowerMs + t.grabMs + t.liftMs + t.toChuteMs).toBe(3000);
    expect(t.lowerMs).toBeGreaterThan(0);
  });

  it('요청 id는 서버 형식(영문·숫자·하이픈 8~64자)이고 매번 다르다', () => {
    const a = newRequestId();
    const b = newRequestId();
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(a).not.toBe(b);
  });
});
