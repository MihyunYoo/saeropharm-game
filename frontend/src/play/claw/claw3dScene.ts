import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Capsule, DrawResult } from '../types';
import { drawCharacter, makeCanvas } from '../paint';
import { attachJuice, type PopKind } from '../fx/juice';
import {
  CAPSULE_R, CHUTE, grabOutcome, keysInput, layoutCapsules, MOVE_TIME_MS, nearest, stepCarriage, stickInput,
  type GrabOutcome, type Vec2,
} from './claw3dMotion';

const RAIL_Y = 1.2;
const CLAW_TOP = 0.9;
/** 캡슐을 집을 때 집게 몸통 높이(캡슐 중심 + 손가락 길이) */
const GRAB_Y = CAPSULE_R + 0.19;
const HOLD_OFFSET = 0.19;

type Phase = 'move' | 'drop' | 'close' | 'lift' | 'carry' | 'release' | 'return' | 'auto' | 'done';


/**
 * 3D 인형뽑기(기기 해상도 그대로, 둥근 광택 재질·부드러운 그림자의 캐주얼 3D). 진짜 기계처럼 조이스틱(또는 방향키)으로 집게를 앞뒤·좌우로 옮기고
 * 내리기 버튼(스페이스)으로 내려 집는다.
 * - 캡슐 11개는 서버가 정한 후보(capsules). 번호마다 바닥 자리가 정해져 있다.
 * - 집게 중심이 캡슐에 잘 맞으면 꽉 잡고(그때 서버에 그 번호로 뽑기), 조금 빗나가면 들다 놓치고, 많이 빗나가면 빈 집게.
 *   놓치면 출구로 돌아와 다시 할 수 있다(기회는 꽉 잡았을 때만 쓴다).
 * - 움직일 수 있는 시간(30초)을 다 쓰면 가장 가까운 캡슐을 자동으로 집는다(꽝 없음).
 * 반환값은 정리 함수. 2D 장면(startClaw)과 같은 모양이라 바꿔 끼울 수 있다.
 */
