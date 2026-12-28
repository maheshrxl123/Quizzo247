import type { NextFunction, Request, Response } from 'express';
import { hasPermission, hasRole, type Permission, type UserRole } from '@quizom/shared';
import { Errors } from '../lib/errors.js';

export function requireRole(minimumRole: UserRole) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(Errors.unauthenticated());
    if (!req.user.roles.some((r) => hasRole(r, minimumRole))) {
      return next(Errors.forbidden(`Requires at least "${minimumRole}" role.`));
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(Errors.unauthenticated());
    if (!hasPermission(req.user.roles, permission)) {
      return next(Errors.forbidden(`Missing required permission "${permission}".`));
    }
    next();
  };
}
