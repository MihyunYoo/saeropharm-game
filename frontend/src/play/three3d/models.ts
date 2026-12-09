import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PillTier } from '../merge/mergeRules';
import { BRAND, RUN } from '../palette';

/**
 * 게임에 쓰는 3D 모델(말랑한 캐주얼 톤). 크기 단위는 부르는 쪽이 정한다(굽기용은 px, 3D 장면용은 미터).
 * 모델은 원점 가운데에 놓고, 정면(+z)을 본다.
 */

type C = THREE.ColorRepresentation;

export const plastic = (color: C, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.8, ...extra });
export const matte = (color: C, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, envMapIntensity: 0.5, ...extra });
export const shiny = (color: C, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.85, envMapIntensity: 1.2, ...extra });

export function rbox(w: number, h: number, d: number, r = Math.min(w, h, d) * 0.25, seg = 4) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) / 2 - 1e-4));
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
}

function ball(r: number, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const o = mesh(new THREE.SphereGeometry(r, 32, 20), m, x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
}

/* ---------- 새로 캐릭터 ---------- */

export type Mood = 'happy' | 'sleepy' | 'gold' | 'silhouette';

/**
 * 새로: 동글동글한 몸통, 반짝이는 눈, 볼터치, 웃는 입, 머리의 새싹 두 잎.
 * size = 몸통 지름 정도. 원점은 몸통 가운데.
 */
export function saero(color: C, size: number, mood: Mood = 'happy'): THREE.Group {
  const g = new THREE.Group();
  const R = size / 2;
  const bodyColor = mood === 'gold' ? 0xf6c431 : mood === 'sleepy' ? 0xc3cdca : mood === 'silhouette' ? 0x4e8c79 : color;
  const bodyMat = mood === 'gold'
    ? new THREE.MeshPhysicalMaterial({ color: bodyColor, roughness: 0.2, metalness: 0.55, clearcoat: 1, envMapIntensity: 1.4, emissive: 0x5a3a00, emissiveIntensity: 0.25 })
    : plastic(bodyColor, { roughness: 0.32, clearcoat: 0.9, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) });
  g.add(ball(R, bodyMat, 0, 0, 0, 1, 0.92, 0.9));

  if (mood !== 'silhouette') {
    const ink = plastic(0x17302a, { roughness: 0.15, clearcoat: 1 });
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const s of [-1, 1]) {
      if (mood === 'sleepy') {
        const lid = mesh(new THREE.TorusGeometry(R * 0.13, R * 0.035, 8, 16, Math.PI), ink, s * R * 0.32, R * 0.08, R * 0.83);
        lid.rotation.z = Math.PI;
        g.add(lid);
      } else {
        g.add(ball(R * 0.12, ink, s * R * 0.32, R * 0.1, R * 0.8, 0.9, 1.15, 0.55));
        g.add(ball(R * 0.04, white, s * R * 0.32 - R * 0.035, R * 0.16, R * 0.87));
        g.add(ball(R * 0.02, white, s * R * 0.32 + R * 0.04, R * 0.05, R * 0.87));
        g.add(ball(R * 0.13, plastic(0xff9aa8, { transparent: true, opacity: 0.75, roughness: 0.6, clearcoat: 0 }),
          s * R * 0.58, -R * 0.12, R * 0.66, 1, 0.6, 0.4));
      }
    }
    const mouth = mesh(new THREE.TorusGeometry(R * 0.1, R * 0.03, 8, 16, Math.PI), ink, 0, -R * 0.08, R * 0.86);
    mouth.rotation.z = Math.PI;
    g.add(mouth);
  }

  // 새싹: 줄기 + 잎 두 장
  const leaf = plastic(mood === 'silhouette' ? 0x3a6e5f : 0x5ccf8a, { roughness: 0.4 });
  const stem = mesh(new THREE.CylinderGeometry(R * 0.035, R * 0.045, R * 0.22, 10), leaf, 0, R * 0.93, 0);
  g.add(stem);
  for (const s of [-1, 1]) {
    const l = ball(R * 0.2, leaf, s * R * 0.17, R * 1.07, 0, 1, 0.45, 0.6);
    l.rotation.z = s * -0.5;
    g.add(l);
  }
  return g;
}

/* ---------- 달리기: 세균·비타민·마스크·타일·문 ---------- */

