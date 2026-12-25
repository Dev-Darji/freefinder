import { Router } from 'express';
import {
  DiscoverySearchRequestSchema,
  RejectBusinessesRequestSchema,
  SaveDiscoveredLeadsRequestSchema,
  UndoRejectRequestSchema,
  VerifyWebsiteRequestSchema,
} from '@lead-finder/shared';
import { createDiscoveryController } from '../controllers/discovery.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { discoveryRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';
import type { DiscoveryService } from '../services/business/discovery.service.js';

export function createDiscoveryRouter(discoveryService: DiscoveryService): Router {
  const router = Router();
  const controller = createDiscoveryController(discoveryService);

  router.use(requireAuth);
  router.post(
    '/search',
    discoveryRateLimiter,
    validateBody(DiscoverySearchRequestSchema),
    (req, res, next) => {
      void controller.search(req, res, next);
    },
  );
  router.get('/searches/:searchId', (req, res, next) => {
    void controller.getSearchPage(req, res, next);
  });
  router.post('/save-leads', validateBody(SaveDiscoveredLeadsRequestSchema), (req, res, next) => {
    void controller.saveLeads(req, res, next);
  });
  router.post('/reject', validateBody(RejectBusinessesRequestSchema), (req, res, next) => {
    void controller.reject(req, res, next);
  });
  router.post('/reject/undo', validateBody(UndoRejectRequestSchema), (req, res, next) => {
    void controller.undoReject(req, res, next);
  });
  router.get('/recent', (req, res, next) => {
    void controller.recentSearches(req, res, next);
  });
  router.get('/quota', (req, res, next) => {
    void controller.quota(req, res, next);
  });
  router.post('/verify-website', validateBody(VerifyWebsiteRequestSchema), (req, res, next) => {
    void controller.verifyWebsite(req, res, next);
  });

  return router;
}
