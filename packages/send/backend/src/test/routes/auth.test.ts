import * as authClient from '@send-backend/auth/client';
import * as utils from '@send-backend/utils';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authRouter from '../../routes/auth';

const {
  mockedVerify,
  mockedGetLoginSession,
  mockedGetUserByEmail,
  mockedGetUserById,
  mockedGetOIDCSubjectByUserId,
  mockedCheckOIDCAccess,
} = vi.hoisted(() => ({
  mockedGetOIDCSubjectByUserId: vi.fn(),
  mockedCheckOIDCAccess: vi.fn(),
  mockedVerify: vi.fn(),
  mockedGetLoginSession: vi.fn(),
  mockedGetUserByEmail: vi.fn(),
  mockedGetUserById: vi.fn(),
  mockAuthenticatedRequest: vi.fn(),
}));

vi.mock('jsonwebtoken', () => ({
  default: { verify: mockedVerify },
}));

vi.mock('@send-backend/models', () => ({
  getLoginSession: mockedGetLoginSession,
}));

vi.mock('@send-backend/models/users', () => ({
  getUserByEmail: mockedGetUserByEmail,
  getUserById: mockedGetUserById,
  getOIDCSubjectByUserId: mockedGetOIDCSubjectByUserId,
}));

// Keycloak is never contacted in these tests. extractBearerToken keeps its
// real behaviour so the route reads the Authorization header as it does live.
vi.mock('@send-backend/auth/oidc', async (importOriginal) => ({
  extractBearerToken: (
    await importOriginal<typeof import('@send-backend/auth/oidc')>()
  ).extractBearerToken,
  checkOIDCAccess: mockedCheckOIDCAccess,
  getAccessTokenDenial: vi.fn().mockResolvedValue(null),
  validateOIDCToken: vi.fn(),
}));

// /auth/refresh is now rate-limited. Report Redis as healthy and give the store
// an in-memory backer so the limiter passes requests through to the handler
// (rather than the fail-closed 503 it returns when Redis is unreachable). The
// limiter's own behaviour is covered in test/middleware/rate-limit.test.ts.
vi.mock('@send-backend/redis', () => ({
  isRedisHealthy: () => true,
  isRateLimitingEnabled: () => true,
  getRedisClient: () => ({ call: () => Promise.resolve(null) }),
}));
vi.mock('rate-limit-redis', () => {
  const counts = new Map<string, number>();
  class FakeRedisStore {
    windowMs = 60000;
    init(options: { windowMs: number }) {
      this.windowMs = options.windowMs;
    }
    async increment(key: string) {
      const totalHits = (counts.get(key) ?? 0) + 1;
      counts.set(key, totalHits);
      return { totalHits, resetTime: new Date(Date.now() + this.windowMs) };
    }
    async decrement() {}
    async resetKey() {}
  }
  return { RedisStore: FakeRedisStore };
});

