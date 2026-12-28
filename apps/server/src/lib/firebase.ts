import admin from 'firebase-admin';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { env, isFirebaseEnvConfigured } from '../config/env.js';
import { logger } from './logger.js';

let initialized = false;
let authInstance: Auth | null = null;
let firestoreInstance: Firestore | null = null;

export function initFirebaseAdmin(): void {
  if (initialized) return;
  initialized = true;

  if (!isFirebaseEnvConfigured()) {
    logger.warn(
      'Firebase Admin credentials not configured. Server running in foundation bootstrap mode.',
    );
    return;
  }

  try {
    if (admin.apps.length === 0) {
      if (env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: env.FIREBASE_PROJECT_ID,
            clientEmail: env.FIREBASE_CLIENT_EMAIL,
            privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          }),
        });
      } else {
        admin.initializeApp({ credential: admin.credential.applicationDefault() });
      }
    }
    authInstance = admin.auth();
    firestoreInstance = admin.firestore();
    firestoreInstance.settings({
      ignoreUndefinedProperties: true,
      ...(env.FIRESTORE_DATABASE_ID && env.FIRESTORE_DATABASE_ID !== '(default)'
        ? { databaseId: env.FIRESTORE_DATABASE_ID }
        : {}),
    });
    logger.info('Firebase Admin SDK initialized successfully.');
  } catch (err) {
    logger.error('Failed to initialize Firebase Admin SDK.', {
      error: err instanceof Error ? err.message : String(err),
    });
    authInstance = null;
    firestoreInstance = null;
  }
}

export function getFirebaseAuth(): Auth | null {
  return authInstance;
}

export function getFirestoreDb(): Firestore | null {
  return firestoreInstance;
}

export function isFirebaseReady(): boolean {
  return authInstance !== null && firestoreInstance !== null;
}
