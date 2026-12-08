import type { Response } from 'express';
import type { ApiError, ApiResponse } from '@lead-finder/shared';

export function sendSuccess(res: Response, data: unknown, statusCode = 200): void {
  const payload: ApiResponse<unknown> = {
    success: true,
    data,
    error: null,
  };
  res.status(statusCode).json(payload);
}

export function sendError(res: Response, error: ApiError, statusCode = 500): void {
  const payload: ApiResponse<null> = {
    success: false,
    data: null,
    error,
  };
  res.status(statusCode).json(payload);
}
