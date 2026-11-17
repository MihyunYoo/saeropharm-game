import { describe, expect, it, vi } from 'vitest';
import { renderRankings } from '../src/play/screens/rankings';

const rows = [
  { rank: 1, displayName: '행복*약국', score: 990 },
  { rank: 2, displayName: '우리**약국', score: 700 },
  { rank: 3, displayName: '새봄*약국', score: 650 },
  { rank: 4, displayName: '온누리**약국', score: 500 },
];

describe('랭킹 화면', () => {
  it('1~3위는 시상대, 4위부터 목록, 내 순위는 하단 바', () => {
    const root = document.createElement('div');
    renderRankings(root, { items: rows, me: { rank: 27, displayName: '새로*약국', score: 300 } },
      { metric: 'CATCH', period: 'MONTH', onChange: vi.fn(), onBack: vi.fn() });
    expect(root.querySelector('.step-1 .who')?.textContent).toBe('행복*약국');
    expect(root.querySelector('.step-2 .who')?.textContent).toBe('우리**약국');
    expect(root.querySelectorAll('.rank-list li')).toHaveLength(1);
    expect(root.querySelector('.my-rank')?.textContent).toContain('27위');
    expect(root.querySelector('.my-rank')?.textContent).toContain('300점');
  });

  it('게임·기간 탭으로 다시 불러온다', () => {
    const root = document.createElement('div');
    const onChange = vi.fn();
    renderRankings(root, { items: rows, me: null }, { metric: 'CATCH', period: 'WEEK', onChange, onBack: vi.fn() });
    (root.querySelector('[data-period="MONTH"]') as HTMLButtonElement).click();
    expect(onChange).toHaveBeenCalledWith('CATCH', 'MONTH');
    (root.querySelector('[data-metric="MERGE"]') as HTMLButtonElement).click();
    expect(onChange).toHaveBeenCalledWith('MERGE', 'WEEK');
  });

  it('친구 잡기 이번 달에는 사이트가 정한 보상 문구를 배너에 보여 준다', () => {
    const root = document.createElement('div');
    renderRankings(root, { items: [], me: null, prizes: ['1위 마일리지 5,000P', '2위 마일리지 3,000P'] },
      { metric: 'CATCH', period: 'MONTH', onChange: vi.fn(), onBack: vi.fn() });
    expect(root.querySelector('.prize-pill')?.textContent).toBe('1위 마일리지 5,000P · 2위 마일리지 3,000P');
    expect(root.textContent).toContain('아직 기록이 없어요');
  });

  it('보상 문구가 없으면(규칙 꺼짐) 배너에 보상을 표시하지 않는다', () => {
    const root = document.createElement('div');
    renderRankings(root, { items: [], me: null, prizes: [] }, { metric: 'CATCH', period: 'MONTH', onChange: vi.fn(), onBack: vi.fn() });
    expect(root.querySelector('.prize-pill')).toBeNull();
  });
});
