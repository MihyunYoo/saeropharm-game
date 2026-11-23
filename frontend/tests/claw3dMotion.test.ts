import { describe, expect, it } from 'vitest';
import { BOUNDS, CHUTE, FIRM_DIST, grabOutcome, keysInput, layoutCapsules, nearest, SLIP_DIST, stepCarriage, stickInput } from '../src/play/claw/claw3dMotion';

describe('3D 인형뽑기 계산', () => {
  it('캡슐 11개를 겹치지 않게, 출구는 비우고, 언제나 같은 자리에 놓는다', () => {
    const a = layoutCapsules(11);
    expect(a).toEqual(layoutCapsules(11));
    for (let i = 0; i < a.length; i++) {
      expect(Math.hypot(a[i].x - CHUTE.x, a[i].z - CHUTE.z)).toBeGreaterThan(0.3);
      for (let j = i + 1; j < a.length; j++) {
        expect(Math.hypot(a[i].x - a[j].x, a[i].z - a[j].z)).toBeGreaterThan(0.26);
      }
    }
  });

  it('잘 맞추면 꽉 잡고, 조금 빗나가면 들다 놓치고, 많이 빗나가면 빈 집게', () => {
    expect(grabOutcome(0)).toBe('firm');
    expect(grabOutcome(FIRM_DIST)).toBe('firm');
    expect(grabOutcome((FIRM_DIST + SLIP_DIST) / 2)).toBe('slip');
    expect(grabOutcome(SLIP_DIST + 0.01)).toBe('miss');
  });

  it('가장 가까운 캡슐을 찾는다', () => {
    expect(nearest([{ x: 0, z: 0 }, { x: 0.5, z: 0.5 }], { x: 0.4, z: 0.45 }).index).toBe(1);
  });

  it('집게는 가속해서 움직이고 기계 벽을 넘지 않는다', () => {
    const pos = { x: 0, z: 0 };
    const vel = { x: 0, z: 0 };
    stepCarriage(pos, vel, { x: 1, z: 0 }, 0.05);
    expect(vel.x).toBeGreaterThan(0);
    for (let i = 0; i < 200; i++) stepCarriage(pos, vel, { x: 1, z: -1 }, 0.05);
    expect(pos.x).toBe(BOUNDS.maxX);
    expect(pos.z).toBe(BOUNDS.minZ);
  });

  it('조이스틱은 가운데를 무시하고 길이를 1로 자른다, 방향키 위는 안쪽', () => {
    expect(stickInput(2, 1, 40)).toEqual({ x: 0, z: 0 });
    const v = stickInput(80, 0, 40);
    expect(v.x).toBeCloseTo(1);
    expect(keysInput({ up: true, down: false, left: false, right: false }).z).toBe(-1);
    expect(Math.hypot(keysInput({ up: true, down: false, left: true, right: false }).x, keysInput({ up: true, down: false, left: true, right: false }).z)).toBeCloseTo(1);
  });
});
