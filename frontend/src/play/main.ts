import './styles.css';
import { ApiError, createApi } from './api';
import { handleAdClick } from './actions';
import { helpToggle } from './help';
import { newRequestId } from './claw/clawMotion';
import { clear, el } from './dom';
import { renderBoard } from './screens/board';
import { renderHome } from './screens/home';
import { renderRankings } from './screens/rankings';
import { renderResult } from './screens/result';
import { renderScoreResult } from './screens/scoreResult';
import type { FinishSummary, GameStart, Me, ParentMessage, ScoreGameKey } from './types';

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
let rankingMetric = 'CATCH';
let rankingPeriod = 'MONTH';

async function home() {
  // 홈에서 월간 랭킹이 바로 보이도록 함께 불러온다(실패해도 홈은 연다).
  const [m, monthly] = await Promise.all([
    api.me(),
    api.rankings('CATCH', 'MONTH').catch(() => null),
  ]);
  me = m;
  renderHome(root, me, {
    onDraw: () => void claw(),
    onPlay: (game) => void playScoreGame(game),
    onOpenBoard: (id) => void board(id),
    onRankings: () => {
      rankingMetric = 'CATCH';
      rankingPeriod = 'MONTH';
      void rankings();
    },
    onClose: () => post({ source: 'saero-game', type: 'close' }),
  }, monthly);
}

async function claw() {
  // 사이트 설정에 따라 3D 인형뽑기(조이스틱) 또는 2D 타이밍 뽑기. 3D 엔진은 이때만 불러온다
  const use3d = me?.claw3d === true;
  const startClaw = use3d
    ? (await import('./claw/claw3dScene')).startClaw3d
    : (await import('./claw/clawScene')).startClaw;
  clear(root);
  const back = el('button', { className: 'icon-btn', 'aria-label': '뒤로' }, '←');
  const [clawHelp, clawHelpPanel] = helpToggle(use3d ? 'claw3d' : 'claw', me);
  root.append(el('header', { className: 'top' }, back, el('div', { className: 'title-row' }, el('h2', {}, '새로팜 뽑기'), clawHelp),
    el('span', { className: 'chip accent' }, `남은 기회 ${me?.remaining ?? 0}`)), clawHelpPanel);
  const stage = el('div', { className: 'claw-stage' });
  root.append(stage);
  let cleanup: (() => void) | null = null;
  back.addEventListener('click', () => {
    cleanup?.();
    void home();
  });
  const fail = (error: unknown) => {
    cleanup?.();
    if (error instanceof ApiError && error.code === 'NO_CHANCE') {
      showMessage('오늘 기회를 다 썼어요', '내일 또 만나요!');
    } else if (error instanceof ApiError && error.code === 'SITE_CLOSED') {
      showMessage('아직 오픈 전이에요', '조금만 기다려 주세요.');
    } else if (error instanceof ApiError && error.code === 'OFFER_STALE') {
      void claw(); // 캡슐이 바뀌었으면(오래 열어 둠 등) 새 캡슐로 다시
    } else if (!(error instanceof ApiError && error.status === 401)) {
      showMessage('잠시 문제가 생겼어요', '잠시 후 다시 시도해 주세요.');
    }
  };
  // 서버가 확률표로 정한 보이는 캡슐 후보를 먼저 받는다(기회는 누를 때 차감)
  let offer;
  try {
    offer = await api.drawOffer();
  } catch (e) {
    fail(e);
    return;
  }
  const activeBoard = me?.boards.find((b) => b.id === offer.boardId);
  if (activeBoard) {
    stage.append(el('p', { className: 'claw-board' }, '도전 중인 도감판 ', el('b', {}, activeBoard.name),
      ` · ${activeBoard.owned}/9 · NEW 캡슐을 노려 보세요`));
  }
  const offerId = offer.offerId;
  const aimLine = el('p', { className: 'claw-aim' }, ' ');
  const showAim = (c: { name: string; rarity: string; isNew: boolean }) => {
    aimLine.textContent = '';
    aimLine.append('조준 ', el('b', {}, c.name),
      c.rarity !== 'COMMON' ? el('span', { className: `rarity-pill ${c.rarity.toLowerCase()}` }, c.rarity === 'RARE' ? '희귀' : '전설') : '',
      c.isNew ? el('span', { className: 'chip accent' }, 'NEW') : el('span', { className: 'chip' }, '보유 중'));
  };
  cleanup = startClaw(stage, offer.capsules, (pick) => api.draw(newRequestId(), offerId, pick), (result) => {
    cleanup?.();
    result.rewards.forEach((r) => post({ source: 'saero-game', type: 'reward', code: r.code, label: r.label }));
    renderResult(root, result, {
      onAdClick: (card) => void handleAdClick(api, card, post),
      onBoard: () => void board(result.boardId),
      onAgain: () => void claw(),
      onHome: () => void home(),
    });
  }, fail, showAim);
  stage.querySelector('.claw-canvas')?.after(aimLine);
}

