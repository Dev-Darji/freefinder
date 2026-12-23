import { Router } from 'express';
import { isDatabaseConnected } from '../config/db.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Liveness check, also used by the keep-alive pinger (.github/workflows/keep-render-awake.yml).
 * It must stay cheap: no database query (only Mongoose's in-memory connection state),
 * no business logic, and nothing about configuration or secrets in the response.
 */
export function createHealthRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    sendSuccess(res, {
      status: 'ok',
      message: 'Backend is running',
      database: isDatabaseConnected() ? 'connected' : 'disconnected',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
