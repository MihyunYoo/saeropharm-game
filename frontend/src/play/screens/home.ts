import { clear, el } from '../dom';
import type { Me } from '../types';

export interface HomeHandlers {
  onDraw: () => void;
  onOpenBoard: (boardId: number) => void;
  onRankings: () => void;
  onClose: () => void;
}

export function renderHome(root: HTMLElement, me: Me, h: HomeHandlers) {
  clear(root);
  const canDraw = me.remaining > 0;

  const header = el('header', { className: 'top' },
    el('span', { className: 'chip name' }, me.displayName),
    el('button', { className: 'icon-btn', 'data-action': 'close', 'aria-label': '닫기' }, '✕'));
  header.querySelector('[data-action="close"]')!.addEventListener('click', h.onClose);

  const status = el('div', { className: 'status' },
    el('span', { className: 'chip accent' }, `오늘 뽑기 ${me.remaining}`));

  const drawCard = el('section', { className: 'game-card' },
    el('div', { className: 'mini-machine', 'aria-hidden': 'true' }),
    el('h2', {}, '새로팜 뽑기'),
    el('button', { className: 'cta', 'data-action': 'draw', disabled: !canDraw }, canDraw ? '뽑으러 가기' : '오늘은 끝!'));
  if (!canDraw) {
    drawCard.append(el('p', { className: 'hint' },
      '내일 또 만나요 · 내일 첫 접속(출석)과 추천 상품 둘러보기로 기회를 얻을 수 있어요.'));
  }
  drawCard.querySelector('[data-action="draw"]')!.addEventListener('click', () => {
    if (canDraw) {
      h.onDraw();
    }
  });

  const boards = el('section', { className: 'boards' }, el('h3', {}, '도감판'));
  for (const b of me.boards) {
    const tab = el('button', { className: b.id === me.activeBoardId ? 'board-tab active' : 'board-tab', 'data-board': b.id },
      el('b', {}, b.name),
      el('span', {}, `${b.owned}/9`),
      b.bingoLines.length > 0 ? el('span', { className: 'bingo-badge' }, `빙고 ${b.bingoLines.length}`) : null);
    tab.addEventListener('click', () => h.onOpenBoard(b.id));
    boards.append(tab);
  }

  const rankingBtn = el('button', { className: 'link-btn', 'data-action': 'rankings' }, '랭킹 보기');
  rankingBtn.addEventListener('click', h.onRankings);

  const r = me.guide.rates;
  const guide = el('details', { className: 'guide' },
    el('summary', {}, '이용 안내'),
    el('p', {}, `등급 확률: 일반 ${r.common}% · 희귀 ${r.rare}% · 전설 ${r.legend}%`),
    el('p', {}, '남은 기회는 다음 날로 넘어가지 않습니다.'),
    el('p', {}, '게임 보상의 지급 여부와 내용은 이용 중인 사이트의 정책을 따릅니다.'));

  root.append(header, status, drawCard, boards, rankingBtn, guide);
}
