import type { NextFunction, Request, Response } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import type { AnalyticsService } from '../services/analytics/analytics.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

type TypedRequest = Request<ParamsDictionary, unknown, unknown>;

const AnalyticsQuerySchema = z.object({
  range: z.enum(['7d', '30d', '90d', 'custom']).default('30d'),
  from: z.string().optional(),
  to: z.string().optional(),
});

export function createDashboardAndAnalyticsController(analyticsService: AnalyticsService) {
  return {
    dashboardSummary: async (
      req: TypedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const data = await analyticsService.getDashboardSummary(req.auth);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    analyticsOverview: async (
      req: TypedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = AnalyticsQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid analytics date range.');
        }
        const days = parsed.data.range === '7d' ? 7 : parsed.data.range === '90d' ? 90 : 30;
        const data = await analyticsService.getAnalyticsOverview(req.auth, {
          days,
          from: parsed.data.from,
          to: parsed.data.to,
        });
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },
  };
}
