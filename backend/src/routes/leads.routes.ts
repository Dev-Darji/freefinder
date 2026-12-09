import { Router } from 'express';
import {
  BulkLeadActionRequestSchema,
  CreateSavedListRequestSchema,
  RecordConsentRequestSchema,
  UpdateLeadNotesRequestSchema,
  UpdateLeadStatusRequestSchema,
} from '@lead-finder/shared';
import { createLeadsController } from '../controllers/leads.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { LeadService } from '../services/leads/lead.service.js';

export function createLeadsRouter(leadService: LeadService): Router {
  const router = Router();
  const controller = createLeadsController(leadService);

  router.use(requireAuth);
  router.get('/', (req, res, next) => void controller.list(req, res, next));
  router.get('/ids', (req, res, next) => void controller.listIds(req, res, next));
  router.get('/facets', (req, res, next) => void controller.facets(req, res, next));
  router.get('/lists',(req, res, next) => void controller.listSavedLists(req, res, next));
  router.post(
    '/lists',
    validateBody(CreateSavedListRequestSchema),
    (req, res, next) => void controller.createSavedList(req, res, next),
  );
  router.post(
    '/bulk/list',
    validateBody(BulkLeadActionRequestSchema),
    (req, res, next) => void controller.bulkAddToList(req, res, next),
  );
  router.post(
    '/bulk/status',
    validateBody(BulkLeadActionRequestSchema),
    (req, res, next) => void controller.bulkUpdateStatus(req, res, next),
  );
  router.post(
    '/bulk/delete',
    validateBody(BulkLeadActionRequestSchema),
    (req, res, next) => void controller.bulkDelete(req, res, next),
  );
  router.get('/:id/export', (req, res, next) => void controller.exportOne(req, res, next));
  router.patch(
    '/:id/status',
    validateBody(UpdateLeadStatusRequestSchema),
    (req, res, next) => void controller.updateStatus(req, res, next),
  );
  router.post(
    '/:id/consent',
    validateBody(RecordConsentRequestSchema),
    (req, res, next) => void controller.recordConsent(req, res, next),
  );
  router.patch(
    '/:id/notes',
    validateBody(UpdateLeadNotesRequestSchema),
    (req, res, next) => void controller.updateNotes(req, res, next),
  );
  router.delete('/:id', (req, res, next) => void controller.remove(req, res, next));

  return router;
}
