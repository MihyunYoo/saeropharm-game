/**
 * 아주 작은 효과음(파일 없이 Web Audio로 그때그때 만든다).
 * 박자 소리(세균이 선에 닿는 순간 '틱'), 맞힘·놓침·먹기·단계 올림 소리.
 * 켜기/끄기는 기기에 기억해 둔다(저장이 막혀 있어도 게임은 그대로 된다).
 */
type Ctx = AudioContext;

const KEY = 'saeropharm.sound';

export function soundOn(): boolean {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setSoundOn(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* 저장 못 해도 이번 판에는 적용 */ }
}

export interface Sfx {
  /** delayMs 뒤에 박자 소리. lane 0은 낮게, 1은 높게, 'both'는 화음 */
  beat(delayMs: number, lane: 0 | 1 | 'both', soft?: boolean): void;
  hit(perfect: boolean): void;
  gold(): void;
  eat(): void;
  miss(): void;
  whiff(): void;
  levelUp(): void;
  /** 소리 켜기/끄기 */
  setOn(on: boolean): void;
  readonly on: boolean;
  /** 사용자가 누른 순간에 불러 주면 막혀 있던 소리가 풀린다 */
  unlock(): void;
  dispose(): void;
}

export function createSfx(): Sfx {
  let ctx: Ctx | null = null;
  let master: GainNode | null = null;
  let on = soundOn();

  const get = (): Ctx | null => {
    if (!on) return null;
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
      } catch { ctx = null; return null; }
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx;
  };

  /** 짧은 음 하나: 주파수(끝 주파수로 미끄러짐), 길이, 크기, 파형 */
  const tone = (at: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'triangle') => {
    const c = get();
    if (!c || !master) return;
    const t = c.currentTime + Math.max(0, at) / 1000;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  };

  return {
    beat(delayMs, lane, soft = false) {
      const v = soft ? 0.05 : 0.11;
      if (lane === 'both') { tone(delayMs, 523, 523, 0.07, v, 'square'); tone(delayMs, 784, 784, 0.07, v, 'square'); }
      else tone(delayMs, lane === 0 ? 523 : 784, lane === 0 ? 523 : 784, 0.06, v, 'square');
    },
    hit(perfect) {
      tone(0, perfect ? 1046 : 880, perfect ? 1568 : 1174, 0.09, 0.2);
    },
    gold() {
      [1046, 1318, 1568, 2093].forEach((f, i) => tone(i * 45, f, f, 0.08, 0.16));
    },
    eat() {
      tone(0, 660, 990, 0.08, 0.16, 'sine');
      tone(70, 990, 1320, 0.1, 0.16, 'sine');
    },
    miss() {
      tone(0, 220, 110, 0.22, 0.14, 'sawtooth');
    },
    whiff() {
      tone(0, 300, 260, 0.05, 0.06, 'sine');
    },
    levelUp() {
      [784, 988, 1175, 1568].forEach((f, i) => tone(i * 70, f, f, 0.1, 0.13, 'square'));
    },
    setOn(v) {
      on = v;
      setSoundOn(v);
      if (!v && ctx) void ctx.suspend().catch(() => {});
      if (v) get();
    },
    get on() { return on; },
    unlock() { get(); },
    dispose() {
      if (ctx) void ctx.close().catch(() => {});
      ctx = null;
    },
  };
}
