import { Router } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../lib/response.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { advancedService } from '../services/advanced.service.js';

export const advancedRouter = Router();

// Battles
advancedRouter.get('/battles', (_req, res) => {
  sendSuccess(_req, res, { battles: advancedService.listBattles() });
});

advancedRouter.post(
  '/battles',
  requireAuth,
  validateBody(z.object({ title: z.string().trim().min(3).max(120), quizId: z.string().trim().min(1) })),
  (req, res) => {
    const { title, quizId } = req.body as { title: string; quizId: string };
    sendSuccess(req, res, { battle: advancedService.createBattle(title, quizId, req.user!) }, 201);
  },
);

advancedRouter.post('/battles/:id/join', requireAuth, (req, res, next) => {
  try {
    sendSuccess(req, res, { battle: advancedService.joinBattle(String(req.params.id), req.user!) });
  } catch (err) {
    next(err);
  }
});

// Institutions (Admin)
advancedRouter.get('/institutions', requireAuth, requirePermission('config:read'), (_req, res) => {
  sendSuccess(_req, res, { institutions: advancedService.listInstitutions() });
});

advancedRouter.post(
  '/institutions',
  requireAuth,
  requirePermission('config:manage'),
  validateBody(
    z.object({
      name: z.string().trim().min(2).max(120),
      code: z.string().trim().min(3).max(24),
      contactEmail: z.string().email(),
    }),
  ),
  (req, res) => {
    sendSuccess(req, res, { institution: advancedService.createInstitution(req.body) }, 201);
  },
);

// Subscription Plans & Coupons Infrastructure
advancedRouter.get('/plans', (_req, res) => {
  sendSuccess(_req, res, { plans: advancedService.listPlans(false) });
});

advancedRouter.get('/coupons', requireAuth, requirePermission('config:read'), (_req, res) => {
  sendSuccess(_req, res, { coupons: advancedService.listCoupons() });
});

advancedRouter.post(
  '/coupons',
  requireAuth,
  requirePermission('config:manage'),
  validateBody(z.object({ code: z.string().trim().min(3).max(32), discountPercent: z.number().min(1).max(100) })),
  (req, res) => {
    const { code, discountPercent } = req.body as { code: string; discountPercent: number };
    sendSuccess(req, res, { coupon: advancedService.createCoupon(code, discountPercent) }, 201);
  },
);

// Web Push Subscription Registry
advancedRouter.post(
  '/push-subscriptions',
  requireAuth,
  validateBody(z.object({ endpoint: z.string().url() })),
  (req, res) => {
    const { endpoint } = req.body as { endpoint: string };
    sendSuccess(req, res, { subscription: advancedService.registerPushSubscription(req.user!.uid, endpoint) }, 201);
  },
);

// Advanced Analytics
advancedRouter.get('/analytics', requireAuth, requirePermission('analytics:read'), async (req, res, next) => {
  try {
    sendSuccess(req, res, await advancedService.getAnalyticsSummary());
  } catch (err) {
    next(err);
  }
});
