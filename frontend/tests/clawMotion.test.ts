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

describe('집게 연출', () => {
  it('내려갈 때 벌어지고, 집을 때 오므리고, 들고 갈 때는 닫혀 있고, 출구에서 다시 벌린다', async () => {
    const { armSpread } = await import('../src/play/claw/clawMotion');
    expect(armSpread('lower', 1)).toBe(1);
    expect(armSpread('grab', 1)).toBe(0);
    expect(armSpread('lift', 0.5)).toBe(0);
    expect(armSpread('carry', 0.5)).toBe(0);
    expect(armSpread('release', 1)).toBe(1);
  });

  it('집게 바로 아래의 가장 위쪽 캡슐을 집는다', async () => {
    const { pickCapsule } = await import('../src/play/claw/clawMotion');
    const caps = [{ x: 100, y: 300 }, { x: 110, y: 260 }, { x: 200, y: 240 }];
    expect(pickCapsule(caps, 105)).toBe(1);
    expect(pickCapsule(caps, 190)).toBe(2);
    expect(pickCapsule(caps, 150)).toBe(1);
  });
});

describe('보이는 캡슐 고르기', () => {
  it('누르는 순간 집게와 가로로 가장 가까운 캡슐을 집는다', async () => {
    const { capsuleUnder } = await import('../src/play/claw/clawMotion');
    const xs = [70, 128, 186, 244, 302];
    expect(capsuleUnder(xs, 60)).toBe(0);
    expect(capsuleUnder(xs, 150)).toBe(1);
    expect(capsuleUnder(xs, 160)).toBe(2);
    expect(capsuleUnder(xs, 400)).toBe(4);
  });
});
