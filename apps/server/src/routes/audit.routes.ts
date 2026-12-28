import { Router } from 'express';
import { sendSuccess } from '../lib/response.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { requireFeature } from '../middleware/featureGate.js';
import { auditService } from '../services/audit.service.js';

export const auditRouter = Router();

auditRouter.get('/', requireAuth, requirePermission('audit:read'), requireFeature('system.audit_logs'), async (req, res, next) => {
  try {
    const limit = Number(req.query.limit ?? 50);
    sendSuccess(req, res, { logs: await auditService.list(Number.isFinite(limit) ? limit : 50) });
  } catch (err) {
    next(err);
  }
});
