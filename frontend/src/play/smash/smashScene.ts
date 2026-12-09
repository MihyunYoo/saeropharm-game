import { el } from '../dom';
import { attachJuice, comboCounter } from '../fx/juice';
import { createSfx } from '../fx/sound';
import { bakedUrl } from '../three3d/bake';
import { germ, vitamin } from '../three3d/models';
import { pharmacistUrl } from '../pharmacist';
import {
  buildFalls, earlyFor, judge, smashScore, speedLevel, START_LIVES, targetFor, WINDOW, type Fall, type Lane, type SmashTally,
} from './smashEngine';

export interface SmashResult extends SmashTally {
  score: number;
}

/** 아래 선 위치(판 높이 대비) */
const HIT_Y = 0.8;
/** 줄별 글자 위치(판 대비): 동그라미 아래쪽이라 떨어지는 세균을 가리지 않는다 */
const laneX = (lane: Lane) => (lane === 0 ? 0.27 : 0.73);
const FEEDBACK_Y = 0.93;
/** 아무것도 오지 않는 줄을 누르면 잠깐 그 줄을 못 누른다(마구 누르기 방지) */
const WHIFF_LOCK_MS = 300;
/** 두 줄을 이만큼 안에 같이 누르면 '같이 누르기'로 본다 */
const BOTH_MS = 90;

/** 폭탄 그림(원본 도안): 까만 공 + 심지 불꽃 + 해골 대신 X 표시 */
const BOMB_URL = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
  + '<path d="M40 14 q6 -8 12 -4" stroke="#8a6a3a" stroke-width="3" fill="none" stroke-linecap="round"/>'
  + '<circle cx="53" cy="9" r="5" fill="#FFCF4A"/><circle cx="53" cy="9" r="2.5" fill="#E8003D"/>'
  + '<rect x="33" y="13" width="12" height="9" rx="2" fill="#4a4f57" transform="rotate(35 39 17)"/>'
  + '<circle cx="30" cy="38" r="21" fill="#23262b"/>'
  + '<circle cx="23" cy="30" r="5" fill="#ffffff" opacity=".25"/>'
  + '<path d="M23 32 l14 14 M37 32 l-14 14" stroke="#E8003D" stroke-width="5" stroke-linecap="round"/>'
  + '</svg>');

/**
 * 세균 팡팡 장면(DOM). 두 줄로 떨어지는 세균이 아래 선에 닿을 때 ← → (휴대폰은 화면 왼쪽/오른쪽)로 때린다.
 * 캡슐(비타민)도 때리면 먹는다(목숨 +1, 가득하면 +5점). 세균을 놓치면 목숨 −1, 목숨이 다 떨어지면 onDone.
 * 폭탄은 누르면 목숨 −1. 너무 일찍 누르거나(그 세균은 놓친 것) 빈 줄을 누르면 콤보가 끊기고 잠깐 잠긴다.
 */
