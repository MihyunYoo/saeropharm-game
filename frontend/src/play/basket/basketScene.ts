import { el } from '../dom';
import { attachJuice, comboCounter } from '../fx/juice';
import { createSfx } from '../fx/sound';
import { pharmacistBasketUrl, BASKET_H, BASKET_W } from '../pharmacist';
import { bakedUrl } from '../three3d/bake';
import { germ, vitamin } from '../three3d/models';
import {
  basketScore, buildDrops, inBasket, MAX_LIVES, stageAt, START_LIVES, type BasketTally, type Drop,
} from './basketEngine';

export interface BasketResult extends BasketTally {
  score: number;
}

/** 약사님 그림 너비(px)와 바구니 입구 높이(그림 위에서 비율) */
const HERO_W = 84;
const HERO_H = Math.round((HERO_W * BASKET_H) / BASKET_W);
const RIM = 12 / BASKET_H;
/** 떨어지는 것 크기(px) */
const ITEM = 46;
/** 키보드로 움직이는 빠르기(판 너비/초), 손가락을 따라가는 최대 빠르기 */
const KEY_SPEED = 1.25;
const FOLLOW_SPEED = 2.8;
/** 약사님 몸(가운) 반폭(px): 그림 120 중 가운데 60쯤. 바구니를 지난 세균도 몸에 닿으면 맞는다 */
const BODY_HALF = (HERO_W * 30) / 120;
/** 세균 크기 중 실제로 닿는 반지름(돌기 끝은 봐준다) */
const GERM_R = ITEM * 0.32;
/** 세균에 맞은 뒤 잠깐 무적 */
const HURT_MS = 900;

