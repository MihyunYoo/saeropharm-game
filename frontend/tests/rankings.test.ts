import { describe, expect, it, vi } from 'vitest';
import { renderRankings } from '../src/play/screens/rankings';

describe('랭킹 화면', () => {
  it('순위 목록과 내 순위를 보여 주고, 게임·기간 탭으로 다시 불러온다', () => {
    const root = document.createElement('div');
    const onChange = vi.fn();
    renderRankings(root, {
      items: [{ rank: 1, displayName: '행복*약국', score: 990 }, { rank: 2, displayName: '우리**약국', score: 700 }],
      me: { rank: 27, displayName: '새로*약국', score: 300 },
    }, { metric: 'CATCH', period: 'WEEK', onChange, onBack: vi.fn() });
    expect(root.textContent).toContain('행복*약국');
    expect(root.querySelector('.my-rank')?.textContent).toContain('27위 · 300점');
    (root.querySelector('[data-period="MONTH"]') as HTMLButtonElement).click();
    expect(onChange).toHaveBeenCalledWith('CATCH', 'MONTH');
    (root.querySelector('[data-metric="MERGE"]') as HTMLButtonElement).click();
    expect(onChange).toHaveBeenCalledWith('MERGE', 'WEEK');
  });

  it('친구 잡기 이번 달 탭에는 월간 보상 안내가 보인다', () => {
    const root = document.createElement('div');
    renderRankings(root, { items: [], me: null }, { metric: 'CATCH', period: 'MONTH', onChange: vi.fn(), onBack: vi.fn() });
    expect(root.textContent).toContain('월간 랭킹 보상');
  });

  it('도감 수집은 칸 단위, 기록이 없으면 안내 문구', () => {
    const root = document.createElement('div');
    renderRankings(root, { items: [], me: null }, { metric: 'COLLECTION', period: 'ALL', onChange: vi.fn(), onBack: vi.fn() });
    expect(root.textContent).toContain('아직 기록이 없어요');
  });
});
