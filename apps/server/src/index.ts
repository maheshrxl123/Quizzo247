import { createApp } from './app.js';
import { env } from './config/env.js';
import { initFirebaseAdmin } from './lib/firebase.js';
import { logger } from './lib/logger.js';

initFirebaseAdmin();

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info('Quizom API server started', { port: env.PORT, env: env.NODE_ENV, phase: 'Phase 0' });
});

function shutdown(signal: string) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