export type GermTone = 'green' | 'gold' | 'purple';

const GERM_COLORS: Record<GermTone, { body: number; knob: number; stalk: number; spot: number }> = {
  green: { body: 0x86d46f, knob: 0x4fae4a, stalk: 0x6cbf5c, spot: 0x6ec25a },
  purple: { body: 0xb48ce6, knob: 0x7b52c2, stalk: 0x9a72d6, spot: 0x9d76d8 },
  gold: { body: 0xf6c431, knob: 0xe8003d, stalk: 0xe0a91f, spot: 0xe9b628 },
};

/**
 * 세균: 말랑한 몸 + 사방으로 뻗은 돌기(끝이 동그란 왕관 모양) + 얼룩 + 장난꾸러기 얼굴(치켜뜬 눈썹·송곳니 웃음).
 * tone으로 색(초록·보라·황금). flat이면 밟혀서 납작해진 모습(눈은 X).
 */
export function germ(size: number, flat = false, tone: GermTone = 'green'): THREE.Group {
  const g = new THREE.Group();
  const R = size * 0.33;
  const c = GERM_COLORS[tone];
  const gold = tone === 'gold';
  const body = gold
    ? new THREE.MeshPhysicalMaterial({ color: c.body, roughness: 0.22, metalness: 0.45, clearcoat: 1, envMapIntensity: 1.4, emissive: 0x5a3a00, emissiveIntensity: 0.2 })
    : plastic(c.body, { roughness: 0.42, clearcoat: 0.7, sheen: 0.5, sheenColor: new THREE.Color(0xffffff) });
  g.add(ball(R, body, 0, 0, 0, 1.04, 0.96, 0.92));
  // 돌기: 피보나치 구 위에 고르게(뒤쪽은 생략) — 가는 줄기 + 동그란 끝
  const knob = plastic(c.knob, { roughness: 0.3, clearcoat: 1 });
  const stalk = plastic(c.stalk, { roughness: 0.5 });
  const N = 26;
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = i * 2.39996;
    const dir = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
    if (dir.z < -0.35) continue;
    // 얼굴 한가운데는 비워 둔다
    if (dir.z > 0.72 && Math.abs(dir.y) < 0.55) continue;
    const len = R * 0.3;
    const st = mesh(new THREE.CylinderGeometry(R * 0.045, R * 0.07, len, 8), stalk);
    st.position.copy(dir.clone().multiplyScalar(R * 0.95 + len / 2));
    st.quaternion.setFromUnitVectors(up, dir);
    g.add(st);
    g.add(ball(R * 0.12, knob, ...dir.clone().multiplyScalar(R * 0.95 + len).toArray() as [number, number, number]));
  }
  // 얼룩
  const spot = plastic(c.spot, { roughness: 0.6, clearcoat: 0.2 });
  for (const [x, y, s] of [[-0.62, 0.42, 0.16], [0.66, -0.35, 0.13], [-0.45, -0.6, 0.1], [0.5, 0.58, 0.09]]) {
    const v = new THREE.Vector3(x, y, 0);
    v.z = Math.sqrt(Math.max(0, 1 - v.lengthSq())) * 0.92;
    g.add(ball(R * s, spot, v.x * R, v.y * R * 0.96, v.z * R, 1, 1, 0.35));
  }
  // 얼굴
  const ink = plastic(0x1a1a1a, { roughness: 0.2, clearcoat: 1 });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [-1, 1]) {
    if (flat) {
      // X 눈
      for (const a of [0.8, -0.8]) {
        const bar = mesh(rbox(R * 0.3, R * 0.07, R * 0.06), ink, s * R * 0.3, R * 0.1, R * 0.88);
        bar.rotation.z = a;
        g.add(bar);
      }
      continue;
    }
    g.add(ball(R * 0.21, white, s * R * 0.3, R * 0.1, R * 0.8, 1, 1.12, 0.5));
    // 눈동자: 살짝 옆을 흘겨본다
    g.add(ball(R * 0.1, ink, s * R * 0.3 + R * 0.06, R * 0.06, R * 0.92, 1, 1.15, 0.5));
    g.add(ball(R * 0.03, white, s * R * 0.3 + R * 0.09, R * 0.11, R * 0.97));
    // 치켜뜬 눈썹(장난꾸러기)
    const brow = mesh(rbox(R * 0.34, R * 0.09, R * 0.08), ink, s * R * 0.3, R * 0.38, R * 0.86);
    brow.rotation.z = s * -0.38;
    g.add(brow);
  }
  // 입: 씨익 웃는 반달 + 송곳니 두 개
  const mouthG = new THREE.CircleGeometry(R * 0.24, 24, Math.PI, Math.PI);
  const mouth = mesh(mouthG, new THREE.MeshBasicMaterial({ color: 0x3a0d18 }), 0, -R * 0.2, R * 0.93);
  mouth.scale.set(1, flat ? 0.3 : 0.75, 1);
  g.add(mouth);
  if (!flat) {
    for (const s of [-1, 1]) {
      const fang = mesh(new THREE.ConeGeometry(R * 0.055, R * 0.11, 3), white, s * R * 0.1, -R * 0.25, R * 0.95);
      fang.rotation.z = Math.PI;
      g.add(fang);
    }
  }
  if (flat) g.scale.set(1.25, 0.42, 1);
  return g;
}

