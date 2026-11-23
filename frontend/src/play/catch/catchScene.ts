import { el } from '../dom';
import { characterUrl, moundUrl } from '../paint';
import { createCatch3d } from './catch3d';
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
  // 그림 엔진으로 그린 친구(보통·졸린·황금)와 흙더미. 캔버스가 없으면 CSS로 그린 친구를 쓴다.
  const FRIEND_URL: Record<string, string> = {
    normal: characterUrl('#FFCF4A', 120, 'happy'),
    sleepy: characterUrl('#BFC9C6', 120, 'sleepy'),
    special: characterUrl('#F6C431', 120, 'gold'),
  };
  const painted = FRIEND_URL.normal !== '';
  const mound = moundUrl(120);
  const friendImgs: HTMLImageElement[] = [];
  const grid = el('div', { className: 'catch-grid' });
  for (let h = 0; h < 9; h++) {
    const btn = el('button', { className: 'hole', 'data-hole': h, 'aria-label': `구멍 ${h + 1}` },
      painted ? el('img', { className: 'mound-img', src: mound, alt: '' }) : el('span', { className: 'pit' }),
      painted
        ? el('span', { className: 'friend painted' }, el('img', { src: FRIEND_URL.normal, alt: '' }))
        : el('span', { className: 'friend' },
          el('span', { className: 'eye left' }), el('span', { className: 'eye right' }),
          el('span', { className: 'cheek left' }), el('span', { className: 'cheek right' }),
          el('span', { className: 'mouth' })),
      el('span', { className: painted ? 'mound front' : 'mound' }));
    friendImgs.push(btn.querySelector('.friend img') as HTMLImageElement);
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      whack(h);
    });
    holes.push(btn);
    grid.append(btn);
  }
  // 3D 무대(입체 잔디 섬·구멍·3D 친구). WebGL이 없으면 위의 2D 구멍 판을 그대로 쓴다
  const view3d = createCatch3d((h) => whack(h));
  const field: HTMLElement = view3d ? view3d.host : grid;
  const countdown = el('div', { className: 'countdown' }, '3');
  container.append(
    el('div', { className: 'catch-board' },
      el('div', { className: 'catch-hud' }, timerEl, scoreEl),
      el('div', { className: 'time-bar' }, timeBar),
      field, countdown,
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
    if (view3d) {
      const k = spawns[i].kind;
      view3d.hit(h, k, k === 'sleepy' ? `-${POINTS.sleepyPenalty}` : `+${k === 'special' ? POINTS.special : POINTS.normal}`);
      scoreEl.textContent = `${score(tally(spawns, hit))}점`;
      return;
    }
    holes[h].classList.add('caught');
    const pop = el('span', { className: `pop ${spawns[i].kind}` },
      spawns[i].kind === 'sleepy' ? `-${POINTS.sleepyPenalty}` : `+${spawns[i].kind === 'special' ? POINTS.special : POINTS.normal}`);
    holes[h].append(pop);
    // 타격 효과: 별 조각이 사방으로 튄다
    const kindNow = spawns[i].kind;
    for (let k = 0; k < (kindNow === 'special' ? 10 : 6); k++) {
      const a = (Math.PI * 2 * k) / (kindNow === 'special' ? 10 : 6) + Math.random() * 0.4;
      const dist = 34 + Math.random() * 22;
      const star = el('span', { className: `burst ${kindNow}` });
      star.style.setProperty('--dx', `${Math.cos(a) * dist}px`);
      star.style.setProperty('--dy', `${Math.sin(a) * dist - 10}px`);
      holes[h].append(star);
      setTimeout(() => star.remove(), 520);
    }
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
      if (view3d) {
        view3d.setHole(h, i >= 0 ? spawns[i].kind : null);
        continue;
      }
      const kind = i >= 0 ? spawns[i].kind : '';
      const cls = `hole${i >= 0 ? ` up ${kind}` : ''}`;
      if (holes[h].className.replace(' caught', '') !== cls) {
        holes[h].className = cls;
        if (painted && i >= 0) {
          friendImgs[h].src = FRIEND_URL[kind] ?? FRIEND_URL.normal;
        }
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
    view3d?.dispose();
  };
}