export function startClaw3d(
  container: HTMLElement,
  capsules: Capsule[],
  onPress: (pick: number) => Promise<DrawResult>,
  onDone: (result: DrawResult) => void,
  onError: (error: unknown) => void,
  onAim: (capsule: Capsule) => void = () => {},
): () => void {
  const spots = layoutCapsules(capsules.length);

  /* ---------- 화면 틀(캔버스 + 글자 겹침 + 조작판) ---------- */
  const host = document.createElement('div');
  host.className = 'claw-canvas claw3d';
  const overlay = document.createElement('div');
  overlay.className = 'claw3d-overlay';
  const timer = document.createElement('span');
  timer.className = 'claw3d-timer';
  const viewBtn = document.createElement('button');
  viewBtn.className = 'claw3d-view';
  viewBtn.textContent = '옆에서 보기';
  viewBtn.setAttribute('data-action', 'view');
  overlay.append(timer, viewBtn);
  host.append(overlay);
  const fx = attachJuice(host);

  const panel = document.createElement('div');
  panel.className = 'claw3d-panel';
  const joy = document.createElement('div');
  joy.className = 'joy';
  joy.setAttribute('role', 'application');
  joy.setAttribute('aria-label', '집게 조이스틱: 끌어서 앞뒤 좌우로 움직여요. 방향키도 돼요');
  const joyShadow = document.createElement('span');
  joyShadow.className = 'joy-shaft';
  const ball = document.createElement('span');
  ball.className = 'joy-ball';
  joy.append(joyShadow, ball);
  const dropBtn = document.createElement('button');
  dropBtn.className = 'drop-btn';
  dropBtn.setAttribute('data-action', 'drop');
  dropBtn.textContent = '내리기';
  const hint = document.createElement('p');
  hint.className = 'claw-note';
  hint.textContent = '조이스틱(방향키)으로 집게를 옮기고 내리기(스페이스) · 가운데를 잘 맞춰야 꽉 잡혀요 · 놓쳐도 다시!';
  panel.append(joy, dropBtn);
  container.append(host, panel, hint);

  /* ---------- 3D 장면 ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.className = 'claw3d-gl';
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 30);
  const FRONT = { pos: new THREE.Vector3(0, 1.5, 2.75), look: new THREE.Vector3(0, 0.36, -0.05) };
  const SIDE = { pos: new THREE.Vector3(2.9, 1.3, 0.1), look: new THREE.Vector3(0, 0.36, 0) };
  let side = false;
  const camLook = FRONT.look.clone();
  camera.position.copy(FRONT.pos);
  camera.lookAt(camLook);

  const resize = () => {
    const w = Math.max(240, Math.min(420, host.clientWidth || 360));
    const h = Math.round(w * 0.98);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // 방 조명 반사(유리·금속·광택 플라스틱이 반짝이게)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();
  const toon = (color: THREE.ColorRepresentation, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, envMapIntensity: 0.7, ...extra });

  scene.add(new THREE.HemisphereLight(0xffffff, 0xa0a4ab, 0.8));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(0.4, 4, 1.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.002;
  sun.shadow.camera.left = -1.4;
  sun.shadow.camera.right = 1.4;
  sun.shadow.camera.top = 1.4;
  sun.shadow.camera.bottom = -1.4;
  scene.add(sun);

  const disposables: { dispose: () => void }[] = [envTex];
  const keep = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };
  const box = (w: number, h: number, d: number) => keep(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.35));

  /* 기계: 바닥 펠트, 뒷벽 그림, 기둥, 지붕 전구, 유리, 출구 */
  const floor = new THREE.Mesh(box(2.3, 0.08, 1.9), toon(0xeceef1));
  floor.position.y = -0.04;
  floor.receiveShadow = true;
  scene.add(floor);
  const base = new THREE.Mesh(box(2.5, 0.7, 2.1), toon(0xf2f3f5));
  base.position.y = -0.43;
  scene.add(base);
  const basePlate = new THREE.Mesh(box(2.52, 0.08, 2.12), toon(0xe8003d));
  basePlate.position.y = -0.1;
  scene.add(basePlate);

  const backTex = keep(canvasTexture(512, 288, drawBackWall));
  const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.3, 1.3)), new THREE.MeshBasicMaterial({ map: backTex }));
  back.position.set(0, 0.62, -0.95);
  scene.add(back);
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.9, 1.3)), toon(0xf7f8fa));
    wall.rotation.y = -sx * Math.PI / 2;
    wall.position.set(sx * 1.15, 0.62, 0);
    wall.receiveShadow = true;
    scene.add(wall);
  }
  for (const [px, pz] of [[-1.15, -0.95], [1.15, -0.95], [-1.15, 0.95], [1.15, 0.95]]) {
    const pillar = new THREE.Mesh(box(0.1, 1.42, 0.1), toon(0xe8003d));
    pillar.position.set(px, 0.62, pz);
    scene.add(pillar);
  }
  const roof = new THREE.Mesh(box(2.5, 0.26, 2.1), toon(0xf2f3f5));
  roof.position.y = 1.42;
  scene.add(roof);
  const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.5, 0.22)), new THREE.MeshBasicMaterial({ map: keep(canvasTexture(512, 72, drawSign)) }));
  sign.position.set(0, 1.42, 1.056);
  scene.add(sign);
  const bulbs: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const bulb = new THREE.Mesh(box(0.07, 0.07, 0.04), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    bulb.position.set(-1.12 + (i * 2.24) / 8, 1.57, 1.06);
    scene.add(bulb);
    bulbs.push(bulb);
  }

  // 출구: 바닥의 어두운 구멍 + 투명 칸막이(주황 테두리)
  const hole = new THREE.Mesh(box(0.44, 0.02, 0.44), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
  hole.position.set(CHUTE.x, 0.005, CHUTE.z);
  scene.add(hole);
  const fenceMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.35, depthWrite: false });
  const rimMat = toon(0xe8003d);
  for (const [fx, fz, w, d] of [[0, -0.23, 0.48, 0.02], [0.23, 0, 0.02, 0.48]] as const) {
    const fence = new THREE.Mesh(box(w, 0.22, d), fenceMat);
    fence.position.set(CHUTE.x + fx, 0.11, CHUTE.z + fz);
    scene.add(fence);
    const rim = new THREE.Mesh(box(w + 0.01, 0.03, d + 0.01), rimMat);
    rim.position.set(CHUTE.x + fx, 0.23, CHUTE.z + fz);
    scene.add(rim);
  }

  // 레일(좌우 벽 위, 앞뒤 방향) + 다리(좌우로 걸친 막대, 앞뒤로 이동) + 수레(다리 위, 좌우로 이동)
  const railMat = toon(0x9ea3ab);
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(box(0.06, 0.05, 1.9), railMat);
    rail.position.set(sx * 1.08, RAIL_Y + 0.04, 0);
    scene.add(rail);
  }
  const bridge = new THREE.Mesh(box(2.16, 0.05, 0.07), railMat);
  bridge.position.y = RAIL_Y;
  scene.add(bridge);
  const carriage = new THREE.Mesh(box(0.16, 0.08, 0.16), toon(0xe8003d));
  carriage.position.y = RAIL_Y - 0.04;
  carriage.castShadow = true;
  scene.add(carriage);
  const cable = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.01, 0.01, 1, 8)), toon(0x555555));
  scene.add(cable);

  // 집게: 몸통 + 팔 3개(위팔 → 안쪽으로 굽은 손가락). spread로 벌리고 오므린다
  const claw = new THREE.Group();
  const metal = toon(0xe2e4e8, { metalness: 0.9, roughness: 0.22, envMapIntensity: 1.2 });
  const hub = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 24)), metal);
  hub.castShadow = true;
  claw.add(hub);
  const cap = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.03, 0.07, 0.05, 24)), toon(0xe8003d));
  cap.position.y = 0.07;
  claw.add(cap);
  const prongs: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const phi = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const mount = new THREE.Group();
    mount.position.set(Math.cos(phi) * 0.06, -0.04, Math.sin(phi) * 0.06);
    mount.rotation.y = -phi;
    const arm = new THREE.Group();
    const upper = new THREE.Mesh(box(0.026, 0.15, 0.026), metal);
    upper.position.y = -0.075;
    upper.castShadow = true;
    const fingerPivot = new THREE.Group();
    fingerPivot.position.y = -0.15;
    fingerPivot.rotation.z = -1.0;
    const finger = new THREE.Mesh(box(0.026, 0.09, 0.026), metal);
    finger.position.y = -0.045;
    finger.castShadow = true;
    fingerPivot.add(finger);
    arm.add(upper, fingerPivot);
    mount.add(arm);
    claw.add(mount);
    prongs.push(arm);
  }
  scene.add(claw);
  const setSpread = (s: number) => prongs.forEach((a) => { a.rotation.z = 0.12 + s * 0.62; });

  // 집게 바로 아래 바닥 표시(진짜 기계엔 없지만 휴대폰에서 앞뒤 거리를 맞추기 쉽게)
  const marker = new THREE.Mesh(keep(new THREE.RingGeometry(0.085, 0.11, 32)),
    new THREE.MeshBasicMaterial({ color: 0xe8003d, transparent: true, opacity: 0.75, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.006;
  scene.add(marker);

  /* 캡슐: 아래 반구(색) + 위 반구(투명) + 띠 + 안의 인형(그림 엔진 캐릭터) + NEW 배지 */
  const sphere = keep(new THREE.SphereGeometry(CAPSULE_R, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));
  const dome = keep(new THREE.SphereGeometry(CAPSULE_R, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2));
  const band = keep(new THREE.TorusGeometry(CAPSULE_R, 0.013, 10, 40));
  const newTex = keep(canvasTexture(64, 64, drawNewBadge));
  const capObjs: { group: THREE.Group; band: THREE.Mesh; pos: Vec2; vy: number; y: number; gone: boolean }[] = [];
  capsules.forEach((c, i) => {
    const tint = c.tint && /^#[0-9A-Fa-f]{6}$/.test(c.tint) ? c.tint : '#FFCF4A';
    const g = new THREE.Group();
    const low = new THREE.Mesh(sphere, new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(tint).lerp(new THREE.Color(0xffffff), 0.4), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1,
      transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }));
    low.castShadow = true;
    low.renderOrder = 1;
    const top = new THREE.Mesh(dome, new THREE.MeshPhysicalMaterial({
      color: 0xf4fffc, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.6, transparent: true, opacity: 0.2, depthWrite: false }));
    top.renderOrder = 3;
    const ringColor = c.rarity === 'LEGEND' ? 0xf2b705 : c.rarity === 'RARE' ? 0xa98be0 : 0xffffff;
    const b = new THREE.Mesh(band, new THREE.MeshStandardMaterial({ color: ringColor, roughness: 0.3, metalness: 0.2,
      emissive: c.rarity === 'COMMON' ? 0x000000 : ringColor, emissiveIntensity: 0.35 }));
    b.rotation.x = Math.PI / 2;
    const doll = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(canvasTexture(128, 128, (ctx) => drawCharacter(ctx, 128, tint, 'happy', { shadow: false }))), depthWrite: false }));
    doll.scale.set(0.22, 0.22, 1);
    doll.position.y = 0.01;
    doll.renderOrder = 2;
    g.add(low, b, doll, top);
    if (c.isNew) {
      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: newTex, depthTest: false }));
      badge.scale.set(0.12, 0.12, 1);
      badge.position.set(0.11, 0.15, 0);
      badge.renderOrder = 5;
      g.add(badge);
    }
    g.rotation.z = (i % 3 - 1) * 0.12;
    g.position.set(spots[i].x, CAPSULE_R, spots[i].z);
    scene.add(g);
    capObjs.push({ group: g, band: b, pos: { ...spots[i] }, vy: 0, y: CAPSULE_R, gone: false });
  });

  // 앞 유리: 비스듬한 반사 줄무늬만(가장 나중에 그림)
  const glass = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.3, 1.3)),
    new THREE.MeshBasicMaterial({ map: keep(canvasTexture(256, 144, drawGlassStreak)), transparent: true, depthWrite: false }));
  glass.position.set(0, 0.62, 0.96);
  glass.renderOrder = 9;
  scene.add(glass);

  // 반짝이 조각(획득 때 터짐)
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xe8003d });
  const sparks: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  const burst = (at: THREE.Vector3, n: number) => {
    const colors = [0xe8003d, 0xffffff, 0xff8fa8, 0xd5d7db];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(box(0.035, 0.035, 0.035), i % 4 === 0 ? sparkMat : new THREE.MeshBasicMaterial({ color: colors[i % 4] }));
      m.position.copy(at);
      scene.add(m);
      sparks.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 1.6, 1 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6), life: 0.9 });
    }
  };

  /* ---------- 상태 ---------- */
  let phase: Phase = 'move';
  let phaseT = 0;
  let moveLeft = MOVE_TIME_MS;
  const pos: Vec2 = { x: CHUTE.x, z: CHUTE.z }; // 수레 위치
  const vel: Vec2 = { x: 0, z: 0 };
  const swing = { x: 0, z: 0, vx: 0, vz: 0 }; // 집게가 줄에 매달려 흔들리는 정도
  let clawY = CLAW_TOP;
  let held = -1;
  let outcome: GrabOutcome = 'miss';
  let target = -1;
  let dropFrom: Vec2 = { x: 0, z: 0 };
  let slipFrom: Vec2 = { x: 0, z: 0 };
  let result: DrawResult | null = null;
  let failed = false;
  let lastAim = -1;
  let auto = false;
  const keys = { up: false, down: false, left: false, right: false };
  let stick: Vec2 = { x: 0, z: 0 };

  const go = (next: Phase) => {
    phase = next;
    phaseT = 0;
    dropBtn.disabled = next !== 'move';
    dropBtn.textContent = next === 'move' ? '내리기' : next === 'done' ? '획득!' : '...';
  };

  // 스티커 글자 연출(공통 fx). 잡으면 흔들림, 획득하면 피버 테두리
  const badgeKind: Record<string, PopKind> = { '잡았다!': 'great', '아깝다!': 'bad', '다시!': 'good', '획득!': 'fever' };
  const badge = (text: string, _color: string, world: THREE.Vector3) => {
    const p = world.clone().project(camera);
    const kind = badgeKind[text] ?? 'good';
    fx.pop(text, kind, Math.min(0.8, Math.max(0.2, (p.x + 1) / 2)), Math.min(0.8, Math.max(0.15, (1 - p.y) / 2)));
    if (kind === 'great') fx.shake(1);
    if (kind === 'fever') fx.fever(2200);
  };

  const clawPos = () => ({ x: pos.x + swing.x, z: pos.z + swing.z });

  const drop = () => {
    if (phase !== 'move') return;
    dropFrom = clawPos();
    go('drop');
  };

  /* ---------- 조작: 조이스틱(끌기) · 방향키 · 스페이스 ---------- */
  const JOY_R = 34;
  let joyId: number | null = null;
  const joyMove = (e: PointerEvent) => {
    const r = joy.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    stick = stickInput(dx, dy, JOY_R);
    const len = Math.min(1, Math.hypot(dx, dy) / JOY_R);
    const a = Math.atan2(dy, dx);
    tiltBall(Math.cos(a) * len, Math.sin(a) * len);
  };
  const tiltBall = (x: number, z: number) => {
    ball.style.transform = `translate(${x * JOY_R}px, ${z * JOY_R}px)`;
    joyShadow.style.transform = `translate(-50%, -100%) rotate(${Math.atan2(-x, z) * 180 / Math.PI + 180}deg) scaleY(${0.3 + Math.hypot(x, z) * 0.7})`;
    joyShadow.style.opacity = String(Math.hypot(x, z) > 0.05 ? 1 : 0);
  };
  joy.addEventListener('pointerdown', (e) => {
    joyId = e.pointerId;
    joy.setPointerCapture(e.pointerId);
    joy.classList.add('held');
    joyMove(e);
  });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyId) joyMove(e);
  });
  const joyEnd = (e: PointerEvent) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    stick = { x: 0, z: 0 };
    joy.classList.remove('held');
    tiltBall(0, 0);
  };
  joy.addEventListener('pointerup', joyEnd);
  joy.addEventListener('pointercancel', joyEnd);
  dropBtn.addEventListener('click', drop);
  viewBtn.addEventListener('click', () => {
    side = !side;
    viewBtn.textContent = side ? '앞에서 보기' : '옆에서 보기';
  });

  const KEY: Record<string, keyof typeof keys> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    const k = KEY[e.key];
    if (k) {
      keys[k] = down;
      e.preventDefault();
      if (joyId === null) {
        const v = keysInput(keys);
        tiltBall(v.x * 0.8, v.z * 0.8);
      }
    } else if (down && (e.key === ' ' || e.key === 'Enter') && phase === 'move') {
      e.preventDefault();
      dropBtn.classList.add('pressed');
      window.setTimeout(() => dropBtn.classList.remove('pressed'), 150);
      drop();
    }
  };
  const keyDown = onKey(true);
  const keyUp = onKey(false);
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);

  /* ---------- 매 프레임 ---------- */
  let raf = 0;
  let last = performance.now();
  let clock = 0;
  setSpread(0.35);

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    phaseT += dt;

    let input: Vec2 = { x: 0, z: 0 };
    if (phase === 'move') {
      const k = keysInput(keys);
      input = stick.x !== 0 || stick.z !== 0 ? stick : k;
      moveLeft -= dt * 1000;
      if (moveLeft <= 0) {
        // 시간 끝: 가장 가까운 캡슐로 스스로 가서 집는다(꽝 없음)
        moveLeft = 0;
        auto = true;
        target = nearest(spotsLeft(), pos).index;
        badge('시간 끝! 가까운 캡슐로', '#F07A3A', new THREE.Vector3(0, 1.05, 0));
        go('auto');
      }
    }
    if (phase === 'move') stepCarriage(pos, vel, input, dt);

    if (phase === 'auto') {
      const t = capObjs[target].pos;
      const dx = t.x - pos.x;
      const dz = t.z - pos.z;
      const d = Math.hypot(dx, dz);
      const stepLen = Math.min(d, 0.8 * dt);
      if (d > 0.001) {
        pos.x += (dx / d) * stepLen;
        pos.z += (dz / d) * stepLen;
      }
      if (d < 0.005) {
        swing.x = swing.z = swing.vx = swing.vz = 0;
        dropFrom = { ...t };
        go('drop');
      }
    } else if (phase === 'drop') {
      // 벌리면서 내려간다. 캡슐 위에서 멈추고, 캡슐이 없으면 바닥 가까이까지
      setSpread(Math.min(1, 0.35 + phaseT * 1.6));
      const n = nearest(spotsLeft(), clawPos());
      const stopY = n.dist < CAPSULE_R * 1.6 ? GRAB_Y + (n.dist < 0.1 ? 0 : 0.04) : 0.2;
      clawY = Math.max(stopY, clawY - dt * 1.1);
      if (clawY <= stopY + 0.0001) go('close');
    } else if (phase === 'close') {
      setSpread(Math.max(0, 1 - phaseT * 2.4));
      if (phaseT >= 0.45) {
        const n = nearest(spotsLeft(), clawPos());
        target = n.index;
        outcome = auto ? 'firm' : grabOutcome(n.dist);
        if (outcome === 'firm') {
          held = target;
          badge('잡았다!', '#2E9479', new THREE.Vector3(pos.x, clawY + 0.2, pos.z));
          navigator.vibrate?.(30);
          // 꽉 잡은 순간 그 번호로 서버에 뽑기(기회는 이때 한 번만 쓴다)
          onPress(target).then((r) => { result = r; }).catch((e) => {
            failed = true;
            onError(e);
          });
        } else if (outcome === 'slip') {
          held = target;
          slipFrom = { ...capObjs[target].pos };
        }
        go('lift');
      }
    } else if (phase === 'lift') {
      clawY = Math.min(CLAW_TOP, clawY + dt * 0.8);
      if (outcome === 'slip' && held >= 0 && clawY > GRAB_Y + 0.22) {
        // 흔들리다 미끄러져 떨어진다
        const c = capObjs[held];
        c.vy = 0;
        // 집게가 빗나간 반대쪽으로 조금 밀려 떨어진다(벽·출구 쪽으로는 가지 않게)
        const nx = Math.max(-0.9, Math.min(0.9, slipFrom.x + (slipFrom.x - dropFrom.x) * 0.5));
        const nz = Math.max(-0.6, Math.min(0.6, slipFrom.z + (slipFrom.z - dropFrom.z) * 0.5));
        c.pos = Math.hypot(nx - CHUTE.x, nz - CHUTE.z) < 0.35 ? slipFrom : { x: nx, z: nz };
        held = -1;
        badge('아깝다!', '#F07A3A', new THREE.Vector3(pos.x, clawY + 0.15, pos.z));
      }
      if (clawY >= CLAW_TOP) {
        if (outcome === 'miss') badge('다시!', '#1F6F5C', new THREE.Vector3(pos.x, clawY + 0.1, pos.z));
        go(outcome === 'firm' ? 'carry' : 'return');
      }
    } else if (phase === 'carry' || phase === 'return') {
      // 출구 위로 돌아온다
      const dx = CHUTE.x - pos.x;
      const dz = CHUTE.z - pos.z;
      const d = Math.hypot(dx, dz);
      const stepLen = Math.min(d, 0.75 * dt);
      if (d > 0.001) {
        pos.x += (dx / d) * stepLen;
        pos.z += (dz / d) * stepLen;
      }
      if (d < 0.005) {
        if (phase === 'carry') {
          go('release');
        } else {
          setSpread(0.35);
          vel.x = vel.z = 0;
          go('move');
        }
      }
    } else if (phase === 'release') {
      setSpread(Math.min(1, phaseT * 2));
      if (held >= 0 && phaseT > 0.25) {
        const c = capObjs[held];
        c.vy = 0;
        c.gone = true;
        held = -1;
      }
      if (failed) {
        go('done');
      } else if (phaseT > 1.1 && result) {
        go('done');
        badge('획득!', '#F07A3A', new THREE.Vector3(CHUTE.x, 0.45, CHUTE.z));
        burst(new THREE.Vector3(CHUTE.x, 0.2, CHUTE.z), 26);
        const r = result;
        window.setTimeout(() => onDone(r), 900);
      }
    }

    // 줄에 매달린 집게의 흔들림: 수레가 가속하면 반대로 밀렸다가 되돌아온다
    const ax = (vel.x - prevVel.x) / Math.max(dt, 1e-3);
    const az = (vel.z - prevVel.z) / Math.max(dt, 1e-3);
    swing.vx += (-38 * swing.x - 3.2 * swing.vx - ax * 0.3) * dt;
    swing.vz += (-38 * swing.z - 3.2 * swing.vz - az * 0.3) * dt;
    swing.x = Math.max(-0.12, Math.min(0.12, swing.x + swing.vx * dt));
    swing.z = Math.max(-0.12, Math.min(0.12, swing.z + swing.vz * dt));
    prevVel.x = vel.x;
    prevVel.z = vel.z;
    if (phase === 'drop' || phase === 'close') {
      swing.x *= 0.9;
      swing.z *= 0.9;
    }

    // 배치
    const cp = clawPos();
    bridge.position.z = pos.z;
    carriage.position.set(pos.x, RAIL_Y - 0.04, pos.z);
    claw.position.set(cp.x, clawY, cp.z);
    const top = new THREE.Vector3(pos.x, RAIL_Y - 0.08, pos.z);
    const bottom = new THREE.Vector3(cp.x, clawY + 0.09, cp.z);
    cable.position.copy(top).add(bottom).multiplyScalar(0.5);
    cable.scale.y = top.distanceTo(bottom);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bottom).normalize());
    marker.position.x = cp.x;
    marker.position.z = cp.z;
    marker.visible = phase === 'move' || phase === 'drop';

    capObjs.forEach((c, i) => {
      if (c.gone) {
        // 출구 구멍으로 떨어져 사라진다
        c.vy -= 9.8 * dt;
        c.y += c.vy * dt;
        c.group.position.set(CHUTE.x, c.y, CHUTE.z);
        c.group.visible = c.y > -0.3;
        return;
      }
      if (i === held) {
        c.y = clawY - HOLD_OFFSET;
        c.pos = { x: cp.x, z: cp.z };
        c.group.rotation.z = Math.sin(clock * (outcome === 'slip' ? 22 : 6)) * (outcome === 'slip' ? 0.25 : 0.05);
      } else if (c.y > CAPSULE_R) {
        c.vy -= 9.8 * dt;
        c.y += c.vy * dt;
        if (c.y <= CAPSULE_R) {
          c.y = CAPSULE_R;
          c.vy = Math.abs(c.vy) > 0.6 ? -c.vy * 0.3 : 0;
        }
      }
      c.group.position.set(c.pos.x, c.y, c.pos.z);
    });

    // 조준: 집게 아래 가장 가까운 캡슐(가까우면 띠를 주황으로 깜빡)
    if (phase === 'move') {
      const n = nearest(spotsLeft(), cp);
      const aimIdx = n.dist < 0.22 ? n.index : -1;
      capObjs.forEach((c, i) => {
        const mat = c.band.material as THREE.MeshStandardMaterial;
        const base = capsules[i].rarity === 'LEGEND' ? 0xf2b705 : capsules[i].rarity === 'RARE' ? 0xa98be0 : 0xffffff;
        mat.color.setHex(i === aimIdx && Math.floor(clock * 6) % 2 === 0 ? 0xe8003d : base);
      });
      if (aimIdx >= 0 && aimIdx !== lastAim) onAim(capsules[aimIdx]);
      lastAim = aimIdx;
    }

    // 지붕 전구 깜빡임, 반짝이 조각
    bulbs.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).color.setHex((Math.floor(clock * 3) + i) % 2 ? 0xffffff : 0xe8003d)));
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      s.v.y -= 4 * dt;
      s.m.position.addScaledVector(s.v, dt);
      if (s.life <= 0) {
        scene.remove(s.m);
        sparks.splice(i, 1);
      }
    }

    // 카메라: 앞/옆 시점을 부드럽게 오간다
    const want = side ? SIDE : FRONT;
    camera.position.lerp(want.pos, Math.min(1, dt * 4));
    camLook.lerp(want.look, Math.min(1, dt * 4));
    camera.lookAt(camLook);

    const sec = Math.ceil(moveLeft / 1000);
    timer.textContent = `00:${String(sec).padStart(2, '0')}`;
    timer.classList.toggle('low', sec <= 5);

    renderer.render(scene, camera);
  };
  const prevVel = { x: 0, z: 0 };
  /** 아직 바닥에 있는(출구로 나가지 않은) 캡슐 자리. 나간 캡슐은 아주 먼 곳으로 */
  function spotsLeft(): Vec2[] {
    return capObjs.map((c) => (c.gone ? { x: 99, z: 99 } : c.pos));
  }
  raf = requestAnimationFrame(frame);
  go('move');

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else if (m) (m as THREE.Material).dispose();
    });
    disposables.forEach((d) => d.dispose());
    renderer.dispose();
    fx.dispose();
    host.remove();
    panel.remove();
    hint.remove();
  };
}