/**
 * 유산균(착한 균): 말랑한 막대 모양, 흰·분홍, 눈 감고 웃는 얼굴 + 하트 볼. 세균 잡기에서 '잡으면 안 되는' 친구.
 */
export function probiotic(size: number): THREE.Group {
  const g = new THREE.Group();
  const r = size * 0.24;
  const len = size * 0.3;
  const shell = plastic(0xfff3f6, { roughness: 0.3, clearcoat: 1, sheen: 0.6, sheenColor: new THREE.Color(0xffd6e2) });
  const cap = mesh(new THREE.CapsuleGeometry(r, len, 10, 28), shell);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);
  // 분홍 띠
  const band = mesh(new THREE.TorusGeometry(r * 1.0, r * 0.12, 10, 32), plastic(0xff8fa8, { roughness: 0.35 }), -len * 0.62, 0, 0);
  band.rotation.y = Math.PI / 2;
  g.add(band);
  // 작은 섬모
  const hair = plastic(0xffb3c7, { roughness: 0.5 });
  for (let i = 0; i < 7; i++) {
    const x = -len * 0.5 + (i / 6) * len;
    g.add(ball(r * 0.1, hair, x, r * 1.02, 0));
    g.add(ball(r * 0.1, hair, x + len * 0.08, -r * 1.02, 0));
  }
  const ink = plastic(0x1a1a1a, { roughness: 0.2, clearcoat: 1 });
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.TorusGeometry(r * 0.16, r * 0.045, 8, 16, Math.PI), ink, s * r * 0.42, r * 0.12, r * 0.95);
    g.add(eye);
    g.add(ball(r * 0.15, plastic(0xff8fa8, { transparent: true, opacity: 0.8, roughness: 0.6, clearcoat: 0 }), s * r * 0.75, -r * 0.18, r * 0.82, 1, 0.65, 0.4));
  }
  const mouth = mesh(new THREE.TorusGeometry(r * 0.12, r * 0.04, 8, 16, Math.PI), ink, 0, -r * 0.12, r * 0.98);
  mouth.rotation.z = Math.PI;
  g.add(mouth);
  return g;
}

/** 비타민 캡슐: 주황·노랑 두 색 캡슐을 비스듬히 */
export function vitamin(size: number): THREE.Group {
  const g = new THREE.Group();
  const r = size * 0.2;
  const len = size * 0.32;
  const a = mesh(new THREE.CapsuleGeometry(r, len, 8, 24), plastic(0xf07a3a, { roughness: 0.25, clearcoat: 1 }), 0, len * 0.25, 0);
  const b = mesh(new THREE.CapsuleGeometry(r * 0.97, len, 8, 24), plastic(0xffd45c, { roughness: 0.25, clearcoat: 1 }), 0, -len * 0.25, 0);
  g.add(a, b);
  g.rotation.z = -0.7;
  g.add(ball(size * 0.05, new THREE.MeshBasicMaterial({ color: 0xffffff }), -size * 0.12, size * 0.16, r * 1.2));
  return g;
}

