import { describe, expect, it } from 'vitest';
import {
  basketScore, buildDrops, fallMsAt, gapAt, germRateAt, inBasket, START_LIVES, STAGE_MS,
} from '../src/play/basket/basketEngine';

describe('약 바구니 규칙', () => {
  it('목숨은 2개로 시작한다', () => {
    expect(START_LIVES).toBe(2);
  });

  it('시드로 재현되고, 스테이지(20초)마다 빨라지고 세균이 늘어난다', () => {
    expect(buildDrops(9, 300)).toEqual(buildDrops(9, 300));
    expect(fallMsAt(STAGE_MS)).toBeLessThan(fallMsAt(0) * 0.9);
    expect(gapAt(STAGE_MS * 3)).toBeLessThan(gapAt(0));
    expect(germRateAt(STAGE_MS * 3)).toBeGreaterThan(germRateAt(0));
    expect(fallMsAt(999_000)).toBe(900);
    expect(gapAt(999_000)).toBe(300);
  });

  it('하트는 18~26초마다 하나씩 나온다(서버 상한: 15초에 하나 + 1)', () => {
    const d = buildDrops(4, 1500);
    const hearts = d.filter((x) => x.kind === 'heart');
    const last = d[d.length - 1].at;
    expect(hearts.length).toBeGreaterThan(2);
    expect(hearts[0].at).toBeGreaterThanOrEqual(18_000);
    expect(hearts.length).toBeLessThanOrEqual(last / 15_000 + 1);
  });

  it('서버 상한: 나오는 간격이 평균 200ms보다 촘촘하지 않고, 황금 약은 드물다', () => {
    const d = buildDrops(2, 1500);
    const last = d[d.length - 1].at;
    expect(d.length).toBeLessThanOrEqual(last / 200 + 5);
    const gold = d.filter((x) => x.kind === 'gold').length;
    const good = d.filter((x) => x.kind === 'pill' || x.kind === 'gold').length;
    expect(gold).toBeLessThanOrEqual(good / 6 + 2);
  });

  it('바구니 폭 안이면 받는다', () => {
    expect(inBasket(0.5, 0.55)).toBe(true);
    expect(inBasket(0.1, 0.5)).toBe(false);
  });

  it('점수 공식은 서버와 같다', () => {
    expect(basketScore({ pills: 12, golds: 3, hearts: 2 })).toBe(120 + 90);
  });
});
