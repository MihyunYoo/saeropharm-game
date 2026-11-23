import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * 3D 모델을 화면 밖에서 한 번 그려 고해상도 그림(캔버스)으로 굽는다.
 * 물리·판정은 기존 2D 게임 그대로 두고, 보이는 모습만 진짜 3D 조명·광택으로 바꿀 때 쓴다.
 * WebGL을 쓸 수 없는 환경(테스트 등)에서는 null을 돌려주고, 부르는 쪽은 2D 그림으로 대신한다.
 */
let renderer: THREE.WebGLRenderer | null = null;
let env: THREE.Texture | null = null;
let unavailable = false;

function setup(): THREE.WebGLRenderer | null {
  if (unavailable) return null;
  if (renderer) return renderer;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    unavailable = true;
    return null;
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    const pmrem = new THREE.PMREMGenerator(renderer);
    env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return renderer;
  } catch {
    unavailable = true;
    return null;
  }
}

export interface BakeOptions {
  /** 그림 배율(기본 2 = 레티나 선명도) */
  scale?: number;
  /** 카메라를 살짝 위에서 내려다보게(라디안). 윗면이 보여 입체감이 난다 */
  tilt?: number;
}

/**
 * w × h(화면 단위) 영역에 build()가 만든 모델을 정면(직교) 카메라로 그린다. 모델은 같은 단위(px)로 만든다.
 * 반환: (w·scale) × (h·scale) 캔버스, 못 그리면 null.
 */
export function bake(w: number, h: number, build: () => THREE.Object3D, opts: BakeOptions = {}): HTMLCanvasElement | null {
  const r = setup();
  if (!r) return null;
  const scale = opts.scale ?? 2;
  const pw = Math.round(w * scale);
  const ph = Math.round(h * scale);
  r.setSize(pw, ph, false);
  r.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.environment = env;
  scene.add(new THREE.HemisphereLight(0xfffaf0, 0x8fb8aa, 1.0));
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(-0.6, 1, 1.2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdff6ff, 0.8);
  rim.position.set(1, 0.4, -0.6);
  scene.add(rim);

  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, -2000, 2000);
  const tilt = opts.tilt ?? 0;
  cam.position.set(0, Math.sin(tilt) * 1000, Math.cos(tilt) * 1000);
  cam.lookAt(0, 0, 0);

  const obj = build();
  scene.add(obj);
  r.render(scene, cam);

  const out = document.createElement('canvas');
  out.width = pw;
  out.height = ph;
  out.getContext('2d')?.drawImage(r.domElement, 0, 0);

  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else (mat as THREE.Material | undefined)?.dispose();
  });
  return out;
}

/** 이미지 주소가 필요한 DOM용(도감·결과 화면 등). 못 그리면 빈 문자열 */
const urlCache = new Map<string, string>();
export function bakedUrl(cacheKey: string, w: number, h: number, build: () => THREE.Object3D, opts: BakeOptions = {}): string {
  const hit = urlCache.get(cacheKey);
  if (hit !== undefined) return hit;
  const c = bake(w, h, build, opts);
  const url = c ? c.toDataURL('image/png') : '';
  urlCache.set(cacheKey, url);
  return url;
}