/** 마스크: 주름진 흰 천 + 귀걸이 끈 */
export function mask(size: number): THREE.Group {
  const g = new THREE.Group();
  const w = size * 0.7;
  const h = size * 0.46;
  const cloth = plastic(0xf4fbff, { roughness: 0.7, clearcoat: 0.2 });
  g.add(mesh(rbox(w, h, size * 0.14, size * 0.08), cloth));
  const fold = plastic(0xcfe6f2, { roughness: 0.7 });
  for (const y of [-0.13, 0, 0.13]) g.add(mesh(rbox(w * 0.9, size * 0.025, size * 0.03, size * 0.01), fold, 0, y * size, size * 0.075));
  const strap = plastic(0x9fd3f2, { roughness: 0.5 });
  for (const s of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(h * 0.42, size * 0.025, 8, 24), strap, s * w * 0.5, 0, 0);
    loop.scale.set(0.7, 1, 1);
    g.add(loop);
  }
  return g;
}

export type TileKind = 'ground' | 'dirt' | 'brick' | 'box' | 'used';

/** 발판 블록. 살짝 위에서 내려다봐 윗면이 보이게 굽는다 */
export function tile(s: number, kind: TileKind): THREE.Group {
  const g = new THREE.Group();
  const d = s * 0.9;
  if (kind === 'ground' || kind === 'dirt') {
    g.add(mesh(rbox(s, s, d, s * 0.08), matte(RUN.dirt)));
    // 흙 속 작은 돌
    const pebble = matte(RUN.dirtDark);
    g.add(ball(s * 0.07, pebble, -s * 0.22, -s * 0.18, d * 0.48, 1.3, 0.8, 0.5));
    g.add(ball(s * 0.05, pebble, s * 0.2, -s * 0.3, d * 0.48, 1.3, 0.8, 0.5));
    if (kind === 'ground') {
      const grass = plastic(RUN.grass, { roughness: 0.5, clearcoat: 0.3 });
      g.add(mesh(rbox(s * 1.02, s * 0.32, d * 1.04, s * 0.12), grass, 0, s * 0.36, 0));
      for (let i = 0; i < 4; i++) g.add(ball(s * 0.09, grass, -s * 0.36 + i * s * 0.24, s * 0.2, d * 0.5, 1, 0.9, 0.5));
    } else {
      g.add(ball(s * 0.06, pebble, s * 0.05, s * 0.22, d * 0.48, 1.3, 0.8, 0.5));
    }
  } else if (kind === 'brick') {
    const brick = plastic(RUN.brick, { roughness: 0.55, clearcoat: 0.3 });
    const half = s / 2;
    for (const [x, y, w] of [[-s / 4, s / 4, half], [s / 4, s / 4, half], [0, -s / 4, half * 1.0], [-s * 0.5 + s * 0.125, -s / 4, s / 4], [s * 0.5 - s * 0.125, -s / 4, s / 4]] as const) {
      if (w === half && y < 0) {
        g.add(mesh(rbox(w * 0.94, half * 0.9, d, s * 0.06), brick, x, y, 0));
      } else {
        g.add(mesh(rbox(w * 0.92, half * 0.9, d, s * 0.06), brick, x, y, 0));
      }
    }
    g.add(mesh(rbox(s * 0.98, s * 0.98, d * 0.9, s * 0.04), matte(0xf3d9c0), 0, 0, -d * 0.06));
  } else {
    const used = kind === 'used';
    g.add(mesh(rbox(s * 0.96, s * 0.96, d, s * 0.16), plastic(used ? RUN.used : RUN.box, { roughness: 0.3, clearcoat: 1 })));
    const cross = plastic(used ? RUN.usedCross : BRAND.green2, { roughness: 0.3, clearcoat: 1 });
    g.add(mesh(rbox(s * 0.2, s * 0.58, s * 0.12, s * 0.05), cross, 0, 0, d / 2));
    g.add(mesh(rbox(s * 0.58, s * 0.2, s * 0.12, s * 0.05), cross, 0, 0, d / 2));
    if (!used) for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(ball(s * 0.05, shiny(0xfff4c2), x * s * 0.36, y * s * 0.36, d / 2));
  }
  return g;
}

