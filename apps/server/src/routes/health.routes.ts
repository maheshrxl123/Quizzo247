import { Router } from 'express';
import type { HealthStatus } from '@quizom/shared';
import { getFirebaseAuth, getFirestoreDb, isFirebaseReady } from '../lib/firebase.js';
import { sendSuccess } from '../lib/response.js';
import { aiService } from '../services/ai/ai.service.js';

export const healthRouter = Router();

healthRouter.get('/', async (req, res, next) => {
  try {
    const health: HealthStatus = {
      status: isFirebaseReady() ? 'ok' : 'degraded',
      service: 'quizom-api',
      version: '0.1.0',
      phase: 'Phase 0 — Foundation & Core Architecture',
      uptimeSeconds: Math.floor(process.uptime()),
      firebase: {
        configured: isFirebaseReady(),
        authAvailable: getFirebaseAuth() !== null,
        firestoreAvailable: getFirestoreDb() !== null,
      },
      ai: {
        registeredAdapters: aiService.getRegisteredAdapters().map((a) => a.type),
        configuredProviders: await aiService.getProviderCount(),
      },
      timestamp: new Date().toISOString(),
    };
    sendSuccess(req, res, health);
  } catch (err) {
    next(err);
  }
});
