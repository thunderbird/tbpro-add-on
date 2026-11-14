import type { NextFunction, Request, Response } from 'express';
import {
  SUBSCRIPTION_REQUIRED_ERROR,
  X_SUBSCRIPTION_REQUIRED_HEADER,
} from '../config';
import { extractBearerToken, validateOIDCToken } from './oidc';

export interface OIDCUserInfo {
  sub: string;
  email?: string;
  username?: string;
  name?: string;
}

export interface RequestWithOIDC extends Request {
  oidcUser?: OIDCUserInfo;
}

/**
 * Express middleware that validates OIDC tokens and adds user info to the request
 * This replaces the JWT-based authentication with OIDC token introspection
 */
export async function requireOIDCAuth(
  req: RequestWithOIDC,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const token = extractBearerToken(authHeader);

  if (!token) {
    res.status(401).json({
      message: 'Authorization token required',
      error: 'missing_token',
    });
    return;
  }

  try {
    const validation = await validateOIDCToken(token);

    if (!validation.isValid) {
      res.status(401).json({
        message: 'Invalid or expired token',
        error: 'invalid_token',
      });
      return;
    }

    // A live Keycloak session is not enough: the account must also hold an
    // active subscription (thunderbird-accounts#1443). This guards the login
    // endpoints, so an unsubscribed user never receives session cookies.
    if (!validation.isSubscribed) {
      res.setHeader(X_SUBSCRIPTION_REQUIRED_HEADER, '1');
      res.status(403).json({
        message: 'An active subscription is required',
        error: SUBSCRIPTION_REQUIRED_ERROR,
      });
      return;
    }

    // Add user info to request for downstream handlers
    req.oidcUser = validation.userInfo;
    next();
  } catch (error) {
    console.error('OIDC authentication error:', error);
    res.status(500).json({
      message: 'Authentication service error',
      error: 'auth_service_error',
    });
  }
}
