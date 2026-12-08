import { Router } from 'express';
import { CreateCampaignRequestSchema } from '@lead-finder/shared';
import { createCampaignsController } from '../controllers/campaigns.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { CampaignService } from '../services/campaigns/campaign.service.js';

export function createCampaignsRouter(campaignService: CampaignService): Router {
  const router = Router();
  const controller = createCampaignsController(campaignService);

  router.use(requireAuth);
  router.get('/', (req, res, next) => void controller.list(req, res, next));
  router.get('/:id', (req, res, next) => void controller.getOne(req, res, next));
  router.post(
    '/',
    validateBody(CreateCampaignRequestSchema),
    (req, res, next) => void controller.create(req, res, next),
  );
  router.post('/:id/pause', (req, res, next) => void controller.pause(req, res, next));
  router.post('/:id/resume', (req, res, next) => void controller.resume(req, res, next));
  router.post('/:id/cancel', (req, res, next) => void controller.cancel(req, res, next));
  router.post('/:id/dispatch', (req, res, next) => void controller.dispatchBatch(req, res, next));

  return router;
}
