import { num } from '../art';
import { clear, confetti, el } from '../dom';
import type { AdCard, GameFinish } from '../types';

export interface ScoreResultHandlers {
  onAdClick: (card: AdCard) => void;
  onAgain: () => void;
  onRankings: () => void;
  onHome: () => void;
}

const TITLE: Record<string, string> = { catch: '세균 잡기', merge: '알약 합치기', run: '새로 달리기', bake: '새로빵 굽기', smash: '세균 팡팡', basket: '약 바구니' };

/**
 * 점수형 게임 결과(기획안 SB-07). 큰 점수, 이번 달·이번 주 순위 배지, 받은 보상, 오늘의 상품, 다음 행동.
 */
export function renderScoreResult(root: HTMLElement, r: GameFinish, h: ScoreResultHandlers) {
  clear(root);
  const hero = el('section', { className: 'score-hero' },
    el('span', { className: 'game-label' }, `${TITLE[r.game] ?? r.game} · 이번 판 점수`),
    el('p', { className: 'big-score' }, num(r.score)));

  if (r.valid && r.monthRank != null) {
    hero.append(el('p', { className: 'rank-badge' },
      el('span', { className: 'rank-no' }, `이번 달 ${r.monthRank}위`),
      ` · 최고 ${num(r.monthBest ?? r.score)}점`));
  }
  if (r.valid && r.weekRank != null) {
    hero.append(el('p', { className: 'rank-sub' }, `이번 주 ${r.weekRank}위 · 최고 ${num(r.weekBest ?? r.score)}점`));
  }
  if (r.valid && r.game === 'catch' && r.monthRank != null && r.monthRank <= 3) {
    hero.append(el('p', { className: 'celebrate' }, '월간 보상 순위권이에요! 이달 말까지 지켜 보세요'));
  }
  if (!r.valid) {
    hero.append(el('p', { className: 'hint' }, '이번 판은 기록 확인이 필요해 랭킹에 반영되지 않았어요.'));
  }
  hero.append(el('p', { className: 'hint' }, r.playsLeft > 0 ? `잘했어요! 오늘 ${r.playsLeft}판 남았어요` : '오늘 판수를 모두 썼어요'));

  const body = el('section', { className: 'result-body' });
  if (r.specialChanceGranted) {
    body.append(el('div', { className: 'reward-box' },
      el('span', { className: 'gold-friend', 'aria-hidden': 'true' }),
      el('span', {}, el('b', {}, '황금 세균를 잡았어요!'), el('br'), `뽑기 기회 +1 (남은 뽑기 ${r.remainingDraws})`)));
  }
  if (r.adCard) {
    const card = r.adCard;
    const ad = el('button', { className: 'ad-card', 'data-action': 'ad' },
      el('img', { src: card.imageUrl, alt: '', width: 64, height: 64 }),
      el('span', { className: 'ad-text' },
        el('small', {}, '오늘의 상품'),
        el('b', {}, card.title),
        card.subtitle ? el('span', {}, card.subtitle) : null),
      el('span', { className: 'chip green' }, '보러 가기'));
    ad.addEventListener('click', () => h.onAdClick(card));
    body.append(ad);
  }

  const rankBtn = el('button', { className: 'cta ghost', 'data-action': 'rankings' }, '랭킹 보기');
  rankBtn.addEventListener('click', h.onRankings);
  const next = r.playsLeft > 0
    ? el('button', { className: 'cta', 'data-action': 'again' }, '다시 하기')
    : el('button', { className: 'cta', 'data-action': 'home' }, '게임 홈');
  next.addEventListener('click', r.playsLeft > 0 ? h.onAgain : h.onHome);

  root.append(hero, body.childElementCount > 0 ? body : '', el('div', { className: 'actions' }, rankBtn, next));
  if (r.valid) confetti(hero, r.monthRank != null && r.monthRank <= 3 ? 44 : 24);
}
