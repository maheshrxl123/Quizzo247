import type { NextFunction, Request, Response } from 'express';
import { COLLECTIONS, type UserProfile, type UserRole } from '@quizom/shared';
import { env } from '../config/env.js';
import { Errors } from '../lib/errors.js';
import { getFirebaseAuth, getFirestoreDb } from '../lib/firebase.js';
import { logger } from '../lib/logger.js';

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function resolveUserProfile(
  uid: string,
  email: string,
  displayName?: string,
  photoURL?: string,
): Promise<UserProfile> {
  const db = getFirestoreDb();
  const now = new Date().toISOString();
  const isBootstrapSuperAdmin =
    Boolean(env.ADMIN_BOOTSTRAP_EMAIL) &&
    email.toLowerCase() === env.ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
  const defaultRoles: UserRole[] = isBootstrapSuperAdmin ? ['super_admin'] : ['student'];

  if (!db) {
    return {
      uid,
      email,
      displayName: displayName || email.split('@')[0] || 'User',
      photoURL,
      roles: defaultRoles,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
  }

  const ref = db.collection(COLLECTIONS.USERS).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) {
    const profile: UserProfile = {
      uid,
      email,
      displayName: displayName || email.split('@')[0] || 'Student',
      ...(photoURL ? { photoURL } : {}),
      roles: defaultRoles,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    await ref.set(profile);
    return profile;
  }

  const existing = snap.data() as UserProfile;
  const roles: UserRole[] =
    Array.isArray(existing.roles) && existing.roles.length > 0 ? existing.roles : ['student'];

  return {
    ...existing,
    uid,
    email: existing.email || email,
    roles: isBootstrapSuperAdmin && !roles.includes('super_admin') ? [...roles, 'super_admin'] : roles,
  };
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  const auth = getFirebaseAuth();
  if (!token || !auth) {
    next();
    return;
  }
  try {
    const decoded = await auth.verifyIdToken(token);
    const profile = await resolveUserProfile(decoded.uid, decoded.email ?? '', decoded.name, decoded.picture);
    if (profile.status === 'active') req.user = profile;
  } catch (err) {
    logger.debug('Optional auth token ignored', {
      requestId: req.requestId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    next(Errors.unauthenticated('Missing Authorization Bearer token.'));
    return;
  }
  const auth = getFirebaseAuth();
  if (!auth) {
    next(Errors.databaseUnavailable('Firebase Authentication is not configured on the server.'));
    return;
  }
  try {
    const decoded = await auth.verifyIdToken(token);
    const profile = await resolveUserProfile(decoded.uid, decoded.email ?? '', decoded.name, decoded.picture);
    if (profile.status === 'suspended') {
      next(Errors.forbidden('Your account has been suspended.'));
      return;
    }
    req.user = profile;
    next();
  } catch (err) {
    logger.warn('ID token verification failed', {
      requestId: req.requestId,
      error: err instanceof Error ? err.message : String(err),
    });
    next(Errors.unauthenticated('Invalid or expired authentication token.'));
  }
}
