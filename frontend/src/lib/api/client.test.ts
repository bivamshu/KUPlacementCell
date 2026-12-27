import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tokenStore } from '../auth/tokenStore';
import { apiRequest } from './client';
import { SESSION_EXPIRED_EVENT } from './errors';

const json = (status: number, data: unknown = null) =>
  new Response(JSON.stringify({ success: status < 400, data, message: '', error: status < 400 ? null : { code: 'X' } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const newTokens = { access_token: 'new-access', refresh_token: 'new-refresh' };
const expired = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path)).length;

/** The API: `old-access` is expired, `new-access` works, and /auth/refresh answers `refresh`. */
function serve(refresh: () => Response | Promise<Response>) {
  fetchMock.mockImplementation(async (url, init) => {
    if (String(url).endsWith('/auth/refresh')) return refresh();
    return new Headers(init?.headers).get('Authorization') === 'Bearer new-access' ? json(200, 'ok') : json(401);
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  expired.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  window.addEventListener(SESSION_EXPIRED_EVENT, expired);
  tokenStore.setTokens('old-access', 'old-refresh');
});

describe('session refresh', () => {
  it('refreshes once for simultaneous requests and retries them', async () => {
    serve(() => json(200, newTokens));
    await expect(Promise.all([apiRequest('/a'), apiRequest('/b')])).resolves.toEqual(['ok', 'ok']);
    expect(calls('/auth/refresh')).toBe(1);
  });

  it('signs out when the refresh token is rejected', async () => {
    serve(() => json(401));
    await expect(apiRequest('/a')).rejects.toMatchObject({ statusCode: 401 });
    expect(tokenStore.getRefreshToken()).toBeNull();
    expect(expired).toHaveBeenCalledOnce();
  });

  it.each([
    ['a server error', () => json(503)],
    ['a rate limit', () => json(429)],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('keeps the session after %s', async (_name, refresh) => {
    serve(refresh);
    await expect(apiRequest('/a')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(tokenStore.getRefreshToken()).toBe('old-refresh');
    expect(expired).not.toHaveBeenCalled();
  });

  it('uses tokens another tab already refreshed', async () => {
    fetchMock.mockImplementation(async (_url, init) => {
      if (new Headers(init?.headers).get('Authorization') === 'Bearer new-access') return json(200, 'ok');
      tokenStore.setTokens('new-access', 'new-refresh');
      return json(401);
    });
    await expect(apiRequest('/a')).resolves.toBe('ok');
    expect(calls('/auth/refresh')).toBe(0);
  });
});
