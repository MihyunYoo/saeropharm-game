import { el } from '../dom';
import { buildSchedule, CATCH_DURATION_MS, POINTS, score, tally, visibleAt, type CatchTally, type Spawn } from './catchEngine';

export interface CatchStart {
  seed: number;
  specials: { atMs: number; hole: number }[];
}

/**
 * 친구 잡기 장면(DOM). 3×3 구멍에서 친구가 튀어나오고, 눌러서 잡는다. 30초가 지나면 onDone.
 * 반환값은 정리 함수(도중에 나가면 그 판은 무효이고 판수는 줄지 않는다).
 */
export function startCatch(
  container: HTMLElement,
  start: CatchStart,
  onDone: (result: CatchTally & { score: number }) => void,
  now: () => number = () => performance.now(),
): () => void {
  const spawns: Spawn[] = buildSchedule(start.seed, start.specials);
  const hit = new Set<number>();
  let begin = 0;
  let raf = 0;
  let ended = false;

  const scoreEl = el('b', { className: 'score-pill' }, '0점');
  const timerEl = el('b', { className: 'timer-pill' }, '⏱ 0:30');
  const timeBar = el('div', { className: 'time-fill' });
  const holes: HTMLButtonElement[] = [];
  const grid = el('div', { className: 'catch-grid' });
  for (let h = 0; h < 9; h++) {
    const btn = el('button', { className: 'hole', 'data-hole': h, 'aria-label': `구멍 ${h + 1}` },
      el('span', { className: 'pit' }),
      el('span', { className: 'friend' },
        el('span', { className: 'eye left' }), el('span', { className: 'eye right' }),
        el('span', { className: 'cheek left' }), el('span', { className: 'cheek right' }),
        el('span', { className: 'mouth' })),
      el('span', { className: 'mound' }));
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      whack(h);
    });
    holes.push(btn);
    grid.append(btn);
  }
  const countdown = el('div', { className: 'countdown' }, '3');
  container.append(
    el('div', { className: 'catch-board' },
      el('div', { className: 'catch-hud' }, timerEl, scoreEl),
      el('div', { className: 'time-bar' }, timeBar),
      grid, countdown,
      el('p', { className: 'catch-tip' }, '친구를 눌러 잡으세요!')),
    el('div', { className: 'legend' },
      el('span', { className: 'lg normal' }, `친구 +${POINTS.normal}`),
      el('span', { className: 'lg special' }, `황금 친구 +${POINTS.special}`),
      el('span', { className: 'lg sleepy' }, `졸린 친구 −${POINTS.sleepyPenalty}`)),
  );

  function elapsed() {
    return begin === 0 ? -1 : now() - begin;
  }

  function whack(h: number) {
    const t = elapsed();
    if (t < 0 || ended) return;
    const i = visibleAt(spawns, hit, h, t);
    if (i < 0) return;
    hit.add(i);
    holes[h].classList.add('caught');
    const pop = el('span', { className: `pop ${spawns[i].kind}` },
      spawns[i].kind === 'sleepy' ? `-${POINTS.sleepyPenalty}` : `+${spawns[i].kind === 'special' ? POINTS.special : POINTS.normal}`);
    holes[h].append(pop);
    setTimeout(() => pop.remove(), 500);
    scoreEl.textContent = `${score(tally(spawns, hit))}점`;
  }

  function frame() {
    const t = elapsed();
    if (t >= CATCH_DURATION_MS) {
      finish();
      return;
    }
    timeBar.style.width = `${Math.max(0, 100 - (t / CATCH_DURATION_MS) * 100)}%`;
    const left = Math.max(0, Math.ceil((CATCH_DURATION_MS - t) / 1000));
    timerEl.textContent = `⏱ 0:${String(left).padStart(2, '0')}`;
    for (let h = 0; h < 9; h++) {
      const i = visibleAt(spawns, hit, h, t);
      const kind = i >= 0 ? spawns[i].kind : '';
      const cls = `hole${i >= 0 ? ` up ${kind}` : ''}`;
      if (holes[h].className.replace(' caught', '') !== cls) {
        holes[h].className = cls;
      }
    }
    raf = requestAnimationFrame(frame);
  }

  function finish() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    const t = tally(spawns, hit);
    onDone({ ...t, score: score(t) });
  }

  // 3, 2, 1 카운트다운 후 시작. 서버의 판 시작 시각보다 늦게 끝나므로 시간 검증을 통과한다.
  let n = 3;
  const timer = setInterval(() => {
    n--;
    if (n > 0) {
      countdown.textContent = String(n);
    } else {
      clearInterval(timer);
      countdown.remove();
      begin = now();
      raf = requestAnimationFrame(frame);
    }
  }, 700);

  return () => {
    ended = true;
    clearInterval(timer);
    cancelAnimationFrame(raf);
  };
}
