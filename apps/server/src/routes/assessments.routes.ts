import { Router } from 'express';
import { z } from 'zod';
import {
  ASSESSMENT_STATUSES,
  MOCK_TEST_CATEGORIES,
  type AssessmentStatus,
  type MockTestCategory,
} from '@quizom/shared';
import { sendSuccess } from '../lib/response.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { requireFeature } from '../middleware/featureGate.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { assessmentService } from '../services/assessment.service.js';
import { auditService } from '../services/audit.service.js';

export const assessmentsRouter = Router();

const StatusSchema = z.object({
  status: z.enum(ASSESSMENT_STATUSES as unknown as [string, ...string[]]),
  scheduledAt: z.string().optional(),
});

const QuizSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(500).default(''),
  examId: z.string().trim().min(1).max(80),
  subject: z.string().trim().min(1).max(120),
  topic: z.string().trim().max(120).optional(),
  instructions: z.string().trim().max(1000).default(''),
  questionIds: z.array(z.string().trim().min(1)).default([]),
  durationMinutes: z.number().int().min(1).max(300),
  marksPerQuestion: z.number().min(0).max(50).default(2),
  negativeMarks: z.number().min(0).max(50).default(0.5),
  passingMarks: z.number().min(0).optional(),
  randomizeQuestions: z.boolean().default(false),
  accessType: z.enum(['free', 'registered']).default('free'),
});

const MockSectionSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(120),
  durationMinutes: z.number().int().min(1).max(240).optional(),
  questionIds: z.array(z.string().trim().min(1)).default([]),
  marksPerQuestion: z.number().min(0).max(50).default(2),
  negativeMarks: z.number().min(0).max(50).default(0.5),
});

const MockTestSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(500).default(''),
  examId: z.string().trim().min(1).max(80),
  category: z.enum(MOCK_TEST_CATEGORIES as unknown as [string, ...string[]]),
  instructions: z.string().trim().max(1500).default(''),
  durationMinutes: z.number().int().min(1).max(360),
  sections: z.array(MockSectionSchema).min(1),
  randomizeQuestions: z.boolean().default(false),
  accessType: z.enum(['free', 'registered']).default('free'),
});

const TestSeriesSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(500).default(''),
  examId: z.string().trim().min(1).max(80),
  examYear: z.number().int().min(2024).max(2040),
  mockTestIds: z.array(z.string().trim().min(1)).default([]),
  accessType: z.enum(['free', 'registered']).default('free'),
});

const SubjectSchema = z.object({
  examId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(2).max(120),
  order: z.number().int().min(1).max(500).default(1),
  visible: z.boolean().default(true),
});

const SyllabusSchema = z.object({
  examId: z.string().trim().min(1).max(80),
  title: z.string().trim().min(3).max(160),
  sections: z
    .array(
      z.object({
        subject: z.string().trim().min(1),
        topics: z.array(z.string().trim().min(1)),
      }),
    )
    .min(1),
  published: z.boolean().default(false),
});

// --------- Public published catalogs (no answer leakage) ---------
assessmentsRouter.get('/public/quizzes', optionalAuth, async (req, res, next) => {
  try {
    const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
    sendSuccess(req, res, { quizzes: await assessmentService.listQuizzes({ examId, publishedOnly: true }) });
  } catch (err) {
    next(err);
  }
});

assessmentsRouter.get('/public/mock-tests', optionalAuth, async (req, res, next) => {
  try {
    const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
    sendSuccess(req, res, { mockTests: await assessmentService.listMockTests({ examId, publishedOnly: true }) });
  } catch (err) {
    next(err);
  }
});

assessmentsRouter.get('/public/test-series', optionalAuth, async (req, res, next) => {
  try {
    const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
    sendSuccess(req, res, { testSeries: await assessmentService.listTestSeries({ examId, publishedOnly: true }) });
  } catch (err) {
    next(err);
  }
});

// --------- Staff Dashboard ---------
assessmentsRouter.get(
  '/dashboard',
  requireAuth,
  requirePermission('assessment:create'),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, await assessmentService.getDashboardStats());
    } catch (err) {
      next(err);
    }
  },
);

