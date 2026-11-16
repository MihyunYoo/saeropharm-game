import { clear, el } from '../dom';
import type { Me, ScoreGameKey } from '../types';

export interface HomeHandlers {
  onDraw: () => void;
  onPlay: (game: ScoreGameKey) => void;
  onOpenBoard: (boardId: number) => void;
  onRankings: () => void;
  onClose: () => void;
}

const GAMES: { key: ScoreGameKey; title: string; desc: string; icon: string }[] = [
  { key: 'catch', title: '친구 잡기', desc: '30초 동안 튀어나오는 친구를 잡아요. 황금 친구를 잡으면 뽑기 +1!', icon: 'mole' },
  { key: 'merge', title: '알약 합치기', desc: '같은 알약끼리 합쳐서 새로 캡슐을 만들어요.', icon: 'pill' },
];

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
      '내일 또 만나요 · 내일 첫 접속(출석), 추천 상품 둘러보기, 황금 친구로 기회를 얻을 수 있어요.'));
  }
  drawCard.querySelector('[data-action="draw"]')!.addEventListener('click', () => {
    if (canDraw) {
      h.onDraw();
    }
  });

  const minis = el('section', { className: 'mini-games' });
  for (const g of GAMES) {
    const info = me.games?.[g.key];
    const left = info?.playsLeft ?? 0;
    const card = el('button', { className: 'mini-game', 'data-game': g.key, disabled: left <= 0 },
      el('span', { className: `mini-icon ${g.icon}`, 'aria-hidden': 'true' }),
      el('span', { className: 'mini-text' },
        el('b', {}, g.title),
        el('small', {}, g.desc)),
      el('span', { className: left > 0 ? 'chip accent' : 'chip' }, left > 0 ? `${left}판 남음` : '내일 또!'));
    card.addEventListener('click', () => {
      if (left > 0) {
        h.onPlay(g.key);
      }
    });
    minis.append(card);
  }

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
    el('p', {}, `뽑기 등급 확률: 일반 ${r.common}% · 희귀 ${r.rare}% · 전설 ${r.legend}%`),
    el('p', {}, '친구 잡기·알약 합치기는 하루 정해진 판수만큼 할 수 있어요. 도중에 나가면 그 판은 무효이고 판수는 줄지 않아요.'),
    el('p', {}, '월간 랭킹은 친구 잡기 최고 점수로 정해요.'),
    el('p', {}, '남은 기회는 다음 날로 넘어가지 않습니다.'),
    el('p', {}, '게임 보상의 지급 여부와 내용은 이용 중인 사이트의 정책을 따릅니다.'));

  root.append(header, status, drawCard, minis, boards, rankingBtn, guide);
}
