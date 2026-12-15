import { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDataFromAuthenticatedRequest } from '../auth/client';
import {
  extractBearerToken,
  getAccessTokenDenial,
  validateOIDCToken,
} from '../auth/oidc';
import { validateJWT } from '../auth/jwt';
import {
  addVersionHeader,
  checkStorageLimit,
  reject,
  getGroupMemberPermissions,
  renameBodyProperty,
  requireAdminPermission,
  requireAdminPermisions,
  requireJWT,
  requireAuth,
  requirePublicLogin,
  requireReadPermission,
  requireSharePermission,
  requireWritePermission,
} from '../middleware';
import { getUsedStorage } from '../models';
import { fromPrismaV2 } from '../models/prisma-helper';
import { getAdminStatus, getUserByOIDCSubject } from '../models/users';
import {
  allPermissions,
  hasAdmin,
  hasRead,
  hasShare,
  hasWrite,
  PermissionType,
} from '../types/custom';
import { getStorageLimitForTier } from '../utils/storageLimits';

const { mockedVerify } = vi.hoisted(() => ({
  mockedVerify: vi.fn(),
}));

vi.mock('jsonwebtoken', () => ({
  default: { verify: mockedVerify },
}));

vi.mock('../auth/client', () => ({
  getDataFromAuthenticatedRequest: vi.fn(),
}));

vi.mock('../models/prisma-helper', () => ({
  fromPrismaV2: vi.fn(),
}));

vi.mock('../auth/jwt', () => ({
  validateJWT: vi.fn(),
}));

vi.mock('../types/custom', () => ({
  allPermissions: vi.fn(),
  hasRead: vi.fn(),
  hasWrite: vi.fn(),
  hasAdmin: vi.fn(),
  hasShare: vi.fn(),
  PermissionType: {
    READ: 2,
    WRITE: 4,
    SHARE: 8,
    ADMIN: 16,
  },
}));

vi.mock('../auth/oidc', () => ({
  extractBearerToken: vi.fn(),
  validateOIDCToken: vi.fn(),
  getAccessTokenDenial: vi.fn(),
}));

vi.mock('../models/users', () => ({
  getUserByOIDCSubject: vi.fn(),
  getAdminStatus: vi.fn(),
}));

vi.mock('../models', () => ({
  getUsedStorage: vi.fn(),
}));

vi.mock('../utils/storageLimits', () => ({
  getStorageLimitForTier: vi.fn(),
}));

