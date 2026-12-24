import type { Request } from 'express';
import rateLimit from 'express-rate-limit';
import { AppError } from './errorHandler.js';
import { sendError } from '../utils/apiResponse.js';

/**
 * Render is reached only through Cloudflare, which overwrites this header, so a visitor cannot
 * fake it there. Anywhere else it is untrusted and ignored.
 */
function visitorKey(req: Request): string {
  const cloudflareIp = process.env.RENDER ? req.get('cf-connecting-ip') : undefined;
  return cloudflareIp ?? req.ip ?? 'unknown';
}

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  keyGenerator: visitorKey,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a moment and try again.',
      },
      429,
    );
  },
});

const MAX_FAILED_LOGINS = 3;

function loginBlockedError(): AppError {
  return new AppError(
    429,
    'LOGIN_BLOCKED',
    'Too many wrong attempts. Sign-in is blocked for 24 hours.',
  );
}

/** Three wrong passwords block a visitor for a day. Only wrong credentials count. */
export const loginRateLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: MAX_FAILED_LOGINS,
  keyGenerator: visitorKey,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401 && res.statusCode !== 429,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, _res, next) => next(loginBlockedError()),
});

/** Error for a wrong password: says how many tries are left, or that this was the last one. */
export async function failedLoginError(req: Request): Promise<AppError> {
  const attempts = await loginRateLimiter.getKey(visitorKey(req));
  const left = MAX_FAILED_LOGINS - (attempts?.totalHits ?? 0);
  if (left <= 0) return loginBlockedError();
  return new AppError(
    401,
    'INVALID_CREDENTIALS',
    `Invalid email or password. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
  );
}

/** A correct sign-in forgets earlier typing mistakes. */
export function clearFailedLogins(req: Request): void {
  loginRateLimiter.resetKey(visitorKey(req));
}

export const discoveryRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      {
        code: 'DISCOVERY_RATE_LIMITED',
        message: 'Discovery search rate limit reached to protect API quota. Try again shortly.',
      },
      429,
    );
  },
});
