import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHome } from '../src/play/screens/home';
import { renderBoard } from '../src/play/screens/board';
import { renderResult } from '../src/play/screens/result';
import { handleAdClick } from '../src/play/actions';
import type { BoardView, DrawResult, Me } from '../src/play/types';

const me = (remaining: number): Me => ({
  displayName: '새로*약국',
  remaining,
  open: true,
  activeBoardId: 1,
  boards: [{ id: 1, code: 'friends', name: '새로 친구들', owned: 3, bingoLines: [0] }],
  guide: { rates: { common: 75, rare: 22, legend: 3 }, noCarryOver: true },
  games: { catch: { playsLeft: 2, dailyPlays: 3 }, merge: { playsLeft: 0, dailyPlays: 3 } },
});

const cell = (position: number, owned: boolean) => ({
  position, name: `칸${position}`, rarity: 'COMMON', imageUrl: null, tint: '#FFCF4A', owned, count: owned ? 1 : 0,
  ...(owned ? { info: { title: `정보${position}`, body: '본문' } } : {}),
});

let root: HTMLElement;
afterEach(() => {
  root?.remove();
});
function mount() {
  root = document.createElement('div');
  document.body.appendChild(root);
  return root;
}

describe('홈 화면', () => {
  it('기회가 0이면 뽑기 버튼이 비활성화되고 안내가 보인다', () => {
    renderHome(mount(), me(0), { onDraw: vi.fn(), onPlay: vi.fn(), onOpenBoard: vi.fn(), onRankings: vi.fn(), onClose: vi.fn() });
    const btn = root.querySelector('[data-action="draw"]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(root.textContent).toContain('내일 또 만나요');
  });

  it('기회가 있으면 뽑기 버튼을 눌러 onDraw를 부른다', () => {
    const onDraw = vi.fn();
    renderHome(mount(), me(2), { onDraw, onPlay: vi.fn(), onOpenBoard: vi.fn(), onRankings: vi.fn(), onClose: vi.fn() });
    (root.querySelector('[data-action="draw"]') as HTMLButtonElement).click();
    expect(onDraw).toHaveBeenCalledOnce();
    expect(root.textContent).toContain('2');
  });

  it('이용 안내에 확률과 이월 없음이 보인다', () => {
    renderHome(mount(), me(1), { onDraw: vi.fn(), onPlay: vi.fn(), onOpenBoard: vi.fn(), onRankings: vi.fn(), onClose: vi.fn() });
    expect(root.textContent).toContain('75%');
    expect(root.textContent).toContain('다음 날로 넘어가지 않습니다');
  });

  it('미니 게임 카드: 남은 판수가 있으면 onPlay, 없으면 비활성', () => {
    const onPlay = vi.fn();
    renderHome(mount(), me(1), { onDraw: vi.fn(), onPlay, onOpenBoard: vi.fn(), onRankings: vi.fn(), onClose: vi.fn() });
    const catchBtn = root.querySelector('[data-game="catch"]') as HTMLButtonElement;
    const mergeBtn = root.querySelector('[data-game="merge"]') as HTMLButtonElement;
    expect(catchBtn.textContent).toContain('2판 남음');
    catchBtn.click();
    expect(onPlay).toHaveBeenCalledWith('catch');
    expect(mergeBtn.disabled).toBe(true);
  });

  it('홈에 월간 랭킹 카드(1~3위·내 순위·보상)가 보이고 누르면 랭킹으로 간다', () => {
    const onRankings = vi.fn();
    renderHome(mount(), me(1), { onDraw: vi.fn(), onPlay: vi.fn(), onOpenBoard: vi.fn(), onRankings, onClose: vi.fn() }, {
      items: [{ rank: 1, displayName: '행복*약국', score: 990 }],
      me: { rank: 5, displayName: '새로*약국', score: 120 },
      prizes: ['1위 마일리지 5,000P'],
    });
    const card = root.querySelector('.rank-card') as HTMLButtonElement;
    expect(card.textContent).toContain('행복*약국');
    expect(card.textContent).toContain('내 순위 5위');
    expect(card.textContent).toContain('1위 마일리지 5,000P');
    card.click();
    expect(onRankings).toHaveBeenCalledOnce();
  });

  it('사이트에서 끈 게임은 홈에 나오지 않고, 켠 새 게임(달리기)은 나온다', () => {
    const m = { ...me(1), clawEnabled: false,
      games: { catch: { enabled: false, playsLeft: 3, dailyPlays: 3 }, merge: { enabled: true, playsLeft: 3, dailyPlays: 3 },
        run: { enabled: true, playsLeft: 2, dailyPlays: 3 } } };
    renderHome(mount(), m, { onDraw: vi.fn(), onPlay: vi.fn(), onOpenBoard: vi.fn(), onRankings: vi.fn(), onClose: vi.fn() });
    expect(root.querySelector('[data-action="draw"]')).toBeNull();
    expect(root.querySelector('[data-game="catch"]')).toBeNull();
    expect(root.querySelector('[data-game="merge"]')).not.toBeNull();
    expect(root.querySelector('[data-game="run"]')?.textContent).toContain('2판 남음');
  });

  it('새로빵 굽기는 사이트에서 켰을 때만 나오고, 누르면 bake로 시작한다', () => {
    const onPlay = vi.fn();
    const off = { ...me(1), games: { catch: { playsLeft: 3, dailyPlays: 3 }, bake: { playsLeft: 3, dailyPlays: 3 } } };
    renderHome(mount(), off, { onDraw: vi.fn(), onPlay, onOpenBoard: vi.fn(), onRankings: vi.fn(), onClose: vi.fn() });
    expect(root.querySelector('[data-game="bake"]')).toBeNull();
    const on = { ...me(1), games: { bake: { enabled: true, playsLeft: 4, dailyPlays: 5 } } };
    renderHome(mount(), on, { onDraw: vi.fn(), onPlay, onOpenBoard: vi.fn(), onRankings: vi.fn(), onClose: vi.fn() });
    const card = root.querySelector('[data-game="bake"]') as HTMLButtonElement;
    expect(card.textContent).toContain('4판 남음');
    card.click();
    expect(onPlay).toHaveBeenCalledWith('bake');
  });

  it('사용자 문자열은 HTML로 해석하지 않는다', () => {
    const evil = { ...me(1), displayName: '<img src=x onerror=alert(1)>' };
    renderHome(mount(), evil, { onDraw: vi.fn(), onPlay: vi.fn(), onOpenBoard: vi.fn(), onRankings: vi.fn(), onClose: vi.fn() });
    expect(root.querySelector('img[src="x"]')).toBeNull();
  });
});

describe('도감판 화면', () => {
  const view: BoardView = {
    id: 1, code: 'friends', name: '새로 친구들',
    cells: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((p) => cell(p, p < 3)),
    bingoLines: [0], completed: false,
  };

  it('보유하지 않은 칸을 눌러도 정보 카드가 열리지 않는다', () => {
    renderBoard(mount(), view, { onSelect: vi.fn(), onBack: vi.fn(), isActive: true });
    (root.querySelector('[data-pos="5"]') as HTMLElement).click();
    expect(root.querySelector('.info-card')).toBeNull();
  });

  it('보유한 칸을 누르면 정보 카드가 열린다', () => {
    renderBoard(mount(), view, { onSelect: vi.fn(), onBack: vi.fn(), isActive: true });
    (root.querySelector('[data-pos="1"]') as HTMLElement).click();
    expect(root.querySelector('.info-card')?.textContent).toContain('정보1');
  });

  it('완성한 빙고 줄의 칸이 강조된다', () => {
    renderBoard(mount(), view, { onSelect: vi.fn(), onBack: vi.fn(), isActive: true });
    expect(root.querySelector('[data-pos="0"]')?.classList.contains('bingo')).toBe(true);
    expect(root.querySelector('[data-pos="3"]')?.classList.contains('bingo')).toBe(false);
  });
});

describe('결과 화면', () => {
  const result: DrawResult = {
    drawId: 9, boardId: 1, cell: { position: 2, name: '민트 새로', rarity: 'RARE', imageUrl: null, tint: '#6FCFB4' },
    isNew: true, ownedCount: 3, newBingoLines: [0], boardCompleted: false, remaining: 1,
    adCard: { id: 77, title: '오늘의 상품', subtitle: '○○정', imageUrl: '/i.png', linkUrl: 'https://shop/p/1' },
    rewards: [{ id: 1, code: 'BINGO_LINE', label: '반품무료배송쿠폰 1장', status: 'PENDING' }],
  };

  it('새 인형·빙고·리워드(지급 예정)를 보여 준다', () => {
    renderResult(mount(), result, { onAdClick: vi.fn(), onBoard: vi.fn(), onAgain: vi.fn(), onHome: vi.fn() });
    expect(root.textContent).toContain('NEW');
    expect(root.textContent).toContain('빙고');
    expect(root.textContent).toContain('반품무료배송쿠폰 1장');
    expect(root.textContent).toContain('지급 예정');
  });

  it('광고 카드 클릭은 onAdClick으로 전달된다', () => {
    const onAdClick = vi.fn();
    renderResult(mount(), result, { onAdClick, onBoard: vi.fn(), onAgain: vi.fn(), onHome: vi.fn() });
    (root.querySelector('[data-action="ad"]') as HTMLElement).click();
    expect(onAdClick).toHaveBeenCalledWith(result.adCard);
  });
});

describe('광고 카드 클릭 처리', () => {
  it('browse를 먼저 부르고 부모 창에 navigate 메시지를 보낸다', async () => {
    const calls: string[] = [];
    const api = { browse: vi.fn(async () => { calls.push('browse'); return { granted: true, remaining: 2, linkUrl: 'https://shop/p/1' }; }) };
    const post = vi.fn(() => { calls.push('post'); });
    await handleAdClick(api, { id: 77, title: 't', subtitle: null, imageUrl: '/i.png', linkUrl: 'https://shop/p/1' }, post);
    expect(api.browse).toHaveBeenCalledWith(77);
    expect(post).toHaveBeenCalledWith({ source: 'saero-game', type: 'navigate', url: 'https://shop/p/1' });
    expect(calls).toEqual(['browse', 'post']);
  });
});