const HEART_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 44"><path d="M24 42 C10 32 2 24 2 14 C2 7 7 2 13.5 2 C18 2 22 4.5 24 8 C26 4.5 30 2 34.5 2 C41 2 46 7 46 14 C46 24 38 32 24 42 Z" fill="#E8003D" stroke="#1A1A1A" stroke-width="3" stroke-linejoin="round"/><ellipse cx="14" cy="12" rx="5" ry="3.5" fill="#fff" opacity=".7" transform="rotate(-30 14 12)"/></svg>',
)}`;

/**
 * 약 바구니 장면(DOM). 머리에 바구니를 인 약사님을 좌우로 움직여 약을 받고 세균은 피한다.
 * 키보드 ← → (A·D), 휴대폰은 눌러서 끌면 손가락을 따라간다. 목숨이 다 떨어지면 onDone.
 */
export function startBasket(
  container: HTMLElement,
  start: { seed: number },
  onDone: (result: BasketResult) => void,
  now: () => number = () => performance.now(),
): () => void {
  const drops = buildDrops(start.seed);
  const tally: BasketTally = { pills: 0, golds: 0, hearts: 0 };
  let lives = START_LIVES;
  let stage = 0;
  let begin = 0;
  let last = 0;
  let raf = 0;
  let ended = false;
  let nextSpawn = 0;
  let heroX = 0.5;
  let target: number | null = null;
  let hurtUntil = 0;
  const keys = { left: false, right: false };
  const active = new Map<number, { node: HTMLElement; prevY: number }>();
  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  const img = {
    pill: bakedUrl('basket-pill', 56, 56, () => vitamin(52)),
    germ: bakedUrl('smash-germ', 64, 64, () => germ(60)),
    germ2: bakedUrl('smash-germ-purple', 64, 64, () => germ(60, false, 'purple')),
  };
  const sfx = createSfx();
  sfx.unlock();

  /* ---------- 화면 ---------- */
  const livesEl = el('b', { className: 'lives-pill', 'aria-label': '남은 목숨' }, '');
  const scoreEl = el('b', { className: 'score-pill' }, '0점');
  const stageEl = el('span', { className: 'chip stage-chip' }, 'STAGE 1');
  const soundBtn = el('button', { className: 'sound-btn', type: 'button', 'aria-label': '소리 켜기/끄기' }, sfx.on ? '🔊' : '🔇');
  soundBtn.addEventListener('click', () => {
    sfx.setOn(!sfx.on);
    soundBtn.textContent = sfx.on ? '🔊' : '🔇';
    soundBtn.blur();
  });
  const field = el('div', { className: 'basket-field' });
  const hero = el('div', { className: 'basket-hero' }, el('img', { src: pharmacistBasketUrl(), alt: '약사님' }));
  hero.style.width = `${HERO_W}px`;
  hero.style.height = `${HERO_H}px`;
  field.append(hero);
  const countdown = el('div', { className: 'countdown' }, '3');
  const board = el('div', { className: 'basket-board' },
    el('div', { className: 'catch-hud' }, livesEl, stageEl, soundBtn, scoreEl),
    field, countdown);
  container.append(board,
    el('p', { className: 'hint' }, '← → (휴대폰은 눌러서 좌우로 끌기)로 약사님을 움직여 약을 바구니에 받아요. 세균은 피하고, 하트를 받으면 목숨 +1! 20초마다 스테이지가 올라 빨라져요.'));
  const fx = attachJuice(board, { comboSide: 'center', comboTop: 62, comboStay: true, compact: true });
  const chain = comboCounter(Number.POSITIVE_INFINITY);

  const render = () => {
    scoreEl.textContent = `${basketScore(tally)}점`;
    livesEl.textContent = '♥'.repeat(Math.max(0, lives));
  };
  const flash = (cls: 'plus' | 'minus') => {
    livesEl.classList.remove('plus', 'minus');
    void livesEl.offsetWidth;
    livesEl.classList.add(cls);
  };

  /* ---------- 입력 ---------- */
  const keyOf = (e: KeyboardEvent): 'left' | 'right' | null =>
    e.key === 'ArrowLeft' || e.code === 'KeyA' || e.key === 'a' || e.key === 'A' ? 'left'
      : e.key === 'ArrowRight' || e.code === 'KeyD' || e.key === 'd' || e.key === 'D' ? 'right' : null;
  const keyDown = (e: KeyboardEvent) => {
    const k = keyOf(e);
    if (!k) return;
    e.preventDefault();
    sfx.unlock();
    keys[k] = true;
    target = null;
  };
  const keyUp = (e: KeyboardEvent) => {
    const k = keyOf(e);
    if (k) keys[k] = false;
  };
  window.addEventListener('keydown', keyDown, true);
  window.addEventListener('keyup', keyUp, true);
  window.focus();
  const pointerX = (e: PointerEvent) => {
    const r = field.getBoundingClientRect();
    return Math.min(0.92, Math.max(0.08, (e.clientX - r.left) / r.width));
  };
  let dragging = false;
  field.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sfx.unlock();
    dragging = true;
    try { field.setPointerCapture(e.pointerId); } catch { /* 끌기 추적 못 해도 누른 자리로는 간다 */ }
    target = pointerX(e);
  });
  field.addEventListener('pointermove', (e) => { if (dragging) target = pointerX(e); });
  const stopDrag = () => { dragging = false; };
  field.addEventListener('pointerup', stopDrag);
  field.addEventListener('pointercancel', stopDrag);

  /* ---------- 받기 ---------- */
  function caught(d: Drop, node: HTMLElement, t: number) {
    const x = d.x;
    if (d.kind === 'germ') {
      if (t < hurtUntil) { node.remove(); return; }
      lives--;
      hurtUntil = t + HURT_MS;
      hero.classList.remove('hurt');
      void hero.offsetWidth;
      hero.classList.add('hurt');
      node.classList.add('splat');
      later(300, () => node.remove());
      chain.reset();
      fx.combo(0);
      fx.shake(2);
      sfx.miss();
      fx.pop('앗! 세균', 'bad', x, 0.62);
      flash('minus');
      navigator.vibrate?.(40);
      render();
      if (lives <= 0) finish();
      return;
    }
    node.classList.add('in');
    later(220, () => node.remove());
    if (d.kind === 'heart') {
      tally.hearts++;
      if (lives < MAX_LIVES) { lives++; flash('plus'); }
      sfx.eat();
      fx.pop('♥ +1', 'great', x, 0.6);
      render();
      return;
    }
    if (d.kind === 'gold') { tally.golds++; sfx.gold(); fx.pop('+30', 'great', x, 0.62); } else { tally.pills++; sfx.hit(true); fx.pop('+10', 'good', x, 0.66); }
    const c = chain.hit(t);
    fx.combo(c);
    if (c > 0 && c % 15 === 0) { fx.pop('FEVER!', 'fever', 0.5, 0.42); fx.fever(3000); }
    navigator.vibrate?.(8);
    render();
  }

  /* ---------- 매 프레임 ---------- */
  function frame() {
    const t = now() - begin;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    const w = field.clientWidth;
    const h = field.clientHeight;
    // 약사님 움직이기
    if (target !== null) {
      const step = FOLLOW_SPEED * dt;
      heroX += Math.max(-step, Math.min(step, target - heroX));
    } else {
      heroX += ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * KEY_SPEED * dt;
    }
    heroX = Math.min(0.92, Math.max(0.08, heroX));
    const moving = target !== null ? Math.abs(target - heroX) > 0.01 : keys.left !== keys.right;
    const dir = target !== null ? Math.sign(target - heroX) : (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    hero.style.transform = `translateX(${heroX * w - HERO_W / 2}px) rotate(${moving ? dir * 6 : 0}deg)`;
    const rimY = h - HERO_H + HERO_H * RIM;

    // 새로 나타날 것
    while (nextSpawn < drops.length && drops[nextSpawn].at <= t) {
      const d = drops[nextSpawn];
      const src = d.kind === 'heart' ? HEART_URL : d.kind === 'germ' ? (nextSpawn % 3 === 1 ? img.germ2 : img.germ) : img.pill;
      const node = el('div', { className: `basket-drop ${d.kind}` },
        src ? el('img', { src, alt: '' }) : el('span', { className: 'basket-dot' }));
      node.style.left = `${d.x * 100}%`;
      field.append(node);
      active.set(nextSpawn, { node, prevY: -ITEM });
      nextSpawn++;
    }
    // 떨어뜨리기 + 바구니 입구를 지나는 순간 받기.
    // 세균은 바구니로 받든, 바구니 옆으로 지나간 뒤 약사님 몸에 부딪히든 닿으면 목숨 −1
    const heroPx = heroX * w;
    for (const [i, a] of active) {
      const d = drops[i];
      const p = (t - d.at) / d.fallMs;
      const y = p * (h + ITEM) - ITEM; // 가운데 y
      a.node.style.transform = `translate(-50%, ${y - ITEM / 2}px)`;
      if (a.prevY < rimY && y >= rimY && inBasket(d.x, heroX)) {
        active.delete(i);
        caught(d, a.node, t);
        if (ended) return;
        continue;
      }
      if (d.kind === 'germ' && y >= rimY && y - GERM_R <= h
        && Math.abs(d.x * w - heroPx) <= BODY_HALF + GERM_R) {
        active.delete(i);
        caught(d, a.node, t);
        if (ended) return;
        continue;
      }
      a.prevY = y;
      if (y > h + ITEM) {
        active.delete(i);
        a.node.remove();
        if ((d.kind === 'pill' || d.kind === 'gold') && chain.value > 0) { chain.reset(); fx.combo(0); }
      }
    }
    // 스테이지
    const s = stageAt(t);
    if (s > stage) {
      stage = s;
      stageEl.textContent = `STAGE ${stage + 1}`;
      sfx.levelUp();
      fx.pop(`STAGE ${stage + 1}! 빨라져요`, 'level', 0.5, 0.4);
    }
    raf = requestAnimationFrame(frame);
  }

  function finish() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    fx.pop('GAME OVER', 'fever', 0.5, 0.42);
    const result: BasketResult = { score: basketScore(tally), ...tally };
    later(1300, () => onDone(result));
  }

  let n = 3;
  const countdownTimer = window.setInterval(() => {
    n--;
    if (n > 0) {
      countdown.textContent = String(n);
    } else {
      clearInterval(countdownTimer);
      countdown.remove();
      begin = now();
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }, 700);

  render();
  // 처음 자리
  requestAnimationFrame(() => { hero.style.transform = `translateX(${0.5 * field.clientWidth - HERO_W / 2}px)`; });
  return () => {
    ended = true;
    clearInterval(countdownTimer);
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keyDown, true);
    window.removeEventListener('keyup', keyUp, true);
    timers.forEach((id) => window.clearTimeout(id));
    fx.dispose();
    sfx.dispose();
  };
}
