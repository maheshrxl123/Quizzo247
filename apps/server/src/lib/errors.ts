import type { ApiErrorCode } from '@quizom/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    code: ApiErrorCode,
    message: string,
    details?: unknown,
    isOperational = true,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export const Errors = {
  validation: (message: string, details?: unknown) =>
    new AppError(400, 'VALIDATION_ERROR', message, details),
  unauthenticated: (message = 'Authentication required.') =>
    new AppError(401, 'UNAUTHENTICATED', message),
  forbidden: (message = 'You do not have permission to perform this action.') =>
    new AppError(403, 'FORBIDDEN', message),
  featureDisabled: (featureKey: string) =>
    new AppError(403, 'FEATURE_DISABLED', `Feature "${featureKey}" is currently disabled.`),
  notFound: (message = 'Resource not found.') => new AppError(404, 'NOT_FOUND', message),
  conflict: (message: string, details?: unknown) => new AppError(409, 'CONFLICT', message, details),
  dependency: (message: string, details?: unknown) =>
    new AppError(409, 'DEPENDENCY_ERROR', message, details),
  rateLimited: (message = 'Too many requests. Please try again later.') =>
    new AppError(429, 'RATE_LIMITED', message),
  aiNotConfigured: (message = 'No AI provider is configured for this feature.') =>
    new AppError(503, 'AI_NOT_CONFIGURED', message),
  aiProviderError: (message: string, details?: unknown) =>
    new AppError(502, 'AI_PROVIDER_ERROR', message, details),
  databaseUnavailable: (message = 'Database service is not configured or unavailable.') =>
    new AppError(503, 'DATABASE_UNAVAILABLE', message),
  internal: (message = 'An unexpected server error occurred.') =>
    new AppError(500, 'INTERNAL_ERROR', message, undefined, false),
};
