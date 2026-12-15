import axios from 'axios';
import 'dotenv/config';

export interface TokenIntrospectionResponse {
  active: boolean;
  username?: string;
  name?: string;
  email?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  client_id?: string;
  scope?: string;
  [key: string]: unknown;
}

interface TokenCacheEntry {
  response: TokenIntrospectionResponse;
  expires: number;
}

// Simple in-memory cache for token introspection results
const tokenCache = new Map<string, TokenCacheEntry>();

// How long an introspection result is trusted before we ask Keycloak again.
// Short enough that a revoked session loses access promptly (#960), long
// enough that a burst of requests (e.g. a multipart upload) isn't one
// introspection call per request.
export const INTROSPECTION_CACHE_MS = 60 * 1000;

/**
 * Introspects an OIDC token with the configured authorization server
 * @param token The access token to introspect
 * @returns Promise<TokenIntrospectionResponse>
 */
export async function introspectToken(
  token: string
): Promise<TokenIntrospectionResponse> {
  // Check cache first
  const cached = tokenCache.get(token);
  if (cached && cached.expires > Date.now()) {
    return cached.response;
  }

  const introspectionUrl = process.env.OIDC_TOKEN_INTROSPECTION_URL;
  const clientId = process.env.OIDC_CLIENT_ID;
  const clientSecret = process.env.OIDC_CLIENT_SECRET;

  if (!introspectionUrl || !clientId || !clientSecret) {
    throw new Error(
      'OIDC configuration missing. Please set OIDC_TOKEN_INTROSPECTION_URL, OIDC_CLIENT_ID, and OIDC_CLIENT_SECRET'
    );
  }

  try {
    const response = await axios.post(
      introspectionUrl,
      new URLSearchParams({
        token,
        token_type_hint: 'access_token',
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        auth: {
          username: clientId,
          password: clientSecret,
        },
        timeout: 5000,
      }
    );

    const introspectionResult: TokenIntrospectionResponse = response.data;

    // Cache the result briefly so per-request introspection doesn't hammer
    // Keycloak (e.g. during multipart uploads), while still catching a revoked
    // session — logout / password change / admin force-logout — within
    // INTROSPECTION_CACHE_MS. Never cache past the token's own expiry.
    const tokenExpiry = introspectionResult.exp
      ? introspectionResult.exp * 1000
      : Date.now() + INTROSPECTION_CACHE_MS;
    const cacheExpiry = Math.min(
      Date.now() + INTROSPECTION_CACHE_MS,
      tokenExpiry
    );

    tokenCache.set(token, {
      response: introspectionResult,
      expires: cacheExpiry,
    });

    // Clean up expired cache entries periodically
    if (Math.random() < 0.1) {
      // 10% chance to cleanup on each introspection
      const now = Date.now();
      for (const [cachedToken, entry] of tokenCache.entries()) {
        if (entry.expires <= now) {
          tokenCache.delete(cachedToken);
        }
      }
    }

    return introspectionResult;
  } catch (error) {
    console.error('Token introspection failed:', error);
    throw new Error('Token introspection failed');
  }
}

/**
 * True only when the introspection result carries `is_subscribed: true`.
 *
 * Accounts mirrors access into Keycloak as this claim: it is `true` only while
 * the user is active AND holds a live subscription, and `false` once staff
 * deactivate the user or the subscription lapses (thunderbird-accounts#1443).
 * A missing claim counts as `false`. The string form is accepted because a
 * Keycloak attribute mapper without a JSON type emits strings.
 */
export function hasActiveSubscription(
  result: TokenIntrospectionResponse
): boolean {
  return result.is_subscribed === true || result.is_subscribed === 'true';
}

export type OIDCAccess =
  | { status: 'ok'; sub: string }
  | { status: 'inactive' | 'unsubscribed' | 'unavailable' };

/**
 * Ask Keycloak whether the token still grants access to Send.
 *
 * - `ok`: the session is live and the user is subscribed.
 * - `inactive`: Keycloak no longer honours the token (expired, logged out, or
 *   revoked because the user was deactivated or lost the subscription).
 * - `unsubscribed`: the session is live but `is_subscribed` is not true.
 * - `unavailable`: introspection could not be performed (misconfig or Keycloak
 *   unreachable). Callers decide whether that fails open or closed.
 */
export async function checkOIDCAccess(token: string): Promise<OIDCAccess> {
  let result: TokenIntrospectionResponse;
  try {
    result = await introspectToken(token);
  } catch (error) {
    console.error('Token introspection unavailable:', error);
    return { status: 'unavailable' };
  }
  if (result.active !== true) {
    return { status: 'inactive' };
  }
  if (!hasActiveSubscription(result)) {
    return { status: 'unsubscribed' };
  }
  return { status: 'ok', sub: result.sub || result.username || '' };
}

/**
 * Read a JWT's `exp` (seconds since epoch) without verifying the signature.
 * Returns `null` for a non-JWT/opaque token. NOTE: the refresh-vs-revoke
 * distinction in getAccessTokenDenial depends on this being readable — Keycloak
 * issues JWT access tokens, so it is today. If access tokens ever become opaque,
 * decodeTokenExp returns null, the expiry gate is skipped, and a routinely
 * expired token would be treated as revoked (forced logout on expiry). Revisit
 * this gate before switching token formats.
 */
function decodeTokenExp(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) {
      return null;
    }
    const claims = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );
    return typeof claims?.exp === 'number' ? claims.exp : null;
  } catch {
    return null;
  }
}

