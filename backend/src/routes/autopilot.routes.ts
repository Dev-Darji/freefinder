import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { AutopilotRequestSchema, SaveAutopilotPlanRequestSchema } from '@lead-finder/shared';
import type { AuthUser } from '@lead-finder/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { discoveryRateLimiter } from '../middleware/rateLimiter.js';
import type { AutopilotService } from '../services/autopilot/autopilot.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createAutopilotRouter(autopilotService: AutopilotService): Router {
  const router = Router();

  const handle =
    (action: (auth: AuthUser, body: unknown) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction): void => {
      const respond = async () => {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        sendSuccess(res, await action(req.auth, req.body), 200);
      };
      respond().catch(next);
    };

  router.use(requireAuth);
  router.post(
    '/run',
    discoveryRateLimiter,
    handle((auth, body) => {
      const parsed = AutopilotRequestSchema.safeParse(body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Enter a location to start.');
      }
      return autopilotService.run(auth, parsed.data);
    }),
  );
  router.get(
    '/plan',
    handle((auth) => autopilotService.getPlan(auth)),
  );
  router.put(
    '/plan',
    handle((auth, body) => {
      const parsed = SaveAutopilotPlanRequestSchema.safeParse(body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Enter a location and a time.');
      }
      return autopilotService.savePlan(auth, parsed.data);
    }),
  );

  return router;
}
