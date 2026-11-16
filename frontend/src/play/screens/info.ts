import { clear, el } from '../dom';

/** 보유한 칸의 정보 카드(건강·복약 정보). */
export function renderInfo(slot: HTMLElement, cellName: string, info: { title: string | null; body: string | null }) {
  clear(slot);
  const close = el('button', { className: 'icon-btn', 'aria-label': '정보 닫기' }, '✕');
  close.addEventListener('click', () => clear(slot));
  slot.append(el('div', { className: 'info-card', role: 'dialog', 'aria-label': `${cellName} 정보` },
    close,
    el('h3', {}, info.title ?? cellName),
    el('p', {}, info.body ?? '')));
}
