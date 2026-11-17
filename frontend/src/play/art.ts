/**
 * 화면용 일러스트(기획안 SB-03·06·09 톤). 코드 안의 고정 SVG만 쓰고, 사용자·운영자 문자열은 절대 넣지 않는다.
 */
export type ArtName = 'machine' | 'mole' | 'pills' | 'podium-char';

const SVG: Record<ArtName, string> = {
  machine: `<svg viewBox="0 0 160 120" aria-hidden="true">
    <path d="M22 44 V34 Q22 8 80 8 Q138 8 138 34 V44 Z" fill="#FFCF4A"/>
    <g fill="#FFFDF8"><circle cx="34" cy="30" r="3"/><circle cx="56" cy="16" r="3"/><circle cx="80" cy="12" r="3"/><circle cx="104" cy="16" r="3"/><circle cx="126" cy="30" r="3"/></g>
    <rect x="22" y="44" width="116" height="66" rx="8" fill="#17302A"/>
    <rect x="29" y="50" width="102" height="52" rx="6" fill="#E9F6F2"/>
    <rect x="78" y="50" width="4" height="18" fill="#4E5E59"/>
    <path d="M72 70 Q66 78 72 86 M88 70 Q94 78 88 86" stroke="#7D8C87" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="70" y="64" width="20" height="9" rx="4" fill="#C9D2CF"/>
    <circle cx="46" cy="92" r="9" fill="#F28B82"/><circle cx="64" cy="95" r="9" fill="#FFCF4A"/><circle cx="112" cy="92" r="9" fill="#A98BE0"/><circle cx="96" cy="96" r="8" fill="#6FCFB4"/>
  </svg>`,
  mole: `<svg viewBox="0 0 160 120" aria-hidden="true">
    <defs><linearGradient id="a-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CDEBF6"/><stop offset="1" stop-color="#EAF7F2"/></linearGradient></defs>
    <rect width="160" height="120" rx="14" fill="url(#a-sky)"/>
    <ellipse cx="38" cy="22" rx="18" ry="6" fill="#fff"/><ellipse cx="124" cy="30" rx="14" ry="5" fill="#fff"/>
    <path d="M0 74 Q50 56 90 66 Q130 76 160 62 V120 H0 Z" fill="#8FBF9F"/>
    <ellipse cx="80" cy="100" rx="36" ry="12" fill="#8C6A4A"/><ellipse cx="80" cy="97" rx="28" ry="8" fill="#2B1E15"/>
    <circle cx="80" cy="80" r="20" fill="#FFCF4A"/>
    <circle cx="73" cy="77" r="3" fill="#17302A"/><circle cx="87" cy="77" r="3" fill="#17302A"/>
    <ellipse cx="68" cy="85" rx="4" ry="2.5" fill="#F28B82" fill-opacity=".7"/><ellipse cx="92" cy="85" rx="4" ry="2.5" fill="#F28B82" fill-opacity=".7"/>
    <path d="M76 86 Q80 90 84 86" stroke="#17302A" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M44 100 A36 12 0 0 0 116 100 L108 97 A28 8 0 0 1 52 97 Z" fill="#8C6A4A"/>
    <path transform="translate(124 60)" d="M0 -9 L2.5 -2.5 L9 0 L2.5 2.5 L0 9 L-2.5 2.5 L-9 0 L-2.5 -2.5 Z" fill="#F2B705"/>
  </svg>`,
  pills: `<svg viewBox="0 0 160 120" aria-hidden="true">
    <rect width="160" height="120" rx="14" fill="#E9F6F2"/>
    <rect x="18" y="14" width="124" height="96" rx="16" fill="none" stroke="#1F6F5C" stroke-width="6"/>
    <line x1="24" y1="40" x2="136" y2="40" stroke="#F07A3A" stroke-width="2" stroke-opacity=".6"/>
    <circle cx="40" cy="96" r="10" fill="#fff" stroke="#17302A" stroke-opacity=".6" stroke-width="2"/>
    <circle cx="62" cy="94" r="12" fill="#F7A8C4" stroke="#17302A" stroke-opacity=".6" stroke-width="2"/>
    <rect x="76" y="84" width="40" height="20" rx="10" fill="#9FD3F2" stroke="#17302A" stroke-opacity=".6" stroke-width="2"/>
    <rect x="34" y="62" width="50" height="22" rx="11" fill="#E8584F"/>
    <path d="M59 62 h14 a11 11 0 0 1 0 22 h-14 Z" fill="#FFF4D1"/>
    <rect x="34" y="62" width="50" height="22" rx="11" fill="none" stroke="#17302A" stroke-opacity=".6" stroke-width="2"/>
    <path d="M100 50 h20 v8 h-4 v4 h8 a6 6 0 0 1 6 6 v30 a6 6 0 0 1 -6 6 h-28 a6 6 0 0 1 -6 -6 v-30 a6 6 0 0 1 6 -6 h8 v-4 h-4 Z" fill="#C0612B" stroke="#17302A" stroke-opacity=".6" stroke-width="2"/>
    <rect x="98" y="76" width="24" height="12" rx="3" fill="#F3E3C3"/>
    <path d="M80 22 v12 M74 28 h12" stroke="#1F6F5C" stroke-width="3" stroke-linecap="round"/>
  </svg>`,
  'podium-char': `<svg viewBox="0 0 60 60" aria-hidden="true">
    <circle cx="30" cy="30" r="26" fill="currentColor" stroke="#FFFDF8" stroke-width="4"/>
    <circle cx="23" cy="28" r="3.5" fill="#17302A"/><circle cx="37" cy="28" r="3.5" fill="#17302A"/>
    <path d="M25 37 Q30 41 35 37" stroke="#17302A" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  </svg>`,
};

/** 고정 일러스트 하나를 span으로 만든다. */
export function art(name: ArtName, className = ''): HTMLElement {
  const span = document.createElement('span');
  span.className = `art art-${name} ${className}`.trim();
  span.innerHTML = SVG[name];
  return span;
}

/** 이번 달 남은 일수(오늘 포함하지 않음). 한국시간 기준. */
export function daysLeftInMonth(now = new Date()): number {
  const kst = new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60_000);
  const last = new Date(kst.getFullYear(), kst.getMonth() + 1, 0).getDate();
  return last - kst.getDate();
}

/** 1,234 형식 */
export function num(n: number): string {
  return n.toLocaleString('ko-KR');
}
