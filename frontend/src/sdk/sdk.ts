/**
 * 새로팜 게임 SDK. 어떤 사이트든 스크립트 한 줄로 게임을 띄운다.
 *
 *   <script src="https://<게임 도메인>/sdk.js"></script>
 *   SaeroGame.open({ token, onClose, onReward });
 *
 * token은 사이트 서버가 POST /v1/launch 로 받은 2분짜리 실행 토큰이다.
 * 토큰은 서버 로그·Referer에 남지 않도록 URL fragment(#)로 넘긴다.
 */

export interface OpenOptions {
  token: string;
  game?: 'claw';
  mode?: 'layer' | 'fullscreen';
  onClose?: () => void;
  onReward?: (reward: { code: string; label: string }) => void;
}

export interface SaeroGameSdk {
  open(options: OpenOptions): void;
  close(): void;
}

type GameMessage =
  | { source: 'saero-game'; type: 'close' }
  | { source: 'saero-game'; type: 'reward'; code: string; label: string }
  | { source: 'saero-game'; type: 'navigate'; url: string };

const OVERLAY_ID = 'saero-game-overlay';

export function createSdk(gameOrigin: string, win: Window): SaeroGameSdk {
  let current: { options: OpenOptions; listener: (e: MessageEvent) => void } | null = null;

  function close() {
    if (!current) {
      return;
    }
    const { options, listener } = current;
    current = null;
    win.removeEventListener('message', listener);
    document.getElementById(OVERLAY_ID)?.remove();
    options.onClose?.();
  }

  function onMessage(event: MessageEvent) {
    if (event.origin !== gameOrigin || !current) {
      return;
    }
    const data = event.data as GameMessage;
    if (!data || data.source !== 'saero-game') {
      return;
    }
    if (data.type === 'close') {
      close();
    } else if (data.type === 'reward') {
      current.options.onReward?.({ code: data.code, label: data.label });
    } else if (data.type === 'navigate' && /^https?:\/\//.test(data.url)) {
      close();
      win.location.href = data.url;
    }
  }

  function open(options: OpenOptions) {
    if (current || !options?.token) {
      return;
    }
    const mode = options.mode ?? (win.innerWidth < 768 ? 'fullscreen' : 'layer');

    const overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '새로팜 게임');
    Object.assign(overlay.style, {
      position: 'fixed', inset: '0', zIndex: '2147483000', background: 'rgba(23,48,42,0.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    });

    const panel = document.createElement('div');
    panel.className = 'saero-game-panel';
    panel.dataset.mode = mode;
    Object.assign(panel.style, mode === 'fullscreen'
      ? { position: 'absolute', inset: '0', background: '#FFF4D1' }
      : {
        width: '420px', height: 'min(720px, 92vh)', borderRadius: '20px', overflow: 'hidden',
        boxShadow: '0 20px 60px rgba(0,0,0,0.35)', background: '#FFF4D1',
      });

    const iframe = document.createElement('iframe');
    const game = options.game ?? 'claw';
    iframe.src = `${gameOrigin}/play/#token=${encodeURIComponent(options.token)}&game=${game}`;
    iframe.title = '새로팜 게임';
    Object.assign(iframe.style, { width: '100%', height: '100%', border: '0', display: 'block' });

    panel.appendChild(iframe);
    overlay.appendChild(panel);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        close();
      }
    });
    document.body.appendChild(overlay);

    current = { options, listener: onMessage };
    win.addEventListener('message', onMessage);
  }

  return { open, close };
}

declare global {
  interface Window {
    SaeroGame?: SaeroGameSdk;
  }
}

if (typeof document !== 'undefined' && document.currentScript instanceof HTMLScriptElement) {
  const origin = new URL(document.currentScript.src, window.location.href).origin;
  window.SaeroGame = createSdk(origin, window);
}
