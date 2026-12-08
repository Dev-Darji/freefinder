import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { sendError } from '../utils/apiResponse.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: string;

  constructor(statusCode: number, code: string, message: string, details?: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  sendError(
    res,
    {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
    404,
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, code: err.code }, err.message);
    } else {
      logger.warn({ code: err.code, statusCode: err.statusCode }, err.message);
    }
    sendError(
      res,
      {
        code: err.code,
        message: err.message,
        details: env.NODE_ENV === 'production' ? undefined : err.details,
      },
      err.statusCode,
    );
    return;
  }

  const message = err instanceof Error ? err.message : 'Unexpected server error';
  logger.error({ err }, 'Unhandled error');
  sendError(
    res,
    {
      code: 'INTERNAL_SERVER_ERROR',
      message: env.NODE_ENV === 'production' ? 'Internal server error' : message,
    },
    500,
  );
}
