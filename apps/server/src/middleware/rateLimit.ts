import rateLimit from 'express-rate-limit';
import type { ApiErrorResponse } from '@quizom/shared';

function buildRateLimitResponse(requestId: string | undefined): ApiErrorResponse {
  return {
    ok: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please slow down and try again shortly.',
    },
    requestId: requestId ?? 'unknown',
    timestamp: new Date().toISOString(),
  };
}

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json(buildRateLimitResponse(req.requestId));
  },
});

export const sensitiveRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json(buildRateLimitResponse(req.requestId));
  },
});
