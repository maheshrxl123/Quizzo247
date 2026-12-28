import { Router } from 'express';
import { z } from 'zod';
import type { AIFeatureKey } from '@quizom/shared';
import { sendSuccess } from '../lib/response.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { requireFeature } from '../middleware/featureGate.js';
import { sensitiveRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { aiService } from '../services/ai/ai.service.js';
import { auditService } from '../services/audit.service.js';
import { cmsService } from '../services/cms.service.js';

export const aiRouter = Router();

const UpsertProviderSchema = z.object({
  id: z.string().trim().min(1).max(100).optional(),
  name: z.string().trim().min(2).max(120),
  type: z.enum(['gemini', 'openai_compatible', 'custom']),
  endpoint: z.string().url().optional(),
  apiKey: z.string().min(1).max(512).optional(),
  enabled: z.boolean(),
  isDefault: z.boolean().optional(),
  priority: z.number().int().min(1).max(1000).optional(),
  models: z.array(z.string().trim().min(1).max(120)).min(1),
  defaultModel: z.string().trim().min(1).max(120),
  timeoutMs: z.number().int().min(1000).max(120000).optional(),
  maxRetries: z.number().int().min(0).max(5).optional(),
});

const FeatureConfigSchema = z.object({
  providerId: z.string().trim().min(1).nullable().optional(),
  model: z.string().trim().min(1).nullable().optional(),
  enabled: z.boolean().optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxOutputTokens: z.number().int().min(16).max(16384).optional(),
  fallbackProviderId: z.string().trim().min(1).nullable().optional(),
});

const TutorSchema = z.object({
  question: z.string().trim().min(3).max(2000),
  subject: z.string().trim().max(100).optional(),
  examId: z.string().trim().max(80).optional(),
});

const ExplainSchema = z.object({
  statement: z.string().trim().min(5).max(2000),
  correctAnswer: z.string().trim().min(1).max(500),
  selectedAnswer: z.string().trim().max(500).optional(),
});

const TopicPromptSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  examId: z.string().trim().max(80).optional(),
  count: z.number().int().min(1).max(10).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  hoursPerDay: z.number().min(1).max(16).optional(),
  days: z.number().int().min(1).max(60).optional(),
});

const ReviewQuestionSchema = z.object({
  statement: z.string().trim().min(5).max(2000),
  options: z.array(z.string()).min(2),
  correctOptionId: z.string().trim().min(1),
  explanation: z.string().trim().min(3).max(2000),
});

// --------- Public-safe status & adapter registry ---------
aiRouter.get('/adapters', (_req, res) => {
  sendSuccess(_req, res, { adapters: aiService.getRegisteredAdapters() });
});

aiRouter.get('/status', optionalAuth, async (req, res, next) => {
  try {
    sendSuccess(req, res, await aiService.getPublicStatus());
  } catch (err) {
    next(err);
  }
});

// --------- Admin Provider & Feature Config ---------
aiRouter.get('/providers', requireAuth, requirePermission('ai:read'), requireFeature('ai.integration_manager'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { providers: await aiService.listProviders() });
  } catch (err) {
    next(err);
  }
});