// --------- Quizzes (CMS) ---------
assessmentsRouter.get(
  '/quizzes',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.quiz_management'),
  async (req, res, next) => {
    try {
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      const status = typeof req.query.status === 'string' && req.query.status ? (req.query.status as AssessmentStatus) : undefined;
      sendSuccess(req, res, { quizzes: await assessmentService.listQuizzes({ examId, status }) });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.post(
  '/quizzes',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.quiz_management'),
  validateBody(QuizSchema),
  async (req, res, next) => {
    try {
      const quiz = await assessmentService.createQuiz(req.body, req.user!);
      await auditService.record({
        actorUid: req.user!.uid,
        actorEmail: req.user!.email,
        actorRoles: req.user!.roles,
        action: 'cms.quiz_created',
        resourceType: 'quiz',
        resourceId: quiz.id,
        summary: `Created quiz "${quiz.title}".`,
        ip: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(req, res, { quiz }, 201);
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.put(
  '/quizzes/:id',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.quiz_management'),
  validateBody(QuizSchema.partial()),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { quiz: await assessmentService.updateQuiz(String(req.params.id), req.body) });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.patch(
  '/quizzes/:id/status',
  requireAuth,
  requirePermission('assessment:publish'),
  requireFeature('cms.quiz_management'),
  validateBody(StatusSchema),
  async (req, res, next) => {
    try {
      const { status, scheduledAt } = req.body as z.infer<typeof StatusSchema>;
      sendSuccess(req, res, {
        quiz: await assessmentService.updateQuiz(String(req.params.id), {
          status: status as AssessmentStatus,
          ...(scheduledAt ? { scheduledAt } : {}),
        }),
      });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.post(
  '/quizzes/:id/duplicate',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.quiz_management'),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { quiz: await assessmentService.duplicateQuiz(String(req.params.id), req.user!) }, 201);
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.delete(
  '/quizzes/:id',
  requireAuth,
  requirePermission('assessment:publish'),
  requireFeature('cms.quiz_management'),
  async (req, res, next) => {
    try {
      await assessmentService.deleteQuiz(String(req.params.id));
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  },
);

// --------- Mock Tests (CMS) ---------
assessmentsRouter.get(
  '/mock-tests',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.mock_tests'),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { mockTests: await assessmentService.listMockTests() });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.post(
  '/mock-tests',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.mock_tests'),
  validateBody(MockTestSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof MockTestSchema>;
      const mockTest = await assessmentService.createMockTest(
        { ...body, category: body.category as MockTestCategory },
        req.user!,
      );
      sendSuccess(req, res, { mockTest }, 201);
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.patch(
  '/mock-tests/:id/status',
  requireAuth,
  requirePermission('assessment:publish'),
  requireFeature('cms.mock_tests'),
  validateBody(StatusSchema),
  async (req, res, next) => {
    try {
      const { status, scheduledAt } = req.body as z.infer<typeof StatusSchema>;
      sendSuccess(req, res, {
        mockTest: await assessmentService.updateMockTest(String(req.params.id), {
          status: status as AssessmentStatus,
          ...(scheduledAt ? { scheduledAt } : {}),
        }),
      });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.delete(
  '/mock-tests/:id',
  requireAuth,
  requirePermission('assessment:publish'),
  requireFeature('cms.mock_tests'),
  async (req, res, next) => {
    try {
      await assessmentService.deleteMockTest(String(req.params.id));
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  },
);

// --------- Test Series (CMS) ---------
assessmentsRouter.get(
  '/test-series',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.test_series'),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { testSeries: await assessmentService.listTestSeries() });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.post(
  '/test-series',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.test_series'),
  validateBody(TestSeriesSchema),
  async (req, res, next) => {
    try {
      const testSeries = await assessmentService.createTestSeries(req.body, req.user!);
      sendSuccess(req, res, { testSeries }, 201);
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.patch(
  '/test-series/:id/status',
  requireAuth,
  requirePermission('assessment:publish'),
  requireFeature('cms.test_series'),
  validateBody(StatusSchema),
  async (req, res, next) => {
    try {
      const { status, scheduledAt } = req.body as z.infer<typeof StatusSchema>;
      sendSuccess(req, res, {
        testSeries: await assessmentService.updateTestSeries(String(req.params.id), {
          status: status as AssessmentStatus,
          ...(scheduledAt ? { scheduledAt } : {}),
        }),
      });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.delete(
  '/test-series/:id',
  requireAuth,
  requirePermission('assessment:publish'),
  requireFeature('cms.test_series'),
  async (req, res, next) => {
    try {
      await assessmentService.deleteTestSeries(String(req.params.id));
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  },
);

// --------- Academic Structure (CMS) ---------
assessmentsRouter.get(
  '/academic/subjects',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.academic_management'),
  async (req, res, next) => {
    try {
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      sendSuccess(req, res, { subjects: await assessmentService.listSubjects(examId) });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.post(
  '/academic/subjects',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.academic_management'),
  validateBody(SubjectSchema),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { subject: await assessmentService.createSubject(req.body) }, 201);
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.get(
  '/academic/syllabi',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.academic_management'),
  async (req, res, next) => {
    try {
      const examId = typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined;
      sendSuccess(req, res, { syllabi: await assessmentService.listSyllabi(examId) });
    } catch (err) {
      next(err);
    }
  },
);

assessmentsRouter.post(
  '/academic/syllabi',
  requireAuth,
  requirePermission('assessment:create'),
  requireFeature('cms.academic_management'),
  validateBody(SyllabusSchema),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { syllabus: await assessmentService.createSyllabus(req.body) }, 201);
    } catch (err) {
      next(err);
    }
  },
);
