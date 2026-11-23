import { character, clear, confetti, el, RARITY_LABEL } from '../dom';
import type { AdCard, DrawResult } from '../types';

export interface ResultHandlers {
  onAdClick: (card: AdCard) => void;
  onBoard: () => void;
  onAgain: () => void;
  onHome: () => void;
}

const STATUS_LABEL: Record<string, string> = { PENDING: '지급 예정', PAID: '지급 완료', REJECTED: '미지급' };

export function renderResult(root: HTMLElement, r: DrawResult, h: ResultHandlers) {
  clear(root);
  const rarity = r.cell.rarity.toLowerCase();

  const hero = el('section', { className: `result-hero rarity-${rarity}` },
    el('span', { className: `rarity-pill ${rarity}` }, RARITY_LABEL[r.cell.rarity] ?? r.cell.rarity),
    character(r.cell.imageUrl, r.cell.tint, 140),
    el('h2', {}, r.cell.name),
    el('div', { className: 'row' },
      r.isNew ? el('span', { className: 'chip warm' }, `NEW · ${r.ownedCount}/9`) : el('span', { className: 'chip' }, '이미 가진 인형')));

  const body = el('section', { className: 'result-body' });
  if (r.newBingoLines.length > 0) {
    body.append(el('p', { className: 'celebrate' }, `빙고 ${r.newBingoLines.length}줄 완성!`));
  }
  if (r.boardCompleted) {
    body.append(el('p', { className: 'celebrate' }, '도감판을 모두 채웠어요!'));
  }
  for (const reward of r.rewards) {
    body.append(el('p', { className: 'reward' },
      el('b', {}, reward.label), ` · ${STATUS_LABEL[reward.status] ?? reward.status}`));
  }

  if (r.adCard) {
    const card = r.adCard;
    const ad = el('button', { className: 'ad-card', 'data-action': 'ad' },
      el('img', { src: card.imageUrl, alt: '', width: 64, height: 64 }),
      el('span', { className: 'ad-text' },
        el('small', {}, '오늘의 상품'),
        el('b', {}, card.title),
        card.subtitle ? el('span', {}, card.subtitle) : null),
      el('span', { className: 'chip accent' }, '보러 가기'));
    ad.addEventListener('click', () => h.onAdClick(card));
    body.append(ad);
  }

  const boardBtn = el('button', { className: 'cta ghost', 'data-action': 'board' }, '도감판 보기');
  boardBtn.addEventListener('click', h.onBoard);
  const next = r.remaining > 0
    ? el('button', { className: 'cta', 'data-action': 'again' }, `한 번 더 (${r.remaining})`)
    : el('button', { className: 'cta', 'data-action': 'home' }, '게임 홈');
  next.addEventListener('click', r.remaining > 0 ? h.onAgain : h.onHome);

  root.append(hero, body, el('div', { className: 'actions' }, boardBtn, next));
  confetti(hero, r.cell.rarity === 'COMMON' ? 20 : 40);
}