aiRouter.put('/providers', requireAuth, requirePermission('ai:manage'), requireFeature('ai.integration_manager'), sensitiveRateLimiter, validateBody(UpsertProviderSchema), async (req, res, next) => {
  try {
    const provider = await aiService.upsertProvider(req.body);
    await auditService.record({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email,
      actorRoles: req.user!.roles,
      action: 'ai.provider_upserted',
      resourceType: 'ai_provider',
      resourceId: provider.id,
      summary: `Configured AI provider "${provider.name}" (${provider.type}).`,
      ip: req.ip,
      requestId: req.requestId,
    });
    sendSuccess(req, res, { provider });
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/providers/:id/test', requireAuth, requirePermission('ai:manage'), requireFeature('ai.integration_manager'), sensitiveRateLimiter, async (req, res, next) => {
  try {
    sendSuccess(req, res, await aiService.testProviderConnectivity(String(req.params.id)));
  } catch (err) {
    next(err);
  }
});

aiRouter.delete('/providers/:id', requireAuth, requirePermission('ai:manage'), requireFeature('ai.integration_manager'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await aiService.deleteProvider(id);
    await auditService.record({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email,
      actorRoles: req.user!.roles,
      action: 'ai.provider_deleted',
      resourceType: 'ai_provider',
      resourceId: id,
      summary: `Removed AI provider "${id}".`,
      ip: req.ip,
      requestId: req.requestId,
    });
    sendSuccess(req, res, { deleted: true, id });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/feature-configs', requireAuth, requirePermission('ai:read'), requireFeature('ai.integration_manager'), async (req, res, next) => {
  try {
    sendSuccess(req, res, { configs: await aiService.listFeatureConfigs() });
  } catch (err) {
    next(err);
  }
});

aiRouter.put('/feature-configs/:featureKey', requireAuth, requirePermission('ai:manage'), requireFeature('ai.integration_manager'), validateBody(FeatureConfigSchema), async (req, res, next) => {
  try {
    const featureKey = String(req.params.featureKey) as AIFeatureKey;
    const config = await aiService.upsertFeatureConfig(featureKey, req.body);
    await auditService.record({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email,
      actorRoles: req.user!.roles,
      action: 'ai.feature_config_updated',
      resourceType: 'ai_feature_config',
      resourceId: featureKey,
      summary: `Updated AI feature config for "${featureKey}".`,
      ip: req.ip,
      requestId: req.requestId,
    });
    sendSuccess(req, res, { config });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/usage-logs', requireAuth, requirePermission('ai:read'), requireFeature('ai.integration_manager'), async (req, res, next) => {
  try {
    const limit = Number(req.query.limit ?? 50);
    sendSuccess(req, res, { logs: await aiService.listUsageLogs(Number.isFinite(limit) ? limit : 50) });
  } catch (err) {
    next(err);
  }
});

// --------- Student AI Learning Endpoints ---------
aiRouter.post('/tutor', requireAuth, requireFeature('ai.faculty_tutor'), sensitiveRateLimiter, validateBody(TutorSchema), async (req, res, next) => {
  try {
    const { question, subject, examId } = req.body as z.infer<typeof TutorSchema>;
    const response = await aiService.generate(
      {
        featureKey: 'faculty_tutor',
        systemInstruction:
          'You are Quizom AI Faculty Tutor, an expert Indian competitive examination mentor. Give clear, concise, structured answers.',
        prompt: `${examId ? `Exam: ${examId}\n` : ''}${subject ? `Subject: ${subject}\n` : ''}Student Question: ${question}`,
      },
      req.user!.uid,
    );
    sendSuccess(req, res, response);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/explain', requireAuth, requireFeature('ai.question_explainer'), sensitiveRateLimiter, validateBody(ExplainSchema), async (req, res, next) => {
  try {
    const { statement, correctAnswer, selectedAnswer } = req.body as z.infer<typeof ExplainSchema>;
    const response = await aiService.generate(
      {
        featureKey: 'question_explainer',
        systemInstruction: 'Explain this competitive exam question step-by-step clearly and concisely.',
        prompt: `Question: ${statement}\nCorrect Answer: ${correctAnswer}${selectedAnswer ? `\nStudent Selected: ${selectedAnswer}` : ''}`,
      },
      req.user!.uid,
    );
    sendSuccess(req, res, response);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/study-plan', requireAuth, requireFeature('ai.study_planner'), sensitiveRateLimiter, validateBody(TopicPromptSchema), async (req, res, next) => {
  try {
    const { topic, examId, hoursPerDay = 4, days = 7 } = req.body as z.infer<typeof TopicPromptSchema>;
    const response = await aiService.generate(
      {
        featureKey: 'study_planner',
        systemInstruction: 'Create a practical day-by-day competitive exam study plan in concise bullet points.',
        prompt: `Exam: ${examId || 'Competitive Exam'}\nFocus Area: ${topic}\nDuration: ${days} days, ${hoursPerDay} hours/day`,
      },
      req.user!.uid,
    );
    sendSuccess(req, res, response);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/flashcards', requireAuth, requireFeature('ai.flashcards'), sensitiveRateLimiter, validateBody(TopicPromptSchema), async (req, res, next) => {
  try {
    const { topic, examId, count = 5 } = req.body as z.infer<typeof TopicPromptSchema>;
    const response = await aiService.generate(
      {
        featureKey: 'flashcard_generator',
        systemInstruction: 'Generate concise Q&A flashcards for active recall.',
        prompt: `Generate ${count} flashcards on "${topic}"${examId ? ` for ${examId}` : ''}. Format each as:\nQ: ...\nA: ...`,
      },
      req.user!.uid,
    );
    sendSuccess(req, res, response);
  } catch (err) {
    next(err);
  }
});

aiRouter.post('/notes', requireAuth, requireFeature('ai.notes_generator'), sensitiveRateLimiter, validateBody(TopicPromptSchema), async (req, res, next) => {
  try {
    const { topic, examId } = req.body as z.infer<typeof TopicPromptSchema>;
    const response = await aiService.generate(
      {
        featureKey: 'notes_generator',
        systemInstruction: 'Produce clean, high-yield exam revision notes with key facts, formulas, and quick tips.',
        prompt: `Topic: ${topic}${examId ? `\nExam: ${examId}` : ''}`,
      },
      req.user!.uid,
    );
    sendSuccess(req, res, response);
  } catch (err) {
    next(err);
  }
});

// --------- CMS AI Endpoints (always save generated questions as drafts!) ---------
aiRouter.post(
  '/generate-questions',
  requireAuth,
  requirePermission('question:create'),
  requireFeature('ai.question_generator'),
  sensitiveRateLimiter,
  validateBody(TopicPromptSchema),
  async (req, res, next) => {
    try {
      const { topic, examId = 'ssc-cgl', count = 2, difficulty = 'medium' } =
        req.body as z.infer<typeof TopicPromptSchema>;

      const response = await aiService.generate(
        {
          featureKey: 'question_generator',
          systemInstruction:
            'Return ONLY a valid JSON array of MCQ objects with keys: statement, options (array of {id,text} for a,b,c,d), correctOptionId, explanation.',
          prompt: `Generate ${count} ${difficulty} MCQs on "${topic}" for exam "${examId}".`,
        },
        req.user!.uid,
      );

      let savedDrafts: string[] = [];
      try {
        const cleaned = response.text.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
        const parsed = JSON.parse(cleaned) as Array<{
          statement: string;
          options: Array<{ id: string; text: string }>;
          correctOptionId: string;
          explanation: string;
        }>;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item.statement && Array.isArray(item.options) && item.correctOptionId) {
              const draft = await cmsService.createQuestion(
                {
                  examId,
                  subject: topic,
                  chapter: topic,
                  topic,
                  difficulty,
                  type: 'single_choice',
                  statement: item.statement,
                  options: item.options,
                  correctOptionId: item.correctOptionId,
                  explanation: item.explanation || 'AI-generated draft explanation — verify before publishing.',
                  tags: ['ai-draft'],
                },
                req.user!,
              );
              savedDrafts.push(draft.id);
            }
          }
        }
      } catch {
        // Return raw output so editor can inspect if JSON formatting varied
      }

      sendSuccess(req, res, {
        ...response,
        savedDraftIds: savedDrafts,
      });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.post(
  '/review-question',
  requireAuth,
  requirePermission('question:review'),
  requireFeature('ai.content_reviewer'),
  sensitiveRateLimiter,
  validateBody(ReviewQuestionSchema),
  async (req, res, next) => {
    try {
      const { statement, options, correctOptionId, explanation } =
        req.body as z.infer<typeof ReviewQuestionSchema>;
      const response = await aiService.generate(
        {
          featureKey: 'content_reviewer',
          systemInstruction:
            'You are a strict competitive exam content reviewer. Check factual accuracy, option clarity, correct answer alignment, and explanation quality. Give concise actionable feedback.',
          prompt: `Question: ${statement}\nOptions: ${options.join(' | ')}\nMarked Correct: ${correctOptionId}\nExplanation: ${explanation}`,
        },
        req.user!.uid,
      );
      sendSuccess(req, res, response);
    } catch (err) {
      next(err);
    }
  },
);
