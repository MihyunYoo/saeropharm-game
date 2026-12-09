/**
 * 새로팜 색 모음. styles.css의 :root 색 이름과 같은 값을 게임 캔버스·3D 모델에서도 쓴다.
 * 새로팜 커뮤니티 톤: 흰·연회색 바탕, 검정 글자, 강조는 빨강(#E8003D) 하나.
 * 새 색을 쓰고 싶으면 여기 먼저 넣고, 이 이름으로 가져다 쓴다.
 */
export const BRAND = {
  ink: 0x1a1a1a,
  green: 0x1a1a1a,
  green2: 0x333333,
  green3: 0x000000,
  /** 새로 캐릭터 노랑(캐릭터·비타민 등 사물에만) */
  yellow: 0xffcf4a,
  gold: 0xe8003d,
  cream: 0xf5f6f8,
  cream2: 0xecedf0,
  card: 0xffffff,
  paper: 0xf5f6f8,
  muted: 0x767676,
  /** 새로팜 빨강: 강조는 이것 하나 */
  accent: 0xe8003d,
  accentDark: 0xb8002f,
  mint: 0xd5d7db,
  pink: 0xff8fa8,
  rare: 0xa98be0,
} as const;

/** 새로 달리기 무대 색: 흰·회색 단조로운 톤 + 빨강 포인트 */
export const RUN = {
  skyTop: 0xf3f4f6,
  skyMid: 0xffffff,
  skyLow: 0xffffff,
  hillFar: 0xeeeff2,
  hillNear: 0xe3e5e9,
  grass: 0x5f6670, // 땅 윗면(짙은 회색)
  grassLight: 0x8a9099,
  dirt: 0xdcdfe4, // 땅 속(옅은 회색)
  dirtDark: 0xc6cad1,
  brick: 0xa9aeb6, // 발판
  box: BRAND.accent, // 비타민 상자(빨강)
  used: 0xd5d7db,
  usedCross: 0xbdbdbd,
  glass: 0xf0f2f5,
  maskTint: 0xffe5ec,
  loseTint: 0x9e9e9e,
} as const;

/** 0xRRGGBB → '#RRGGBB' (캔버스·Phaser 글자용) */
export function css(n: number): string {
  return `#${n.toString(16).padStart(6, '0').toUpperCase()}`;
}
