import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSdk } from '../src/sdk/sdk';

const ORIGIN = 'https://game.example';

function post(data: unknown, origin = ORIGIN) {
  window.dispatchEvent(new MessageEvent('message', { data, origin }));
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('SaeroGame SDK', () => {
  it('open은 토큰을 fragment로 넣은 iframe을 만든다', () => {
    const sdk = createSdk(ORIGIN, window);
    sdk.open({ token: 'abc.def' });
    const iframe = document.querySelector('#saero-game-overlay iframe') as HTMLIFrameElement;
    expect(iframe).not.toBeNull();
    expect(iframe.src).toBe('https://game.example/play/#token=abc.def&game=claw');
    expect(iframe.src).not.toContain('?token');
    sdk.close();
  });

  it('두 번 열어도 오버레이는 하나', () => {
    const sdk = createSdk(ORIGIN, window);
    sdk.open({ token: 't1' });
    sdk.open({ token: 't2' });
    expect(document.querySelectorAll('#saero-game-overlay')).toHaveLength(1);
    sdk.close();
  });

  it('게임 origin의 close 메시지는 오버레이를 닫고 onClose를 부른다', () => {
    const sdk = createSdk(ORIGIN, window);
    const onClose = vi.fn();
    sdk.open({ token: 't', onClose });
    post({ source: 'saero-game', type: 'close' });
    expect(document.querySelector('#saero-game-overlay')).toBeNull();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('다른 origin의 메시지는 무시한다', () => {
    const sdk = createSdk(ORIGIN, window);
    const onClose = vi.fn();
    sdk.open({ token: 't', onClose });
    post({ source: 'saero-game', type: 'close' }, 'https://evil.example');
    expect(document.querySelector('#saero-game-overlay')).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    sdk.close();
  });

  it('reward 메시지는 onReward로 전달된다', () => {
    const sdk = createSdk(ORIGIN, window);
    const onReward = vi.fn();
    sdk.open({ token: 't', onReward });
    post({ source: 'saero-game', type: 'reward', code: 'BINGO_LINE', label: '쿠폰' });
    expect(onReward).toHaveBeenCalledWith({ code: 'BINGO_LINE', label: '쿠폰' });
    sdk.close();
  });

  it('navigate 메시지는 닫고 부모 창을 그 주소로 옮긴다(http/https만)', () => {
    const fakeWin = Object.assign(Object.create(window), { location: { href: 'https://shop.example/' } });
    fakeWin.addEventListener = window.addEventListener.bind(window);
    fakeWin.removeEventListener = window.removeEventListener.bind(window);
    fakeWin.innerWidth = 1280;
    const sdk = createSdk(ORIGIN, fakeWin as Window);
    sdk.open({ token: 't' });
    post({ source: 'saero-game', type: 'navigate', url: 'javascript:alert(1)' });
    expect(fakeWin.location.href).toBe('https://shop.example/');
    post({ source: 'saero-game', type: 'navigate', url: 'https://shop.example/p/1' });
    expect(fakeWin.location.href).toBe('https://shop.example/p/1');
    expect(document.querySelector('#saero-game-overlay')).toBeNull();
  });

  it('좁은 화면에서는 전체 화면으로 연다', () => {
    const narrow = Object.assign(Object.create(window), { innerWidth: 375 });
    narrow.addEventListener = window.addEventListener.bind(window);
    narrow.removeEventListener = window.removeEventListener.bind(window);
    const sdk = createSdk(ORIGIN, narrow as Window);
    sdk.open({ token: 't' });
    const panel = document.querySelector('#saero-game-overlay .saero-game-panel') as HTMLElement;
    expect(panel.dataset.mode).toBe('fullscreen');
    sdk.close();
  });
});
