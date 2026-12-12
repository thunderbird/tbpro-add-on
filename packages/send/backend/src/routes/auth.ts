import { Request, Router } from 'express';
import {
  addErrorHandling,
  AUTH_ERRORS,
  wrapAsyncHandler,
} from '../errors/routes';

import { User, UserTier } from '@prisma/client';
import {
  getDataFromAuthenticatedRequest,
  getJWTfromToken,
  getUserFromJWT,
  registerAuthToken,
  registerTokens,
} from '@send-backend/auth/client';
import { checkOIDCAccess, extractBearerToken } from '@send-backend/auth/oidc';
import {
  SUBSCRIPTION_REQUIRED_ERROR,
  X_LOGOUT_HEADER,
  X_SUBSCRIPTION_REQUIRED_HEADER,
} from '@send-backend/config';
import { getLoginSession } from '@send-backend/models';
import {
  getOIDCSubjectByUserId,
  getUserByEmail,
  getUserById,
} from '@send-backend/models/users';
import { getCookie } from '@send-backend/utils';
import { requireJWT, requirePublicLogin } from '../middleware';
import { createRateLimiter } from '../middleware/rate-limit';

export type AuthResponse = {
  id: User['id'];
  uniqueHash: User['uniqueHash'];
  email: User['email'];
  tier: User['tier'];
};

const router: Router = Router();

router.get(
  '/me',
  requireJWT,
  addErrorHandling(AUTH_ERRORS.AUTH_FAILED),
  wrapAsyncHandler(async (req, res) => {
    const { id } = getDataFromAuthenticatedRequest(req);

    const user = await getUserById(id);

    if (!user) {
      console.error(`JWT user id doesn't match any users in the database`);
      return res.status(401).json({
        message: 'Authorization failed.',
      });
    }
    return res.status(200).json({
      message: 'success',
    });
  })
);

router.get(
  '/refresh',
  // Pre-auth credential path: the tightest tier. Keyed on IP + refresh-token
  // cookie hash (there is no user yet) to blunt brute-forcing of refresh tokens.
  createRateLimiter('auth'),
  addErrorHandling(AUTH_ERRORS.AUTH_FAILED),
  wrapAsyncHandler(async (req, res) => {
    // try to refresh token
    try {
      const jwtRefreshToken = getCookie(req?.headers?.cookie, 'refresh_token');
      const refreshToken = getJWTfromToken(jwtRefreshToken);

      const signedData = getUserFromJWT(refreshToken, 'refresh');

      // The refresh cookie lives for a week and proves only that the user once
      // signed in. Before renewing the session, confirm that the Keycloak
      // account behind it is still allowed in (thunderbird-accounts#1443).
      const account = await getOIDCSubjectByUserId(signedData.id);
      if (!account) {
        return res.status(401).json({
          message: 'Not authorized: user no longer exists',
          error: 'user_not_found',
        });
      }

      // Password-login accounts (ALLOW_PUBLIC_LOGIN, dev and test only) have no
      // Keycloak identity to check.
      if (account.oidcSubject) {
        const token = extractBearerToken(req.headers?.authorization);
        if (!token) {
          return res.status(401).json({
            message: 'Not authorized: access token required to refresh',
            error: 'missing_token',
          });
        }

        const access = await checkOIDCAccess(token);

        // Fail closed: without a positive answer from Keycloak the session is
        // not renewed. The current cookie keeps working until it expires.
        if (access.status === 'unavailable') {
          return res.status(503).json({
            message: 'Authentication service unavailable',
            error: 'auth_service_error',
          });
        }
        if (access.status === 'unsubscribed') {
          res.setHeader(X_SUBSCRIPTION_REQUIRED_HEADER, '1');
          return res.status(403).json({
            message: 'Not authorized: an active subscription is required',
            error: SUBSCRIPTION_REQUIRED_ERROR,
          });
        }
        // The token must be live and must belong to the cookie's user, so one
        // account's token cannot renew another account's session.
        if (access.status !== 'ok' || access.sub !== account.oidcSubject) {
          res.setHeader(X_LOGOUT_HEADER, '1');
          return res.status(401).json({
            message: 'Not authorized: session is no longer active',
            error: 'invalid_token',
          });
        }
      }

      registerAuthToken(signedData, res);

      console.log('refreshed token successfully');
      return res.status(200).json({
        message: `Token refreshed successfully`,
      });
    } catch (error) {
      console.log('error refreshing token', error);
      return res
        .status(500)
        .json({ message: `Not authorized: Unable to refresh token` });
    }
  })
);

// Route for obtaining an authorization URL for Mozilla account.
router.get(
  '/register',
  addErrorHandling(AUTH_ERRORS.LOG_IN_FAILED),
  requirePublicLogin,
  wrapAsyncHandler(async (req: Request, res) => {
    // We'll attempt to match this in the callback.
    try {
      const { fxasession } = await getLoginSession(req.query.state as string);
      const email = fxasession.split('____')[1];

      const userData = await getUserByEmail(email);

      const signedData: AuthResponse = {
        id: userData.id,
        uniqueHash: userData.uniqueHash,
        email,
        tier: UserTier.FREE,
      };

      registerTokens(signedData, res);
    } catch (err) {
      console.error('Could not save session in /login.', err);
      return res.status(500).json(err);
    }

    // Save session and send the auth url to the front end
    // so they can do the redirect.
    res.status(200).json({
      status: 'success',
    });
  })
);

// Route for obtaining an authorization URL for Mozilla account.
router.get(
  '/login',
  addErrorHandling(AUTH_ERRORS.LOG_IN_FAILED),
  requirePublicLogin,
  wrapAsyncHandler(async (req: Request, res) => {
    // We'll attempt to match this in the callback.
    try {
      const { fxasession } = await getLoginSession(req.query.state as string);
      const email = fxasession.split('____')[1];

      const userData = await getUserByEmail(email);

      const signedData: AuthResponse = {
        id: userData.id,
        uniqueHash: userData.uniqueHash,
        email,
        tier: UserTier.FREE,
      };

      registerTokens(signedData, res);
    } catch (err) {
      console.error('Could not save session in /login.', err);
      return res.status(500).json(err);
    }

    // Save session and send the auth url to the front end
    // so they can do the redirect.
    res.status(200).json({
      status: 'success',
    });
  })
);

export default router;
