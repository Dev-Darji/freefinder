import type { NextFunction, Request, Response } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import {
  BulkLeadActionRequestSchema,
  CreateSavedListRequestSchema,
  LeadQuerySchema,
  RecordConsentRequestSchema,
  UpdateLeadNotesRequestSchema,
  UpdateLeadStatusRequestSchema,
} from '@lead-finder/shared';
import { AppError } from '../middleware/errorHandler.js';
import type { LeadService } from '../services/leads/lead.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

type TypedRequest = Request<ParamsDictionary, unknown, unknown>;

export function createLeadsController(leadService: LeadService) {
  return {
    list: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = LeadQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid lead query parameters.');
        }
        const data = await leadService.listLeads(req.auth, parsed.data);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    listIds: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = LeadQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid lead query parameters.');
        }
        const data = await leadService.listLeadIds(req.auth, parsed.data);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    facets: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const data = await leadService.getFacets(req.auth);
        sendSuccess(res, data, 200);
      } catch (err) {
        next(err);
      }
    },

    exportOne: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const lead = await leadService.getLeadById(req.auth, id);
        sendSuccess(res, lead, 200);
      } catch (err) {
        next(err);
      }
    },

    updateStatus: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const parsed = UpdateLeadStatusRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid lead status payload.');
        }
        const lead = await leadService.updateStatus(req.auth, id, parsed.data);
        sendSuccess(res, lead, 200);
      } catch (err) {
        next(err);
      }
    },

    recordConsent: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const parsed = RecordConsentRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid consent payload.');
        }
        const lead = await leadService.recordConsent(req.auth, id, parsed.data);
        sendSuccess(res, lead, 200);
      } catch (err) {
        next(err);
      }
    },

    updateNotes: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const parsed = UpdateLeadNotesRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid notes payload.');
        }
        const lead = await leadService.updateNotes(req.auth, id, parsed.data);
        sendSuccess(res, lead, 200);
      } catch (err) {
        next(err);
      }
    },

    remove: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const id = typeof req.params.id === 'string' ? req.params.id : '';
        const result = await leadService.deleteLead(req.auth, id);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },

    bulkAddToList: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = BulkLeadActionRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid bulk list payload.');
        }
        const result = await leadService.bulkAddToList(req.auth, parsed.data);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },

    bulkUpdateStatus: async (
      req: TypedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = BulkLeadActionRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid bulk status payload.');
        }
        const result = await leadService.bulkUpdateStatus(req.auth, parsed.data);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },

    bulkDelete: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = BulkLeadActionRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid bulk delete payload.');
        }
        const result = await leadService.bulkDelete(req.auth, parsed.data.leadIds);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },

    listSavedLists: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const lists = await leadService.getSavedLists(req.auth);
        sendSuccess(res, lists, 200);
      } catch (err) {
        next(err);
      }
    },

    createSavedList: async (
      req: TypedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        const parsed = CreateSavedListRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid list payload.');
        }
        const created = await leadService.createSavedList(req.auth, parsed.data);
        sendSuccess(res, created, 201);
      } catch (err) {
        next(err);
      }
    },
  };
}
