/**
 * 게임 공통 '손맛' 연출: 큼직한 스티커 글자(NICE!·LEVEL UP!), 콤보 숫자, 피버(테두리가 불타듯 번쩍), 화면 흔들림.
 * 점수·판정에는 손대지 않는 순수 연출이다. 게임 판 위에 DOM 층을 하나 얹어 그린다.
 */
export type PopKind = 'good' | 'great' | 'level' | 'fever' | 'bad';

export interface Juice {
  /** 큰 글자 한 번. x·y는 판 안의 비율(0~1), 없으면 가운데 위쪽 */
  pop(text: string, kind?: PopKind, x?: number, y?: number): void;
  /** 콤보 숫자 갱신. 2 미만이면 숨긴다 */
  combo(n: number): void;
  /** 피버: ms 동안 판 테두리가 불꽃처럼 번쩍인다 */
  fever(ms: number): void;
  shake(strength?: 1 | 2): void;
  dispose(): void;
}

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 콤보 숫자 자리: 게임마다 점수·다음 알약 같은 HUD를 가리지 않게 */
export interface JuiceOptions {
  comboSide?: 'left' | 'right' | 'center';
  comboTop?: number;
  /** 콤보 숫자를 시간이 지나도 숨기지 않는다(콤보가 시간 대신 실수로만 끊기는 게임) */
  comboStay?: boolean;
  /** 큰 글자를 작게(판이 좁거나 글자가 게임을 가리면) */
  compact?: boolean;
}

export function attachJuice(host: HTMLElement, opts: JuiceOptions = {}): Juice {
  host.classList.add('fx-host');
  const layer = document.createElement('div');
  layer.className = 'fx-layer';
  const comboEl = document.createElement('div');
  comboEl.className = 'fx-combo';
  comboEl.hidden = true;
  comboEl.classList.add(opts.comboSide ?? 'right');
  if (opts.compact) layer.classList.add('fx-compact');
  comboEl.style.top = `${opts.comboTop ?? 10}px`;
  const flame = document.createElement('div');
  flame.className = 'fx-flame';
  layer.append(flame, comboEl);
  host.append(layer);

  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };
  let feverUntil = 0;
  let comboHide = 0;

  const sticker = (text: string, cls: string) => {
    const s = document.createElement('span');
    s.className = cls;
    s.dataset.text = text; // 테두리 층(::before)이 같은 글자를 쓴다
    s.textContent = text;
    return s;
  };

  return {
    pop(text, kind = 'good', x = 0.5, y = 0.3) {
      // 큰 글자는 한 번에 하나만(겹치면 읽기 어렵다). 새 글자가 앞의 것을 바로 밀어낸다
      if (kind !== 'good' && kind !== 'bad') layer.querySelectorAll('.fx-pop.great, .fx-pop.level, .fx-pop.fever').forEach((n) => n.remove());
      const wrap = document.createElement('div');
      wrap.className = `fx-pop ${kind}`;
      wrap.style.left = `${x * 100}%`;
      wrap.style.top = `${y * 100}%`;
      wrap.append(sticker(text, 'fx-word'));
      // 글자 주위로 반짝이 몇 개
      const n = kind === 'good' || kind === 'bad' ? 0 : 7;
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
        const d = 70 + Math.random() * 40;
        const st = document.createElement('i');
        st.className = 'fx-star';
        st.style.setProperty('--dx', `${Math.cos(a) * d}px`);
        st.style.setProperty('--dy', `${Math.sin(a) * d * 0.7}px`);
        st.style.animationDelay = `${Math.random() * 80}ms`;
        wrap.append(st);
      }
      layer.append(wrap);
      later(kind === 'good' || kind === 'bad' ? 800 : 1250, () => wrap.remove());
    },
    combo(n) {
      window.clearTimeout(comboHide);
      if (n < 2) { comboEl.hidden = true; return; }
      comboEl.hidden = false;
      comboEl.replaceChildren(sticker(String(n), 'fx-combo-n'), sticker('COMBO', 'fx-combo-w'));
      // 매번 통통 튀게 애니메이션을 다시 건다
      comboEl.classList.remove('bump');
      void comboEl.offsetWidth;
      comboEl.classList.add('bump');
      if (!opts.comboStay) comboHide = window.setTimeout(() => { comboEl.hidden = true; }, 1600);
    },
    fever(ms) {
      const until = performance.now() + ms;
      if (until <= feverUntil) return;
      feverUntil = until;
      host.classList.add('fx-fever');
      later(ms, () => { if (performance.now() >= feverUntil - 5) host.classList.remove('fx-fever'); });
    },
    shake(strength = 1) {
      if (reduced()) return;
      host.classList.remove('fx-shake', 'fx-shake2');
      void host.offsetWidth;
      host.classList.add(strength === 2 ? 'fx-shake2' : 'fx-shake');
      later(400, () => host.classList.remove('fx-shake', 'fx-shake2'));
    },
    dispose() {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(comboHide);
      layer.remove();
      host.classList.remove('fx-host', 'fx-fever', 'fx-shake', 'fx-shake2');
    },
  };
}

/** 일정 시간 안에 이어지면 올라가는 콤보 계산기 */
export function comboCounter(windowMs: number) {
  let n = 0;
  let last = -Infinity;
  return {
    hit(now: number): number {
      n = now - last <= windowMs ? n + 1 : 1;
      last = now;
      return n;
    },
    reset() { n = 0; last = -Infinity; },
    get value() { return n; },
  };
}
