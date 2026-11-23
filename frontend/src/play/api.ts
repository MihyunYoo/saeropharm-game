import type { BoardView, DrawOffer, DrawResult, FinishSummary, GameFinish, GameStart, Me, Rankings, Reward, ScoreGameKey } from './types';

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

export interface ApiOptions {
  fetchFn?: typeof fetch;
  onExpired: () => void;
  base?: string;
}

/** 게임 화면용 API. 다른 도메인 iframe에서도 동작하도록 쿠키 대신 Bearer 토큰을 쓴다. */
export function createApi({ fetchFn = fetch.bind(window), onExpired, base = '' }: ApiOptions) {
  let playToken: string | null = null;

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (playToken) {
      headers.Authorization = `Bearer ${playToken}`;
    }
    const res = await fetchFn(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) {
      return undefined as T;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        onExpired();
      }
      throw new ApiError(res.status, data.code ?? 'ERROR', data.message ?? '요청을 처리하지 못했어요.');
    }
    return data as T;
  }

  return {
    async exchange(launchToken: string) {
      const r = await call<{ playToken: string; game: string }>('POST', '/api/play/session', { launchToken });
      playToken = r.playToken;
      return r;
    },
    me: () => call<Me>('GET', '/api/play/me'),
    board: (id: number) => call<BoardView>('GET', `/api/play/boards/${id}`),
    setActiveBoard: (boardId: number) => call<void>('PUT', '/api/play/active-board', { boardId }),
    draw: (requestId: string, offerId?: number, pick?: number) =>
      call<DrawResult>('POST', '/api/play/draw', offerId === undefined ? { requestId } : { requestId, offerId, pick }),
    drawOffer: () => call<DrawOffer>('POST', '/api/play/draw/offer'),
    browse: (creativeId: number) =>
      call<{ granted: boolean; remaining: number; linkUrl: string }>('POST', '/api/play/mission/browse', { creativeId }),
    startGame: (game: ScoreGameKey) => call<GameStart>('POST', `/api/play/games/${game}/start`),
    finishGame: (game: ScoreGameKey, playId: number, summary: FinishSummary) =>
      call<GameFinish>('POST', `/api/play/games/${game}/plays/${playId}/finish`, {
        hits: 0, specialHits: 0, sleepyHits: 0, drops: 0, merges: 0, maxTier: 0, coins: 0, stomps: 0, timeMs: 0,
        cleared: false, ...summary,
      }),
    rewards: () => call<{ items: Reward[] }>('GET', '/api/play/rewards'),
    rankings: (metric: string, period: string) =>
      call<Rankings>('GET', `/api/play/rankings?metric=${encodeURIComponent(metric)}&period=${encodeURIComponent(period)}`),
  };
}

export type Api = ReturnType<typeof createApi>;