export function startSmash(
  container: HTMLElement,
  start: { seed: number },
  onDone: (result: SmashResult) => void,
  now: () => number = () => performance.now(),
): () => void {
  const falls = buildFalls(start.seed);
  const done = new Set<number>();
  const tally: SmashTally = { perfect: 0, good: 0, gold: 0, vitamins: 0 };
  let lives = START_LIVES;
  let begin = 0;
  let raf = 0;
  let ended = false;
  /** 나타나는 순서(떨어지는 시간이 서로 달라 선에 닿는 순서와 다를 수 있다) */
  const spawnOrder = falls.map((_, i) => i).sort((a, b) => (falls[a].hitAt - falls[a].fallMs) - (falls[b].hitAt - falls[b].fallMs) || a - b);
  let nextSpawn = 0;
  let level = 0;
  const lockUntil = [0, 0];
  /** 줄마다 마지막으로 누른 시각(같이 누르기 판단) */
  const lastPress = [-1e9, -1e9];
  const active = new Map<number, HTMLElement>();
  /** 같이 누르기 짝을 잇는 띠(두 번호 모두 같은 띠를 가리킨다) */
  const links = new Map<number, HTMLElement>();
  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  // 3D 모델을 구운 그림(없으면 CSS 원)
  const img = {
    germ: bakedUrl('smash-germ', 64, 64, () => germ(60)),
    germ2: bakedUrl('smash-germ-purple', 64, 64, () => germ(60, false, 'purple')),
    gold: bakedUrl('smash-germ-gold', 64, 64, () => germ(60, false, 'gold')),
    vitamin: bakedUrl('smash-vitamin', 64, 64, () => vitamin(60)),
  };
  const sfx = createSfx();
  sfx.unlock();
  /** 박자 소리를 다음에 걸어 둘 번호 */
  let nextBeat = 0;
  const hero = pharmacistUrl(); // 주인공: 약사님

  /* ---------- 화면 ---------- */
  const livesEl = el('b', { className: 'lives-pill', 'aria-label': '남은 목숨' }, '♥♥♥');
  const scoreEl = el('b', { className: 'score-pill' }, '0점');
  const levelEl = el('span', { className: 'chip stage-chip' }, 'Lv.1');
  const soundBtn = el('button', { className: 'sound-btn', type: 'button', 'aria-label': '소리 켜기/끄기' }, sfx.on ? '🔊' : '🔇');
  soundBtn.addEventListener('click', () => {
    sfx.setOn(!sfx.on);
    soundBtn.textContent = sfx.on ? '🔊' : '🔇';
    soundBtn.blur(); // 초점이 버튼에 남아 키 입력을 가로채지 않게
  });
  const field = el('div', { className: 'smash-field' });
  const pads = ([0, 1] as Lane[]).map((lane) => el('div', { className: `smash-pad lane${lane}` },
    el('span', { className: 'smash-key' }, lane === 0 ? '←' : '→')));
  const heroEl = el('div', { className: 'smash-hero' }, hero ? el('img', { src: hero, alt: '' }) : el('span', {}));
  const countdown = el('div', { className: 'countdown' }, '3');
  const board = el('div', { className: 'smash-board' },
    el('div', { className: 'catch-hud' }, livesEl, levelEl, soundBtn, scoreEl),
    field, countdown);
  field.append(el('i', { className: 'smash-line' }), ...pads, heroEl);
  container.append(board,
    el('p', { className: 'hint' }, '세균·캡슐이 아래 선에 닿을 때 ← → 로 팡! (휴대폰은 화면 왼쪽·오른쪽) 띠로 이어진 두 세균은 ← → 같이! '
      + '💣 폭탄은 누르면 안 돼요! "줄줄이!"는 빠르게 쏟아지니 하나씩 차례로!  캡슐을 먹으면 목숨 +1. 너무 일찍 누르거나 아무 데나 마구 누르면 실수예요. 틱 소리에 맞춰 눌러요.'));
  // 글자는 작게, 콤보는 가운데 위에 계속 보이게(시간으로는 안 끊긴다)
  const fx = attachJuice(board, { comboSide: 'center', comboTop: 62, comboStay: true, compact: true });
  const chain = comboCounter(Number.POSITIVE_INFINITY); // 콤보는 시간 대신 실수로만 끊긴다

  const render = () => {
    scoreEl.textContent = `${smashScore(tally)}점`;
    livesEl.textContent = '♥'.repeat(Math.max(0, lives));
  };

  /* ---------- 입력 ---------- */
  /** at: 누른 순간(이벤트 시각). 화면이 바빠 처리가 늦어도 실제로 누른 시각으로 판정한다 */
  const press = (lane: Lane, at?: number) => {
    if (begin === 0 || ended) return;
    const t = Math.min(now(), at ?? Number.POSITIVE_INFINITY) - begin;
    if (t < lockUntil[lane]) return;
    const pad = pads[lane];
    pad.classList.remove('hit', 'whiff');
    void pad.offsetWidth;
    heroEl.classList.remove('swing0', 'swing1');
    void heroEl.offsetWidth;
    heroEl.classList.add(`swing${lane}`);
    const other = lastPress[1 - lane];
    lastPress[lane] = t;
    const i = targetFor(falls, done, lane, t);
    if (i < 0) {
      pad.classList.add('whiff');
      // 너무 일찍: 곧 닿을 세균을 미리 누르면 그 세균은 놓친 것과 같다(마구 누르기로는 못 맞힌다)
      const e = earlyFor(falls, done, lane, t);
      if (e >= 0) {
        done.add(e);
        const node = active.get(e);
        if (node) { node.classList.add('missed'); later(400, () => node.remove()); }
        const link = links.get(e);
        if (link) { link.classList.add('broken'); later(300, () => link.remove()); }
        lockUntil[lane] = t + WHIFF_LOCK_MS;
        if (falls[e].kind === 'vitamin') { breakCombo(lane, '너무 빨라요'); return; }
        hurt(lane, '너무 빨라요!');
        return;
      }
      // 헛손질: 콤보 끊기고 잠깐 그 줄 잠김. 같이 누르기가 아닌데 두 줄을 같이 눌렀으면 그렇다고 알려 준다
      lockUntil[lane] = t + WHIFF_LOCK_MS;
      sfx.whiff();
      breakCombo(lane, t - other <= BOTH_MS ? '같이 누르면 안 돼요' : '콤보 끊김', true);
      return;
    }
    const f = falls[i];
    done.add(i);
    const node = active.get(i);
    if (f.kind === 'bomb') {
      // 폭탄을 눌렀다: 펑! 목숨 −1
      if (node) { node.classList.add('boom'); later(450, () => node.remove()); }
      pad.classList.add('whiff');
      navigator.vibrate?.([30, 40, 30]);
      hurt(lane, '펑! 폭탄');
      return;
    }
    if (f.kind === 'vitamin') {
      // 캡슐 먹기: +5점, 목숨이 모자라면 +1. 콤보도 이어진다
      tally.vitamins++;
      pop(node, 'eat');
      sfx.eat();
      const heal = lives < START_LIVES;
      if (heal) {
        lives++;
        livesEl.classList.remove('plus');
        void livesEl.offsetWidth;
        livesEl.classList.add('plus');
      }
      fx.combo(chain.hit(t));
      fx.pop(heal ? '♥ +1' : '+5', 'good', laneX(lane), FEEDBACK_Y);
      render();
      return;
    }
    const j = judge(t - f.hitAt) ?? 'good';
    if (f.kind === 'gold') tally.gold++;
    else tally[j]++;
    pad.classList.add('hit');
    pop(node, f.kind === 'gold' ? 'gold-pop' : 'pop');
    if (f.pair) {
      // 짝도 맞혔으면 DOUBLE!
      const mate = f.lane === 0 ? i + 1 : i - 1;
      const link = links.get(i);
      if (link && done.has(mate)) {
        link.classList.add('cleared');
        later(250, () => link.remove());
        fx.pop('DOUBLE!', 'great', 0.5, 0.45);
      }
    }
    const c = chain.hit(t);
    fx.combo(c);
    if (f.kind === 'gold') { sfx.gold(); fx.pop('GOLDEN!', 'great', laneX(lane), FEEDBACK_Y); }
    else { sfx.hit(j === 'perfect'); fx.pop(j === 'perfect' ? 'PERFECT' : 'GOOD', 'good', laneX(lane), FEEDBACK_Y); }
    if (c > 0 && c % 20 === 0) { fx.pop('FEVER!', 'fever', 0.5, 0.42); fx.fever(4000); }
    navigator.vibrate?.(f.kind === 'gold' ? 25 : 10);
    render();
  };

  /** 맞은 것 터뜨리기(별 조각 + 사라짐) */
  function pop(node: HTMLElement | undefined, cls: string) {
    if (!node) return;
    node.classList.add(cls);
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI * 2 * k) / 6 + Math.random() * 0.5;
      const s = el('i', { className: `smash-spark ${cls}` });
      s.style.setProperty('--dx', `${Math.cos(a) * 46}px`);
      s.style.setProperty('--dy', `${Math.sin(a) * 46}px`);
      node.append(s);
    }
    later(380, () => node.remove());
  }

  /** 콤보 끊기(글자는 콤보가 있었을 때만, always면 늘) */
  function breakCombo(lane: Lane, text: string, onlyIfCombo = false) {
    const had = chain.value > 0;
    chain.reset();
    fx.combo(0);
    if (!onlyIfCombo || had || text !== '콤보 끊김') fx.pop(text, 'bad', laneX(lane), FEEDBACK_Y);
  }

  /** 목숨 −1(놓침·너무 빠름·폭탄). 다 떨어지면 끝 */
  function hurt(lane: Lane, text: string) {
    lives--;
    chain.reset();
    fx.combo(0);
    fx.shake(2);
    sfx.miss();
    fx.pop(text, 'bad', laneX(lane), FEEDBACK_Y);
    livesEl.classList.remove('minus');
    void livesEl.offsetWidth;
    livesEl.classList.add('minus');
    render();
    if (lives <= 0) finish();
  }

  const keyDown = (e: KeyboardEvent) => {
    const k = e.key;
    const lane: Lane | -1 = k === 'ArrowLeft' || k === 'a' || k === 'A' || e.code === 'KeyA' ? 0
      : k === 'ArrowRight' || k === 'd' || k === 'D' || e.code === 'KeyD' ? 1 : -1;
    if (lane === -1) return;
    e.preventDefault();
    if (e.repeat) return;
    sfx.unlock();
    press(lane, e.timeStamp);
  };
  // 캡처 단계에서 먼저 받아, 다른 곳(버튼 등)에 초점이 있어도 놓치지 않는다
  window.addEventListener('keydown', keyDown, true);
  // 게임 화면(iframe)에 키보드 초점을 둔다
  window.focus();
  field.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sfx.unlock();
    const r = field.getBoundingClientRect();
    press(e.clientX - r.left < r.width / 2 ? 0 : 1, e.timeStamp);
  });

  /* ---------- 매 프레임 ---------- */
  function frame() {
    const t = now() - begin;
    const h = field.clientHeight;
    const hitPx = h * HIT_Y;
    // 새로 나타날 것
    while (nextSpawn < spawnOrder.length
      && falls[spawnOrder[nextSpawn]].hitAt - falls[spawnOrder[nextSpawn]].fallMs <= t) {
      const i = spawnOrder[nextSpawn];
      const f: Fall = falls[i];
      const src = f.kind === 'bomb' ? BOMB_URL : f.kind === 'vitamin' ? img.vitamin : f.kind === 'gold' ? img.gold
        : i % 3 === 1 ? img.germ2 : img.germ;
      const node = el('div', { className: `smash-fall ${f.kind} lane${f.lane}${f.burst ? ' burst' : ''}` },
        src ? el('img', { src, alt: '' }) : el('span', { className: 'smash-dot' }));
      if (f.burstStart) node.append(el('b', { className: 'smash-tag' }, '줄줄이!'));
      field.append(node);
      active.set(i, node);
      // 같이 누르기: 짝(바로 다음 번호)과 띠로 잇고 '같이!' 표시
      const mate = falls[i + 1];
      if (f.pair && f.lane === 0 && mate?.pair && mate.hitAt === f.hitAt) {
        const link = el('div', { className: 'smash-link' }, el('b', {}, '← 같이! →'));
        field.append(link);
        links.set(i, link);
        links.set(i + 1, link);
      }
      nextSpawn++;
    }
    // 박자 소리: 선에 닿는 순간 '틱'(왼쪽 낮은 음·오른쪽 높은 음·같이는 화음). 조금 앞서 예약해 정확한 때에 울린다
    while (nextBeat < falls.length && falls[nextBeat].hitAt - t <= 120) {
      const f = falls[nextBeat];
      const mate = falls[nextBeat + 1];
      const both = f.pair && mate?.pair && mate.hitAt === f.hitAt;
      // 폭탄은 소리를 내지 않는다(소리만 믿고 누르면 펑)
      if (f.hitAt >= t && f.kind !== 'bomb') sfx.beat(f.hitAt - t, both ? 'both' : f.lane, f.kind === 'vitamin');
      nextBeat += both ? 2 : 1;
    }
    // 위치 갱신 + 지나간 것 처리
    for (const [i, node] of active) {
      const f = falls[i];
      if (done.has(i)) {
        if (!node.isConnected) active.delete(i);
        continue;
      }
      const p = 1 - (f.hitAt - t) / f.fallMs;
      node.style.transform = `translate(-50%, ${p * hitPx - 32}px)`;
      const link = links.get(i);
      if (link && f.lane === 0 && !link.classList.contains('cleared')) link.style.transform = `translateY(${p * hitPx - 14}px)`;
      if (t > f.hitAt + WINDOW.good) {
        done.add(i);
        if (f.kind === 'vitamin' || f.kind === 'bomb') {
          // 캡슐·폭탄을 그냥 보냄: 아무 일 없음(콤보도 그대로)
          node.classList.add('passed');
          later(300, () => node.remove());
        } else {
          const link = links.get(i);
          if (link) { link.classList.add('broken'); later(300, () => link.remove()); }
          node.classList.add('missed');
          later(400, () => node.remove());
          hurt(f.lane, '놓쳤어요!');
          if (ended) return;
        }
      }
    }
    // 단계가 오르는 순간 알림(실제로 그때부터 떨어지는 것이 빨라진다)
    const lv = speedLevel(t);
    if (lv > level) {
      level = lv;
      levelEl.textContent = `Lv.${level + 1}`;
      sfx.levelUp();
      fx.pop(`SPEED UP! Lv.${level + 1}`, 'level', 0.5, 0.42);
      fx.shake(1);
    }
    raf = requestAnimationFrame(frame);
  }

  function finish() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    fx.pop('GAME OVER', 'fever', 0.5, 0.4);
    const result: SmashResult = { score: smashScore(tally), ...tally };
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
      raf = requestAnimationFrame(frame);
    }
  }, 700);

  render();
  return () => {
    ended = true;
    clearInterval(countdownTimer);
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keyDown, true);
    timers.forEach((id) => window.clearTimeout(id));
    fx.dispose();
    sfx.dispose();
  };
}
