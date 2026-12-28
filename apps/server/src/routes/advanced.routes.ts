import { Router } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../lib/response.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { advancedService } from '../services/advanced.service.js';

export const advancedRouter = Router();

advancedRouter.get('/battles', async (req, res, next) => {
  try {
    sendSuccess(req, res, { battles: await advancedService.listBattles() });
  } catch (err) {
    next(err);
  }
});

advancedRouter.post(
  '/battles',
  requireAuth,
  validateBody(z.object({ title: z.string().trim().min(3).max(120), quizId: z.string().trim().min(1) })),
  async (req, res, next) => {
    try {
      const { title, quizId } = req.body as { title: string; quizId: string };
      sendSuccess(req, res, { battle: await advancedService.createBattle(title, quizId, req.user!) }, 201);
    } catch (err) {
      next(err);
    }
  },
);

advancedRouter.post('/battles/:id/join', requireAuth, async (req, res, next) => {
  try {
    sendSuccess(req, res, { battle: await advancedService.joinBattle(String(req.params.id), req.user!) });
  } catch (err) {
    next(err);
  }
});

advancedRouter.get('/institutions', requireAuth, requirePermission('config:read'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { institutions: await advancedService.listInstitutions() });
  } catch (err) {
    next(err);
  }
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
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { institution: await advancedService.createInstitution(req.body) }, 201);
    } catch (err) {
      next(err);
    }
  },
);

advancedRouter.get('/plans', async (req, res, next) => {
  try {
    sendSuccess(req, res, { plans: await advancedService.listPlans(false) });
  } catch (err) {
    next(err);
  }
});

advancedRouter.get('/coupons', requireAuth, requirePermission('config:read'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { coupons: await advancedService.listCoupons() });
  } catch (err) {
    next(err);
  }
});

advancedRouter.post(
  '/coupons',
  requireAuth,
  requirePermission('config:manage'),
  validateBody(z.object({ code: z.string().trim().min(3).max(32), discountPercent: z.number().min(1).max(100) })),
  async (req, res, next) => {
    try {
      const { code, discountPercent } = req.body as { code: string; discountPercent: number };
      sendSuccess(req, res, { coupon: await advancedService.createCoupon(code, discountPercent) }, 201);
    } catch (err) {
      next(err);
    }
  },
);

advancedRouter.post(
  '/push-subscriptions',
  requireAuth,
  validateBody(z.object({ endpoint: z.string().url() })),
  async (req, res, next) => {
    try {
      const { endpoint } = req.body as { endpoint: string };
      sendSuccess(req, res, { subscription: await advancedService.registerPushSubscription(req.user!.uid, endpoint) }, 201);
    } catch (err) {
      next(err);
    }
  },
);

advancedRouter.get('/analytics', requireAuth, requirePermission('analytics:read'), async (req, res, next) => {
  try {
    sendSuccess(req, res, await advancedService.getAnalyticsSummary());
  } catch (err) {
    next(err);
  }
});
