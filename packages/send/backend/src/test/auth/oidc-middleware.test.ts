import type { NextFunction, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  requireOIDCAuth,
  type RequestWithOIDC,
} from '../../auth/oidc-middleware';
import { validateOIDCToken } from '../../auth/oidc';

vi.mock('../../auth/oidc', async (importOriginal) => ({
  extractBearerToken: (await importOriginal<typeof import('../../auth/oidc')>())
    .extractBearerToken,
  validateOIDCToken: vi.fn(),
}));

// requireOIDCAuth guards the login endpoints (/auth/oidc/authenticate and
// /auth/oidc/me), which are what hand out Send's session cookies.
describe('requireOIDCAuth', () => {
  let req: Partial<RequestWithOIDC>;
  let res: Partial<Response>;
  const next: NextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    req = { headers: { authorization: 'Bearer some.token' } };
    res = {
      json: vi.fn(),
      status: vi.fn(() => res as Response),
      setHeader: vi.fn(),
    };
  });

  const run = () =>
    requireOIDCAuth(req as RequestWithOIDC, res as Response, next);

  it('passes a live, subscribed session through with its user info', async () => {
    vi.mocked(validateOIDCToken).mockResolvedValue({
      isValid: true,
      isSubscribed: true,
      userInfo: { sub: 'sub-1' },
    });

    await run();

    expect(next).toHaveBeenCalled();
    expect(req.oidcUser).toEqual({ sub: 'sub-1' });
  });

  it('refuses a live session without a subscription (thunderbird-accounts#1443)', async () => {
    vi.mocked(validateOIDCToken).mockResolvedValue({
      isValid: true,
      isSubscribed: false,
      userInfo: { sub: 'sub-1' },
    });

    await run();

    expect(res.setHeader).toHaveBeenCalledWith('x-subscription-required', '1');
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'subscription_required' })
    );
    expect(req.oidcUser).toBeUndefined();
    expect(next).not.toHaveBeenCalled();
  });

  it('refuses a token Keycloak no longer honours (deactivated user)', async () => {
    vi.mocked(validateOIDCToken).mockResolvedValue({ isValid: false });

    await run();

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('refuses a request without a bearer token', async () => {
    req.headers = {};

    await run();

    expect(res.status).toHaveBeenCalledWith(401);
    expect(validateOIDCToken).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});
