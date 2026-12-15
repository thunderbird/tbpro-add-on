import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  fetchWithLogoutCheck,
  refreshSessionCookie,
} from '@send-frontend/lib/trpc';

const { mockGetAccessToken, mockRecover, mockSubscriptionRequired } =
  vi.hoisted(() => ({
    mockGetAccessToken: vi.fn(),
    mockRecover: vi.fn(async () => false),
    mockSubscriptionRequired: vi.fn(),
  }));
vi.mock('@send-frontend/stores/auth-store', () => ({
  useAuthStore: () => ({
    getAccessToken: mockGetAccessToken,
    recoverOrForceLogout: mockRecover,
    handleSubscriptionRequired: mockSubscriptionRequired,
  }),
}));

describe('fetchWithLogoutCheck (#960)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('attaches the OIDC access token and cookies when no Authorization is set', async () => {
    mockGetAccessToken.mockResolvedValue('tok123');
    let init: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url, opts) => {
        init = opts;
        return Promise.resolve({
          headers: { get: () => null },
        } as unknown as Response);
      })
    );

    await fetchWithLogoutCheck('https://x/trpc', {});

    expect((init?.headers as Headers).get('Authorization')).toBe(
      'Bearer tok123'
    );
    expect(init?.credentials).toBe('include');
  });

  it('does not override an Authorization header the caller already set', async () => {
    mockGetAccessToken.mockResolvedValue('tok123');
    let init: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url, opts) => {
        init = opts;
        return Promise.resolve({
          headers: { get: () => null },
        } as unknown as Response);
      })
    );

    await fetchWithLogoutCheck('https://x/trpc', {
      headers: { Authorization: 'Bearer existing' },
    });

    expect((init?.headers as Headers).get('Authorization')).toBe(
      'Bearer existing'
    );
    expect(mockGetAccessToken).not.toHaveBeenCalled();
  });

  it('recovers (no retry) and returns the original response when recovery fails', async () => {
    mockGetAccessToken.mockResolvedValue(null);
    mockRecover.mockResolvedValue(false);
    const original = {
      headers: { get: (k: string) => (k === 'x-logout' ? '1' : null) },
    } as unknown as Response;
    const fetchFn = vi.fn(() => Promise.resolve(original));
    vi.stubGlobal('fetch', fetchFn);

    const res = await fetchWithLogoutCheck('https://x/trpc', {});

    expect(mockRecover).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledTimes(1); // no retry
    expect(res).toBe(original);
  });

  it('retries once with a refreshed token when recovery succeeds', async () => {
    mockRecover.mockResolvedValue(true);
    // First call: initial request has no token; retry: getAccessToken yields one.
    mockGetAccessToken
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('fresh');

    const inits: RequestInit[] = [];
    let call = 0;
    const fetchFn = vi.fn((_url, opts) => {
      inits.push(opts);
      call += 1;
      return Promise.resolve({
        headers: {
          get: (k: string) => (call === 1 && k === 'x-logout' ? '1' : null),
        },
      } as unknown as Response);
    });
    vi.stubGlobal('fetch', fetchFn);

    await fetchWithLogoutCheck('https://x/trpc', {});

    expect(mockRecover).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledTimes(2); // retried once
    expect((inits[1].headers as Headers).get('Authorization')).toBe(
      'Bearer fresh'
    );
  });
});

describe('subscription gate and cookie renewal (thunderbird-accounts#1443)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('hands over to the auth store when the backend flags x-subscription-required', async () => {
    mockGetAccessToken.mockResolvedValue('tok123');
    const original = {
      headers: {
        get: (k: string) => (k === 'x-subscription-required' ? '1' : null),
      },
    } as unknown as Response;
    const fetchFn = vi.fn(() => Promise.resolve(original));
    vi.stubGlobal('fetch', fetchFn);

    const res = await fetchWithLogoutCheck('https://x/trpc', {});

    expect(mockSubscriptionRequired).toHaveBeenCalledTimes(1);
    expect(mockRecover).not.toHaveBeenCalled(); // the session itself is fine
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(res).toBe(original);
  });

  it('checks the retry response for x-subscription-required after x-logout recovery', async () => {
    mockRecover.mockResolvedValue(true);
    mockGetAccessToken.mockResolvedValue('fresh');
    const original = {
      headers: { get: (k: string) => (k === 'x-logout' ? '1' : null) },
    } as unknown as Response;
    const retried = {
      headers: {
        get: (k: string) => (k === 'x-subscription-required' ? '1' : null),
      },
    } as unknown as Response;
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(original)
      .mockResolvedValueOnce(retried);
    vi.stubGlobal('fetch', fetchFn);

    const res = await fetchWithLogoutCheck('https://x/trpc', {});

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(mockSubscriptionRequired).toHaveBeenCalledTimes(1);
    expect(res).toBe(retried);
  });

  it('presents the OIDC access token when renewing the session cookie', async () => {
    mockGetAccessToken.mockResolvedValue('tok123');
    let url: unknown;
    let init: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((u, opts) => {
        url = u;
        init = opts;
        return Promise.resolve({} as Response);
      })
    );

    await refreshSessionCookie();

    expect(String(url)).toMatch(/\/api\/auth\/refresh$/);
    expect((init?.headers as Headers).get('Authorization')).toBe(
      'Bearer tok123'
    );
    expect(init?.credentials).toBe('include');
  });

  it('renews by cookie alone when there is no OIDC token (password login)', async () => {
    mockGetAccessToken.mockResolvedValue(null);
    let init: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_u, opts) => {
        init = opts;
        return Promise.resolve({} as Response);
      })
    );

    await refreshSessionCookie();

    expect((init?.headers as Headers).has('Authorization')).toBe(false);
  });
});
