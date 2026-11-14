import axios from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkOIDCAccess,
  getAccessTokenDenial,
  validateOIDCToken,
} from '../../auth/oidc';

vi.mock('axios', () => ({
  default: { post: vi.fn() },
}));

const mockedPost = vi.mocked(axios.post);

// Build a JWT-shaped token with a given `exp` (seconds) so decodeTokenExp can
// read it. Signature is irrelevant — the exp is decoded, not verified.
function tokenWithExp(expSeconds: number, salt = 'a'): string {
  const payload = Buffer.from(
    JSON.stringify({ exp: expSeconds, salt })
  ).toString('base64url');
  return `header.${payload}.sig`;
}

const nowSec = () => Math.floor(Date.now() / 1000);

describe('getAccessTokenDenial (#960 exp-gated introspection)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.OIDC_TOKEN_INTROSPECTION_URL = 'https://kc.test/introspect';
    process.env.OIDC_CLIENT_ID = 'client';
    process.env.OIDC_CLIENT_SECRET = 'secret';
  });

  it('returns null for an EXPIRED token without introspecting (refresh flow owns it)', async () => {
    const token = tokenWithExp(nowSec() - 60, 'expired');

    const denial = await getAccessTokenDenial(token);

    expect(denial).toBeNull();
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it("returns 'revoked' when a still-valid token is reported inactive (revoked session)", async () => {
    mockedPost.mockResolvedValue({ data: { active: false } });
    const token = tokenWithExp(nowSec() + 300, 'revoked');

    const denial = await getAccessTokenDenial(token);

    expect(denial).toBe('revoked');
    expect(mockedPost).toHaveBeenCalledTimes(1);
  });

  it('returns null when a still-valid token is active and subscribed', async () => {
    mockedPost.mockResolvedValue({
      data: { active: true, is_subscribed: true },
    });
    const token = tokenWithExp(nowSec() + 300, 'active');

    expect(await getAccessTokenDenial(token)).toBeNull();
  });

  it("returns 'unsubscribed' when the session is live but is_subscribed is false", async () => {
    mockedPost.mockResolvedValue({
      data: { active: true, is_subscribed: false },
    });
    const token = tokenWithExp(nowSec() + 300, 'unsubscribed');

    expect(await getAccessTokenDenial(token)).toBe('unsubscribed');
  });

  it("returns 'unsubscribed' when the is_subscribed claim is missing", async () => {
    mockedPost.mockResolvedValue({ data: { active: true } });
    const token = tokenWithExp(nowSec() + 300, 'no-claim');

    expect(await getAccessTokenDenial(token)).toBe('unsubscribed');
  });

  it('fails open (null) when introspection errors', async () => {
    mockedPost.mockRejectedValue(new Error('keycloak down'));
    const token = tokenWithExp(nowSec() + 300, 'error');

    expect(await getAccessTokenDenial(token)).toBeNull();
  });
});

describe('checkOIDCAccess (thunderbird-accounts#1443)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.OIDC_TOKEN_INTROSPECTION_URL = 'https://kc.test/introspect';
    process.env.OIDC_CLIENT_ID = 'client';
    process.env.OIDC_CLIENT_SECRET = 'secret';
  });

  it("is 'ok' with the subject for a live, subscribed session", async () => {
    mockedPost.mockResolvedValue({
      data: { active: true, is_subscribed: true, sub: 'sub-1' },
    });

    expect(await checkOIDCAccess(tokenWithExp(nowSec() + 300, 'ok'))).toEqual({
      status: 'ok',
      sub: 'sub-1',
    });
  });

  it("accepts the string 'true' but no other string as subscribed", async () => {
    mockedPost.mockResolvedValueOnce({
      data: { active: true, is_subscribed: 'true', sub: 'sub-1' },
    });
    expect(
      (await checkOIDCAccess(tokenWithExp(nowSec() + 300, 'str-true'))).status
    ).toBe('ok');

    mockedPost.mockResolvedValueOnce({
      data: { active: true, is_subscribed: 'yes', sub: 'sub-1' },
    });
    expect(
      (await checkOIDCAccess(tokenWithExp(nowSec() + 300, 'str-yes'))).status
    ).toBe('unsubscribed');
  });

  it("is 'inactive' when Keycloak no longer honours the token", async () => {
    // A deactivated or unsubscribed user's sessions are revoked by Accounts,
    // so this is what the first check after the cut-off sees.
    mockedPost.mockResolvedValue({ data: { active: false } });

    expect(
      await checkOIDCAccess(tokenWithExp(nowSec() + 300, 'inactive'))
    ).toEqual({ status: 'inactive' });
  });

  it("is 'unavailable' when introspection cannot be performed", async () => {
    mockedPost.mockRejectedValue(new Error('keycloak down'));

    expect(await checkOIDCAccess(tokenWithExp(nowSec() + 300, 'down'))).toEqual(
      { status: 'unavailable' }
    );
  });
});

describe('validateOIDCToken subscription flag', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.OIDC_TOKEN_INTROSPECTION_URL = 'https://kc.test/introspect';
    process.env.OIDC_CLIENT_ID = 'client';
    process.env.OIDC_CLIENT_SECRET = 'secret';
  });

  it('reports isSubscribed: true only when the claim is true', async () => {
    mockedPost.mockResolvedValueOnce({
      data: { active: true, is_subscribed: true, sub: 'sub-1' },
    });
    expect(
      await validateOIDCToken(tokenWithExp(nowSec() + 300, 'v-sub'))
    ).toMatchObject({ isValid: true, isSubscribed: true });

    mockedPost.mockResolvedValueOnce({
      data: { active: true, sub: 'sub-1' },
    });
    expect(
      await validateOIDCToken(tokenWithExp(nowSec() + 300, 'v-unsub'))
    ).toMatchObject({ isValid: true, isSubscribed: false });
  });
});
