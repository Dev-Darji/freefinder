import rateLimit from 'express-rate-limit';
import { sendError } from '../utils/apiResponse.js';

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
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