describe('Auth Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/auth', authRouter);
    vi.clearAllMocks();
    vi.stubEnv('ALLOW_PUBLIC_LOGIN', 'true');
  });

  describe('GET /auth/me', () => {
    it('should return success when authenticated', async () => {
      vi.spyOn(authClient, 'getDataFromAuthenticatedRequest').mockReturnValue({
        id: '1',
        uniqueHash: 'unique_hash',
        email: 'something',
        tier: 'FREE',
      });
      mockedGetUserById.mockResolvedValue({
        id: '1',
        uniqueHash: 'unique_hash',
        email: 'something',
        tier: 'FREE',
      });
      const token = 'invalid.token';
      const refreshToken = 'invalid.refresh';
      const cookie = `authorization=Bearer%20${token};refresh_token=Bearer%20${refreshToken}`;
      const response = await request(app).get('/auth/me').set('Cookie', cookie);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: 'success' });
    });

    it('should return auth failure when user is not in the database', async () => {
      vi.spyOn(authClient, 'getDataFromAuthenticatedRequest').mockReturnValue({
        id: '1',
        uniqueHash: 'unique_hash',
        email: 'something',
        tier: 'FREE',
      });
      mockedGetUserById.mockResolvedValue(null);
      const token = 'invalid.token';
      const refreshToken = 'invalid.refresh';
      const cookie = `authorization=Bearer%20${token};refresh_token=Bearer%20${refreshToken}`;
      const response = await request(app).get('/auth/me').set('Cookie', cookie);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ message: 'Authorization failed.' });
    });

    it('should return 401 when not authenticated', async () => {
      const response = await request(app).get('/auth/me');
      expect(response.status).toBe(403);
    });
  });

  describe('GET /auth/refresh', () => {
    const mockRefreshToken = 'valid_refresh_token';
    const mockSignedData = {
      email: 'my@email.com',
      id: 22,
      uniqueHash: '20ejf02ief',
    };
    let registerAuthToken: ReturnType<typeof vi.spyOn>;

    // A verified refresh cookie for user 22, as every case below starts with.
    beforeEach(() => {
      vi.spyOn(utils, 'getCookie').mockReturnValue(mockRefreshToken);
      vi.spyOn(authClient, 'getJWTfromToken').mockReturnValue(mockRefreshToken);
      vi.spyOn(jwt, 'verify').mockImplementation(() => true);
      vi.spyOn(authClient, 'getUserFromJWT').mockReturnValue(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        mockSignedData as any
      );
      registerAuthToken = vi
        .spyOn(authClient, 'registerAuthToken')
        .mockResolvedValue({} as never);
      mockedGetOIDCSubjectByUserId.mockResolvedValue({ oidcSubject: 'sub-22' });
      mockedCheckOIDCAccess.mockResolvedValue({ status: 'ok', sub: 'sub-22' });
    });

    const refresh = (bearer?: string) => {
      const req = request(app)
        .get('/auth/refresh')
        .set('Cookie', ['refresh_token=valid_refresh_token']);
      return bearer ? req.set('Authorization', `Bearer ${bearer}`) : req;
    };

    it('should refresh token successfully', async () => {
      const response = await refresh('live.token');

      expect(response.status).toBe(200);
      expect(response.body.message).toContain('Token refreshed successfully');
      expect(mockedCheckOIDCAccess).toHaveBeenCalledWith('live.token');
      expect(registerAuthToken).toHaveBeenCalledTimes(1);
    });

    it('refuses an OIDC account that presents no access token', async () => {
      const response = await refresh();

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('missing_token');
      expect(registerAuthToken).not.toHaveBeenCalled();
    });

    it('refuses with 401 + x-logout once Keycloak has revoked the session (deactivated user)', async () => {
      mockedCheckOIDCAccess.mockResolvedValue({ status: 'inactive' });

      const response = await refresh('revoked.token');

      expect(response.status).toBe(401);
      expect(response.headers['x-logout']).toBe('1');
      expect(registerAuthToken).not.toHaveBeenCalled();
    });

    it('refuses with 403 + x-subscription-required when the user is unsubscribed', async () => {
      mockedCheckOIDCAccess.mockResolvedValue({ status: 'unsubscribed' });

      const response = await refresh('unsubscribed.token');

      expect(response.status).toBe(403);
      expect(response.body.error).toBe('subscription_required');
      expect(response.headers['x-subscription-required']).toBe('1');
      expect(registerAuthToken).not.toHaveBeenCalled();
    });

    it("refuses a live token that belongs to a different account than the cookie's", async () => {
      mockedCheckOIDCAccess.mockResolvedValue({
        status: 'ok',
        sub: 'someone-else',
      });

      const response = await refresh('other.users.token');

      expect(response.status).toBe(401);
      expect(registerAuthToken).not.toHaveBeenCalled();
    });

    it('fails closed with 503 when Keycloak cannot be reached', async () => {
      mockedCheckOIDCAccess.mockResolvedValue({ status: 'unavailable' });

      const response = await refresh('live.token');

      expect(response.status).toBe(503);
      expect(registerAuthToken).not.toHaveBeenCalled();
    });

    it('refuses when the user behind the cookie no longer exists', async () => {
      mockedGetOIDCSubjectByUserId.mockResolvedValue(null);

      const response = await refresh('live.token');

      expect(response.status).toBe(401);
      expect(registerAuthToken).not.toHaveBeenCalled();
    });

    it('refreshes a password-login account without consulting Keycloak', async () => {
      mockedGetOIDCSubjectByUserId.mockResolvedValue({ oidcSubject: null });

      const response = await refresh();

      expect(response.status).toBe(200);
      expect(mockedCheckOIDCAccess).not.toHaveBeenCalled();
      expect(registerAuthToken).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /auth/login', () => {
    it('should successfully login user', async () => {
      const mockState = 'valid-state';
      const mockEmail = 'test@example.com';
      const mockSession = { fxasession: `session____${mockEmail}` };
      const mockUserData = {
        id: 1,
        uniqueHash: 'hash123',
        email: mockEmail,
        tier: 'FREE',
      };

      mockedGetLoginSession.mockResolvedValue(mockSession);
      mockedGetUserByEmail.mockResolvedValue(mockUserData);
      vi.spyOn(authClient, 'registerTokens').mockImplementation(() => {});

      const response = await request(app).get(`/auth/login?state=${mockState}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'success' });
    });
  });

  describe('GET /auth/register', () => {
    it('should successfully register user', async () => {
      const mockState = 'valid-state';
      const mockEmail = 'test@example.com';
      const mockSession = { fxasession: `session____${mockEmail}` };
      const mockUserData = {
        id: 1,
        uniqueHash: 'hash123',
        email: mockEmail,
        tier: 'FREE',
      };

      mockedGetLoginSession.mockResolvedValue(mockSession);
      mockedGetUserByEmail.mockResolvedValue(mockUserData);
      vi.spyOn(authClient, 'registerTokens').mockImplementation(() => {});

      const response = await request(app).get(
        `/auth/register?state=${mockState}`
      );

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'success' });
    });
  });

  describe('GET /auth/refresh error cases', () => {
    it('should return 500 when refresh token is invalid', async () => {
      vi.spyOn(utils, 'getCookie').mockReturnValue('invalid_token');
      // The route verifies the refresh token through getUserFromJWT.
      vi.spyOn(authClient, 'getUserFromJWT').mockImplementation(() => {
        throw new Error('Invalid token');
      });

      const response = await request(app)
        .get('/auth/refresh')
        .set('Cookie', ['refresh_token=invalid_token']);

      expect(response.status).toBe(500);
      expect(response.body.message).toContain(
        'Not authorized: Unable to refresh token'
      );
    });
  });
});
