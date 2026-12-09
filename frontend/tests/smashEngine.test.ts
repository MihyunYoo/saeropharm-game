import { describe, expect, it } from 'vitest';
import {
  BOMB_FROM_MS, BURST_FROM_MS, BURST_MIN_FALL_MS, BURST_MIN_GAP_MS, buildFalls, earlyFor, fallMsAt, gapAt, judge, PAIR_FROM_MS, smashScore,
  SPEED_STEP_MS, targetFor, WINDOW,
} from '../src/play/smash/smashEngine';

describe('세균 팡팡 규칙', () => {
  it('시드로 재현되고, 시간이 갈수록 빨라진다', () => {
    const a = buildFalls(11, 300);
    expect(buildFalls(11, 300)).toEqual(a);
    expect(gapAt(60_000)).toBeLessThan(gapAt(0));
    // 12초 한 단계만 지나도 떨어지는 속도가 확실히(15% 넘게) 빨라진다
    expect(SPEED_STEP_MS).toBe(12_000);
    expect(fallMsAt(12_000)).toBeLessThan(fallMsAt(0) * 0.85);
    expect(fallMsAt(48_000)).toBeLessThan(fallMsAt(0) * 0.5);
    expect(gapAt(999_000)).toBe(240);
    expect(fallMsAt(999_000)).toBe(480);
  });

  it('처음엔 세균만, 8초 뒤부터 비타민, 황금 세균은 드물다(서버 상한 1/8 안)', () => {
    const f = buildFalls(5, 1200);
    expect(f.filter((x) => x.hitAt < 8_000).every((x) => x.kind !== 'vitamin')).toBe(true);
    expect(f.some((x) => x.kind === 'vitamin')).toBe(true);
    const gold = f.filter((x) => x.kind === 'gold').length;
    expect(gold).toBeLessThan(f.length / 8);
  });

  it('서버 상한: 떨어지는 것들의 간격이 평균 150ms보다 촘촘하지 않다', () => {
    const f = buildFalls(3, 1200);
    const last = f[f.length - 1].hitAt;
    expect(f.length).toBeLessThanOrEqual(last / 150 + 5);
  });

  it('판정: 65ms 안 PERFECT, 135ms 안 GOOD, 그 밖은 판정 없음', () => {
    expect(judge(0)).toBe('perfect');
    expect(judge(-WINDOW.perfect)).toBe('perfect');
    expect(judge(100)).toBe('good');
    expect(judge(-136)).toBeNull();
  });

  it('너무 일찍(135~240ms 전) 누르면 그 세균을 집어내고, 폭탄은 건드리지 않는다', () => {
    const f = [
      { hitAt: 1000, fallMs: 1500, lane: 0 as const, kind: 'germ' as const },
      { hitAt: 1000, fallMs: 1500, lane: 1 as const, kind: 'bomb' as const },
    ];
    expect(earlyFor(f, new Set(), 0, 800)).toBe(0);
    expect(earlyFor(f, new Set(), 0, 700)).toBe(-1); // 300ms 전은 그냥 헛손질
    expect(earlyFor(f, new Set(), 0, 900)).toBe(-1); // 판정 폭 안은 earlyFor가 아니라 targetFor
    expect(earlyFor(f, new Set(), 1, 800)).toBe(-1);
    expect(targetFor(f, new Set(), 1, 1000)).toBe(1); // 폭탄도 누르면 맞는다(=펑)
  });

  it('줄줄이: 보통 세균보다 1.5배 빨리 떨어진다', () => {
    const f = buildFalls(13, 1200);
    for (const b of f.filter((x) => x.burst)) {
      const normal = fallMsAt(b.hitAt);
      expect(b.fallMs).toBeLessThan(normal * 0.85);
      expect(b.fallMs).toBeGreaterThanOrEqual(BURST_MIN_FALL_MS);
    }
  });

  it('줄줄이: 9초 뒤부터 3~6개가 170ms 이상 간격으로 잇달아 나온다', () => {
    const f = buildFalls(13, 1200);
    // 목록 끝에서 잘린 묶음은 빼고 본다
    const starts = f.map((x, i) => [x, i] as const).filter(([x, i]) => x.burstStart && i < f.length - 6);
    expect(starts.length).toBeGreaterThan(15);
    expect(f.filter((x) => x.burst).every((x) => x.hitAt >= BURST_FROM_MS && x.kind === 'germ')).toBe(true);
    for (const [, i] of starts) {
      let n = 1;
      while (f[i + n]?.burst && !f[i + n].burstStart) {
        expect(f[i + n].hitAt - f[i + n - 1].hitAt).toBeGreaterThanOrEqual(BURST_MIN_GAP_MS - 1);
        n++;
      }
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(6);
    }
    // 1분 안에도 나온다
    expect(starts.some(([x]) => x.hitAt < 60_000)).toBe(true);
  });

  it('폭탄: 7초 뒤부터 나오고, 20초 뒤엔 세균과 같은 때 반대 줄로 오는 함정도 있다', () => {
    const f = buildFalls(21, 1200);
    const bombs = f.filter((x) => x.kind === 'bomb');
    expect(bombs.length).toBeGreaterThan(40);
    expect(bombs.every((x) => x.hitAt >= BOMB_FROM_MS && !x.pair && !x.burst)).toBe(true);
    const traps = bombs.filter((b) => f.some((x) => x.kind === 'germ' && x.hitAt === b.hitAt && x.lane !== b.lane));
    expect(traps.length).toBeGreaterThan(3);
    expect(traps.every((b) => b.hitAt >= 20_000)).toBe(true);
  });

  it('떨어지는 순서는 시각 순이다(판정이 앞에서부터 찾는다)', () => {
    const f = buildFalls(4, 1200);
    for (let i = 1; i < f.length; i++) expect(f[i].hitAt).toBeGreaterThanOrEqual(f[i - 1].hitAt);
  });

  it('누른 줄에서 판정 폭 안의 가장 가까운 것을 고르고, 처리된 건 건너뛴다', () => {
    const f = [
      { hitAt: 1000, fallMs: 1500, lane: 0 as const, kind: 'germ' as const },
      { hitAt: 1000, fallMs: 1500, lane: 1 as const, kind: 'germ' as const },
      { hitAt: 1100, fallMs: 1500, lane: 0 as const, kind: 'gold' as const },
    ];
    expect(targetFor(f, new Set(), 0, 1020)).toBe(0);
    expect(targetFor(f, new Set(), 1, 1020)).toBe(1);
    expect(targetFor(f, new Set([0]), 0, 1020)).toBe(2);
    expect(targetFor(f, new Set(), 0, 1400)).toBe(-1);
  });

  it('같이 누르기: 5초 뒤부터 두 줄에 같은 시각으로 세균 두 개가 나온다', () => {
    const f = buildFalls(7, 600);
    const pairs = f.filter((x) => x.pair);
    expect(pairs.length).toBeGreaterThan(10);
    expect(pairs.every((x) => x.hitAt >= PAIR_FROM_MS && x.kind === 'germ')).toBe(true);
    for (let i = 0; i < f.length; i++) {
      if (f[i].pair && f[i].lane === 0) {
        expect(f[i + 1]).toMatchObject({ pair: true, lane: 1, hitAt: f[i].hitAt });
      }
    }
    // 30초 안에도 나온다
    expect(pairs.some((x) => x.hitAt < 30_000)).toBe(true);
  });

  it('점수 공식은 서버와 같다', () => {
    expect(smashScore({ perfect: 10, good: 5, gold: 2, vitamins: 3 })).toBe(200 + 50 + 100 + 15);
  });
});
