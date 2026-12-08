import type { NextFunction, Request, Response } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import { CreateCampaignRequestSchema } from '@lead-finder/shared';
import { AppError } from '../middleware/errorHandler.js';
import type { CampaignService } from '../services/campaigns/campaign.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

type TypedRequest = Request<ParamsDictionary, unknown, unknown>;

export function createCampaignsController(campaignService: CampaignService) {
  return {
    list: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const data = await campaignService.listCampaigns(req.auth);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    getOne: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const data = await campaignService.getCampaignById(req.auth, id);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    create: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = CreateCampaignRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid campaign creation payload.');
        }
        const created = await campaignService.createCampaign(req.auth, parsed.data);
        sendSuccess(res, created, 201);
      } catch (err) {
        next(err);
      }
    },

    pause: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const updated = await campaignService.setCampaignState(req.auth, id, 'pause');
        sendSuccess(res, updated, 200);
      } catch (err) {
        next(err);
      }
    },

    resume: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const updated = await campaignService.setCampaignState(req.auth, id, 'resume');
        sendSuccess(res, updated, 200);
      } catch (err) {
        next(err);
      }
    },

    cancel: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const updated = await campaignService.setCampaignState(req.auth, id, 'cancel');
        sendSuccess(res, updated, 200);
      } catch (err) {
        next(err);
      }
    },

    dispatchBatch: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const result = await campaignService.dispatchNextBatch(req.auth, id);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },
  };
}
