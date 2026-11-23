import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { matte, plastic, saero } from '../three3d/models';
import type { FriendKind } from './catchEngine';

/**
 * 친구 잡기 3D 무대: 둥근 잔디 섬에 구멍 9개, 구멍에서 3D 새로가 튀어나온다.
 * 판정·점수는 catchScene(catchEngine)이 그대로 하고, 여기는 보이는 것과 터치(어느 구멍인지)만 맡는다.
 * WebGL을 못 쓰면 null(부르는 쪽이 2D 화면을 쓴다).
 */
export interface Catch3d {
  host: HTMLElement;
  /** 매 프레임: 그 구멍에 지금 보일 친구(없으면 null) */
  setHole: (hole: number, kind: FriendKind | null) => void;
  /** 잡은 순간 효과(찌그러짐·별 조각·점수 글자) */
  hit: (hole: number, kind: FriendKind, label: string) => void;
  dispose: () => void;
}

const GAP = 1.3;
const HOLE_R = 0.46;
const DOWN_Y = -0.8;
const UP_Y = 0.34;

export function createCatch3d(onTap: (hole: number) => void): Catch3d | null {
  let renderer: THREE.WebGLRenderer;
  try {
    if (/jsdom/i.test(navigator.userAgent)) return null;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;

  const host = document.createElement('div');
  host.className = 'catch3d';
  const overlay = document.createElement('div');
  overlay.className = 'catch3d-overlay';
  renderer.domElement.className = 'catch3d-gl';
  host.append(renderer.domElement, overlay);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = envTex;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
  camera.position.set(0, 6.4, 5.6);
  camera.lookAt(0, -0.2, 0.25);

  scene.add(new THREE.HemisphereLight(0xfffaf0, 0x6f9c7f, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(-2.5, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(sun);

  const holeX = (h: number) => ((h % 3) - 1) * GAP;
  const holeZ = (h: number) => (Math.floor(h / 3) - 1) * GAP;

  /* 섬: 둥근 사각형에 구멍 9개를 뚫어 두툼하게 뽑아낸다(윗면 잔디, 옆면 흙) */
  const shape = new THREE.Shape();
  const sw = 2.15;
  const sr = 0.7;
  shape.moveTo(-sw + sr, -sw);
  shape.lineTo(sw - sr, -sw);
  shape.quadraticCurveTo(sw, -sw, sw, -sw + sr);
  shape.lineTo(sw, sw - sr);
  shape.quadraticCurveTo(sw, sw, sw - sr, sw);
  shape.lineTo(-sw + sr, sw);
  shape.quadraticCurveTo(-sw, sw, -sw, sw - sr);
  shape.lineTo(-sw, -sw + sr);
  shape.quadraticCurveTo(-sw, -sw, -sw + sr, -sw);
  for (let h = 0; h < 9; h++) {
    const p = new THREE.Path();
    p.absarc(holeX(h), -holeZ(h), HOLE_R, 0, Math.PI * 2, true);
    shape.holes.push(p);
  }
  const islandGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.05, bevelSegments: 4, curveSegments: 36 });
  const grass = matte(0x3fae66, { roughness: 0.9, envMapIntensity: 0.25 });
  const dirt = matte(0x8a5f3b, { envMapIntensity: 0.25 });
  const island = new THREE.Mesh(islandGeo, [grass, dirt]);
  island.rotation.x = -Math.PI / 2;
  island.position.y = -0.6;
  island.receiveShadow = true;
  scene.add(island);
  // 섬 아래 흙 기둥(떠 있는 섬 느낌)
  const under = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.6, 1.2, 40), matte(0x8a6544));
  under.position.y = -1.35;
  under.scale.z = 0.85;
  scene.add(under);

  const rimMat = plastic(0x9a6d45, { roughness: 0.75, clearcoat: 0.1, envMapIntensity: 0.4 });
  // 구멍 안쪽: 위는 흙색, 아래로 갈수록 어두운 그라데이션(정점 색)
  const pitMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  const pitBottom = new THREE.MeshBasicMaterial({ color: 0x1e150e });
  const hitGeo = new THREE.CylinderGeometry(0.6, 0.6, 1.6, 12);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitBoxes: THREE.Mesh[] = [];

  interface Slot { variants: Record<FriendKind, THREE.Group>; kind: FriendKind | null; shown: FriendKind; y: number; squash: number; glow: THREE.Sprite }
  const slots: Slot[] = [];
  const glowTex = radialTexture();
  for (let h = 0; h < 9; h++) {
    const x = holeX(h);
    const z = holeZ(h);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(HOLE_R + 0.04, 0.11, 14, 40), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.08, z);
    rim.castShadow = true;
    rim.receiveShadow = true;
    scene.add(rim);
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(HOLE_R - 0.006, HOLE_R - 0.006, 0.76, 48, 1, true), pitMat);
    pit.position.set(x, -0.25, z);
    {
      const pos = pit.geometry.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      const top = new THREE.Color(0x6b4a2e);
      const deep = new THREE.Color(0x1e140c);
      for (let i = 0; i < pos.count; i++) {
        const c = deep.clone().lerp(top, (pos.getY(i) + 0.38) / 0.76);
        cols.set([c.r, c.g, c.b], i * 3);
      }
      pit.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    }
    scene.add(pit);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(HOLE_R, 48), pitBottom);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(x, -0.6, z);
    scene.add(bottom);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.position.set(x, 0.3, z);
    hit.userData.hole = h;
    scene.add(hit);
    hitBoxes.push(hit);

    const make = (kind: FriendKind) => {
      const g = saero(kind === 'sleepy' ? 0xc3cdca : 0xffcf4a, 0.72, kind === 'special' ? 'gold' : kind === 'sleepy' ? 'sleepy' : 'happy');
      g.traverse((o) => { o.castShadow = true; });
      g.position.set(x, DOWN_Y, z);
      g.rotation.x = -0.35; // 얼굴이 위쪽 카메라를 보게
      g.visible = false;
      scene.add(g);
      return g;
    };
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1.6, 1.6, 1);
    glow.visible = false;
    scene.add(glow);
    slots.push({ variants: { normal: make('normal'), sleepy: make('sleepy'), special: make('special') }, kind: null, shown: 'normal', y: DOWN_Y, squash: 0, glow });
  }

  // 장식: 덤불·꽃·돌(섬 가장자리)
  const bush = plastic(0x2f9a5c, { roughness: 0.6, clearcoat: 0.2, envMapIntensity: 0.4 });
  for (const [x, z, s] of [[-2.0, -1.95, 0.42], [-1.6, -2.05, 0.3], [2.0, -1.9, 0.38], [2.05, 1.2, 0.3], [-2.05, 0.6, 0.26]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(s, 24, 16), bush);
    b.position.set(x, s * 0.55, z);
    b.castShadow = true;
    scene.add(b);
  }
  const petals = [0xff9aa8, 0xffffff, 0xffcf4a];
  [[-0.65, -1.95], [0.7, -1.95], [1.95, -0.6], [-1.95, -0.65], [0.65, 1.95], [-0.7, 1.9], [1.9, 0.62]].forEach(([x, z], i) => {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), plastic(petals[i % 3]));
    f.position.set(x, 0.07, z);
    scene.add(f);
  });

  /* 반짝이 조각 */
  const sparkGeo = new THREE.OctahedronGeometry(0.06);
  const sparks: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  const burst = (x: number, z: number, kind: FriendKind) => {
    const colors = kind === 'special' ? [0xffcf4a, 0xffffff, 0xf2b705] : kind === 'sleepy' ? [0xc9d4e6, 0xffffff] : [0xffcf4a, 0xffffff, 0xf07a3a, 0x6fcfb4];
    const n = kind === 'special' ? 18 : 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }));
      m.position.set(x, 0.5, z);
      scene.add(m);
      sparks.push({ m, v: new THREE.Vector3(Math.cos(a) * 2.2, 2.4 + Math.random() * 1.5, Math.sin(a) * 2.2), life: 0.6 });
    }
  };

  /* 크기·입력 */
  const resize = () => {
    const w = Math.max(240, Math.min(460, host.clientWidth || 340));
    const h = Math.round(w * 0.92);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(host);
  window.addEventListener('resize', resize);

  const ray = new THREE.Raycaster();
  const onDown = (e: PointerEvent) => {
    e.preventDefault();
    const r = renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(p, camera);
    const hitObj = ray.intersectObjects(hitBoxes)[0];
    if (hitObj) onTap(hitObj.object.userData.hole as number);
  };
  renderer.domElement.addEventListener('pointerdown', onDown);

  const label = (hole: number, text: string, kind: FriendKind) => {
    const p = new THREE.Vector3(holeX(hole), 1.0, holeZ(hole)).project(camera);
    const t = document.createElement('span');
    t.className = `catch3d-pop ${kind}`;
    t.textContent = text;
    t.style.left = `${((p.x + 1) / 2) * 100}%`;
    t.style.top = `${((1 - p.y) / 2) * 100}%`;
    overlay.append(t);
    window.setTimeout(() => t.remove(), 700);
  };

  /* 매 프레임 */
  let raf = 0;
  let last = performance.now();
  let clock = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    slots.forEach((s) => {
      const target = s.kind ? UP_Y : DOWN_Y;
      // 올라올 땐 빠르게 튀어 오르고(살짝 넘쳤다 돌아옴), 내려갈 땐 쏙
      s.y += (target - s.y) * Math.min(1, dt * (s.kind ? 18 : 14));
      s.squash = Math.max(0, s.squash - dt * 3);
      (['normal', 'sleepy', 'special'] as FriendKind[]).forEach((k) => {
        const g = s.variants[k];
        const on = k === s.shown && s.y > DOWN_Y + 0.02;
        g.visible = on;
        if (!on) return;
        g.position.y = s.y + (s.kind ? Math.sin(clock * 8) * 0.015 : 0);
        const sq = s.squash;
        g.scale.set(1 + sq * 0.35, 1 - sq * 0.45, 1 + sq * 0.35);
        g.rotation.z = s.kind === 'sleepy' ? Math.sin(clock * 2) * 0.12 : 0;
      });
      s.glow.visible = s.shown === 'special' && s.kind === 'special';
      if (s.glow.visible) {
        const g = s.variants.special;
        s.glow.position.set(g.position.x, g.position.y + 0.05, g.position.z - 0.2);
        s.glow.material.opacity = 0.65 + Math.sin(clock * 10) * 0.25;
      }
    });
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life -= dt;
      sp.v.y -= 9 * dt;
      sp.m.position.addScaledVector(sp.v, dt);
      sp.m.rotation.x += dt * 8;
      sp.m.rotation.y += dt * 6;
      if (sp.life <= 0) {
        scene.remove(sp.m);
        (sp.m.material as THREE.Material).dispose();
        sparks.splice(i, 1);
      }
    }
    renderer.render(scene, camera);
  };
  resize();
  raf = requestAnimationFrame(frame);

  return {
    host,
    setHole(hole, kind) {
      const s = slots[hole];
      if (kind && kind !== s.kind) s.shown = kind;
      s.kind = kind;
    },
    hit(hole, kind, text) {
      const s = slots[hole];
      s.squash = 1;
      s.kind = null; // 잡히면 바로 쏙 들어간다
      burst(holeX(hole), holeZ(hole), kind);
      label(hole, text, kind);
      navigator.vibrate?.(kind === 'sleepy' ? [20, 30, 20] : 15);
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else (mat as THREE.Material | undefined)?.dispose();
      });
      glowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      host.remove();
    },
  };
}

function radialTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,240,170,1)');
    g.addColorStop(0.4, 'rgba(255,214,90,0.55)');
    g.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
