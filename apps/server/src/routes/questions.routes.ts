import { Router } from 'express';
import { z } from 'zod';
import type { QuestionDifficulty } from '@quizom/shared';
import { sendSuccess } from '../lib/response.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { requireFeature } from '../middleware/featureGate.js';
import { validateBody } from '../middleware/validate.js';
import { cmsService } from '../services/cms.service.js';
import { studentService } from '../services/student.service.js';

export const questionsRouter = Router();

const CheckAnswerSchema = z.object({
  selectedOptionId: z.string().trim().min(1).max(32),
});

questionsRouter.get(
  '/',
  optionalAuth,
  requireFeature('student.practice'),
  async (req, res, next) => {
    try {
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      const subject = typeof req.query.subject === 'string' && req.query.subject ? req.query.subject : undefined;
      const difficulty =
        typeof req.query.difficulty === 'string' && ['easy', 'medium', 'hard'].includes(req.query.difficulty)
          ? (req.query.difficulty as QuestionDifficulty)
          : undefined;
      const isPyq =
        req.query.isPyq === 'true' ? true : req.query.isPyq === 'false' ? false : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

      const questions = await studentService.listQuestions({
        examId,
        subject,
        difficulty,
        isPyq,
        search,
      });
      sendSuccess(req, res, { questions });
    } catch (err) {
      next(err);
    }
  },
);

questionsRouter.post(
  '/:id/check',
  optionalAuth,
  requireFeature('student.practice'),
  validateBody(CheckAnswerSchema),
  async (req, res, next) => {
    try {
      const { selectedOptionId } = req.body as z.infer<typeof CheckAnswerSchema>;
      const result = await studentService.checkQuestionAnswer(
        String(req.params.id),
        selectedOptionId,
        req.user,
      );
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },
);

const ReportQuestionSchema = z.object({
  reason: z.enum([
    'incorrect_answer',
    'incorrect_explanation',
    'typographical_error',
    'missing_image',
    'ambiguous',
    'other',
  ]),
  details: z.string().trim().min(5).max(500),
});

questionsRouter.post(
  '/:id/report',
  requireAuth,
  requireFeature('cms.question_reports'),
  validateBody(ReportQuestionSchema),
  async (req, res, next) => {
    try {
      const { reason, details } = req.body as z.infer<typeof ReportQuestionSchema>;
      const report = await cmsService.createReport(
        String(req.params.id),
        reason,
        details,
        req.user!,
      );
      sendSuccess(req, res, { report }, 201);
    } catch (err) {
      next(err);
    }
  },
);
