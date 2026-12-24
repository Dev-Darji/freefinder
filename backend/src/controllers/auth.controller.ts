import type { Request, Response } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import { AuthLoginRequestSchema, AuthRefreshRequestSchema } from '@lead-finder/shared';
import type { AuthSessionResponse, AuthUser } from '@lead-finder/shared';
import { DEFAULT_USER_ID, DEFAULT_WORKSPACE_ID, REFRESH_COOKIE_NAME } from '../config/constants.js';
import { env } from '../config/env.js';
import {
  clearSessionCookies,
  extractCookie,
  setSessionCookies,
  signAuthTokens,
  verifyRefreshToken,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

type TypedRequest = Request<ParamsDictionary, unknown, unknown>;

export function loginController(req: TypedRequest, res: Response): void {
  const parsed = AuthLoginRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Email and password are required.');
  }

  if (!env.LOGIN_ENABLED) {
    throw new AppError(
      503,
      'LOGIN_NOT_CONFIGURED',
      'Sign-in is off until WORKSPACE_ADMIN_PASSWORD is set to a private password on the server.',
    );
  }

  const { email, password } = parsed.data;

  if (
    email.trim().toLowerCase() !== env.WORKSPACE_ADMIN_EMAIL.trim().toLowerCase() ||
    password !== env.WORKSPACE_ADMIN_PASSWORD
  ) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const user: AuthUser = {
    userId: DEFAULT_USER_ID,
    workspaceId: DEFAULT_WORKSPACE_ID,
    email: env.WORKSPACE_ADMIN_EMAIL,
    name: env.WORKSPACE_ADMIN_NAME,
    role: 'owner',
  };

  const tokens = signAuthTokens(user);
  setSessionCookies(res, tokens);
  const payload: AuthSessionResponse = { user, tokens };
  sendSuccess(res, payload, 200);
}

export function refreshController(req: TypedRequest, res: Response): void {
  const parsed = AuthRefreshRequestSchema.safeParse(req.body);
  const bodyToken = parsed.success ? parsed.data.refreshToken : undefined;
  const cookieToken = extractCookie(req, REFRESH_COOKIE_NAME);
  const token = bodyToken ?? cookieToken;

  if (!token) {
    throw new AppError(401, 'MISSING_REFRESH_TOKEN', 'Refresh token is required.');
  }

  const user = verifyRefreshToken(token);
  const tokens = signAuthTokens(user);
  setSessionCookies(res, tokens);
  const payload: AuthSessionResponse = { user, tokens };
  sendSuccess(res, payload, 200);
}

export function getMeController(req: TypedRequest, res: Response): void {
  if (!req.auth) {
    throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated.');
  }
  sendSuccess(res, req.auth, 200);
}

export function logoutController(_req: TypedRequest, res: Response): void {
  clearSessionCookies(res);
  sendSuccess(res, { loggedOut: true }, 200);
}
