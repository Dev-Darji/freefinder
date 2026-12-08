import { Router } from 'express';
import { isDatabaseConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    sendSuccess(res, {
      status: 'ok',
      database: isDatabaseConnected() ? 'connected' : 'disconnected',
      placesConfigured: env.GOOGLE_PLACES_API_KEY.trim().length > 0,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
