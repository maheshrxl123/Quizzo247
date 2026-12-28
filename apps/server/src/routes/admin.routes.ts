import { Router } from 'express';
import { z } from 'zod';
import { USER_ROLES, type AccountStatus, type UserRole } from '@quizom/shared';
import { sendSuccess } from '../lib/response.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { adminService } from '../services/admin.service.js';
import { auditService } from '../services/audit.service.js';

export const adminRouter = Router();

const StatusSchema = z.object({ status: z.enum(['active', 'suspended', 'pending_verification']) });
const RolesSchema = z.object({ roles: z.array(z.enum(USER_ROLES as unknown as [string, ...string[]])).min(1) });
const NotificationSchema = z.object({
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(5).max(500),
  targetExamId: z.string().trim().max(80).optional(),
});
const BannerSchema = z.object({
  title: z.string().trim().min(3).max(120),
  subtitle: z.string().trim().max(300).default(''),
  linkUrl: z.string().url().optional(),
  position: z.enum(['home_top', 'practice_banner']).default('home_top'),
  enabled: z.boolean().default(true),
});

// Public active banners
adminRouter.get('/public/banners', async (req, res, next) => {
  try {
    sendSuccess(req, res, { banners: await adminService.listBanners(true) });
  } catch (err) {
    next(err);
  }
});

// Admin Dashboard
adminRouter.get('/dashboard', requireAuth, requirePermission('users:read'), async (req, res, next) => {
  try {
    sendSuccess(req, res, await adminService.getDashboard());
  } catch (err) {
    next(err);
  }
});

// Users & Roles
adminRouter.get('/users', requireAuth, requirePermission('users:read'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { users: await adminService.listUsers() });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/users/:uid/status', requireAuth, requirePermission('users:manage'), validateBody(StatusSchema), async (req, res, next) => {
  try {
    const uid = String(req.params.uid);
    const { status } = req.body as { status: AccountStatus };
    const user = await adminService.updateUserStatus(uid, status);
    await auditService.record({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email,
      actorRoles: req.user!.roles,
      action: 'admin.user_status_changed',
      resourceType: 'user',
      resourceId: uid,
      summary: `Set user "${uid}" status to "${status}".`,
      ip: req.ip,
      requestId: req.requestId,
    });
    sendSuccess(req, res, { user });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/users/:uid/roles', requireAuth, requirePermission('roles:manage'), validateBody(RolesSchema), async (req, res, next) => {
  try {
    const uid = String(req.params.uid);
    const { roles } = req.body as { roles: UserRole[] };
    const user = await adminService.updateUserRoles(uid, roles);
    await auditService.record({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email,
      actorRoles: req.user!.roles,
      action: 'admin.user_roles_changed',
      resourceType: 'user',
      resourceId: uid,
      summary: `Updated roles for "${uid}" to [${roles.join(', ')}].`,
      ip: req.ip,
      requestId: req.requestId,
    });
    sendSuccess(req, res, { user });
  } catch (err) {
    next(err);
  }
});

// Notifications
adminRouter.get('/notifications', requireAuth, requirePermission('notifications:manage'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { notifications: await adminService.listNotifications() });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/notifications', requireAuth, requirePermission('notifications:manage'), validateBody(NotificationSchema), async (req, res, next) => {
  try {
    const notification = await adminService.createNotification(req.body, req.user!.uid);
    await auditService.record({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email,
      actorRoles: req.user!.roles,
      action: 'admin.notification_created',
      resourceType: 'notification',
      resourceId: notification.id,
      summary: `Created notification "${notification.title}".`,
      ip: req.ip,
      requestId: req.requestId,
    });
    sendSuccess(req, res, { notification }, 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/notifications/:id', requireAuth, requirePermission('notifications:manage'), async (req, res, next) => {
  try {
    await adminService.deleteNotification(String(req.params.id));
    sendSuccess(req, res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

// Banners
adminRouter.get('/banners', requireAuth, requirePermission('banners:manage'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { banners: await adminService.listBanners(false) });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/banners', requireAuth, requirePermission('banners:manage'), validateBody(BannerSchema), async (req, res, next) => {
  try {
    const banner = await adminService.createBanner(req.body);
    sendSuccess(req, res, { banner }, 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/banners/:id', requireAuth, requirePermission('banners:manage'), validateBody(z.object({ enabled: z.boolean() })), async (req, res, next) => {
  try {
    const { enabled } = req.body as { enabled: boolean };
    sendSuccess(req, res, { banner: await adminService.toggleBanner(String(req.params.id), enabled) });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/banners/:id', requireAuth, requirePermission('banners:manage'), async (req, res, next) => {
  try {
    await adminService.deleteBanner(String(req.params.id));
    sendSuccess(req, res, { deleted: true });
  } catch (err) {
    next(err);
  }
});
