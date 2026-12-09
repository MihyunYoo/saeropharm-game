import { el } from '../dom';
import { pharmacistUrl } from '../pharmacist';
import { attachJuice, comboCounter } from '../fx/juice';
import { bakedUrl } from '../three3d/bake';
import { alarmClock, saeroBread, type BreadLook } from '../three3d/models';
import {
  AUTO_BURN, BAKE_START_MS, bakePlayMs, bakeScore, breadGrade, buildClocks, buildOrders, CLOCK_BONUS_MS, CLOCK_VISIBLE_MS,
  doneness, FILLING_NAME, FILLINGS, fitsOrder, MISS_PENALTY_MS, MOLDS, sideGrade, ZONE, type BakeTally, type Filling, type SideGrade,
} from './bakeEngine';

export interface BakeResult extends BakeTally {
  score: number;
}

type Mold =
  | { kind: 'empty' }
  | { kind: 'sideA'; filling: Filling; at: number }
  | { kind: 'sideB'; filling: Filling; at: number; a: number }
  | { kind: 'burnt' };

/** 익은 정도 → 빵 겉모습 */
function lookOf(d: number): BreadLook {
  if (d < 0.35) return 'batter';
  if (d < ZONE.perfectFrom) return 'light';
  if (d <= ZONE.perfectTo) return 'golden';
  if (d <= ZONE.burnt) return 'dark';
  return 'burnt';
}

const LOOKS: BreadLook[] = ['batter', 'light', 'golden', 'dark', 'burnt'];
const GRADE_TEXT: Record<SideGrade, string> = { perfect: 'PERFECT!', good: 'GOOD', raw: '덜 익었어요', burnt: '앗, 탔어요!' };

/**
 * 새로빵 굽기 장면(DOM). 틀 6개: 누르면 반죽 붓기 → 뒤집기 → 꺼내기.
 * 기본 120초, 가끔 나오는 시계를 누르면 +10초, 탄 빵·덜 익은 빵은 −3초. 시간이 다 되면 onDone.
 * 반환값은 정리 함수(도중에 나가면 그 판은 무효이고 판수는 줄지 않는다).
 */