/** 변신 단계 아이콘 크기: 몸체의 긴 변에 비례(가장 큰 단계 184px → 34px) */
function tierIconPx(w: number, h: number): number {
  return Math.round(12 + 22 * (Math.max(w, h) / 184));
}

const GAME_TITLE: Record<ScoreGameKey, string> = { catch: '세균 잡기', merge: '알약 합치기', run: '새로 달리기', bake: '새로빵 굽기', smash: '세균 팡팡', basket: '약 바구니' };

function gameError(error: unknown) {
  if (error instanceof ApiError && error.code === 'GAME_DISABLED') {
    showMessage('지금은 쓸 수 없는 게임이에요', '다른 게임을 즐겨 주세요.');
  } else if (error instanceof ApiError && error.code === 'NO_PLAYS') {
    showMessage('오늘 판수를 다 썼어요', '내일 또 만나요!');
  } else if (error instanceof ApiError && error.code === 'TOO_MANY_RESTARTS') {
    showMessage('오늘은 다시 시작할 수 없어요', '내일 또 만나요!');
  } else if (error instanceof ApiError && error.code === 'SITE_CLOSED') {
    showMessage('아직 오픈 전이에요', '조금만 기다려 주세요.');
  } else if (!(error instanceof ApiError && error.status === 401)) {
    showMessage('잠시 문제가 생겼어요', '잠시 후 다시 시도해 주세요.');
  }
}