export type AccessTokenDenial = 'revoked' | 'unsubscribed';

/**
 * Per-request gate for a bearer access token. Returns why the token must be
 * refused, or `null` when it gives no reason to refuse.
 *
 * - `revoked`: the token is still within its lifetime but Keycloak reports it
 *   inactive, i.e. the session was revoked (logout elsewhere, password change,
 *   admin force-logout, deactivation), NOT merely expired (#960).
 * - `unsubscribed`: the session is live but the user has no active
 *   subscription (thunderbird-accounts#1443).
 *
 * An expired token returns `null` on purpose: routine expiry must go through
 * the normal refresh flow (a refresh succeeds if the session is still alive and
 * fails, logging the user out, if it isn't). Introspection errors also return
 * `null` (fail open) so a Keycloak outage can't sign everyone out. The cookie
 * session behind such a request lasts at most JWT_EXPIRY_IN_MILLISECONDS and
 * is only renewed by /auth/refresh, which fails closed.
 */
export async function getAccessTokenDenial(
  token: string
): Promise<AccessTokenDenial | null> {
  const exp = decodeTokenExp(token);
  if (exp !== null && exp * 1000 <= Date.now()) {
    return null; // expired: let the refresh flow decide, don't force logout
  }
  const access = await checkOIDCAccess(token);
  if (access.status === 'inactive') {
    return 'revoked';
  }
  if (access.status === 'unsubscribed') {
    return 'unsubscribed';
  }
  return null;
}

/**
 * Validates an OIDC token and returns user information if valid
 * @param token The access token to validate
 * @returns Promise<{isValid: boolean, isSubscribed?: boolean, userInfo?: any}>
 */
export async function validateOIDCToken(token: string): Promise<{
  isValid: boolean;
  // Meaningful only when `isValid` is true. Callers must refuse a valid token
  // that is not subscribed (thunderbird-accounts#1443).
  isSubscribed?: boolean;
  userInfo?: {
    sub: string;
    email?: string;
    username?: string;
    thundermailEmail?: string;
    name?: string;
  };
}> {
  try {
    const introspectionResult = await introspectToken(token);

    // `active` already reflects expiry and revocation, so it is the single
    // source of truth — an expired or revoked token comes back active:false.
    if (!introspectionResult.active) {
      return { isValid: false };
    }

    return {
      isValid: true,
      isSubscribed: hasActiveSubscription(introspectionResult),
      userInfo: {
        sub: introspectionResult.sub || introspectionResult.username || '',
        email: introspectionResult.email,
        username: introspectionResult.username,
        name: introspectionResult.name,
      },
    };
  } catch (error) {
    console.error('OIDC token validation failed:', error);
    return { isValid: false };
  }
}

/**
 * Extract Bearer token from Authorization header
 * @param authHeader The Authorization header value
 * @returns The token or null if not found
 */
export function extractBearerToken(
  authHeader: string | undefined
): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7); // Remove 'Bearer ' prefix
}
