import { Router } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../lib/response.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { requireFeature } from '../middleware/featureGate.js';
import { validateBody } from '../middleware/validate.js';
import { communityService } from '../services/community.service.js';
import { studentService } from '../services/student.service.js';

export const studentRouter = Router();

const AddBookmarkSchema = z.object({
  questionId: z.string().trim().min(1).max(120),
  note: z.string().trim().max(300).optional(),
});

const ResolveMistakeSchema = z.object({
  resolved: z.boolean(),
});

studentRouter.get(
  '/dashboard',
  optionalAuth,
  requireFeature('student.home'),
  async (req, res, next) => {
    try {
      const communityPostsCount = await communityService.countPosts();
      const dashboard = await studentService.getDashboard(req.user, communityPostsCount);
      sendSuccess(req, res, dashboard);
    } catch (err) {
      next(err);
    }
  },
);

studentRouter.get(
  '/learn/resources',
  optionalAuth,
  requireFeature('student.learn'),
  async (req, res, next) => {
    try {
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      const resources = await studentService.listLearnResources(examId);
      sendSuccess(req, res, { resources });
    } catch (err) {
      next(err);
    }
  },
);

studentRouter.get(
  '/bookmarks',
  requireAuth,
  requireFeature('student.bookmarks'),
  async (req, res, next) => {
    try {
      const bookmarks = await studentService.listBookmarks(req.user!.uid);
      sendSuccess(req, res, { bookmarks });
    } catch (err) {
      next(err);
    }
  },
);

studentRouter.post(
  '/bookmarks',
  requireAuth,
  requireFeature('student.bookmarks'),
  validateBody(AddBookmarkSchema),
  async (req, res, next) => {
    try {
      const { questionId, note } = req.body as z.infer<typeof AddBookmarkSchema>;
      const bookmark = await studentService.addBookmark(req.user!.uid, questionId, note);
      sendSuccess(req, res, { bookmark }, 201);
    } catch (err) {
      next(err);
    }
  },
);

studentRouter.delete(
  '/bookmarks/:questionId',
  requireAuth,
  requireFeature('student.bookmarks'),
  async (req, res, next) => {
    try {
      await studentService.removeBookmark(req.user!.uid, String(req.params.questionId));
      sendSuccess(req, res, { removed: true });
    } catch (err) {
      next(err);
    }
  },
);

studentRouter.get(
  '/mistakes',
  requireAuth,
  requireFeature('student.mistake_vault'),
  async (req, res, next) => {
    try {
      const mistakes = await studentService.listMistakes(req.user!.uid);
      sendSuccess(req, res, { mistakes });
    } catch (err) {
      next(err);
    }
  },
);

studentRouter.patch(
  '/mistakes/:questionId',
  requireAuth,
  requireFeature('student.mistake_vault'),
  validateBody(ResolveMistakeSchema),
  async (req, res, next) => {
    try {
      const { resolved } = req.body as z.infer<typeof ResolveMistakeSchema>;
      const mistake = await studentService.setMistakeResolved(
        req.user!.uid,
        String(req.params.questionId),
        resolved,
      );
      sendSuccess(req, res, { mistake });
    } catch (err) {
      next(err);
    }
  },
);
