import { clear, el } from '../dom';
import type { AdCard, GameFinish } from '../types';

export interface ScoreResultHandlers {
  onAdClick: (card: AdCard) => void;
  onAgain: () => void;
  onRankings: () => void;
  onHome: () => void;
}

const TITLE: Record<string, string> = { catch: '친구 잡기', merge: '알약 합치기' };

export function renderScoreResult(root: HTMLElement, r: GameFinish, h: ScoreResultHandlers) {
  clear(root);
  const hero = el('section', { className: 'result-hero score-hero' },
    el('span', { className: 'rarity-pill' }, TITLE[r.game] ?? r.game),
    el('p', { className: 'big-score' }, `${r.score}점`),
    r.valid ? null : el('p', { className: 'hint' }, '이번 판은 기록 확인이 필요해 랭킹에 반영되지 않았어요.'));

  const body = el('section', { className: 'result-body' });
  if (r.specialChanceGranted) {
    body.append(el('p', { className: 'celebrate' }, `황금 친구를 잡았어요! 뽑기 기회 +1 (남은 뽑기 ${r.remainingDraws})`));
  }
  if (r.weekRank != null) {
    body.append(el('p', { className: 'reward' }, el('b', {}, '이번 주 최고 '), `${r.weekBest}점 · ${r.weekRank}위`));
  }
  if (r.monthRank != null) {
    body.append(el('p', { className: 'reward' }, el('b', {}, '이번 달 최고 '), `${r.monthBest}점 · ${r.monthRank}위`));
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

  const rankBtn = el('button', { className: 'cta ghost', 'data-action': 'rankings' }, '랭킹 보기');
  rankBtn.addEventListener('click', h.onRankings);
  const next = r.playsLeft > 0
    ? el('button', { className: 'cta', 'data-action': 'again' }, `한 판 더 (${r.playsLeft})`)
    : el('button', { className: 'cta', 'data-action': 'home' }, '게임 홈');
  next.addEventListener('click', r.playsLeft > 0 ? h.onAgain : h.onHome);

  root.append(hero, body, el('div', { className: 'actions' }, rankBtn, next));
}
