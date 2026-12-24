import { Router } from 'express';
import {
  BatchGenerateRequestSchema,
  CreateTemplateRequestSchema,
  GenerateMessageRequestSchema,
  MarkDraftSentRequestSchema,
  UpdateCommonMessageRequestSchema,
  UpdateMessageDraftRequestSchema,
} from '@lead-finder/shared';
import { createStudioController } from '../controllers/studio.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { StudioService } from '../services/studio/studio.service.js';

export function createStudioRouter(studioService: StudioService): Router {
  const router = Router();
  const controller = createStudioController(studioService);

  router.use(requireAuth);
  router.get('/dataset', (req, res, next) => void controller.getDataset(req, res, next));
  router.get('/quota', (req, res, next) => void controller.getQuota(req, res, next));
  router.post(
    '/generate',
    validateBody(GenerateMessageRequestSchema),
    (req, res, next) => void controller.generate(req, res, next),
  );
  router.post(
    '/generate-batch',
    validateBody(BatchGenerateRequestSchema),
    (req, res, next) => void controller.generateBatch(req, res, next),
  );
  router.post(
    '/common-message',
    validateBody(UpdateCommonMessageRequestSchema),
    (req, res, next) => void controller.updateCommonMessage(req, res, next),
  );
  router.patch(
    '/drafts/:id',
    validateBody(UpdateMessageDraftRequestSchema),
    (req, res, next) => void controller.updateDraft(req, res, next),
  );
  router.post(
    '/drafts/:id/approve',
    (req, res, next) => void controller.approveDraft(req, res, next),
  );
  router.post(
    '/drafts/:id/unapprove',
    (req, res, next) => void controller.unapproveDraft(req, res, next),
  );
  router.post(
    '/drafts/:id/mark-sent',
    validateBody(MarkDraftSentRequestSchema),
    (req, res, next) => void controller.markSent(req, res, next),
  );
  router.post(
    '/templates',
    validateBody(CreateTemplateRequestSchema),
    (req, res, next) => void controller.createTemplate(req, res, next),
  );
  router.delete(
    '/templates/:id',
    (req, res, next) => void controller.deleteTemplate(req, res, next),
  );

  return router;
}
