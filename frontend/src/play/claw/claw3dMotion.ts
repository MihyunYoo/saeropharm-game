/**
 * 3D 인형뽑기의 계산 부분(화면과 분리해 테스트한다). 단위는 기계 안 바닥 좌표(x: 좌우, z: 앞뒤, 앞쪽이 +z).
 */
export const BOUNDS = { minX: -0.95, maxX: 0.95, minZ: -0.66, maxZ: 0.66 };
/** 출구(앞 왼쪽 구석). 집게의 처음 자리이기도 하다 */
export const CHUTE = { x: -0.8, z: 0.5 };
export const CAPSULE_R = 0.13;
/** 집게 중심과 캡슐 중심의 거리: 이보다 가까우면 꽉 잡고, SLIP_DIST까지는 들다 놓친다 */
export const FIRM_DIST = 0.1;
export const SLIP_DIST = 0.18;
export const MAX_SPEED = 0.85; // 초당
export const ACCEL = 4.2;
/** 집게를 움직일 수 있는 시간(내리는 동안은 멈춘다). 다 쓰면 가장 가까운 캡슐을 자동으로 집는다 */
export const MOVE_TIME_MS = 30000;

export interface Vec2 { x: number; z: number }

/** 캡슐 n개를 바닥에 흩어 놓는다. 출구 근처는 비우고, 번호마다 같은 자리(서버 번호와 화면 자리가 항상 일치). */
export function layoutCapsules(n: number): Vec2[] {
  const xs = [-0.74, -0.37, 0, 0.37, 0.74];
  const zs = [-0.48, -0.04, 0.4];
  const cells: Vec2[] = [];
  // 뒤쪽 줄부터, 줄마다 엇갈려 채운다
  for (const z of zs) {
    for (const x of xs) {
      if (Math.abs(x - CHUTE.x) < 0.3 && Math.abs(z - CHUTE.z) < 0.3) continue;
      cells.push({ x, z });
    }
  }
  // 칸 순서를 섞어(5칸씩 건너뛰며) 번호가 이웃해도 자리는 흩어지게. 칸보다 많으면 둘째 층(살짝 어긋난 자리)에 놓는다
  const out: Vec2[] = [];
  const used = new Set<number>();
  for (let i = 0; i < n; i++) {
    let k = (i * 5) % cells.length;
    let tries = 0;
    while (used.has(k) && tries++ < cells.length) k = (k + 1) % cells.length;
    const layer = used.size >= cells.length ? 0.16 : 0;
    used.add(k);
    const j = jitter(i);
    out.push({ x: cells[k].x + j.x + layer, z: cells[k].z + j.z });
  }
  return out;
}

function jitter(i: number): Vec2 {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const b = Math.sin(i * 78.233) * 12345.678;
  return { x: ((a - Math.floor(a)) - 0.5) * 0.08, z: ((b - Math.floor(b)) - 0.5) * 0.08 };
}

/** 가장 가까운 캡슐 번호와 거리 */
export function nearest(positions: Vec2[], p: Vec2): { index: number; dist: number } {
  let index = 0;
  let dist = Infinity;
  positions.forEach((c, i) => {
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (d < dist) {
      dist = d;
      index = i;
    }
  });
  return { index, dist };
}

export type GrabOutcome = 'firm' | 'slip' | 'miss';

/** 집게 중심이 캡슐 중심에서 얼마나 벗어났는지로 결과를 정한다(무작위 없음: 잘 맞추면 반드시 잡힌다) */
export function grabOutcome(dist: number): GrabOutcome {
  if (dist <= FIRM_DIST) return 'firm';
  if (dist <= SLIP_DIST) return 'slip';
  return 'miss';
}

/** 조이스틱 입력(-1~1)으로 속도를 가감속하고 위치를 옮긴다. 벽에 닿으면 멈춘다. */
export function stepCarriage(pos: Vec2, vel: Vec2, input: Vec2, dt: number): void {
  for (const k of ['x', 'z'] as const) {
    const target = input[k] * MAX_SPEED;
    const dv = target - vel[k];
    const max = ACCEL * dt;
    vel[k] += Math.max(-max, Math.min(max, dv));
    pos[k] += vel[k] * dt;
  }
  if (pos.x < BOUNDS.minX || pos.x > BOUNDS.maxX) vel.x = 0;
  if (pos.z < BOUNDS.minZ || pos.z > BOUNDS.maxZ) vel.z = 0;
  pos.x = Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, pos.x));
  pos.z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, pos.z));
}

/** 조이스틱 손잡이가 밀린 거리(px)를 -1~1 입력으로. 가운데 조금은 무시(데드존) */
export function stickInput(dx: number, dy: number, radius: number, dead = 0.22): Vec2 {
  let x = dx / radius;
  let z = dy / radius;
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  if (Math.hypot(x, z) < dead) return { x: 0, z: 0 };
  return { x, z };
}

/** 방향키 상태를 입력으로(위 = 안쪽 -z, 아래 = 앞쪽 +z) */
export function keysInput(keys: { up: boolean; down: boolean; left: boolean; right: boolean }): Vec2 {
  const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const z = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  const len = Math.hypot(x, z) || 1;
  return { x: x / len, z: z / len };
}