/** 약국 문: 초록 문틀 + 유리문 + 십자 간판 + 손잡이 */
export function door(w: number, h: number): THREE.Group {
  const g = new THREE.Group();
  const frame = plastic(0x4a4f57, { roughness: 0.35, clearcoat: 1 });
  g.add(mesh(rbox(w * 0.92, h * 0.78, w * 0.22, w * 0.08), frame, 0, -h * 0.1, 0));
  g.add(mesh(rbox(w * 0.66, h * 0.6, w * 0.06, w * 0.04), new THREE.MeshPhysicalMaterial({ color: RUN.glass, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.5 }), 0, -h * 0.17, w * 0.1));
  g.add(ball(w * 0.05, shiny(0xffcf4a), w * 0.22, -h * 0.2, w * 0.16));
  // 간판: 흰 판 위 초록 십자
  g.add(mesh(rbox(w * 0.6, h * 0.2, w * 0.14, w * 0.06), plastic(0xfffdf8), 0, h * 0.38, 0));
  const cross = plastic(0xe8003d, { emissive: 0x6a0020, emissiveIntensity: 0.4 });
  g.add(mesh(rbox(w * 0.08, h * 0.15, w * 0.06, w * 0.02), cross, 0, h * 0.38, w * 0.08));
  g.add(mesh(rbox(w * 0.2, h * 0.055, w * 0.06, w * 0.02), cross, 0, h * 0.38, w * 0.08));
  return g;
}

/* ---------- 알약 합치기 단계별 모델 ---------- */

const hex = (n: number) => new THREE.Color(n);

/**
 * 알약 단계 모델. 크기는 물리 몸체(w × h)에 꼭 맞게 만든다(정면에서 본 윤곽 = 몸체).
 */