describe('requireJWT', () => {
  let mockRequest: Partial<Request>;
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = { headers: { cookie: '' } };
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
      setHeader: vi.fn(),
    };
    process.env.ACCESS_TOKEN_SECRET = 'your_secret_key';
    // Default: no bearer / not revoked. Individual tests override.
    vi.mocked(extractBearerToken).mockReturnValue(null);
    vi.mocked(getAccessTokenDenial).mockResolvedValue(null);
  });

  it('should deny with 401 and set x-logout when the OIDC session is revoked (#960)', async () => {
    mockRequest.headers.authorization = 'Bearer revoked.token';
    vi.mocked(extractBearerToken).mockReturnValue('revoked.token');
    vi.mocked(getAccessTokenDenial).mockResolvedValue('revoked');

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.setHeader).toHaveBeenCalledWith('x-logout', '1');
    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should deny with 403 and set x-subscription-required when the user is unsubscribed, despite a valid cookie', async () => {
    mockRequest.headers.authorization = 'Bearer unsubscribed.token';
    mockRequest.headers.cookie = `authorization=Bearer%20valid.token`;
    vi.mocked(extractBearerToken).mockReturnValue('unsubscribed.token');
    vi.mocked(getAccessTokenDenial).mockResolvedValue('unsubscribed');
    vi.mocked(validateJWT).mockReturnValue('valid');

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.setHeader).toHaveBeenCalledWith(
      'x-subscription-required',
      '1'
    );
    expect(mockResponse.setHeader).not.toHaveBeenCalledWith('x-logout', '1');
    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'subscription_required' })
    );
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should NOT force logout for a not-revoked token (expired/active/inconclusive) — refresh flow handles it (#960)', async () => {
    mockRequest.headers.authorization = 'Bearer some.token';
    mockRequest.headers.cookie = `authorization=Bearer%20valid.token`;
    vi.mocked(extractBearerToken).mockReturnValue('some.token');
    // getAccessTokenDenial returns null for expired tokens and when
    // introspection is inconclusive, so we must not log the user out.
    vi.mocked(getAccessTokenDenial).mockResolvedValue(null);
    vi.mocked(validateJWT).mockReturnValue('valid');

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.setHeader).not.toHaveBeenCalledWith('x-logout', '1');
    expect(nextFunction).toHaveBeenCalled();
  });

  it('should call next() for a valid token', async () => {
    const token = 'valid.token.here';
    mockRequest.headers.cookie = `authorization=Bearer%20${token}`;

    vi.mocked(validateJWT).mockReturnValue('valid');

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(validateJWT).toHaveBeenCalled();
    expect(nextFunction).toHaveBeenCalled();
  });

  it('sets authenticatedUser (requireAuth shape) from the verified JWT on success', async () => {
    mockRequest.headers.cookie = `authorization=Bearer%20valid.token`;
    vi.mocked(validateJWT).mockReturnValue('valid');
    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: 'jwt-user',
      email: 'jwt@test.com',
      uniqueHash: 'hash-jwt',
      tier: 'FREE',
      // Extra JWT claims must not leak into authenticatedUser.
      exp: 123,
    } as ReturnType<typeof getDataFromAuthenticatedRequest>);

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(nextFunction).toHaveBeenCalled();
    expect(
      (mockRequest as { authenticatedUser?: unknown }).authenticatedUser
    ).toEqual({
      id: 'jwt-user',
      email: 'jwt@test.com',
      uniqueHash: 'hash-jwt',
      tier: 'FREE',
    });
  });

  it('still calls next() when a valid JWT cannot be decoded into user data', async () => {
    mockRequest.headers.cookie = `refresh_token=Bearer%20valid.refresh`;
    vi.mocked(validateJWT).mockReturnValue('valid');
    vi.mocked(getDataFromAuthenticatedRequest).mockImplementation(() => {
      throw new Error('no token');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(nextFunction).toHaveBeenCalled();
    expect(mockResponse.status).not.toHaveBeenCalled();
    expect(
      (mockRequest as { authenticatedUser?: unknown }).authenticatedUser
    ).toBeUndefined();
    errorSpy.mockRestore();
  });

  it('does not set authenticatedUser when the token needs a refresh', async () => {
    vi.mocked(validateJWT).mockReturnValue('shouldRefresh');

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(getDataFromAuthenticatedRequest).not.toHaveBeenCalled();
    expect(
      (mockRequest as { authenticatedUser?: unknown }).authenticatedUser
    ).toBeUndefined();
  });

  it('should reject with a status 403 if both token and refresh token are empty', async () => {
    mockRequest.headers.cookie = '';

    vi.mocked(validateJWT).mockReturnValue(null);

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Not authorized: Token not found',
    });
  });

  it('should reject with a status 401 if the token is invalid', async () => {
    const token = 'invalid.token';
    const refreshToken = 'valid.refresh';
    mockRequest.headers.cookie = `authorization=Bearer%20${token};refresh_token=Bearer%20${refreshToken}`;

    vi.mocked(validateJWT).mockReturnValue('shouldRefresh');

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toBeCalledWith({
      message: `Not authorized: Token expired`,
    });
  });

  it('should reject with a status 403 if refresh token is invalid', async () => {
    const token = 'invalid.token';
    const refreshToken = 'valid.refresh';
    mockRequest.headers.cookie = `authorization=Bearer%20${token};refresh_token=Bearer%20${refreshToken}`;

    vi.mocked(validateJWT).mockReturnValue('shouldLogin');

    await requireJWT(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toBeCalledWith({
      message: `Not authorized: Refresh token expired`,
    });
  });
});

