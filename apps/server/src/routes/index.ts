import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { authRouter } from './auth.routes.js';
import { featuresRouter } from './features.routes.js';
import { aiRouter } from './ai.routes.js';
import { configRouter } from './config.routes.js';
import { auditRouter } from './audit.routes.js';
import { examsRouter } from './exams.routes.js';
import { questionsRouter } from './questions.routes.js';
import { studentRouter } from './student.routes.js';
import { communityRouter } from './community.routes.js';
import { cmsRouter } from './cms.routes.js';
import { assessmentsRouter } from './assessments.routes.js';
import { examEngineRouter } from './examEngine.routes.js';
import { adminRouter } from './admin.routes.js';
import { gamificationRouter } from './gamification.routes.js';
import { advancedRouter } from './advanced.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/features', featuresRouter);
apiRouter.use('/ai', aiRouter);
apiRouter.use('/config', configRouter);
apiRouter.use('/audit', auditRouter);

// Phase 1 — Student Platform Core
apiRouter.use('/exams', examsRouter);
apiRouter.use('/questions', questionsRouter);
apiRouter.use('/student', studentRouter);
apiRouter.use('/community', communityRouter);

// Phase 2 — Question Bank and CMS
apiRouter.use('/cms', cmsRouter);

// Phase 3 — Quiz and Assessment Management
apiRouter.use('/assessments', assessmentsRouter);

// Phase 4 — Exam Engine and Results
apiRouter.use('/exam-engine', examEngineRouter);

// Phase 6 — Admin Workspace
apiRouter.use('/admin', adminRouter);

// Phase 7 — Gamification and Community Expansion
apiRouter.use('/gamification', gamificationRouter);

// Phase 8 — Advanced Platform Capabilities
apiRouter.use('/advanced', advancedRouter);
