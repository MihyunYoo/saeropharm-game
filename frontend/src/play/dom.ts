import { characterUrl } from './paint';

/**
 * 작은 DOM 도우미. 사용자·운영자가 넣은 문자열은 항상 textContent로만 넣어 HTML로 해석되지 않게 한다.
 */
type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | boolean | undefined> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) {
      continue;
    }
    if (key === 'className') {
      node.className = String(value);
    } else if (key.startsWith('data-')) {
      node.setAttribute(key, String(value));
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export function clear(root: HTMLElement) {
  while (root.firstChild) {
    root.removeChild(root.firstChild);
  }
}

/**
 * 캐릭터 그림. 콘솔에서 올린 이미지가 있으면 그것을, 없으면 그림 엔진이 그린 말랑한 '새로'(칸 색)를 쓴다.
 * 아직 못 모은 칸은 물음표 실루엣.
 */
export function character(imageUrl: string | null, tint: string | null, size: number, owned = true): HTMLElement {
  if (owned && imageUrl) {
    return el('img', { className: 'char-img', src: imageUrl, alt: '', width: size, height: size });
  }
  const painted = characterUrl(owned ? tint : null, Math.max(48, Math.round(size)), owned ? 'happy' : 'silhouette');
  if (painted) {
    return el('img', { className: owned ? 'char-img painted' : 'char-img painted silhouette', src: painted, alt: '',
      width: size, height: size });
  }
  const circle = el('div', { className: owned ? 'char' : 'char silhouette' });
  circle.style.width = `${size}px`;
  circle.style.height = `${size}px`;
  if (owned && tint && /^#[0-9A-Fa-f]{6}$/.test(tint)) {
    circle.style.background = tint;
  }
  circle.append(el('span', { className: 'eye left' }), el('span', { className: 'eye right' }));
  return circle;
}

export const RARITY_LABEL: Record<string, string> = { COMMON: '일반', RARE: '희귀', LEGEND: '전설' };

/** 축하 색종이: 결과 화면 위쪽에서 떨어진다(장식이므로 보조기기에는 숨김). */
export function confetti(target: HTMLElement, count = 28) {
  const colors = ['#FFCF4A', '#F07A3A', '#6FCFB4', '#F28B82', '#A98BE0', '#7FB8F0'];
  const layer = el('div', { className: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < count; i++) {
    const piece = el('span', {});
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * 0.6}s`;
    piece.style.animationDuration = `${1.4 + Math.random() * 1.2}s`;
    piece.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    piece.style.setProperty('--drift', `${Math.random() * 60 - 30}px`);
    layer.append(piece);
  }
  target.append(layer);
  setTimeout(() => layer.remove(), 3200);
}
