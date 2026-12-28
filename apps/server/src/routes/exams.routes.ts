import { Router } from 'express';
import type { ExamCategory } from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { optionalAuth } from '../middleware/auth.js';
import { requireFeature } from '../middleware/featureGate.js';
import { studentService } from '../services/student.service.js';

export const examsRouter = Router();

examsRouter.get(
  '/',
  optionalAuth,
  requireFeature('student.exam_catalog'),
  async (req, res, next) => {
    try {
      const category =
        typeof req.query.category === 'string' && req.query.category
          ? (req.query.category as ExamCategory)
          : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
      const exams = await studentService.listExams({ category, search });
      sendSuccess(req, res, { exams });
    } catch (err) {
      next(err);
    }
  },
);

examsRouter.get(
  '/:id',
  optionalAuth,
  requireFeature('student.exam_catalog'),
  async (req, res, next) => {
    try {
      const exam = await studentService.getExamById(String(req.params.id));
      if (!exam) {
        next(Errors.notFound('Examination not found.'));
        return;
      }
      sendSuccess(req, res, { exam });
    } catch (err) {
      next(err);
    }
  },
);
