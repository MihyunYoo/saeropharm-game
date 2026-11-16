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

/** 이미지가 없으면 색 원으로 그리는 캐릭터(임시 캐릭터: 파비콘 '새'). */
export function character(imageUrl: string | null, tint: string | null, size: number, owned = true): HTMLElement {
  if (owned && imageUrl) {
    return el('img', { className: 'char-img', src: imageUrl, alt: '', width: size, height: size });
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
