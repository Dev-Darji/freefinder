import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import { AppError } from './errorHandler.js';

export function validateBody(schema: z.ZodType<unknown>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
        .join('; ');
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid request payload', details));
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery(schema: z.ZodType<unknown>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `${i.path.join('.') || 'query'}: ${i.message}`)
        .join('; ');
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', details));
      return;
    }
    next();
  };
}
