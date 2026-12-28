import { Router } from 'express';
import { sendSuccess } from '../lib/response.js';
import { requireAuth } from '../middleware/auth.js';
import { gamificationService } from '../services/gamification.service.js';

export const gamificationRouter = Router();

gamificationRouter.get('/profile', requireAuth, async (req, res, next) => {
  try {
    sendSuccess(req, res, { profile: await gamificationService.getProfile(req.user!) });
  } catch (err) {
    next(err);
  }
});

gamificationRouter.get('/leaderboard', (_req, res) => {
  sendSuccess(_req, res, { entries: gamificationService.getLeaderboard() });
});

gamificationRouter.get('/store', (_req, res) => {
  sendSuccess(_req, res, { items: gamificationService.listStoreItems() });
});

gamificationRouter.post('/store/:itemId/redeem', requireAuth, async (req, res, next) => {
  try {
    const result = await gamificationService.redeemStoreItem(req.user!, String(req.params.itemId));
    sendSuccess(req, res, result);
  } catch (err) {
    next(err);
  }
});
