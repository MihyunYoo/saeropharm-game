import { clear, el } from '../dom';
import type { Rankings } from '../types';

export interface RankingHandlers {
  period: string;
  monthKey: string;
  onPeriod: (period: string) => void;
  onBack: () => void;
}

/** 도감 수집 랭킹(1단계). 2단계에서 친구 잡기 점수 탭이 추가된다. */
export function renderRankings(root: HTMLElement, data: Rankings, h: RankingHandlers) {
  clear(root);
  const back = el('button', { className: 'icon-btn', 'aria-label': '뒤로' }, '←');
  back.addEventListener('click', h.onBack);

  const tabs = el('div', { className: 'tabs' });
  for (const [key, label] of [[h.monthKey, '이번 달'], ['ALL', '전체']] as const) {
    const tab = el('button', { className: key === h.period ? 'tab active' : 'tab', 'data-period': key }, label);
    tab.addEventListener('click', () => h.onPeriod(key));
    tabs.append(tab);
  }

  const list = el('ol', { className: 'rank-list' });
  for (const row of data.items) {
    list.append(el('li', { className: row.rank <= 3 ? `top top-${row.rank}` : '' },
      el('span', { className: 'rank' }, `${row.rank}`),
      el('span', { className: 'who' }, row.displayName),
      el('span', { className: 'score' }, `${row.score}칸`)));
  }

  root.append(
    el('header', { className: 'top' }, back, el('h2', {}, '도감 수집 랭킹')),
    tabs,
    data.items.length === 0 ? el('p', { className: 'hint' }, '아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!') : list,
    data.me
      ? el('div', { className: 'my-rank' }, `내 순위 ${data.me.rank}위 · ${data.me.score}칸`)
      : el('div', { className: 'my-rank' }, '아직 내 기록이 없어요'),
  );
}
