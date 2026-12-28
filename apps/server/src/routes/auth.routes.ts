import { Router } from 'express';
import { z } from 'zod';
import { COLLECTIONS, getPermissionsForRoles } from '@quizom/shared';
import { getFirestoreDb } from '../lib/firebase.js';
import { sendSuccess } from '../lib/response.js';
import { requireAuth } from '../middleware/auth.js';
import { requireFeature } from '../middleware/featureGate.js';
import { validateBody } from '../middleware/validate.js';
import { auditService } from '../services/audit.service.js';

export const authRouter = Router();

const ProfileSyncSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  targetExamId: z.string().trim().max(80).optional(),
  targetExamYear: z.number().int().min(2024).max(2040).optional(),
});

authRouter.get('/me', requireAuth, (req, res) => {
  const user = req.user!;
  sendSuccess(req, res, { user, permissions: Array.from(getPermissionsForRoles(user.roles)) });
});

authRouter.post(
  '/sync-profile',
  requireAuth,
  requireFeature('auth.email_password'),
  validateBody(ProfileSyncSchema),
  async (req, res, next) => {
    try {
      const user = req.user!;
      const patch = req.body as z.infer<typeof ProfileSyncSchema>;
      const now = new Date().toISOString();
      const updated = {
        ...user,
        ...(patch.displayName ? { displayName: patch.displayName } : {}),
        ...(patch.targetExamId !== undefined ? { targetExamId: patch.targetExamId } : {}),
        ...(patch.targetExamYear !== undefined ? { targetExamYear: patch.targetExamYear } : {}),
        lastLoginAt: now,
        updatedAt: now,
      };
      const db = getFirestoreDb();
      if (db) await db.collection(COLLECTIONS.USERS).doc(user.uid).set(updated, { merge: true });
      await auditService.record({
        actorUid: user.uid,
        actorEmail: user.email,
        actorRoles: user.roles,
        action: 'auth.profile_synced',
        resourceType: 'user',
        resourceId: user.uid,
        summary: 'User profile synchronized.',
        ip: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(req, res, { user: updated, permissions: Array.from(getPermissionsForRoles(updated.roles)) });
    } catch (err) {
      next(err);
    }
  },
);
