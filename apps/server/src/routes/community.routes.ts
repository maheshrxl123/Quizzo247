import { Router } from 'express';
import { z } from 'zod';
import type { DiscussionCategory } from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { requireFeature } from '../middleware/featureGate.js';
import { validateBody } from '../middleware/validate.js';
import { communityService } from '../services/community.service.js';

export const communityRouter = Router();

const CreatePostSchema = z.object({
  title: z.string().trim().min(5).max(160),
  body: z.string().trim().min(10).max(2000),
  category: z.enum(['general', 'doubt', 'strategy', 'exam_update', 'resources']),
  examId: z.string().trim().max(80).optional(),
});

const ReplySchema = z.object({
  body: z.string().trim().min(2).max(1500),
});

const VoteSchema = z.object({
  direction: z.enum(['up', 'down']),
});

const ReportSchema = z.object({
  reason: z.string().trim().min(3).max(300),
});

communityRouter.get(
  '/posts',
  optionalAuth,
  requireFeature('student.community'),
  async (req, res, next) => {
    try {
      const category =
        typeof req.query.category === 'string' &&
        ['general', 'doubt', 'strategy', 'exam_update', 'resources'].includes(req.query.category)
          ? (req.query.category as DiscussionCategory)
          : undefined;
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

      const posts = await communityService.listPosts({ category, examId, search });
      sendSuccess(req, res, { posts });
    } catch (err) {
      next(err);
    }
  },
);

communityRouter.get(
  '/posts/:id',
  optionalAuth,
  requireFeature('student.community'),
  async (req, res, next) => {
    try {
      const detail = await communityService.getPostDetail(String(req.params.id), req.user?.uid);
      if (!detail) {
        next(Errors.notFound('Discussion post not found.'));
        return;
      }
      sendSuccess(req, res, { post: detail });
    } catch (err) {
      next(err);
    }
  },
);

communityRouter.post(
  '/posts',
  requireAuth,
  requireFeature('student.community'),
  validateBody(CreatePostSchema),
  async (req, res, next) => {
    try {
      const post = await communityService.createPost(req.body, req.user!);
      sendSuccess(req, res, { post }, 201);
    } catch (err) {
      next(err);
    }
  },
);

communityRouter.post(
  '/posts/:id/replies',
  requireAuth,
  requireFeature('student.community'),
  validateBody(ReplySchema),
  async (req, res, next) => {
    try {
      const { body } = req.body as z.infer<typeof ReplySchema>;
      const reply = await communityService.addReply(String(req.params.id), body, req.user!);
      sendSuccess(req, res, { reply }, 201);
    } catch (err) {
      next(err);
    }
  },
);

communityRouter.post(
  '/posts/:id/vote',
  requireAuth,
  requireFeature('student.community'),
  validateBody(VoteSchema),
  async (req, res, next) => {
    try {
      const { direction } = req.body as z.infer<typeof VoteSchema>;
      const result = await communityService.votePost(String(req.params.id), direction, req.user!.uid);
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },
);

communityRouter.post(
  '/posts/:id/report',
  requireAuth,
  requireFeature('student.community'),
  validateBody(ReportSchema),
  async (req, res, next) => {
    try {
      const { reason } = req.body as z.infer<typeof ReportSchema>;
      const result = await communityService.reportPost(String(req.params.id), reason, req.user!.uid);
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },
);
