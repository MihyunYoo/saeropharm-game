import { daysLeftInMonth, num } from '../art';
import { characterUrl } from '../paint';
import { clear, el } from '../dom';
import type { Rankings } from '../types';

export interface RankingHandlers {
  metric: string;
  period: string;
  onChange: (metric: string, period: string) => void;
  onBack: () => void;
}

const METRICS: [string, string, string][] = [
  ['CATCH', '세균 잡기', '점'],
  ['MERGE', '알약 합치기', '점'],
  ['RUN', '달리기', '점'],
  ['BAKE', '빵 굽기', '점'],
  ['SMASH', '세균 팡팡', '점'],
  ['BASKET', '약 바구니', '점'],
  ['COLLECTION', '도감 수집', '칸'],
];
const PERIODS: [string, string][] = [['MONTH', '이번 달'], ['WEEK', '이번 주'], ['ALL', '전체']];
const PODIUM_COLORS = ['#FFCF4A', '#6FCFB4', '#F28B82'];

/**
 * 랭킹(기획안 SB-09). 초록 배경에 월간 배너(남은 기간·보상), 게임·기간 탭,
 * 1~3위 시상대, 4위부터 목록, 내 순위는 하단에 고정.
 */
export function renderRankings(root: HTMLElement, data: Rankings, h: RankingHandlers) {
  clear(root);
  const back = el('button', { className: 'icon-btn light', 'aria-label': '뒤로' }, '←');
  back.addEventListener('click', h.onBack);
  const unit = METRICS.find(([k]) => k === h.metric)?.[2] ?? '점';
  const metricLabel = METRICS.find(([k]) => k === h.metric)?.[1] ?? '';
  const now = new Date();

  const banner = el('div', { className: 'rank-banner' },
    el('p', { className: 'rank-banner-title' },
      h.period === 'MONTH' ? `${now.getMonth() + 1}월 ${metricLabel} 랭킹 · D-${daysLeftInMonth(now)}`
        : h.period === 'WEEK' ? `이번 주 ${metricLabel} 랭킹 · 매주 월요일 초기화` : `${metricLabel} 전체 랭킹`));
  if (h.metric === 'CATCH' && h.period === 'MONTH' && data.prizes && data.prizes.length > 0) {
    banner.append(el('p', { className: 'prize-pill' }, data.prizes.join(' · ')));
  }

  const metricTabs = el('div', { className: 'tabs dark' });
  for (const [key, label] of METRICS) {
    const tab = el('button', { className: key === h.metric ? 'tab active' : 'tab', 'data-metric': key }, label);
    tab.addEventListener('click', () => h.onChange(key, h.period));
    metricTabs.append(tab);
  }
  const periodTabs = el('div', { className: 'tabs dark small' });
  for (const [key, label] of PERIODS) {
    const tab = el('button', { className: key === h.period ? 'tab active' : 'tab', 'data-period': key }, label);
    tab.addEventListener('click', () => h.onChange(h.metric, key));
    periodTabs.append(tab);
  }

  // 시상대: 2위-1위-3위 순서로 놓는다
  const podium = el('div', { className: 'podium' });
  for (const place of [2, 1, 3]) {
    const row = data.items.find((r) => r.rank === place);
    const size = place === 1 ? 72 : 58;
    const url = characterUrl(PODIUM_COLORS[place - 1], size * 2, row ? 'happy' : 'silhouette');
    const charEl = url
      ? el('img', { className: 'art podium-img', src: url, alt: '', width: size, height: size })
      : el('span', { className: 'art' });
    podium.append(el('div', { className: `step step-${place}${row ? '' : ' vacant'}` },
      place === 1 ? el('span', { className: 'crown', 'aria-hidden': 'true' }, '♛') : null,
      charEl,
      el('span', { className: 'who' }, row ? row.displayName : '도전자 대기'),
      el('span', { className: 'pts' }, row ? `${num(row.score)}${unit}` : '-'),
      el('span', { className: 'block' }, String(place))));
  }

  const list = el('ol', { className: 'rank-list' });
  for (const row of data.items.filter((r) => r.rank > 3)) {
    list.append(el('li', {},
      el('span', { className: 'rank' }, `${row.rank}`),
      el('span', { className: 'who' }, row.displayName),
      el('span', { className: 'score' }, `${num(row.score)}${unit}`)));
  }

  const body = el('section', { className: 'rank-body' },
    data.items.length === 0 ? el('p', { className: 'hint' }, '아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!') : null,
    data.items.length > 3 ? list : null,
    data.items.length > 0 && data.items.length <= 3 ? el('p', { className: 'hint' }, '4위부터는 기록이 쌓이면 여기에 보여요.') : null);

  const mine = data.me
    ? el('div', { className: 'my-rank' }, el('span', {}, '내 순위'), el('b', {}, `${data.me.rank}위`),
      el('span', {}, `${num(data.me.score)}${unit}`))
    : el('div', { className: 'my-rank' }, el('span', {}, '아직 내 기록이 없어요'));

  root.append(el('div', { className: 'rank-page' },
    el('header', { className: 'top' }, back, el('h2', {}, '랭킹'), el('span', {})),
    banner, metricTabs, periodTabs, podium, body, mine));
}
