import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { AuthUserSchema } from '@lead-finder/shared';
import type { AuthTokenPair, AuthUser } from '@lead-finder/shared';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AUTH_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthUser;
  }
}

const RefreshPayloadSchema = AuthUserSchema.extend({
  tokenType: z.literal('refresh'),
});

export function signAuthTokens(user: AuthUser): AuthTokenPair {
  const accessToken = jwt.sign(user, env.JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
  const refreshToken = jwt.sign({ ...user, tokenType: 'refresh' }, env.JWT_REFRESH_SECRET, {
    expiresIn: '30d',
  });
  return {
    accessToken,
    refreshToken,
    expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
  };
}

export function verifyRefreshToken(token: string): AuthUser {
  try {
    const decoded: unknown = jwt.verify(token, env.JWT_REFRESH_SECRET);
    const parsed = RefreshPayloadSchema.safeParse(decoded);
    if (!parsed.success) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid.');
    }
    const { tokenType: _ignored, ...user } = parsed.data;
    return user;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      401,
      'REFRESH_TOKEN_EXPIRED',
      'Refresh token expired. Please sign in again.',
    );
  }
}

export function setSessionCookies(res: Response, tokens: AuthTokenPair): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(AUTH_COOKIE_NAME, tokens.accessToken, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: tokens.expiresInSeconds * 1000,
    path: '/',
  });
  res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
}

export function extractCookie(req: Request, cookieName: string): string | null {
  const cookies: unknown = req.cookies;
  if (cookies && typeof cookies === 'object' && cookieName in cookies) {
    const val: unknown = Reflect.get(cookies, cookieName);
    if (typeof val === 'string' && val.length > 0) {
      return val;
    }
  }
  return null;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) return bearer;
  }
  return extractCookie(req, AUTH_COOKIE_NAME);
}

const AccessJwtSchema = AuthUserSchema.extend({
  iat: z.number().optional(),
  exp: z.number().optional(),
});

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in to continue.'));
    return;
  }

  try {
    const decoded: unknown = jwt.verify(token, env.JWT_SECRET);
    const parsed = AccessJwtSchema.safeParse(decoded);
    if (!parsed.success) {
      next(new AppError(401, 'INVALID_SESSION', 'Your session is invalid. Please sign in again.'));
      return;
    }
    const { iat: _iat, exp: _exp, ...user } = parsed.data;
    req.auth = user;
    next();
  } catch {
    next(new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.'));
  }
}
