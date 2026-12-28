import { Router } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../lib/response.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { requireFeature } from '../middleware/featureGate.js';
import { validateBody } from '../middleware/validate.js';
import { examEngineService } from '../services/examEngine.service.js';

export const examEngineRouter = Router();

const StartAttemptSchema = z.object({
  sourceType: z.enum(['quiz', 'mock_test']),
  sourceId: z.string().trim().min(1).max(120),
});

const SaveAnswerSchema = z.object({
  questionId: z.string().trim().min(1).max(120),
  selectedOptionId: z.string().trim().max(32).nullable().optional(),
  markedForReview: z.boolean().optional(),
  visited: z.boolean().optional(),
});

examEngineRouter.post(
  '/attempts',
  optionalAuth,
  requireFeature('student.exam_engine'),
  validateBody(StartAttemptSchema),
  async (req, res, next) => {
    try {
      const { sourceType, sourceId } = req.body as z.infer<typeof StartAttemptSchema>;
      const session = await examEngineService.startAttempt(sourceType, sourceId, req.user);
      sendSuccess(req, res, { session }, 201);
    } catch (err) {
      next(err);
    }
  },
);

examEngineRouter.patch(
  '/attempts/:id/answer',
  optionalAuth,
  requireFeature('student.exam_engine'),
  validateBody(SaveAnswerSchema),
  async (req, res, next) => {
    try {
      const answer = await examEngineService.saveAnswer(
        String(req.params.id),
        req.body as z.infer<typeof SaveAnswerSchema>,
        req.user,
      );
      sendSuccess(req, res, { answer });
    } catch (err) {
      next(err);
    }
  },
);

examEngineRouter.post(
  '/attempts/:id/submit',
  optionalAuth,
  requireFeature('student.exam_engine'),
  async (req, res, next) => {
    try {
      const result = await examEngineService.submitAttempt(String(req.params.id), req.user);
      sendSuccess(req, res, { result });
    } catch (err) {
      next(err);
    }
  },
);

examEngineRouter.get(
  '/attempts/:id/result',
  optionalAuth,
  requireFeature('student.results'),
  async (req, res, next) => {
    try {
      const result = await examEngineService.getResult(String(req.params.id), req.user);
      sendSuccess(req, res, { result });
    } catch (err) {
      next(err);
    }
  },
);

examEngineRouter.get(
  '/history',
  requireAuth,
  requireFeature('student.results'),
  async (req, res, next) => {
    try {
      const history = await examEngineService.listHistory(req.user!.uid);
      sendSuccess(req, res, { history });
    } catch (err) {
      next(err);
    }
  },
);
