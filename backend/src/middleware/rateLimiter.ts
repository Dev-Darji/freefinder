import type { Request } from 'express';
import rateLimit from 'express-rate-limit';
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

/** Slows down password guessing. Successful sign-ins do not count. */
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: visitorKey,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      {
        code: 'LOGIN_RATE_LIMITED',
        message: 'Too many failed sign-in attempts. Please try again in 15 minutes.',
      },
      429,
    );
  },
});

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