/* ---------- 장면용 고해상도 그림 ---------- */

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const { canvas, ctx } = makeCanvas(w, h, 1);
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawBackWall(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 288);
  sky.addColorStop(0, '#F5F6F8');
  sky.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 288);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [x, y, r] of [[80, 60, 26], [112, 54, 32], [146, 64, 22], [380, 84, 22], [408, 76, 28], [436, 86, 20]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // 언덕 두 겹
  ctx.fillStyle = '#E8EAEE';
  ctx.beginPath();
  ctx.moveTo(0, 210);
  ctx.bezierCurveTo(120, 160, 220, 190, 300, 200);
  ctx.bezierCurveTo(390, 210, 450, 170, 512, 185);
  ctx.lineTo(512, 288);
  ctx.lineTo(0, 288);
  ctx.fill();
  ctx.fillStyle = '#DCDFE4';
  ctx.beginPath();
  ctx.moveTo(0, 245);
  ctx.bezierCurveTo(140, 215, 300, 250, 512, 228);
  ctx.lineTo(512, 288);
  ctx.lineTo(0, 288);
  ctx.fill();
  // 가운데 둥근 약국 십자
  const cross = (x: number, y: number, s: number, color: string) => {
    ctx.fillStyle = color;
    roundRect(ctx, x - s * 0.18, y - s / 2, s * 0.36, s, s * 0.1);
    roundRect(ctx, x - s / 2, y - s * 0.18, s, s * 0.36, s * 0.1);
  };
  cross(256, 120, 120, '#FFFFFF');
  cross(256, 120, 92, '#E8003D');
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.fill();
}

function drawSign(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, 0, 72);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(1, '#F2F3F5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 72);
  ctx.font = '900 50px "Pretendard", "Apple SD Gothic Neo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#FFFFFF';
  ctx.strokeText('새로팜 뽑기', 256, 39);
  ctx.fillStyle = '#E8003D';
  ctx.fillText('새로팜 뽑기', 256, 39);
}

function drawNewBadge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(32, 32, 31, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E8003D';
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFDF8';
  ctx.font = '900 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 32, 34);
}

function drawGlassStreak(ctx: CanvasRenderingContext2D) {
  // 유리에 비친 비스듬한 빛줄기 두 개
  const streak = (x: number, w: number, a: number) => {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + w, 0);
    ctx.lineTo(x + w + 90, 144);
    ctx.lineTo(x + 90, 144);
    ctx.fill();
  };
  streak(20, 26, 0.22);
  streak(56, 10, 0.16);
}