/** 점수형 게임 공통 흐름: 판 시작(서버) → 장면 → 요약 제출(서버 검증) → 결과 */
async function playScoreGame(game: ScoreGameKey) {
  let start: GameStart;
  try {
    start = await api.startGame(game);
  } catch (e) {
    gameError(e);
    return;
  }
  clear(root);
  const back = el('button', { className: 'icon-btn', 'aria-label': '그만두기' }, '←');
  const [helpBtn, helpPanel] = helpToggle(game, me);
  const header = el('header', { className: 'top' }, back,
    el('div', { className: 'title-row' }, el('h2', {}, GAME_TITLE[game]), helpBtn),
    el('span', { className: 'chip accent' }, `${start.playsLeft}판 남음`));
  const stage = el('div', { className: `${game}-stage game-stage` });
  root.append(header, helpPanel, stage);

  let stop: () => void = () => {};
  const done = async (summary: FinishSummary) => {
    stop();
    try {
      const result = await api.finishGame(game, start.playId, summary);
      renderScoreResult(root, result, {
        onAdClick: (card) => void handleAdClick(api, card, post),
        onAgain: () => void playScoreGame(game),
        onRankings: () => {
          rankingMetric = game === 'catch' ? 'CATCH' : game === 'run' ? 'RUN' : game === 'bake' ? 'BAKE' : game === 'smash' ? 'SMASH' : game === 'basket' ? 'BASKET' : 'MERGE';
          rankingPeriod = 'MONTH';
          void rankings();
        },
        onHome: () => void home(),
      });
    } catch (e) {
      gameError(e);
    }
  };
  // 도중에 나가면 그 판은 제출하지 않는다(서버에서 무효, 판수 유지).
  back.addEventListener('click', () => {
    stop();
    void home();
  });

  if (game === 'run') {
    const { startRun } = await import('./run/runScene');
    const timeEl = el('b', { className: 'timer-pill' }, '⏱ 2:00');
    const livesEl = el('b', { className: 'lives-pill', 'aria-label': '남은 목숨' }, '♥♥♥');
    const levelEl = el('span', { className: 'chip stage-chip' }, 'STAGE 1');
    const scoreEl = el('b', { className: 'score-pill' }, '0점');
    const shieldEl = el('span', { className: 'chip' }, '😷');
    shieldEl.hidden = true;
    const boostEl = el('span', { className: 'chip boost-chip' }, '⚡');
    boostEl.hidden = true;
    stage.append(el('div', { className: 'catch-hud run-hud' }, timeEl, livesEl, levelEl, shieldEl, boostEl, scoreEl));
    let lastLeft = -1;
    let lastLives = -1;
    const handle = startRun(stage, {
      onTick: (t) => {
        const sec = Math.ceil(t.leftMs / 1000);
        if (sec !== lastLeft) {
          // 시계를 먹어 시간이 늘면 타이머가 반짝
          if (lastLeft >= 0 && sec > lastLeft + 1) { timeEl.classList.remove('plus'); void timeEl.offsetWidth; timeEl.classList.add('plus'); }
          lastLeft = sec;
          timeEl.textContent = `⏱ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
          timeEl.classList.toggle('hurry', sec <= 10);
        }
        if (t.lives !== lastLives) {
          const cls = lastLives >= 0 && t.lives < lastLives ? 'minus' : lastLives >= 0 ? 'plus' : '';
          lastLives = t.lives;
          livesEl.textContent = t.lives > 5 ? `♥×${t.lives}` : '♥'.repeat(Math.max(0, t.lives));
          if (cls) { livesEl.classList.remove('plus', 'minus'); void livesEl.offsetWidth; livesEl.classList.add(cls); }
        }
        levelEl.textContent = `STAGE ${t.level}`;
        scoreEl.textContent = `${t.score}점`;
        shieldEl.hidden = !t.shield;
        boostEl.hidden = !t.boost;
      },
      onDone: (t) => void done(t),
    }, start.seed);
    stage.append(el('p', { className: 'hint' }, '약사님이 저절로 달려요! 스페이스·↑ 점프(공중에서 한 번 더 = 이단 점프), ↓ 슬라이드. 휴대폰은 화면 오른쪽 = 점프, 왼쪽 누르고 있기 = 슬라이드. 물약 = 대시, 약봉투 = 목숨 +1, 시계 = +10초.'));
    stop = handle.stop;
  } else if (game === 'basket') {
    const { startBasket } = await import('./basket/basketScene');
    stop = startBasket(stage, start, (r) => void done(r));
  } else if (game === 'smash') {
    const { startSmash } = await import('./smash/smashScene');
    stop = startSmash(stage, start, (r) => void done(r));
  } else if (game === 'bake') {
    const { startBake } = await import('./bake/bakeScene');
    stop = startBake(stage, start, (r) => void done(r));
  } else if (game === 'catch') {
    const { startCatch } = await import('./catch/catchScene');
    stop = startCatch(stage, start, (r) => void done(r));
  } else {
    const { startMerge } = await import('./merge/mergeScene');
    const { TIERS } = await import('./merge/mergeRules');
    const scoreEl = el('b', { className: 'score-pill' }, '0점');
    const endBtn = el('button', { className: 'cta ghost', 'data-action': 'end' }, '여기서 끝내기');
    // 변신 단계: 게임 중에도 보이도록 용기 위에 한 줄로 둔다. 지금까지 만든 단계는 밝게, 가장 높은 단계는 테두리로 강조.
    const steps = TIERS.map((t, i) => el('li', { className: i === 0 ? 'tier reached top' : 'tier', 'data-tier': i, title: t.name },
      // 아이콘도 실제 크기 비율대로 커지게(가장 작은 것 약 14px → 가장 큰 것 34px)
      el('span', { className: 'tier-img', style: `width:${tierIconPx(t.w, t.h)}px;height:${tierIconPx(t.w, t.h)}px` })));
    const nowEl = el('span', { className: 'tier-now' });
    const showReached = (reached: number) => {
      steps.forEach((li, i) => {
        li.classList.toggle('reached', i <= reached);
        li.classList.toggle('top', i === reached);
      });
      nowEl.textContent = '';
      nowEl.append('지금 ', el('b', {}, TIERS[reached].name),
        reached < TIERS.length - 1 ? ` → 다음 ${TIERS[reached + 1].name}` : ' · 최종 단계!');
    };
    showReached(0);
    stage.append(
      el('div', { className: 'catch-hud plain' }, el('span', { className: 'hud-label' }, '점수'), scoreEl, nowEl),
      el('section', { className: 'tier-strip', 'aria-label': '변신 단계' }, el('ol', {}, ...steps)));
    const handle = startMerge(stage, start.seed, {
      onScore: (t, reached) => {
        scoreEl.textContent = `${t.score}점`;
        showReached(reached);
      },
      onDone: (t) => void done(t),
      onTextures: (images) => steps.forEach((li, i) => {
        const img = el('img', { src: images[i], alt: '' });
        li.querySelector('.tier-img')!.append(img);
      }),
    });
    stage.append(endBtn, el('p', { className: 'hint' }, '같은 모양끼리 닿으면 다음 단계로 변신해요. 멈춘 알약이 회색 선을 2초 넘게 넘으면 끝나요.'));
    endBtn.addEventListener('click', () => handle.end());
    stop = handle.stop;
  }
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
  const data = await api.rankings(rankingMetric, rankingPeriod);
  renderRankings(root, data, {
    metric: rankingMetric,
    period: rankingPeriod,
    onChange: (m, p) => {
      rankingMetric = m;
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