describe('getGroupMemberPermissions', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Response;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = {
      headers: { cookie: '' },
      params: {},
      body: {},
    };
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    } as unknown as Response;
    vi.mocked(validateJWT).mockReturnValue('valid');
    vi.mocked(allPermissions).mockReturnValue(
      PermissionType.READ |
        PermissionType.WRITE |
        PermissionType.SHARE |
        PermissionType.ADMIN
    );
  });

  it('should set all permissions for top-level folder when no containerId is provided', async () => {
    const userId = '123';
    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: userId,
      uniqueHash: 'hash123',
      email: 'test@example.com',
      tier: 'PRO',
    });
    mockRequest.headers.cookie = 'authorization=Bearer valid.token';

    await getGroupMemberPermissions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(mockRequest['_permission']).toBeDefined();
    expect(mockRequest['_permission']).toBe(
      PermissionType.READ |
        PermissionType.WRITE |
        PermissionType.SHARE |
        PermissionType.ADMIN
    );
    expect(nextFunction).toHaveBeenCalled();
  });

  it('should set permissions from group membership when containerId is provided in params', async () => {
    const userId = '123';
    const containerId = '456';
    const groupId = '789';
    const mockPermissions =
      PermissionType.READ | PermissionType.WRITE | PermissionType.SHARE;

    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: userId,
      uniqueHash: 'hash123',
      email: 'test@example.com',
      tier: 'PRO',
    });
    mockRequest.headers.cookie = 'authorization=Bearer valid.token';
    mockRequest.params = { containerId };

    vi.mocked(fromPrismaV2)
      .mockResolvedValueOnce({ id: groupId }) // group.findFirstOrThrow
      .mockResolvedValueOnce({ permission: mockPermissions }); // membership.findUniqueOrThrow

    await getGroupMemberPermissions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(mockRequest['_permission']).toBe(mockPermissions);
    expect(nextFunction).toHaveBeenCalled();
  });

  it('should set permissions from group membership when containerId is provided in body', async () => {
    const userId = '123';
    const containerId = '456';
    const groupId = '789';
    const mockPermissions =
      PermissionType.READ | PermissionType.WRITE | PermissionType.SHARE;

    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: userId,
      uniqueHash: 'hash123',
      email: 'test@example.com',
      tier: 'PRO',
    });
    mockRequest.headers.cookie = 'authorization=Bearer valid.token';
    mockRequest.body = { containerId };

    vi.mocked(fromPrismaV2)
      .mockResolvedValueOnce({ id: groupId }) // group.findFirstOrThrow
      .mockResolvedValueOnce({ permission: mockPermissions }); // membership.findUniqueOrThrow

    await getGroupMemberPermissions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(mockRequest['_permission']).toBe(mockPermissions);
    expect(nextFunction).toHaveBeenCalled();
  });

  it('should reject with 403 when JWT validation fails', async () => {
    vi.mocked(validateJWT).mockReturnValue(null);

    await getGroupMemberPermissions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Not authorized',
    });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should reject with 403 when user is not authenticated', async () => {
    vi.mocked(getDataFromAuthenticatedRequest).mockImplementation(() => {
      throw new Error('Not authenticated');
    });

    await getGroupMemberPermissions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Not authorized',
    });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should reject with 403 when group is not found', async () => {
    const userId = '123';
    const containerId = '456';

    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: userId,
      uniqueHash: 'hash123',
      email: 'test@example.com',
      tier: 'PRO',
    });
    mockRequest.params = { containerId };

    vi.mocked(fromPrismaV2).mockRejectedValueOnce(new Error('Group not found')); // group.findFirstOrThrow

    await getGroupMemberPermissions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Not authorized',
    });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should reject with 403 when membership is not found', async () => {
    const userId = '123';
    const containerId = '456';
    const groupId = '789';

    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: userId,
      uniqueHash: 'hash123',
      email: 'test@example.com',
      tier: 'PRO',
    });
    mockRequest.params = { containerId };

    vi.mocked(fromPrismaV2)
      .mockResolvedValueOnce({ id: groupId }) // group.findFirstOrThrow
      .mockRejectedValueOnce(new Error('Membership not found')); // membership.findUniqueOrThrow

    await getGroupMemberPermissions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Not authorized',
    });
    expect(nextFunction).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// requireAuth
// ---------------------------------------------------------------------------

