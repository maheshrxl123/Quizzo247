import crypto from 'node:crypto';
import { COLLECTIONS, type AuditLogEntry, type UserRole } from '@quizom/shared';
import { getFirestoreDb } from '../lib/firebase.js';
import { logger } from '../lib/logger.js';

export interface RecordAuditInput {
  actorUid: string;
  actorEmail?: string;
  actorRoles: UserRole[];
  action: string;
  resourceType: string;
  resourceId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  ip?: string;
  requestId?: string;
}

const memoryLogs: AuditLogEntry[] = [];

export const auditService = {
  async record(input: RecordAuditInput): Promise<AuditLogEntry> {
    const entry: AuditLogEntry = {
      id: crypto.randomUUID(),
      actorUid: input.actorUid,
      ...(input.actorEmail ? { actorEmail: input.actorEmail } : {}),
      actorRoles: input.actorRoles,
      action: input.action,
      resourceType: input.resourceType,
      ...(input.resourceId ? { resourceId: input.resourceId } : {}),
      summary: input.summary,
      ...(input.metadata ? { metadata: input.metadata } : {}),
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.requestId ? { requestId: input.requestId } : {}),
      createdAt: new Date().toISOString(),
    };

    logger.info('Audit event recorded', {
      action: entry.action,
      resourceType: entry.resourceType,
      actorUid: entry.actorUid,
    });

    const db = getFirestoreDb();
    if (db) {
      await db.collection(COLLECTIONS.ADMIN_AUDIT_LOGS).doc(entry.id).set(entry);
    } else {
      memoryLogs.unshift(entry);
      if (memoryLogs.length > 200) memoryLogs.pop();
    }
    return entry;
  },

  async list(limit = 50): Promise<AuditLogEntry[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const db = getFirestoreDb();
    if (db) {
      const snap = await db
        .collection(COLLECTIONS.ADMIN_AUDIT_LOGS)
        .orderBy('createdAt', 'desc')
        .limit(safeLimit)
        .get();
      return snap.docs.map((doc: { data: () => unknown }) => doc.data() as AuditLogEntry);
    }
    return memoryLogs.slice(0, safeLimit);
  },
};
