import { art, daysLeftInMonth, num } from '../art';
import { pharmacistBasketUrl, pharmacistUrl } from '../pharmacist';
import { clear, el } from '../dom';
import type { Me, Rankings, ScoreGameKey } from '../types';

export interface HomeHandlers {
  onDraw: () => void;
  onPlay: (game: ScoreGameKey) => void;
  onOpenBoard: (boardId: number) => void;
  onRankings: () => void;
  onClose: () => void;
}

/**
 * 게임 홈(기획안 SB-03). 위: 약국명·닫기, 오늘 남은 기회. 가운데: 게임 카드.
 * 그 아래 월간 랭킹 카드(1~3위·내 순위·보상)를 크게 보여 주고, 도감판, 하단 메뉴 순.
 */
export function renderHome(root: HTMLElement, me: Me, h: HomeHandlers, ranking: Rankings | null = null) {
  clear(root);
  const canDraw = me.remaining > 0;
  const catchLeft = me.games?.catch?.playsLeft ?? 0;
  const mergeLeft = me.games?.merge?.playsLeft ?? 0;
  const runLeft = me.games?.run?.playsLeft ?? 0;
  const bakeLeft = me.games?.bake?.playsLeft ?? 0;
  const smashLeft = me.games?.smash?.playsLeft ?? 0;
  const basketLeft = me.games?.basket?.playsLeft ?? 0;
  // 사이트 설정에서 켠 게임만 보여 준다(값이 없으면 켜진 것으로 본다)
  const on = {
    claw: me.clawEnabled !== false,
    catch: me.games?.catch?.enabled !== false,
    merge: me.games?.merge?.enabled !== false,
    run: me.games?.run?.enabled === true,
    bake: me.games?.bake?.enabled === true,
    smash: me.games?.smash?.enabled === true,
    basket: me.games?.basket?.enabled === true,
  };

  const close = el('button', { className: 'icon-btn', 'data-action': 'close', 'aria-label': '닫기' }, '✕');
  close.addEventListener('click', h.onClose);
  const header = el('header', { className: 'top' }, el('span', { className: 'chip name' }, me.displayName), close);

  const status = el('div', { className: 'status-row' },
    on.claw ? el('span', { className: 'chip accent' }, `오늘 뽑기 ${me.remaining}`) : null,
    on.catch ? el('span', { className: 'chip' }, `세균 잡기 ${catchLeft}판`) : null,
    on.merge ? el('span', { className: 'chip' }, `알약 ${mergeLeft}판`) : null,
    on.run ? el('span', { className: 'chip' }, `달리기 ${runLeft}판`) : null,
    on.bake ? el('span', { className: 'chip' }, `빵 굽기 ${bakeLeft}판`) : null,
    on.smash ? el('span', { className: 'chip' }, `팡팡 ${smashLeft}판`) : null,
    on.basket ? el('span', { className: 'chip' }, `바구니 ${basketLeft}판`) : null);

  const drawCard = el('button', { className: 'game-tile green', 'data-action': 'draw', disabled: !canDraw },
    art('machine'),
    el('b', {}, '새로팜 뽑기'),
    el('small', {}, canDraw ? `꽝 없이 매번 1개 · ${me.remaining}회 남음` : '내일 또 만나요'));
  drawCard.addEventListener('click', () => {
    if (canDraw) h.onDraw();
  });

  // 세균 잡기 카드: 언덕 배경 위에 입체 세균이 구멍에서 고개를 내민다(3D 그림은 따로 불러와 조금 늦게 나타난다)
  const moleArt = art('mole');
  void Promise.all([import('../three3d/bake'), import('../three3d/models')]).then(([{ bakedUrl }, { germ }]) => {
    const g = bakedUrl('home-catch-germ', 96, 96, () => germ(90, false, 'purple'));
    if (g) moleArt.append(el('img', { className: 'tile-friend', src: g, alt: '' }));
  }).catch(() => {});
  const catchCard = el('button', { className: 'game-tile', 'data-game': 'catch', disabled: catchLeft <= 0 },
    moleArt,
    el('b', {}, '세균 잡기'),
    el('small', {}, catchLeft > 0 ? `30초 · ${catchLeft}판 남음` : '내일 또!'));
  catchCard.addEventListener('click', () => {
    if (catchLeft > 0) h.onPlay('catch');
  });

  const mergeCard = el('button', { className: 'game-tile wide', 'data-game': 'merge', disabled: mergeLeft <= 0 },
    art('pills'),
    el('span', { className: 'tile-text' },
      el('b', {}, '알약 합치기'),
      el('small', {}, '같은 알약끼리 합쳐 새로 캡슐까지!'),
      el('span', { className: mergeLeft > 0 ? 'chip accent' : 'chip' }, mergeLeft > 0 ? `${mergeLeft}판 남음` : '내일 또!')));
  mergeCard.addEventListener('click', () => {
    if (mergeLeft > 0) h.onPlay('merge');
  });

  const runArt = el('span', { className: 'art art-run' });
  const hero = pharmacistUrl(false);
  if (hero) runArt.append(el('img', { className: 'tile-hero', src: hero, alt: '' }));
  const runCard = el('button', { className: 'game-tile wide run', 'data-game': 'run', disabled: runLeft <= 0 },
    runArt,
    el('span', { className: 'tile-text' },
      el('b', {}, '새로 달리기'),
      el('small', {}, '목숨 3개로 스테이지를 이어 달려요! 약봉투는 목숨 +1'),
      el('span', { className: runLeft > 0 ? 'chip accent' : 'chip' }, runLeft > 0 ? `${runLeft}판 남음` : '내일 또!')));
  runCard.addEventListener('click', () => {
    if (runLeft > 0) h.onPlay('run');
  });

  // 새로빵 굽기 카드: 무쇠 틀 위에 노릇한 새로빵
  const bakeArt = el('span', { className: 'art art-bake' });
  // 3D 그림 엔진은 무거워서 홈 첫 화면과 따로 불러온다(카드 그림은 조금 늦게 나타난다)
  if (on.bake) {
    void Promise.all([import('../three3d/bake'), import('../three3d/models')]).then(([{ bakedUrl }, { saeroBread }]) => {
      const golden = bakedUrl('saero-bread-golden', 84, 84, () => saeroBread(76, 'golden'), { tilt: 0.25 });
      const light = bakedUrl('saero-bread-light', 84, 84, () => saeroBread(76, 'light'), { tilt: 0.25 });
      if (golden) bakeArt.append(el('img', { src: golden, alt: '' }), el('img', { src: light, alt: '' }));
    }).catch(() => {});
  }
  const bakeCard = el('button', { className: 'game-tile wide bake', 'data-game': 'bake', disabled: bakeLeft <= 0 },
    bakeArt,
    el('span', { className: 'tile-text' },
      el('b', {}, '새로빵 굽기'),
      el('small', {}, '타이밍 맞춰 뒤집고 꺼내서 손님 주문을 채워요!'),
      el('span', { className: bakeLeft > 0 ? 'chip accent' : 'chip' }, bakeLeft > 0 ? `${bakeLeft}판 남음` : '내일 또!')));
  bakeCard.addEventListener('click', () => {
    if (bakeLeft > 0) h.onPlay('bake');
  });

  // 세균 팡팡 카드: 떨어지는 세균 두 마리 + ← →
  const smashArt = el('span', { className: 'art art-smash' });
  if (on.smash) {
    void Promise.all([import('../three3d/bake'), import('../three3d/models')]).then(([{ bakedUrl }, { germ }]) => {
      const g = bakedUrl('smash-germ', 64, 64, () => germ(60));
      if (g) smashArt.append(el('img', { src: g, alt: '' }), el('img', { src: g, alt: '' }));
    }).catch(() => {});
  }
  const smashCard = el('button', { className: 'game-tile wide smash', 'data-game': 'smash', disabled: smashLeft <= 0 },
    smashArt,
    el('span', { className: 'tile-text' },
      el('b', {}, '세균 팡팡'),
      el('small', {}, '떨어지는 세균을 ← →로 박자 맞춰 팡! 캡슐은 먹으면 목숨 +1'),
      el('span', { className: smashLeft > 0 ? 'chip accent' : 'chip' }, smashLeft > 0 ? `${smashLeft}판 남음` : '내일 또!')));
  smashCard.addEventListener('click', () => {
    if (smashLeft > 0) h.onPlay('smash');
  });

  // 약 바구니 카드: 바구니 인 약사님 + 떨어지는 캡슐
  const basketArt = el('span', { className: 'art art-basket' }, el('img', { className: 'b-hero', src: pharmacistBasketUrl(), alt: '' }));
  if (on.basket) {
    void Promise.all([import('../three3d/bake'), import('../three3d/models')]).then(([{ bakedUrl }, { vitamin }]) => {
      const p = bakedUrl('basket-pill', 56, 56, () => vitamin(52));
      if (p) basketArt.append(el('img', { className: 'b-pill', src: p, alt: '' }));
    }).catch(() => {});
  }
  const basketCard = el('button', { className: 'game-tile wide basket', 'data-game': 'basket', disabled: basketLeft <= 0 },
    basketArt,
    el('span', { className: 'tile-text' },
      el('b', {}, '약 바구니'),
      el('small', {}, '바구니로 약을 받고 세균은 피해요! 하트는 목숨 +1'),
      el('span', { className: basketLeft > 0 ? 'chip accent' : 'chip' }, basketLeft > 0 ? `${basketLeft}판 남음` : '내일 또!')));
  basketCard.addEventListener('click', () => {
    if (basketLeft > 0) h.onPlay('basket');
  });

  const games = el('section', { className: 'game-grid' },
    on.claw ? drawCard : null, on.catch ? catchCard : null, on.merge ? mergeCard : null, on.run ? runCard : null,
    on.bake ? bakeCard : null, on.smash ? smashCard : null, on.basket ? basketCard : null);

  root.append(header, status, games, rankingCard(ranking, h.onRankings), boardsSection(me, h));

  const r = me.guide.rates;
  const guide = el('details', { className: 'guide', id: 'guide' },
    el('summary', {}, '이용 안내'),
    el('p', {}, `뽑기는 꽝 없이 매번 인형 하나를 받아요. 등급 확률: 일반 ${r.common}% · 희귀 ${r.rare}% · 전설 ${r.legend}%`),
    el('p', {}, '세균 잡기·알약 합치기는 하루 정해진 판수만큼 할 수 있어요. 도중에 나가면 그 판은 무효이고 판수는 줄지 않아요.'),
    el('p', {}, '월간 랭킹은 세균 잡기 이번 달 최고 점수로 정해요.'),
    el('p', {}, '남은 기회는 다음 날로 넘어가지 않습니다.'),
    el('p', {}, '게임 보상의 지급 여부와 내용은 이용 중인 사이트의 정책을 따릅니다.'));

  const menu = el('nav', { className: 'bottom-menu' });
  const items: [string, () => void][] = [
    ['도감', () => root.querySelector('.boards')?.scrollIntoView({ behavior: 'smooth' })],
    ['랭킹', h.onRankings],
    ['안내', () => {
      guide.open = true;
      guide.scrollIntoView({ behavior: 'smooth' });
    }],
  ];
  for (const [label, fn] of items) {
    const b = el('button', { 'data-menu': label }, label);
    b.addEventListener('click', fn);
    menu.append(b);
  }
  root.append(guide, menu);
}

