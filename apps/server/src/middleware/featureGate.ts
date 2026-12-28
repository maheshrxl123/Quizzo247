import type { NextFunction, Request, Response } from 'express';
import { Errors } from '../lib/errors.js';
import { featureService } from '../services/feature.service.js';

export function requireFeature(featureKey: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const roles = req.user?.roles ?? ['guest'];
      const enabled = await featureService.isFeatureEnabledForRoles(featureKey, roles);
      if (!enabled) return next(Errors.featureDisabled(featureKey));
      next();
    } catch (err) {
      next(err);
    }
  };
}
