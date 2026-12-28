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

gamificationRouter.get('/leaderboard', async (req, res, next) => {
  try {
    sendSuccess(req, res, { entries: await gamificationService.getLeaderboard() });
  } catch (err) {
    next(err);
  }
});

gamificationRouter.get('/store', async (req, res, next) => {
  try {
    sendSuccess(req, res, { items: await gamificationService.listStoreItems() });
  } catch (err) {
    next(err);
  }
});

gamificationRouter.post('/store/:itemId/redeem', requireAuth, async (req, res, next) => {
  try {
    const result = await gamificationService.redeemStoreItem(req.user!, String(req.params.itemId));
    sendSuccess(req, res, result);
  } catch (err) {
    next(err);
  }
});