export function pill(t: PillTier): THREE.Group {
  const g = new THREE.Group();
  const { w, h } = t;
  const [c1, c2] = t.colors;
  const gloss = (c: number, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
    plastic(c, { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, ...extra });
  const disc = (r: number, thick: number, m: THREE.Material) => {
    // 가장자리가 둥근 정제: 옆으로 누운 원기둥 + 둥근 테두리
    const d = new THREE.Group();
    const body = mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, thick, 48), m);
    body.rotation.x = Math.PI / 2;
    const rim = mesh(new THREE.TorusGeometry(r * 0.92, thick / 2, 16, 48), m);
    d.add(body, rim);
    return d;
  };
  const capsule = (len: number, r: number, m: THREE.Material, x = 0) => {
    const c = mesh(new THREE.CapsuleGeometry(r, len, 12, 32), m, x, 0, 0);
    c.rotation.z = Math.PI / 2;
    return c;
  };

  switch (t.style) {
    case 'tablet':
      g.add(disc(w / 2, w * 0.3, gloss(c1, { color: hex(0xffffff) })));
      break;
    case 'scored': {
      g.add(disc(w / 2, w * 0.3, gloss(c1)));
      g.add(mesh(rbox(w * 0.78, w * 0.07, w * 0.06, w * 0.03), matte(0xd77f9f), 0, 0, w * 0.16));
      break;
    }
    case 'oval': {
      const c = capsule(w - h, h / 2, gloss(c1));
      c.scale.z = 0.6;
      g.add(c);
      g.add(mesh(rbox(w * 0.5, h * 0.08, h * 0.06, h * 0.03), matte(0x6fb0d6), 0, 0, h * 0.3));
      break;
    }
    case 'softgel':
      g.add(capsule(w - h, h / 2, new THREE.MeshPhysicalMaterial({
        color: c1, roughness: 0.08, clearcoat: 1, transmission: 0.35, thickness: h * 0.5, ior: 1.45, envMapIntensity: 1.2 })));
      g.add(ball(h * 0.18, new THREE.MeshBasicMaterial({ color: 0xfff7d6 }), -w * 0.2, h * 0.18, h * 0.38, 1.6, 0.6, 0.3));
      break;
    case 'capsule': {
      const r = h / 2;
      const half = (w - h) / 2;
      g.add(capsule(half, r, gloss(c1), -(w - h) / 4));
      g.add(capsule(half, r * 0.96, gloss(c2), (w - h) / 4));
      break;
    }
    case 'fizz': {
      g.add(disc(w / 2, w * 0.32, gloss(c1, { roughness: 0.5, clearcoat: 0.3 })));
      const dot = matte(c2);
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4;
        const rr = (w / 2) * 0.75 * Math.sqrt((i + 0.5) / 14);
        g.add(ball(w * 0.035, dot, Math.cos(a) * rr, Math.sin(a) * rr, w * 0.16, 1, 1, 0.4));
      }
      for (const [x, y, r] of [[w * 0.36, h * 0.4, w * 0.06], [w * 0.44, h * 0.26, w * 0.04]]) {
        g.add(ball(r, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transparent: true, opacity: 0.6, clearcoat: 1 }), x, y, w * 0.12));
      }
      break;
    }
    case 'sachet': {
      g.add(mesh(rbox(w * 0.98, h * 0.98, w * 0.18, t.corner), plastic(c1, { roughness: 0.5, clearcoat: 0.4 })));
      // 위아래 톱니 봉합선
      const seal = matte(0xe6eeeb);
      for (const y of [h * 0.42, -h * 0.42]) g.add(mesh(rbox(w * 0.96, h * 0.1, w * 0.19, h * 0.03), seal, 0, y, 0));
      g.add(mesh(rbox(w * 0.98, h * 0.2, w * 0.2, h * 0.03), plastic(c2, { clearcoat: 1 }), 0, -h * 0.12, 0));
      const cross = plastic(c2, { clearcoat: 1 });
      g.add(mesh(rbox(w * 0.1, h * 0.26, w * 0.04, w * 0.02), cross, 0, h * 0.16, w * 0.1));
      g.add(mesh(rbox(w * 0.26, h * 0.1, w * 0.04, w * 0.02), cross, 0, h * 0.16, w * 0.1));
      break;
    }
    case 'syrup': {
      // 갈색 유리병: 몸통 → 어깨 → 목, 흰 뚜껑, 크림색 라벨
      const pts: THREE.Vector2[] = [];
      const bw = w / 2;
      const prof: [number, number][] = [[0, -0.5], [0.86, -0.5], [1, -0.44], [1, 0.08], [0.9, 0.2], [0.42, 0.3], [0.38, 0.34]];
      for (const [x, y] of prof) pts.push(new THREE.Vector2(x * bw, y * h));
      const body = mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshPhysicalMaterial({
        color: c1, roughness: 0.1, clearcoat: 1, transmission: 0.25, thickness: w * 0.3, envMapIntensity: 1.3 }));
      g.add(body);
      g.add(mesh(new THREE.CylinderGeometry(bw * 0.46, bw * 0.46, h * 0.16, 32), plastic(0xfffdf8), 0, h * 0.42, 0));
      g.add(mesh(new THREE.CylinderGeometry(bw * 1.01, bw * 1.01, h * 0.3, 48, 1, true), matte(c2, { side: THREE.DoubleSide }), 0, -h * 0.17, 0));
      g.add(mesh(rbox(w * 0.1, h * 0.12, w * 0.04, w * 0.02), plastic(0x2e9479), 0, -h * 0.17, bw * 1.02));
      g.add(mesh(rbox(w * 0.3, h * 0.04, w * 0.04, w * 0.02), plastic(0x2e9479), 0, -h * 0.17, bw * 1.02));
      break;
    }
    case 'jar': {
      const bw = w / 2;
      g.add(mesh(new THREE.CylinderGeometry(bw * 0.96, bw * 0.96, h * 0.72, 48), new THREE.MeshPhysicalMaterial({
        color: c1, roughness: 0.12, clearcoat: 1, transmission: 0.3, thickness: w * 0.3, envMapIntensity: 1.3 }), 0, -h * 0.13, 0));
      const cap = plastic(c2, { roughness: 0.3 });
      g.add(mesh(new THREE.CylinderGeometry(bw, bw, h * 0.24, 48), cap, 0, h * 0.37, 0));
      for (let i = 0; i < 8; i++) g.add(mesh(rbox(w * 0.03, h * 0.2, w * 0.03, w * 0.01), matte(0xdfe7e4), -bw * 0.84 + i * bw * 0.24, h * 0.37, bw * 0.96));
      g.add(mesh(new THREE.CylinderGeometry(bw * 0.97, bw * 0.97, h * 0.32, 48, 1, true), matte(0xffffff, { side: THREE.DoubleSide }), 0, -h * 0.15, 0));
      g.add(mesh(rbox(w * 0.12, h * 0.16, w * 0.04, w * 0.02), plastic(0xe8584f), 0, -h * 0.15, bw * 0.98));
      g.add(mesh(rbox(w * 0.34, h * 0.055, w * 0.04, w * 0.02), plastic(0xe8584f), 0, -h * 0.15, bw * 0.98));
      break;
    }
    case 'gold': {
      // 새로 캡슐: 금빛 커다란 캡슐에 새로 얼굴
      const r = h / 2;
      g.add(capsule(w - h, r, new THREE.MeshPhysicalMaterial({ color: c1, roughness: 0.18, metalness: 0.6, clearcoat: 1, envMapIntensity: 1.5, emissive: 0x6a4500, emissiveIntensity: 0.2 })));
      const face = saero(0xffcf4a, h * 0.7, 'happy');
      face.position.set(0, -h * 0.04, r * 0.55);
      face.scale.z = 0.5;
      g.add(face);
      break;
    }
  }
  return g;
}

