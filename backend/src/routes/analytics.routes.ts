import { Router } from 'express';
import { createDashboardAndAnalyticsController } from '../controllers/analytics.controller.js';
import { requireAuth } from '../middleware/auth.js';
import type { AnalyticsService } from '../services/analytics/analytics.service.js';

export function createDashboardRouter(analyticsService: AnalyticsService): Router {
  const router = Router();
  const controller = createDashboardAndAnalyticsController(analyticsService);
  router.use(requireAuth);
  router.get('/summary', (req, res, next) => void controller.dashboardSummary(req, res, next));
  return router;
}

export function createAnalyticsRouter(analyticsService: AnalyticsService): Router {
  const router = Router();
  const controller = createDashboardAndAnalyticsController(analyticsService);
  router.use(requireAuth);
  router.get('/overview', (req, res, next) => void controller.analyticsOverview(req, res, next));
  return router;
}