describe('requireAuth', () => {
  let mockRequest: Partial<Request> & {
    oidcUser?: unknown;
    authenticatedUser?: unknown;
  };
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = { headers: {} };
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
      setHeader: vi.fn(),
    };
    // Default: no bearer / not revoked. Individual tests override.
    vi.mocked(extractBearerToken).mockReturnValue(null);
    vi.mocked(getAccessTokenDenial).mockResolvedValue(null);
  });

  it('denies with 401 + x-logout when the OIDC session is revoked (#960)', async () => {
    mockRequest.headers.authorization = 'Bearer revoked.token';
    vi.mocked(extractBearerToken).mockReturnValue('revoked.token');
    vi.mocked(getAccessTokenDenial).mockResolvedValue('revoked');

    await requireAuth(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.setHeader).toHaveBeenCalledWith('x-logout', '1');
    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('denies with 403 + x-subscription-required when the user is unsubscribed', async () => {
    mockRequest.headers.authorization = 'Bearer unsubscribed.token';
    vi.mocked(extractBearerToken).mockReturnValue('unsubscribed.token');
    vi.mocked(getAccessTokenDenial).mockResolvedValue('unsubscribed');

    await requireAuth(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.setHeader).toHaveBeenCalledWith(
      'x-subscription-required',
      '1'
    );
    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(validateOIDCToken).not.toHaveBeenCalled();
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('denies an unsubscribed token that the per-request gate could not judge', async () => {
    // The gate fails open when introspection is inconclusive; the validation
    // that follows must still refuse a token it can see is unsubscribed.
    vi.mocked(extractBearerToken).mockReturnValue('unsubscribed.token');
    vi.mocked(getAccessTokenDenial).mockResolvedValue(null);
    vi.mocked(validateOIDCToken).mockResolvedValue({
      isValid: true,
      isSubscribed: false,
      userInfo: { sub: 'oidc-sub-1' },
    });

    await requireAuth(
      mockRequest as Request,
      mockResponse as Response,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'subscription_required' })
    );
    expect(getUserByOIDCSubject).not.toHaveBeenCalled();
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should call next() and set oidcUser for a valid OIDC token', async () => {
    vi.mocked(extractBearerToken).mockReturnValue('valid.oidc.token');
    vi.mocked(validateOIDCToken).mockResolvedValue({
      isValid: true,
      isSubscribed: true,
      userInfo: { sub: 'oidc-sub-1', email: 'oidc@test.com' },
    });
    vi.mocked(getUserByOIDCSubject).mockResolvedValue({
      id: 'user-1',
      email: 'oidc@test.com',
      uniqueHash: 'hash1',
      tier: 'PRO',
    } as any);

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
    expect(mockRequest.oidcUser).toEqual({
      sub: 'oidc-sub-1',
      email: 'oidc@test.com',
    });
    expect(mockRequest.authenticatedUser).toMatchObject({ id: 'user-1' });
  });

  it('should return 403 when the OIDC user is not found in DB', async () => {
    vi.mocked(extractBearerToken).mockReturnValue('valid.oidc.token');
    vi.mocked(validateOIDCToken).mockResolvedValue({
      isValid: true,
      isSubscribed: true,
      userInfo: { sub: 'oidc-sub-2' },
    });
    vi.mocked(getUserByOIDCSubject).mockResolvedValue(null);

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
    expect(mockRequest.authenticatedUser).toBeUndefined();
  });

  it('should return 403 when the OIDC user lookup fails', async () => {
    vi.mocked(extractBearerToken).mockReturnValue('valid.oidc.token');
    vi.mocked(validateOIDCToken).mockResolvedValue({
      isValid: true,
      isSubscribed: true,
      userInfo: { sub: 'oidc-sub-2' },
    });
    vi.mocked(getUserByOIDCSubject).mockRejectedValue(new Error('db down'));

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('does not fall back to the unverified cookie identity for an unregistered OIDC user', async () => {
    // A valid OIDC token with no matching account, plus a forged (unsigned)
    // `authorization` cookie naming another user. The cookie must never be
    // consulted, so the request is denied rather than acting as that user.
    mockRequest.headers.cookie = 'authorization=Bearer forged.jwt.token';
    vi.mocked(extractBearerToken).mockReturnValue('valid.oidc.token');
    vi.mocked(validateOIDCToken).mockResolvedValue({
      isValid: true,
      isSubscribed: true,
      userInfo: { sub: 'oidc-sub-attacker' },
    });
    vi.mocked(getUserByOIDCSubject).mockResolvedValue(null);

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
    expect(mockRequest.authenticatedUser).toBeUndefined();
    expect(validateJWT).not.toHaveBeenCalled();
  });

  it('still denies an unregistered OIDC user when an earlier requireJWT set authenticatedUser', async () => {
    // requireJWT runs before getGroupMemberPermissions -> requireAuth on many
    // routes; its cookie identity must not satisfy the OIDC registration check.
    mockRequest.authenticatedUser = { id: 'cookie-user' };
    vi.mocked(extractBearerToken).mockReturnValue('valid.oidc.token');
    vi.mocked(validateOIDCToken).mockResolvedValue({
      isValid: true,
      userInfo: { sub: 'oidc-sub-unregistered' },
    });
    vi.mocked(getUserByOIDCSubject).mockResolvedValue(null);

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should fall back to JWT when OIDC validation fails', async () => {
    vi.mocked(extractBearerToken).mockReturnValue('bad.oidc.token');
    vi.mocked(validateOIDCToken).mockRejectedValue(new Error('invalid'));
    mockRequest.headers = { cookie: 'authorization=Bearer%20valid.jwt' };
    vi.mocked(validateJWT).mockReturnValue('valid');
    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: 'jwt-user',
      email: 'jwt@test.com',
      uniqueHash: 'hash2',
      tier: 'FREE',
    });

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
  });

  it('should return 403 when no authentication is present', async () => {
    vi.mocked(extractBearerToken).mockReturnValue(null);
    vi.mocked(validateJWT).mockReturnValue(null);

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should return 401 when JWT needs refresh', async () => {
    vi.mocked(extractBearerToken).mockReturnValue(null);
    vi.mocked(validateJWT).mockReturnValue('shouldRefresh');

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Not authorized: Token expired',
    });
  });

  it('should return 403 when JWT refresh token is expired', async () => {
    vi.mocked(extractBearerToken).mockReturnValue(null);
    vi.mocked(validateJWT).mockReturnValue('shouldLogin');

    await requireAuth(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Not authorized: Refresh token expired',
    });
  });
});