/* ---------- 새로빵 굽기 ---------- */

export type BreadLook = 'batter' | 'light' | 'golden' | 'dark' | 'burnt';
const BREAD_COLOR: Record<BreadLook, number> = {
  batter: 0xf7e7b4, light: 0xf3c873, golden: 0xe39a3c, dark: 0xb2672b, burnt: 0x3d2b22,
};

/**
 * 새로 얼굴 모양 빵(위에서 내려다본 모습). 익을수록 색이 진해지고, 반죽일 땐 얼굴이 없다.
 * 겉은 살짝 거칠고(무광) 가장자리에 틀 자국 테두리가 있다.
 */
export function saeroBread(size: number, look: BreadLook): THREE.Group {
  const g = new THREE.Group();
  const R = size / 2;
  const color = BREAD_COLOR[look];
  const crust = new THREE.MeshPhysicalMaterial({
    color, roughness: look === 'batter' ? 0.35 : 0.62, clearcoat: look === 'batter' ? 0.6 : 0.15,
    sheen: 0.5, sheenColor: new THREE.Color(0xfff1c9), envMapIntensity: 0.8,
  });
  g.add(ball(R, crust, 0, 0, 0, 1, 0.92, 0.42));
  // 틀 자국 테두리
  const rim = mesh(new THREE.TorusGeometry(R * 0.93, R * 0.07, 10, 48), crust, 0, 0, R * 0.05);
  rim.scale.set(1, 0.92, 1);
  g.add(rim);
  // 새싹 꼭지(빵 반죽으로 된)
  for (const s of [-1, 1]) {
    const l = ball(R * 0.2, crust, s * R * 0.17, R * 1.0, 0, 1, 0.5, 0.35);
    l.rotation.z = s * -0.5;
    g.add(l);
  }
  if (look === 'batter') {
    // 반죽: 윤기 나는 기포 몇 개
    const bub = plastic(0xfff6d8, { roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.8 });
    for (const [x, y] of [[-0.3, 0.2], [0.25, -0.15], [0.05, 0.35], [-0.1, -0.35]]) g.add(ball(R * 0.06, bub, x * R, y * R, R * 0.4));
    return g;
  }
  // 얼굴(구운 자국처럼 진한 갈색). 탄 빵은 눈을 질끈 감는다
  const ink = matte(look === 'burnt' ? 0x16100c : 0x5a2f14);
  for (const s of [-1, 1]) {
    if (look === 'burnt') {
      const lid = mesh(new THREE.TorusGeometry(R * 0.12, R * 0.035, 8, 16, Math.PI), ink, s * R * 0.32, R * 0.05, R * 0.4);
      lid.rotation.z = Math.PI;
      g.add(lid);
    } else {
      g.add(ball(R * 0.1, ink, s * R * 0.32, R * 0.08, R * 0.38, 0.9, 1.15, 0.5));
      if (look === 'golden') {
        g.add(ball(R * 0.12, plastic(0xff9a7a, { transparent: true, opacity: 0.55, roughness: 0.8, clearcoat: 0 }),
          s * R * 0.56, -R * 0.14, R * 0.34, 1, 0.6, 0.3));
      }
    }
  }
  const mouth = mesh(new THREE.TorusGeometry(R * 0.1, R * 0.03, 8, 16, Math.PI), ink, 0, -R * 0.1, R * 0.4);
  mouth.rotation.z = look === 'burnt' ? 0 : Math.PI;
  g.add(mouth);
  if (look === 'golden') {
    // 잘 구운 빵의 윤기 하이라이트
    g.add(ball(R * 0.18, shiny(0xfff2c0, { transparent: true, opacity: 0.45 }), -R * 0.35, R * 0.38, R * 0.36, 1.4, 0.6, 0.2));
  }
  return g;
}

