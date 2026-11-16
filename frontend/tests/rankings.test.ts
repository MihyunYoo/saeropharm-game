import { describe, expect, it, vi } from 'vitest';
import { renderRankings } from '../src/play/screens/rankings';

describe('랭킹 화면', () => {
  it('순위 목록과 내 순위를 보여 주고, 기간 탭으로 다시 불러온다', () => {
    const root = document.createElement('div');
    const onPeriod = vi.fn();
    renderRankings(root, {
      items: [{ rank: 1, displayName: '행복*약국', score: 9 }, { rank: 2, displayName: '우리**약국', score: 7 }],
      me: { rank: 27, displayName: '새로*약국', score: 3 },
    }, { period: 'ALL', monthKey: '2026-11', onPeriod, onBack: vi.fn() });
    expect(root.textContent).toContain('행복*약국');
    expect(root.querySelector('.my-rank')?.textContent).toContain('27위');
    (root.querySelector('[data-period="2026-11"]') as HTMLButtonElement).click();
    expect(onPeriod).toHaveBeenCalledWith('2026-11');
  });

  it('기록이 없으면 안내 문구', () => {
    const root = document.createElement('div');
    renderRankings(root, { items: [], me: null }, { period: 'ALL', monthKey: '2026-11', onPeriod: vi.fn(), onBack: vi.fn() });
    expect(root.textContent).toContain('아직 기록이 없어요');
  });
});
