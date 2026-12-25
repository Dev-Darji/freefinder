import type { NextFunction, Request, Response } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import { z } from 'zod';
import {
  DiscoverySearchRequestSchema,
  RejectBusinessesRequestSchema,
  SaveDiscoveredLeadsRequestSchema,
  UndoRejectRequestSchema,
  VerifyWebsiteRequestSchema,
} from '@lead-finder/shared';
import { AppError } from '../middleware/errorHandler.js';
import type { DiscoveryService } from '../services/business/discovery.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

type TypedRequest = Request<ParamsDictionary, unknown, unknown>;

const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

export function createDiscoveryController(discoveryService: DiscoveryService) {
  return {
    search: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        }
        const parsed = DiscoverySearchRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid search filters.');
        }
        const result = await discoveryService.search(req.auth, parsed.data);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },

    getSearchPage: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        }
        const rawSearchId = req.params.searchId;
        const searchId = typeof rawSearchId === 'string' ? rawSearchId : '';
        if (!searchId) {
          throw new AppError(400, 'MISSING_SEARCH_ID', 'Search ID is required.');
        }
        const parsedQuery = PaginationQuerySchema.safeParse(req.query);
        if (!parsedQuery.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid pagination parameters.');
        }
        const result = await discoveryService.getSearchPage(
          req.auth,
          searchId,
          parsedQuery.data.page,
          parsedQuery.data.pageSize,
        );
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },

    saveLeads: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        }
        const parsed = SaveDiscoveredLeadsRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid leads payload.');
        }
        const result = await discoveryService.saveDiscoveredLeads(req.auth, parsed.data);
        sendSuccess(res, result, 201);
      } catch (err) {
        next(err);
      }
    },

    reject: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        }
        const parsed = RejectBusinessesRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid businesses payload.');
        }
        sendSuccess(res, await discoveryService.rejectBusinesses(req.auth, parsed.data), 200);
      } catch (err) {
        next(err);
      }
    },

    undoReject: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        }
        const parsed = UndoRejectRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid businesses payload.');
        }
        sendSuccess(res, await discoveryService.undoReject(req.auth, parsed.data), 200);
      } catch (err) {
        next(err);
      }
    },

    recentSearches: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        }
        const searches = await discoveryService.getRecentSearches(req.auth);
        sendSuccess(res, searches, 200);
      } catch (err) {
        next(err);
      }
    },

    quota: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        }
        const quota = await discoveryService.getQuotaSummary(req.auth);
        sendSuccess(res, quota, 200);
      } catch (err) {
        next(err);
      }
    },

    verifyWebsite: async (req: TypedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
        }
        const parsed = VerifyWebsiteRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid website verification payload.');
        }
        const result = await discoveryService.verifyWebsite(req.auth, parsed.data);
        sendSuccess(res, result, 200);
      } catch (err) {
        next(err);
      }
    },
  };
}
