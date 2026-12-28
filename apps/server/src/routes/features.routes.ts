import { Router } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@quizom/shared';
import { sendSuccess } from '../lib/response.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { requireFeature } from '../middleware/featureGate.js';
import { validateBody } from '../middleware/validate.js';
import { auditService } from '../services/audit.service.js';
import { featureService } from '../services/feature.service.js';

export const featuresRouter = Router();

const UpdateFeatureSchema = z.object({
  enabled: z.boolean(),
  allowedRoles: z.array(z.enum(USER_ROLES as [string, ...string[]])).optional(),
});

featuresRouter.get('/effective', optionalAuth, async (req, res, next) => {
  try {
    const roles = req.user?.roles ?? ['guest'];
    sendSuccess(req, res, { roles, flags: await featureService.listPublicForRoles(roles) });
  } catch (err) {
    next(err);
  }
});

featuresRouter.get('/', requireAuth, requirePermission('features:read'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { features: await featureService.listAll() });
  } catch (err) {
    next(err);
  }
});

featuresRouter.patch(
  '/:key',
  requireAuth,
  requirePermission('features:manage'),
  requireFeature('system.feature_management'),
  validateBody(UpdateFeatureSchema),
  async (req, res, next) => {
    try {
      const key = String(req.params.key);
      const result = await featureService.updateFeature(key, req.body, req.user!.uid);
      await auditService.record({
        actorUid: req.user!.uid,
        actorEmail: req.user!.email,
        actorRoles: req.user!.roles,
        action: 'feature.updated',
        resourceType: 'feature_flag',
        resourceId: key,
        summary: `Set feature "${key}" enabled=${String(result.feature.enabled)}.`,
        metadata: { warnings: result.warnings },
        ip: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },
);
