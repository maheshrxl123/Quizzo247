import { Router } from 'express';
import { z } from 'zod';
import {
  CMS_QUESTION_TYPES,
  QUESTION_STATUSES,
  type CMSQuestionType,
  type QuestionReportStatus,
  type QuestionStatus,
} from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { requireAuth } from '../middleware/auth.js';
import { requireFeature } from '../middleware/featureGate.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { auditService } from '../services/audit.service.js';
import { cmsService } from '../services/cms.service.js';

export const cmsRouter = Router();

const OptionSchema = z.object({
  id: z.string().trim().min(1).max(32),
  text: z.string().trim().min(1).max(500),
});

const UpsertQuestionSchema = z.object({
  examId: z.string().trim().min(1).max(80),
  subject: z.string().trim().min(1).max(120),
  chapter: z.string().trim().min(1).max(120),
  topic: z.string().trim().min(1).max(120),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  type: z.enum(CMS_QUESTION_TYPES as unknown as [string, ...string[]]),
  statement: z.string().trim().min(5).max(3000),
  description: z.string().trim().max(1000).optional(),
  options: z.array(OptionSchema).min(2).max(8),
  correctOptionId: z.string().trim().min(1).max(32),
  correctOptionIds: z.array(z.string().trim().min(1)).optional(),
  explanation: z.string().trim().min(3).max(3000),
  marks: z.number().min(0).max(100).optional(),
  negativeMarks: z.number().min(0).max(100).optional(),
  language: z.enum(['en', 'hi', 'bilingual']).optional(),
  isPyq: z.boolean().optional(),
  pyqYear: z.number().int().min(1980).max(2035).optional(),
  pyqSource: z.string().trim().max(200).optional(),
  imageUrl: z.string().url().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
});

const StatusTransitionSchema = z.object({
  status: z.enum(QUESTION_STATUSES as unknown as [string, ...string[]]),
  reviewerComment: z.string().trim().max(500).optional(),
});

const BulkDeleteSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1).max(200),
});

const BulkImportSchema = z.object({
  rows: z.array(z.record(z.unknown())).min(1).max(200),
});

const ResolveReportSchema = z.object({
  status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']),
  resolutionNote: z.string().trim().max(500).default(''),
});

// CMS Dashboard
cmsRouter.get(
  '/dashboard',
  requireAuth,
  requirePermission('question:create'),
  requireFeature('cms.question_bank'),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, await cmsService.getDashboardStats());
    } catch (err) {
      next(err);
    }
  },
);

// Question Bank list + filters
cmsRouter.get(
  '/questions',
  requireAuth,
  requirePermission('question:create'),
  requireFeature('cms.question_bank'),
  async (req, res, next) => {
    try {
      const questions = await cmsService.listQuestions({
        examId: typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined,
        subject: typeof req.query.subject === 'string' && req.query.subject ? req.query.subject : undefined,
        difficulty:
          typeof req.query.difficulty === 'string' && req.query.difficulty
            ? req.query.difficulty
            : undefined,
        type:
          typeof req.query.type === 'string' && req.query.type
            ? (req.query.type as CMSQuestionType)
            : undefined,
        status:
          typeof req.query.status === 'string' && req.query.status
            ? (req.query.status as QuestionStatus)
            : undefined,
        pyqYear: req.query.pyqYear ? Number(req.query.pyqYear) : undefined,
        search: typeof req.query.search === 'string' ? req.query.search.trim() : undefined,
      });
      sendSuccess(req, res, { questions });
    } catch (err) {
      next(err);
    }
  },
);

// Duplicate detection
cmsRouter.get(
  '/questions/duplicates',
  requireAuth,
  requirePermission('question:create'),
  requireFeature('cms.question_bank'),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { groups: await cmsService.detectDuplicates() });
    } catch (err) {
      next(err);
    }
  },
);

// Bulk export
cmsRouter.get(
  '/questions/export',
  requireAuth,
  requirePermission('question:export'),
  requireFeature('cms.bulk_export'),
  async (req, res, next) => {
    try {
      const format = req.query.format === 'csv' ? 'csv' : 'json';
      const includeExplanation = req.query.includeExplanation !== 'false';
      const items = await cmsService.listQuestions({
        examId: typeof req.query.examId === 'string' && req.query.examId ? req.query.examId : undefined,
        status:
          typeof req.query.status === 'string' && req.query.status
            ? (req.query.status as QuestionStatus)
            : undefined,
      });

      const rows = items.map((q) => ({
        id: q.id,
        examId: q.examId,
        subject: q.subject,
        chapter: q.chapter,
        topic: q.topic,
        difficulty: q.difficulty,
        type: q.type,
        status: q.status,
        statement: q.statement,
        correctOptionId: q.correctOptionId,
        ...(includeExplanation ? { explanation: q.explanation } : {}),
        isPyq: q.isPyq,
        pyqYear: q.pyqYear ?? '',
      }));

      if (format === 'csv') {
        const headers = Object.keys(rows[0] ?? { id: '', examId: '', statement: '' });
        const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const csv = [
          headers.join(','),
          ...rows.map((r) => headers.map((h) => escape((r as Record<string, unknown>)[h])).join(',')),
        ].join('\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="quizom-questions.csv"');
        res.send(csv);
        return;
      }

      sendSuccess(req, res, { count: rows.length, questions: items });
    } catch (err) {
      next(err);
    }
  },
);

