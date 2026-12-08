import { Router } from 'express';
import { UpdateSettingsRequestSchema } from '@lead-finder/shared';
import { createSettingsController } from '../controllers/settings.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { SettingsService } from '../services/settings/settings.service.js';

export function createSettingsRouter(settingsService: SettingsService): Router {
  const router = Router();
  const controller = createSettingsController(settingsService);

  router.use(requireAuth);
  router.get('/', (req, res, next) => void controller.get(req, res, next));
  router.put(
    '/',
    validateBody(UpdateSettingsRequestSchema),
    (req, res, next) => void controller.update(req, res, next),
  );
  router.post(
    '/test-connection/:provider',
    (req, res, next) => void controller.testConnection(req, res, next),
  );

  return router;
}