// ---------------------------------------------------------------------------
// requireAdminPermisions
// ---------------------------------------------------------------------------

describe('requireAdminPermisions', () => {
  let mockRequest: Partial<Request>;
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = { headers: { cookie: '' } };
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };
  });

  it('should call next() when user is an admin', async () => {
    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: 'admin-1',
      email: 'admin@test.com',
      uniqueHash: 'hash',
      tier: 'PRO',
    });
    vi.mocked(getAdminStatus).mockResolvedValue(true);

    await requireAdminPermisions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(nextFunction).toHaveBeenCalled();
    expect(mockResponse.status).not.toHaveBeenCalled();
  });

  it('should return 403 when user is not an admin', async () => {
    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: 'user-2',
      email: 'user@test.com',
      uniqueHash: 'hash',
      tier: 'FREE',
    });
    vi.mocked(getAdminStatus).mockResolvedValue(false);

    await requireAdminPermisions(
      mockRequest as Request,
      mockResponse,
      nextFunction
    );

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
  });

  // Same guard as `checkStorageLimit` -- see the note there. Both routes using
  // this middleware gate on `requireJWT` first, so this is the cost of getting
  // that order wrong, not a path anything reaches today.
  it('rejects with 403 instead of throwing when there is no token', async () => {
    vi.mocked(getDataFromAuthenticatedRequest).mockImplementation(() => {
      throw new Error(
        'No token found in request: This should not happen if the user is authenticated'
      );
    });

    await expect(
      requireAdminPermisions(mockRequest as Request, mockResponse, nextFunction)
    ).resolves.not.toThrow();

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
    expect(getAdminStatus).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// checkStorageLimit
// ---------------------------------------------------------------------------

describe('checkStorageLimit', () => {
  let mockRequest: Partial<Request>;
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = { headers: { cookie: '' }, body: {} };
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };
    vi.mocked(getDataFromAuthenticatedRequest).mockReturnValue({
      id: 'user-1',
      email: 'user@test.com',
      uniqueHash: 'hash',
      tier: 'PRO',
    });
  });

  it('should call next() when storage is under the limit', async () => {
    mockRequest.body = { size: 100 };
    vi.mocked(getStorageLimitForTier).mockReturnValue(1000);
    vi.mocked(getUsedStorage).mockResolvedValue({
      active: 500,
      total: 500,
    } as any);

    await checkStorageLimit(mockRequest as Request, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
    expect(mockResponse.status).not.toHaveBeenCalled();
  });

  it('should return 403 when storage limit is exceeded', async () => {
    mockRequest.body = { size: 200 };
    vi.mocked(getStorageLimitForTier).mockReturnValue(1000);
    vi.mocked(getUsedStorage).mockResolvedValue({
      active: 900,
      total: 900,
    } as any);

    await checkStorageLimit(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message:
        'Storage limit exceeded. Please remove files to continue uploading.',
    });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should treat missing size as 0', async () => {
    mockRequest.body = {};
    vi.mocked(getStorageLimitForTier).mockReturnValue(1000);
    vi.mocked(getUsedStorage).mockResolvedValue({
      active: 100,
      total: 100,
    } as any);

    await checkStorageLimit(mockRequest as Request, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
  });

  // An unauthenticated caller must never reach this middleware -- `requireJWT`
  // runs first on every route that uses it. These pin what happens when that
  // ordering is wrong anyway, which is how private#43 took down a replica:
  // `getDataFromAuthenticatedRequest` throws, and inside an `async` middleware
  // Express 4 drops the rejection on the floor and Node kills the process.
  it('rejects with 403 instead of throwing when there is no token', async () => {
    vi.mocked(getDataFromAuthenticatedRequest).mockImplementation(() => {
      throw new Error(
        'No token found in request: This should not happen if the user is authenticated'
      );
    });

    await expect(
      checkStorageLimit(mockRequest as Request, mockResponse, nextFunction)
    ).resolves.not.toThrow();

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
    // The storage read is the expensive part and it needs a user id. Reaching
    // it at all would mean the guard above did not hold.
    expect(getUsedStorage).not.toHaveBeenCalled();
  });

  it('does not crash the process when the storage read rejects', async () => {
    mockRequest.body = { size: 100 };
    vi.mocked(getStorageLimitForTier).mockReturnValue(1000);
    vi.mocked(getUsedStorage).mockRejectedValue(new Error('database is down'));

    // `wrapAsyncHandler` hands it to `next`; unwrapped, this rejection would be
    // an unhandled rejection and the process would exit.
    await expect(
      checkStorageLimit(mockRequest as Request, mockResponse, nextFunction)
    ).resolves.not.toThrow();

    expect(nextFunction).toHaveBeenCalledWith(expect.any(Error));
  });
});

