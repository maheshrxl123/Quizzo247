import admin from 'firebase-admin';
import type { Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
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
      'Firebase Admin credentials missing (set FIREBASE_SERVICE_ACCOUNT_JSON, GOOGLE_APPLICATION_CREDENTIALS, or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY). Cloud Firestore cannot connect on the server without Admin credentials.',
    );
    return;
  }

  try {
    let app: admin.app.App;
    if (admin.apps.length > 0 && admin.apps[0]) {
      app = admin.apps[0];
    } else if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      const parsed = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as admin.ServiceAccount;
      app = admin.initializeApp({
        credential: admin.credential.cert(parsed),
        projectId: env.FIREBASE_PROJECT_ID || parsed.projectId,
      });
    } else if (env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
      app = admin.initializeApp({
        credential: admin.credential.cert({
          projectId: env.FIREBASE_PROJECT_ID,
          clientEmail: env.FIREBASE_CLIENT_EMAIL,
          privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
        projectId: env.FIREBASE_PROJECT_ID,
      });
    } else {
      app = admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        ...(env.FIREBASE_PROJECT_ID ? { projectId: env.FIREBASE_PROJECT_ID } : {}),
      });
    }

    authInstance = admin.auth(app);

    const dbId = (env.FIRESTORE_DATABASE_ID || '(default)').trim();
    firestoreInstance =
      dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
    firestoreInstance.settings({ ignoreUndefinedProperties: true });

    logger.info('Firebase Admin SDK & Cloud Firestore initialized successfully.', {
      projectId: env.FIREBASE_PROJECT_ID || app.options.projectId,
      databaseId: dbId || '(default)',
    });
  } catch (err) {
    logger.error('Failed to initialize Firebase Admin SDK / Cloud Firestore.', {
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
