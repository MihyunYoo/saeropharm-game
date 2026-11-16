import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApi } from '../src/play/api';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('api', () => {
  it('세션 교환 뒤 모든 호출에 Bearer 플레이 토큰을 붙인다', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { playToken: 'PLAY', expiresIn: 28800, game: 'claw' }))
      .mockResolvedValueOnce(jsonResponse(200, { remaining: 1 }));
    const api = createApi({ fetchFn, onExpired: vi.fn() });
    await api.exchange('LAUNCH');
    await api.me();
    const [url, init] = fetchFn.mock.calls[1];
    expect(url).toBe('/api/play/me');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer PLAY');
    const [, sessionInit] = fetchFn.mock.calls[0];
    expect(JSON.parse(sessionInit.body)).toEqual({ launchToken: 'LAUNCH' });
  });

  it('401이면 onExpired를 부르고 ApiError를 던진다', async () => {
    const onExpired = vi.fn();
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(401, { code: 'TOKEN_EXPIRED', message: '만료' }));
    const api = createApi({ fetchFn, onExpired });
    await expect(api.me()).rejects.toBeInstanceOf(ApiError);
    expect(onExpired).toHaveBeenCalledOnce();
  });

  it('409 NO_CHANCE는 코드가 담긴 ApiError', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(409, { code: 'NO_CHANCE', message: '없음' }));
    const api = createApi({ fetchFn, onExpired: vi.fn() });
    await expect(api.draw('req-12345678')).rejects.toMatchObject({ status: 409, code: 'NO_CHANCE' });
  });

  it('rankings는 지표와 기간을 쿼리로 보낸다', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, { items: [], me: null }));
    const api = createApi({ fetchFn, onExpired: vi.fn() });
    await api.rankings('COLLECTION', '2026-11');
    expect(fetchFn.mock.calls[0][0]).toBe('/api/play/rankings?metric=COLLECTION&period=2026-11');
  });
});