// ---------------------------------------------------------------------------
// requirePublicLogin
// ---------------------------------------------------------------------------

describe('requirePublicLogin', () => {
  let mockRequest: Partial<Request>;
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = { headers: {} };
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };
    delete process.env.ALLOW_PUBLIC_LOGIN;
  });

  it('should call next() when ALLOW_PUBLIC_LOGIN is true', () => {
    process.env.ALLOW_PUBLIC_LOGIN = 'true';

    requirePublicLogin(mockRequest as Request, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
    expect(mockResponse.status).not.toHaveBeenCalled();
  });

  it('should return 500 when ALLOW_PUBLIC_LOGIN is not set', () => {
    requirePublicLogin(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(500);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Public login is disabled',
    });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should return 500 when ALLOW_PUBLIC_LOGIN is false', () => {
    process.env.ALLOW_PUBLIC_LOGIN = 'false';

    requirePublicLogin(mockRequest as Request, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(500);
    expect(nextFunction).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Permission middlewares
// ---------------------------------------------------------------------------

describe('requireReadPermission', () => {
  let mockRequest;
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = {};
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };
  });

  it('should call next() when user has read permission', () => {
    vi.mocked(hasRead).mockReturnValue(PermissionType.READ);

    requireReadPermission(mockRequest, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
    expect(mockResponse.status).not.toHaveBeenCalled();
  });

  it('should reject with 403 when user lacks read permission', () => {
    vi.mocked(hasRead).mockReturnValue(0);

    requireReadPermission(mockRequest, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
  });
});

describe('requireWritePermission', () => {
  let mockRequest;
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = {};
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };
  });

  it('should call next() when user has write permission', () => {
    vi.mocked(hasWrite).mockReturnValue(PermissionType.WRITE);

    requireWritePermission(mockRequest, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
  });

  it('should reject with 403 when user lacks write permission', () => {
    vi.mocked(hasWrite).mockReturnValue(0);

    requireWritePermission(mockRequest, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
  });
});

describe('requireAdminPermission', () => {
  let mockRequest;
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = {};
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };
  });

  it('should call next() when user has admin permission', () => {
    vi.mocked(hasAdmin).mockReturnValue(PermissionType.ADMIN);

    requireAdminPermission(mockRequest, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
  });

  it('should reject with 403 when user lacks admin permission', () => {
    vi.mocked(hasAdmin).mockReturnValue(0);

    requireAdminPermission(mockRequest, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
  });
});

