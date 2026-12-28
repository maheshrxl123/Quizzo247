import type { Request, Response } from 'express';
import type { ApiSuccessResponse } from '@quizom/shared';

export function sendSuccess<T>(req: Request, res: Response, data: T, statusCode = 200): void {
  const payload: ApiSuccessResponse<T> = {
    ok: true,
    data,
    requestId: req.requestId ?? 'unknown',
    timestamp: new Date().toISOString(),
  };
  res.status(statusCode).json(payload);
}
