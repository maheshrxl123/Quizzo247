import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorResponse } from '@quizom/shared';
import { AppError, Errors } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { env } from '../config/env.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(Errors.notFound(`Route ${req.method} ${req.path} not found.`));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const appError =
    err instanceof AppError
      ? err
      : Errors.internal(
          env.NODE_ENV === 'development' && err instanceof Error
            ? err.message
            : 'An unexpected server error occurred.',
        );

  if (!appError.isOperational || appError.statusCode >= 500) {
    logger.error('Unhandled API error', {
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      code: appError.code,
      statusCode: appError.statusCode,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const body: ApiErrorResponse = {
    ok: false,
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details !== undefined ? { details: appError.details } : {}),
    },
    requestId: req.requestId ?? 'unknown',
    timestamp: new Date().toISOString(),
  };

  res.status(appError.statusCode).json(body);
}
