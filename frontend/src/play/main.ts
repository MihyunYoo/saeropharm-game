import './styles.css';
import { ApiError, createApi } from './api';
import { handleAdClick } from './actions';
import { newRequestId } from './claw/clawMotion';
import { clear, el } from './dom';
import { renderBoard } from './screens/board';
import { renderHome } from './screens/home';
import { renderRankings } from './screens/rankings';
import { renderResult } from './screens/result';
import type { Me, ParentMessage } from './types';

const root = document.getElementById('app') as HTMLElement;

function post(message: ParentMessage) {
  // 부모(임베드한 사이트)로만 보낸다. 내용은 닫기·리워드 문구·이동 주소뿐이라 민감 정보가 없다.
  if (window.parent !== window) {
    window.parent.postMessage(message, '*');
  }
}

function showMessage(title: string, body: string) {
  clear(root);
  const close = el('button', { className: 'cta', 'data-action': 'close' }, '닫기');
  close.addEventListener('click', () => post({ source: 'saero-game', type: 'close' }));
  root.append(el('section', { className: 'message' }, el('h2', {}, title), el('p', {}, body), close));
}

const api = createApi({
  onExpired: () => showMessage('세션이 만료되었어요', '창을 닫고 다시 열어 주세요.'),
});

let me: Me | null = null;
let rankingPeriod = 'ALL';

async function home() {
  me = await api.me();
  renderHome(root, me, {
    onDraw: () => void claw(),
    onOpenBoard: (id) => void board(id),
    onRankings: () => void rankings(),
    onClose: () => post({ source: 'saero-game', type: 'close' }),
  });
}

async function claw() {
  const { startClaw } = await import('./claw/clawScene');
  clear(root);
  const back = el('button', { className: 'icon-btn', 'aria-label': '뒤로' }, '←');
  root.append(el('header', { className: 'top' }, back, el('h2', {}, '새로팜 뽑기'),
    el('span', { className: 'chip accent' }, `남은 기회 ${me?.remaining ?? 0}`)));
  const stage = el('div', { className: 'claw-stage' });
  root.append(stage);
  let cleanup: (() => void) | null = null;
  back.addEventListener('click', () => {
    cleanup?.();
    void home();
  });
  cleanup = startClaw(stage, () => api.draw(newRequestId()), (result) => {
    cleanup?.();
    result.rewards.forEach((r) => post({ source: 'saero-game', type: 'reward', code: r.code, label: r.label }));
    renderResult(root, result, {
      onAdClick: (card) => void handleAdClick(api, card, post),
      onBoard: () => void board(result.boardId),
      onAgain: () => void claw(),
      onHome: () => void home(),
    });
  }, (error) => {
    cleanup?.();
    if (error instanceof ApiError && error.code === 'NO_CHANCE') {
      showMessage('오늘 기회를 다 썼어요', '내일 또 만나요!');
    } else if (error instanceof ApiError && error.code === 'SITE_CLOSED') {
      showMessage('아직 오픈 전이에요', '조금만 기다려 주세요.');
    } else if (!(error instanceof ApiError && error.status === 401)) {
      showMessage('잠시 문제가 생겼어요', '잠시 후 다시 시도해 주세요.');
    }
  });
}

async function board(id: number) {
  const view = await api.board(id);
  renderBoard(root, view, {
    isActive: me?.activeBoardId === id || (me?.activeBoardId == null && me?.boards[0]?.id === id),
    onBack: () => void home(),
    onSelect: async (boardId) => {
      await api.setActiveBoard(boardId);
      me = await api.me();
      void board(boardId);
    },
  });
}

async function rankings() {
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const data = await api.rankings('COLLECTION', rankingPeriod);
  renderRankings(root, data, {
    period: rankingPeriod,
    monthKey,
    onPeriod: (p) => {
      rankingPeriod = p;
      void rankings();
    },
    onBack: () => void home(),
  });
}

async function start() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('token');
  // 토큰이 주소창·기록에 남지 않도록 즉시 지운다.
  history.replaceState(null, '', window.location.pathname + window.location.search);
  if (!token) {
    showMessage('게임을 열 수 없어요', '사이트에서 게임 버튼을 눌러 다시 열어 주세요.');
    return;
  }
  try {
    await api.exchange(token);
    await home();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      showMessage('게임을 열 수 없어요', '입장 시간이 지났어요. 창을 닫고 다시 열어 주세요.');
    } else {
      showMessage('잠시 문제가 생겼어요', '잠시 후 다시 시도해 주세요.');
    }
  }
}

void start();