export function startBake(
  container: HTMLElement,
  start: { seed: number },
  onDone: (result: BakeResult) => void,
  now: () => number = () => performance.now(),
): () => void {
  const orders = buildOrders(start.seed);
  const tally: BakeTally = { perfect: 0, good: 0, raw: 0, burnt: 0, orders: 0, clocks: 0 };
  const clocks = buildClocks(start.seed);
  let clockIdx = 0;
  let clockTaken = -1;
  const molds: Mold[] = Array.from({ length: MOLDS }, () => ({ kind: 'empty' }) as Mold);
  let filling: Filling = 'bean';
  let orderIdx = 0;
  let served = 0;
  let orderOpen = true;
  let begin = 0;
  let raf = 0;
  let ended = false;
  let countdownTimer = 0;
  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  // 3D로 구운 빵 그림(5단계). WebGL이 없으면 빈 문자열 → CSS 색 원으로 대신한다
  const breadImg: Record<BreadLook, string> = Object.fromEntries(
    LOOKS.map((l) => [l, bakedUrl(`saero-bread-${l}`, 84, 84, () => saeroBread(76, l), { tilt: 0.25 })]),
  ) as Record<BreadLook, string>;

  /* ---------- 화면 ---------- */
  const scoreEl = el('b', { className: 'score-pill' }, '0점');
  const timerEl = el('b', { className: 'timer-pill' }, '⏱ 2:00');
  const timeFill = el('div', { className: 'time-fill' });

  const guestImg = pharmacistUrl(false); // 주문하는 약사님
  const guest = el('div', { className: 'bake-guest' },
    guestImg ? el('img', { src: guestImg, alt: '' }) : el('span', { className: 'bake-guest-dot' }));
  const bubble = el('div', { className: 'bake-bubble', 'aria-live': 'polite' });
  const counter = el('div', { className: 'bake-counter' }, guest, bubble);

  const grill = el('div', { className: 'bake-grill' });
  // 시간 아이템(자명종): 정해진 때 철판 위에 잠깐 나타난다. 누르면 +10초
  const clockUrl = bakedUrl('alarm-clock', 64, 64, () => alarmClock(60));
  const clockBtn = el('button', { className: 'bake-clock', 'aria-label': '시계: 누르면 10초 더' },
    clockUrl ? el('img', { src: clockUrl, alt: '' }) : el('span', {}, '⏰'), el('b', {}, '+10초'));
  clockBtn.hidden = true;
  clockBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    grabClock();
  });
  const moldEls = molds.map((_, i) => {
    const bread = el('span', { className: 'bake-bread' });
    const b = el('button', { className: 'bake-mold empty', 'data-mold': i, 'aria-label': `틀 ${i + 1}` },
      el('span', { className: 'bake-ring' }), el('span', { className: 'bake-needle' }),
      el('span', { className: 'bake-cup' }, bread, el('span', { className: 'bake-smoke' })),
      el('span', { className: 'bake-tag' }, ''),
      el('em', { className: 'bake-label' }, '반죽 붓기'));
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tap(i);
    });
    grill.append(b);
    return b;
  });

  const pick = el('div', { className: 'bake-fillings', role: 'radiogroup', 'aria-label': '넣을 소' },
    ...FILLINGS.map((f) => {
      const b = el('button', { className: `bake-filling ${f}`, 'data-filling': f, role: 'radio' },
        el('i', { className: `bake-dot ${f}` }), FILLING_NAME[f]);
      b.addEventListener('click', () => setFilling(f));
      return b;
    }));

  grill.append(clockBtn);
  const countdown = el('div', { className: 'countdown' }, '3');
  const board = el('div', { className: 'bake-board' },
    el('div', { className: 'catch-hud' }, timerEl, scoreEl),
    el('div', { className: 'time-bar' }, timeFill),
    counter, grill, pick, countdown);
  container.append(board,
    el('p', { className: 'hint' }, '틀을 눌러 반죽 붓기 → 바늘이 흰 칸에 오면 뒤집기 → 한 번 더 흰 칸에서 꺼내기! 시계를 누르면 +10초, 타거나 덜 익으면 −3초.'));

  const fx = attachJuice(board, { comboTop: 128 });
  const perfectChain = comboCounter(4_000);

  function setFilling(f: Filling) {
    filling = f;
    pick.querySelectorAll<HTMLElement>('.bake-filling').forEach((b) => {
      const on = b.dataset.filling === f;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    });
  }
  setFilling(orders[0].filling);

  function renderOrder() {
    const o = orders[orderIdx];
    bubble.replaceChildren();
    if (!o || !orderOpen) {
      bubble.append(el('span', { className: 'bake-thanks' }, '고마워요!'));
      return;
    }
    bubble.append(
      el('span', { className: 'bake-want' }, el('i', { className: `bake-dot ${o.filling}` }), `${FILLING_NAME[o.filling]} 빵 ${o.count}개 주세요!`),
      el('span', { className: 'bake-progress' },
        ...Array.from({ length: o.count }, (_, k) => el('i', { className: k < served ? 'got' : '' }))));
  }
  renderOrder();

  function updateScore() {
    scoreEl.textContent = `${bakeScore(tally)}점`;
  }

  function timeLeft(t: number) {
    return bakePlayMs(tally.clocks, tally.burnt + tally.raw) - (t - begin);
  }

  /** 탄 빵·덜 익은 빵: 3초 줄어든다 */
  function penalty() {
    fx.pop(`−${MISS_PENALTY_MS / 1000}초`, 'bad', 0.2, 0.09);
    timerEl.classList.remove('minus');
    void timerEl.offsetWidth;
    timerEl.classList.add('minus');
  }

  function grabClock() {
    if (begin === 0 || ended || clockBtn.hidden) return;
    clockTaken = clockIdx;
    clockBtn.hidden = true;
    tally.clocks++;
    fx.pop(`+${CLOCK_BONUS_MS / 1000}초!`, 'level', 0.5, 0.3);
    timerEl.classList.remove('plus');
    void timerEl.offsetWidth;
    timerEl.classList.add('plus');
    navigator.vibrate?.(20);
  }

  function burn(i: number) {
    molds[i] = { kind: 'burnt' };
    tally.burnt++;
    penalty();
    perfectChain.reset();
    fx.combo(0);
    fx.shake(1);
    fx.pop(GRADE_TEXT.burnt, 'bad', 0.5, 0.5);
    updateScore();
  }

  function takeOut(i: number, m: Extract<Mold, { kind: 'sideB' }>, t: number) {
    const grade = breadGrade(sideGrade(m.a), sideGrade(doneness(t - m.at)));
    if (grade === 'burnt') {
      burn(i);
      return;
    }
    molds[i] = { kind: 'empty' };
    if (grade === 'raw') {
      tally.raw++;
      penalty();
      perfectChain.reset();
      fx.combo(0);
      fx.pop(GRADE_TEXT.raw, 'bad', 0.5, 0.5);
      return;
    }
    tally[grade]++;
    if (grade === 'perfect') {
      const c = perfectChain.hit(t);
      fx.combo(c);
      fx.pop('PERFECT!', 'great', 0.5, 0.5);
      if (c >= 5 && c % 5 === 0) { fx.pop('FEVER!', 'fever', 0.5, 0.45); fx.fever(4000); }
    } else {
      fx.pop('GOOD', 'good', 0.5, 0.5);
    }
    moldEls[i].classList.add('served');
    later(350, () => moldEls[i].classList.remove('served'));
    // 주문에 맞으면 손님에게
    if (orderOpen && fitsOrder(orders[orderIdx], m.filling, grade)) {
      served++;
      if (served >= orders[orderIdx].count) {
        tally.orders++;
        orderOpen = false;
        fx.pop('THANK YOU!', 'level', 0.5, 0.2);
        guest.classList.add('happy');
        later(900, () => {
          guest.classList.remove('happy');
          orderIdx = Math.min(orderIdx + 1, orders.length - 1);
          served = 0;
          orderOpen = true;
          renderOrder();
          setFilling(orders[orderIdx].filling);
        });
      }
      renderOrder();
    }
    updateScore();
  }

  function tap(i: number) {
    if (begin === 0 || ended) return;
    const t = now();
    const m = molds[i];
    if (m.kind === 'empty') {
      molds[i] = { kind: 'sideA', filling, at: t };
      navigator.vibrate?.(8);
    } else if (m.kind === 'sideA') {
      const a = doneness(t - m.at);
      if (sideGrade(a) === 'burnt') {
        burn(i);
        return;
      }
      molds[i] = { kind: 'sideB', filling: m.filling, at: t, a };
      moldEls[i].classList.remove('flip');
      void moldEls[i].offsetWidth;
      moldEls[i].classList.add('flip');
      navigator.vibrate?.(12);
    } else if (m.kind === 'sideB') {
      takeOut(i, m, t);
    } else {
      molds[i] = { kind: 'empty' }; // 탄 빵 버리기(감점은 탈 때 이미 반영)
    }
    paint(t);
  }

  /** 매 프레임: 탄 빵 처리 + 틀 모습 갱신 */
  function paint(t: number) {
    molds.forEach((m, i) => {
      const b = moldEls[i];
      let d = 0;
      let look: BreadLook | null = null;
      let label = '반죽 붓기';
      let tag = '';
      if (m.kind === 'sideA' || m.kind === 'sideB') {
        d = doneness(t - m.at);
        if (d >= AUTO_BURN) {
          burn(i);
          return paint(t);
        }
        // 첫 면을 굽는 동안은 반죽이 보이고, 뒤집으면 구운 면이 위로 온다
        look = m.kind === 'sideA' ? 'batter' : lookOf(m.a);
        const g = sideGrade(d);
        label = g === 'perfect' ? (m.kind === 'sideA' ? '뒤집어요!' : '꺼내요!') : g === 'raw' ? '굽는 중' : g === 'burnt' ? '타요!' : '좋아요';
        tag = FILLING_NAME[m.filling];
        b.dataset.fill = m.filling;
      } else if (m.kind === 'burnt') {
        look = 'burnt';
        label = '버리기';
      }
      const state = m.kind === 'empty' ? 'empty' : m.kind === 'burnt' ? 'burnt' : m.kind;
      const zone = d > 0 ? sideGrade(d) : '';
      const cls = `bake-mold ${state} ${zone}`;
      if (!b.className.startsWith(cls)) b.className = cls + (b.classList.contains('flip') ? ' flip' : '') + (b.classList.contains('served') ? ' served' : '');
      b.style.setProperty('--p', String(Math.min(1, d / AUTO_BURN)));
      const bread = b.querySelector('.bake-bread') as HTMLElement;
      const want = look ? breadImg[look] : '';
      if (bread.dataset.look !== (look ?? '')) {
        bread.dataset.look = look ?? '';
        bread.style.backgroundImage = want ? `url(${want})` : '';
      }
      (b.querySelector('.bake-label') as HTMLElement).textContent = label;
      (b.querySelector('.bake-tag') as HTMLElement).textContent = tag;
    });
  }

  function frame() {
    const t = now();
    const el2 = t - begin;
    const leftMs = timeLeft(t);
    if (leftMs <= 0) {
      finish();
      return;
    }
    const left = Math.max(0, Math.ceil(leftMs / 1000));
    timerEl.textContent = `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    timeFill.style.width = `${Math.min(100, (leftMs / BAKE_START_MS) * 100)}%`;
    board.classList.toggle('hurry', left <= 10);
    // 시계: 지금 나와 있어야 할 것을 보여 주고, 지나간 건 넘긴다
    while (clockIdx < clocks.length && el2 >= clocks[clockIdx].atMs + CLOCK_VISIBLE_MS) clockIdx++;
    const c = clocks[clockIdx];
    const show = !!c && el2 >= c.atMs && clockTaken !== clockIdx;
    if (show && clockBtn.hidden) {
      clockBtn.style.left = `${c.x * 100}%`;
      clockBtn.style.top = `${c.y * 100}%`;
    }
    clockBtn.hidden = !show;
    clockBtn.classList.toggle('leaving', show && el2 > c.atMs + CLOCK_VISIBLE_MS - 900);
    paint(t);
    raf = requestAnimationFrame(frame);
  }

  function finish() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    fx.pop('TIME UP!', 'fever', 0.5, 0.45);
    const result: BakeResult = {
      score: bakeScore(tally), perfect: tally.perfect, good: tally.good, burnt: tally.burnt, orders: tally.orders,
      raw: tally.raw, clocks: tally.clocks,
    };
    later(1100, () => onDone(result));
  }

  let n = 3;
  countdownTimer = window.setInterval(() => {
    n--;
    if (n > 0) {
      countdown.textContent = String(n);
    } else {
      clearInterval(countdownTimer);
      countdown.remove();
      begin = now();
      raf = requestAnimationFrame(frame);
    }
  }, 700);

  return () => {
    ended = true;
    clearInterval(countdownTimer);
    cancelAnimationFrame(raf);
    timers.forEach((id) => window.clearTimeout(id));
    fx.dispose();
  };
}
