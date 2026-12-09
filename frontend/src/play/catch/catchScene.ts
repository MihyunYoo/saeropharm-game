import { el } from '../dom';
import { characterUrl, moundUrl } from '../paint';
import { createCatch3d } from './catch3d';
import { bakedUrl } from '../three3d/bake';
import { germ, probiotic } from '../three3d/models';
import { attachJuice, comboCounter } from '../fx/juice';
import { buildSchedule, CATCH_DURATION_MS, POINTS, score, tally, TAP_GRACE_MS, visibleAt, type CatchTally, type Spawn } from './catchEngine';

export interface CatchStart {
  seed: number;
  specials: { atMs: number; hole: number }[];
}

/**
 * 세균 잡기 장면(DOM). 3×3 구멍에서 세균이 튀어나오고, 눌러서 잡는다. 30초가 지나면 onDone.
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
  // 2D 판(3D가 안 될 때)용 그림: 세균(보통)·유산균(잡으면 감점)·황금 세균. 못 구우면 그림 엔진 캐릭터로 대신한다.
  const FRIEND_URL: Record<string, string> = {
    normal: bakedUrl('catch-germ', 120, 120, () => germ(112)) || characterUrl('#86D46F', 120, 'happy'),
    sleepy: bakedUrl('catch-probiotic', 120, 120, () => probiotic(110)) || characterUrl('#FFE3EA', 120, 'sleepy'),
    special: bakedUrl('catch-germ-gold', 120, 120, () => germ(112, false, 'gold')) || characterUrl('#F6C431', 120, 'gold'),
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
      el('p', { className: 'catch-tip' }, '세균을 눌러 잡으세요! 유산균은 착한 균이라 잡으면 안 돼요')),
    el('div', { className: 'legend' },
      el('span', { className: 'lg normal' }, `세균 +${POINTS.normal}`),
      el('span', { className: 'lg special' }, `황금 세균 +${POINTS.special}`),
      el('span', { className: 'lg sleepy' }, `유산균 −${POINTS.sleepyPenalty}`)),
  );

  // 손맛 연출(점수와 무관): 이어 잡으면 콤보, 10콤보마다 피버, 유산균는 흔들림
  const board = container.querySelector('.catch-board') as HTMLElement;
  const fx = attachJuice(board, { comboTop: 64 });
  const chain = comboCounter(1500);
  function cheer(kind: string) {
    if (kind === 'sleepy') {
      chain.reset();
      fx.combo(0);
      fx.shake(1);
      fx.pop('유산균은 착한 균!', 'bad', 0.5, 0.45);
      return;
    }
    const c = chain.hit(now());
    fx.combo(c);
    if (kind === 'special') fx.pop('GOLDEN!', 'great', 0.5, 0.4);
    else if (c >= 10 && c % 10 === 0) { fx.pop('FEVER!', 'fever', 0.5, 0.4); fx.fever(4000); }
    else if (c === 5) fx.pop('NICE!', 'good', 0.5, 0.4);
  }

  function elapsed() {
    return begin === 0 ? -1 : now() - begin;
  }

  function whack(h: number) {
    const t = elapsed();
    if (t < 0 || ended) return;
    const i = visibleAt(spawns, hit, h, t, TAP_GRACE_MS);
    if (i < 0) return;
    hit.add(i);
    cheer(spawns[i].kind);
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
    fx.dispose();
  };
}
