import type { NextFunction, Request, Response } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import { z } from 'zod';
import { UpdateSettingsRequestSchema } from '@lead-finder/shared';
import { AppError } from '../middleware/errorHandler.js';
import type { SettingsService } from '../services/settings/settings.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

type TypedRequest = Request<ParamsDictionary, unknown, unknown>;
const ProviderParamSchema = z.enum(['gemini', 'places', 'whatsapp']);

export function createSettingsController(settingsService: SettingsService) {
  return {
    get: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const data = await settingsService.getSettings(req.auth);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    update: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = UpdateSettingsRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid settings update payload.');
        }
        const data = await settingsService.updateSettings(req.auth, parsed.data);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    testConnection: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = ProviderParamSchema.safeParse(req.params.provider);
        if (!parsed.success) {
          throw new AppError(
            400,
            'INVALID_PROVIDER',
            'Provider must be gemini, places, or whatsapp.',
          );
        }
        const result = await settingsService.testConnection(req.auth, parsed.data);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },
  };
}
