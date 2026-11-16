import { clear, el } from '../dom';
import type { Rankings } from '../types';

export interface RankingHandlers {
  metric: string;
  period: string;
  onChange: (metric: string, period: string) => void;
  onBack: () => void;
}

const METRICS: [string, string, string][] = [
  ['CATCH', '친구 잡기', '점'],
  ['MERGE', '알약 합치기', '점'],
  ['COLLECTION', '도감 수집', '칸'],
];
const PERIODS: [string, string][] = [['WEEK', '이번 주'], ['MONTH', '이번 달'], ['ALL', '전체']];

/** 랭킹: 게임(지표)과 기간을 고른다. 월간 보상은 친구 잡기 이번 달 기준. */
export function renderRankings(root: HTMLElement, data: Rankings, h: RankingHandlers) {
  clear(root);
  const back = el('button', { className: 'icon-btn', 'aria-label': '뒤로' }, '←');
  back.addEventListener('click', h.onBack);

  const metricTabs = el('div', { className: 'tabs' });
  for (const [key, label] of METRICS) {
    const tab = el('button', { className: key === h.metric ? 'tab active' : 'tab', 'data-metric': key }, label);
    tab.addEventListener('click', () => h.onChange(key, h.period));
    metricTabs.append(tab);
  }
  const periodTabs = el('div', { className: 'tabs small' });
  for (const [key, label] of PERIODS) {
    const tab = el('button', { className: key === h.period ? 'tab active' : 'tab', 'data-period': key }, label);
    tab.addEventListener('click', () => h.onChange(h.metric, key));
    periodTabs.append(tab);
  }

  const unit = METRICS.find(([k]) => k === h.metric)?.[2] ?? '점';
  const list = el('ol', { className: 'rank-list' });
  for (const row of data.items) {
    list.append(el('li', { className: row.rank <= 3 ? `top top-${row.rank}` : '' },
      el('span', { className: 'rank' }, `${row.rank}`),
      el('span', { className: 'who' }, row.displayName),
      el('span', { className: 'score' }, `${row.score}${unit}`)));
  }

  root.append(
    el('header', { className: 'top' }, back, el('h2', {}, '랭킹')),
    metricTabs,
    periodTabs,
    h.metric === 'CATCH' && h.period === 'MONTH'
      ? el('p', { className: 'hint' }, '이번 달 친구 잡기 1~3위는 월간 랭킹 보상 대상이에요.')
      : '',
    data.items.length === 0 ? el('p', { className: 'hint' }, '아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!') : list,
    data.me
      ? el('div', { className: 'my-rank' }, `내 순위 ${data.me.rank}위 · ${data.me.score}${unit}`)
      : el('div', { className: 'my-rank' }, '아직 내 기록이 없어요'),
  );
}
