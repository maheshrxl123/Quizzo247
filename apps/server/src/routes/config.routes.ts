import { Router } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../lib/response.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { auditService } from '../services/audit.service.js';
import { configService } from '../services/config.service.js';

export const configRouter = Router();

const UpdateConfigSchema = z.object({
  platformName: z.string().trim().min(2).max(80).optional(),
  siteDescription: z.string().trim().max(300).optional(),
  supportEmail: z.string().email().optional(),
  defaultLanguage: z.string().trim().min(2).max(16).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(400).optional(),
  registrationEnabled: z.boolean().optional(),
  guestAccessEnabled: z.boolean().optional(),
});

configRouter.get('/public', async (req, res, next) => {
  try {
    const cfg = await configService.getSystemConfig();
    sendSuccess(req, res, {
      platformName: cfg.platformName,
      siteDescription: cfg.siteDescription,
      defaultLanguage: cfg.defaultLanguage,
      timezone: cfg.timezone,
      maintenanceMode: cfg.maintenanceMode,
      maintenanceMessage: cfg.maintenanceMessage,
      registrationEnabled: cfg.registrationEnabled,
      guestAccessEnabled: cfg.guestAccessEnabled,
    });
  } catch (err) {
    next(err);
  }
});

configRouter.get('/', requireAuth, requirePermission('config:read'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { config: await configService.getSystemConfig() });
  } catch (err) {
    next(err);
  }
});

configRouter.patch('/', requireAuth, requirePermission('config:manage'), validateBody(UpdateConfigSchema), async (req, res, next) => {
  try {
    const config = await configService.updateSystemConfig(req.body, req.user!.uid);
    await auditService.record({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email,
      actorRoles: req.user!.roles,
      action: 'config.updated',
      resourceType: 'system_config',
      resourceId: 'global',
      summary: 'Updated global system configuration.',
      ip: req.ip,
      requestId: req.requestId,
    });
    sendSuccess(req, res, { config });
  } catch (err) {
    next(err);
  }
});
