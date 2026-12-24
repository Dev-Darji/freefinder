import { Router } from 'express';
import { AuthLoginRequestSchema, AuthRefreshRequestSchema } from '@lead-finder/shared';
import {
  getMeController,
  loginController,
  logoutController,
  refreshController,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

export function createAuthRouter(): Router {
  const router = Router();
  router.post('/login', loginRateLimiter, validateBody(AuthLoginRequestSchema), loginController);
  router.post('/refresh', validateBody(AuthRefreshRequestSchema), refreshController);
  router.get('/me', requireAuth, getMeController);
  router.post('/logout', logoutController);
  return router;
}