/** 월간 랭킹 카드: 남은 기간, 보상, 1~3위, 내 순위. 홈에서 랭킹이 바로 보이게 한다. */
function rankingCard(ranking: Rankings | null, onOpen: () => void): HTMLElement {
  const now = new Date();
  const card = el('button', { className: 'rank-card', 'data-action': 'rankings' },
    el('span', { className: 'rank-card-title' }, `${now.getMonth() + 1}월 세균 잡기 랭킹 · D-${daysLeftInMonth(now)}`));
  if (ranking?.prizes && ranking.prizes.length > 0) {
    card.append(el('span', { className: 'prize-pill' }, ranking.prizes.join(' · ')));
  }
  const top = el('ol', { className: 'mini-podium' });
  const rows = ranking?.items.slice(0, 3) ?? [];
  if (rows.length === 0) {
    top.append(el('li', { className: 'empty' }, '아직 기록이 없어요. 첫 1위에 도전해 보세요!'));
  }
  for (const row of rows) {
    top.append(el('li', { className: `place-${row.rank}` },
      el('span', { className: 'medal' }, `${row.rank}`),
      el('span', { className: 'who' }, row.displayName),
      el('b', {}, `${num(row.score)}점`)));
  }
  card.append(top,
    el('span', { className: 'my-line' },
      ranking?.me ? `내 순위 ${ranking.me.rank}위 · ${num(ranking.me.score)}점` : '내 기록 없음 · 세균 잡기로 참여해요',
      el('span', { className: 'go' }, '전체 랭킹 ›')));
  card.addEventListener('click', onOpen);
  return card;
}

function boardsSection(me: Me, h: HomeHandlers): HTMLElement {
  const boards = el('section', { className: 'boards' }, el('h3', {}, '도감판'));
  for (const b of me.boards) {
    const tab = el('button', { className: b.id === me.activeBoardId ? 'board-tab active' : 'board-tab', 'data-board': b.id },
      el('b', {}, b.name),
      el('span', { className: 'progress' }, el('span', { className: 'bar', style: `width:${Math.round((b.owned / 9) * 100)}%` })),
      el('span', {}, `${b.owned}/9`),
      b.bingoLines.length > 0 ? el('span', { className: 'bingo-badge' }, `빙고 ${b.bingoLines.length}`) : null);
    tab.addEventListener('click', () => h.onOpenBoard(b.id));
    boards.append(tab);
  }
  return boards;
}