// Single question & version history
cmsRouter.get(
  '/questions/:id',
  requireAuth,
  requirePermission('question:create'),
  requireFeature('cms.question_bank'),
  async (req, res, next) => {
    try {
      const question = await cmsService.getQuestionById(String(req.params.id));
      if (!question) {
        next(Errors.notFound('Question not found.'));
        return;
      }
      sendSuccess(req, res, { question });
    } catch (err) {
      next(err);
    }
  },
);

cmsRouter.get(
  '/questions/:id/versions',
  requireAuth,
  requirePermission('question:create'),
  requireFeature('cms.question_bank'),
  async (req, res, next) => {
    try {
      sendSuccess(req, res, { versions: await cmsService.listVersions(String(req.params.id)) });
    } catch (err) {
      next(err);
    }
  },
);

// Create question (always draft)
cmsRouter.post(
  '/questions',
  requireAuth,
  requirePermission('question:create'),
  requireFeature('cms.question_bank'),
  validateBody(UpsertQuestionSchema),
  async (req, res, next) => {
    try {
      const question = await cmsService.createQuestion(req.body, req.user!);
      await auditService.record({
        actorUid: req.user!.uid,
        actorEmail: req.user!.email,
        actorRoles: req.user!.roles,
        action: 'cms.question_created',
        resourceType: 'question',
        resourceId: question.id,
        summary: `Created draft question "${question.id}".`,
        ip: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(req, res, { question }, 201);
    } catch (err) {
      next(err);
    }
  },
);

// Update question
cmsRouter.put(
  '/questions/:id',
  requireAuth,
  requirePermission('question:create'),
  requireFeature('cms.question_bank'),
  validateBody(UpsertQuestionSchema.partial()),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const question = await cmsService.updateQuestion(id, req.body, req.user!);
      sendSuccess(req, res, { question });
    } catch (err) {
      next(err);
    }
  },
);

// Status transition / review workflow
cmsRouter.patch(
  '/questions/:id/status',
  requireAuth,
  requireFeature('cms.question_review'),
  validateBody(StatusTransitionSchema),
  async (req, res, next) => {
    try {
      const { status, reviewerComment } = req.body as z.infer<typeof StatusTransitionSchema>;
      const roles = req.user!.roles;
      const canPublish =
        roles.includes('content_reviewer') ||
        roles.includes('admin') ||
        roles.includes('super_admin');
      const canSubmit = roles.includes('content_creator') || canPublish;

      if (status === 'submitted_for_review' && !canSubmit) {
        next(Errors.forbidden('Insufficient permission to submit questions for review.'));
        return;
      }
      if (status !== 'submitted_for_review' && !canPublish) {
        next(Errors.forbidden('Reviewer or Admin permission required for this status transition.'));
        return;
      }

      const id = String(req.params.id);
      const question = await cmsService.transitionStatus(
        id,
        status as QuestionStatus,
        req.user!,
        reviewerComment,
      );
      await auditService.record({
        actorUid: req.user!.uid,
        actorEmail: req.user!.email,
        actorRoles: req.user!.roles,
        action: 'cms.question_status_changed',
        resourceType: 'question',
        resourceId: id,
        summary: `Changed question "${id}" status to "${status}".`,
        ip: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(req, res, { question });
    } catch (err) {
      next(err);
    }
  },
);

// Bulk import (JSON array rows -> always saved as drafts)
cmsRouter.post(
  '/questions/import',
  requireAuth,
  requirePermission('question:import'),
  requireFeature('cms.bulk_import'),
  validateBody(BulkImportSchema),
  async (req, res, next) => {
    try {
      const { rows } = req.body as { rows: Array<Record<string, unknown>> };
      const result = await cmsService.bulkImport(rows as never, req.user!);
      await auditService.record({
        actorUid: req.user!.uid,
        actorEmail: req.user!.email,
        actorRoles: req.user!.roles,
        action: 'cms.questions_imported',
        resourceType: 'question_import_job',
        summary: `Bulk imported ${result.importedCount}/${result.totalReceived} questions as drafts.`,
        ip: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(req, res, result, 201);
    } catch (err) {
      next(err);
    }
  },
);

// Bulk delete
cmsRouter.post(
  '/questions/bulk-delete',
  requireAuth,
  requirePermission('question:publish'),
  requireFeature('cms.question_bank'),
  validateBody(BulkDeleteSchema),
  async (req, res, next) => {
    try {
      const { ids } = req.body as z.infer<typeof BulkDeleteSchema>;
      const deletedCount = await cmsService.bulkDelete(ids);
      sendSuccess(req, res, { deletedCount });
    } catch (err) {
      next(err);
    }
  },
);

// Question Reports (staff queue)
cmsRouter.get(
  '/reports',
  requireAuth,
  requirePermission('question:review'),
  requireFeature('cms.question_reports'),
  async (req, res, next) => {
    try {
      const status =
        typeof req.query.status === 'string' && req.query.status
          ? (req.query.status as QuestionReportStatus)
          : undefined;
      sendSuccess(req, res, { reports: await cmsService.listReports(status) });
    } catch (err) {
      next(err);
    }
  },
);

cmsRouter.patch(
  '/reports/:id',
  requireAuth,
  requirePermission('question:review'),
  requireFeature('cms.question_reports'),
  validateBody(ResolveReportSchema),
  async (req, res, next) => {
    try {
      const { status, resolutionNote } = req.body as z.infer<typeof ResolveReportSchema>;
      const report = await cmsService.resolveReport(
        String(req.params.id),
        status,
        resolutionNote,
        req.user!,
      );
      sendSuccess(req, res, { report });
    } catch (err) {
      next(err);
    }
  },
);