/** 시간 아이템: 노란 자명종(+10초). 두 게임(달리기·빵 굽기)이 같이 쓴다 */
export function alarmClock(size: number): THREE.Group {
  const g = new THREE.Group();
  const R = size * 0.36;
  const body = plastic(0xf7f8fa, { roughness: 0.25, clearcoat: 1 });
  const rim = mesh(new THREE.CylinderGeometry(R, R, R * 0.55, 40), body);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const face = mesh(new THREE.CircleGeometry(R * 0.82, 40), new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.4 }), 0, 0, R * 0.28);
  g.add(face);
  const ink = plastic(0x17302a, { roughness: 0.2 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(ball(R * (i % 3 === 0 ? 0.06 : 0.035), ink, Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66, R * 0.3));
  }
  const hand = (len: number, angle: number, w: number) => {
    const m = mesh(rbox(w, len, R * 0.04, w * 0.45), ink, 0, 0, R * 0.32);
    m.geometry.translate(0, len / 2, 0);
    m.rotation.z = angle;
    g.add(m);
  };
  hand(R * 0.5, -0.9, R * 0.09);
  hand(R * 0.36, 1.2, R * 0.11);
  g.add(ball(R * 0.08, plastic(0xe8003d, { roughness: 0.3, clearcoat: 1 }), 0, 0, R * 0.34));
  // 종 두 개와 다리
  const bell = plastic(0xe8003d, { roughness: 0.25, clearcoat: 1 });
  for (const s of [-1, 1]) {
    g.add(ball(R * 0.3, bell, s * R * 0.62, R * 0.86, 0, 1, 0.75, 1));
    const leg = mesh(new THREE.CylinderGeometry(R * 0.06, R * 0.08, R * 0.3, 10), ink, s * R * 0.6, -R * 1.0, 0);
    leg.rotation.z = s * 0.5;
    g.add(leg);
  }
  g.add(mesh(new THREE.CylinderGeometry(R * 0.07, R * 0.07, R * 0.22, 10), ink, 0, R * 1.08, 0));
  return g;
}

/** 스피드 물약: 둥근 유리 플라스크 안에 반짝이는 민트 물약 + 코르크 + 번개 표시 */
export function speedPotion(size: number): THREE.Group {
  const g = new THREE.Group();
  const R = size * 0.3;
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.55, clearcoat: 1, envMapIntensity: 1.6 });
  const liquid = new THREE.MeshPhysicalMaterial({ color: 0x3fd6c0, roughness: 0.15, clearcoat: 1, emissive: 0x1a8f7f, emissiveIntensity: 0.35 });
  g.add(ball(R * 0.86, liquid, 0, -R * 0.12, 0, 1, 0.9, 1));
  g.add(ball(R, glass, 0, -R * 0.05, 0));
  const neck = mesh(new THREE.CylinderGeometry(R * 0.28, R * 0.34, R * 0.6, 20), glass, 0, R * 1.1, 0);
  g.add(neck);
  g.add(mesh(new THREE.CylinderGeometry(R * 0.3, R * 0.26, R * 0.32, 16), matte(0xc08a5a), 0, R * 1.52, 0));
  // 번개(노란 지그재그)
  const bolt = new THREE.Shape();
  const k = R * 0.55;
  bolt.moveTo(0.15 * k, 0.9 * k);
  bolt.lineTo(-0.45 * k, -0.05 * k);
  bolt.lineTo(-0.02 * k, -0.05 * k);
  bolt.lineTo(-0.2 * k, -0.9 * k);
  bolt.lineTo(0.45 * k, 0.12 * k);
  bolt.lineTo(0.02 * k, 0.12 * k);
  bolt.closePath();
  const bg = new THREE.ExtrudeGeometry(bolt, { depth: R * 0.12, bevelEnabled: true, bevelSize: R * 0.03, bevelThickness: R * 0.03, bevelSegments: 2 });
  g.add(mesh(bg, plastic(0xffcf4a, { roughness: 0.2, clearcoat: 1, emissive: 0x806000, emissiveIntensity: 0.3 }), 0, -R * 0.1, R * 0.95));
  // 하이라이트
  g.add(ball(R * 0.16, shiny(0xffffff, { transparent: true, opacity: 0.8 }), -R * 0.42, R * 0.35, R * 0.75, 1, 1.4, 0.4));
  return g;
}