describe('requireSharePermission', () => {
  let mockRequest;
  let mockResponse;
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest = {};
    mockResponse = {
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };
  });

  it('should call next() when user has share permission', () => {
    vi.mocked(hasShare).mockReturnValue(PermissionType.SHARE);

    requireSharePermission(mockRequest, mockResponse, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
  });

  it('should reject with 403 when user lacks share permission', () => {
    vi.mocked(hasShare).mockReturnValue(0);

    requireSharePermission(mockRequest, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(nextFunction).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// renameBodyProperty
// ---------------------------------------------------------------------------

describe('renameBodyProperty', () => {
  const nextFunction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should rename the property and call next()', () => {
    const mockRequest = { body: { oldName: 'value' } } as any;
    const mockResponse = {} as any;
    const middleware = renameBodyProperty('oldName', 'newName');

    middleware(mockRequest, mockResponse, nextFunction);

    expect(mockRequest.body.newName).toBe('value');
    expect(mockRequest.body.oldName).toBeUndefined();
    expect(nextFunction).toHaveBeenCalled();
  });

  it('should not modify body when the source property does not exist', () => {
    const mockRequest = { body: { other: 'value' } } as any;
    const mockResponse = {} as any;
    const middleware = renameBodyProperty('missing', 'newName');

    middleware(mockRequest, mockResponse, nextFunction);

    expect(mockRequest.body.newName).toBeUndefined();
    expect(mockRequest.body.other).toBe('value');
    expect(nextFunction).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// addVersionHeader
// ---------------------------------------------------------------------------

describe('addVersionHeader', () => {
  it('should set the x-tbsend header and call next()', () => {
    const nextFunction = vi.fn();
    const mockRequest = {} as Request;
    const mockResponse = {
      setHeader: vi.fn(),
    } as unknown as Response;

    addVersionHeader(mockRequest, mockResponse, nextFunction);

    expect(mockResponse.setHeader).toHaveBeenCalledWith(
      'x-tbsend',
      expect.any(String)
    );
    expect(nextFunction).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// reject
// ---------------------------------------------------------------------------

describe('reject', () => {
  it('sends a 403 by default', () => {
    const mockResponse = {
      headersSent: false,
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };

    reject(mockResponse as unknown as Response);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({
      message: 'Not authorized',
    });
  });

  // Writing to an already-sent response makes `res.send` call `setHeader`,
  // which throws ERR_HTTP_HEADERS_SENT. From an async middleware that is an
  // unhandled rejection, and Node ends the process -- so this guard is the
  // difference between a stale deny and a dead replica.
  it('does not write again once a response has been sent', () => {
    const mockResponse = {
      headersSent: true,
      json: vi.fn(),
      status: vi.fn(() => mockResponse),
    };

    reject(mockResponse as unknown as Response, 401, 'Token expired');

    expect(mockResponse.status).not.toHaveBeenCalled();
    expect(mockResponse.json).not.toHaveBeenCalled();
  });
});
