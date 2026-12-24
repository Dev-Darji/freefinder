import type { NextFunction, Request, Response } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import {
  BatchGenerateRequestSchema,
  CreateTemplateRequestSchema,
  GenerateMessageRequestSchema,
  MarkDraftSentRequestSchema,
  UpdateCommonMessageRequestSchema,
  UpdateMessageDraftRequestSchema,
} from '@lead-finder/shared';
import { AppError } from '../middleware/errorHandler.js';
import type { StudioService } from '../services/studio/studio.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

type TypedRequest = Request<ParamsDictionary, unknown, unknown>;

export function createStudioController(studioService: StudioService) {
  return {
    getDataset: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const data = await studioService.getStudioDataset(req.auth);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    getQuota: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        sendSuccess(res, await studioService.getAiQuota(req.auth), 200);
      } catch (err) {
        next(err);
      }
    },

    generate: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = GenerateMessageRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid message generation payload.');
        }
        const draft = await studioService.generateForLead(req.auth, parsed.data);
        sendSuccess(res, draft, 200);
      } catch (err) {
        next(err);
      }
    },

    generateBatch: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = BatchGenerateRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid batch generation payload.');
        }
        const results = await studioService.batchGenerate(req.auth, parsed.data);
        sendSuccess(res, results, 200);
      } catch (err) {
        next(err);
      }
    },

    updateCommonMessage: async (
      req: TypedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = UpdateCommonMessageRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid common message payload.');
        }
        sendSuccess(res, await studioService.updateCommonMessage(req.auth, parsed.data), 200);
      } catch (err) {
        next(err);
      }
    },

    updateDraft: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const parsed = UpdateMessageDraftRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid draft update payload.');
        }
        const draft = await studioService.updateDraft(req.auth, id, parsed.data);
        sendSuccess(res, draft, 200);
      } catch (err) {
        next(err);
      }
    },

    approveDraft: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const draft = await studioService.setApproval(req.auth, id, true);
        sendSuccess(res, draft, 200);
      } catch (err) {
        next(err);
      }
    },

    unapproveDraft: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const draft = await studioService.setApproval(req.auth, id, false);
        sendSuccess(res, draft, 200);
      } catch (err) {
        next(err);
      }
    },

    markSent: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const parsed = MarkDraftSentRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Message text is required.');
        }
        const result = await studioService.markSentViaWhatsApp(req.auth, id, parsed.data);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },

    createTemplate: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = CreateTemplateRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid template payload.');
        }
        const tpl = await studioService.createTemplate(req.auth, parsed.data);
        sendSuccess(res, tpl, 201);
      } catch (err) {
        next(err);
      }
    },

    deleteTemplate: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const result = await studioService.deleteTemplate(req.auth, id);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },
  };
}
