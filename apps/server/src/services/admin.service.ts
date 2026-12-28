import crypto from 'node:crypto';
import {
  COLLECTIONS,
  type UserProfile,
  type UserRole,
  type AccountStatus,
} from '@quizom/shared';
import { getFirestoreDb } from '../lib/firebase.js';
import { Errors } from '../lib/errors.js';
import { assessmentService } from './assessment.service.js';
import { aiService } from './ai/ai.service.js';
import { auditService } from './audit.service.js';
import { cmsService } from './cms.service.js';
import { communityService } from './community.service.js';
import { featureService } from './feature.service.js';

export interface NotificationRecord {
  id: string;
  title: string;
  message: string;
  targetExamId?: string;
  createdBy: string;
  createdAt: string;
}

export interface BannerRecord {
  id: string;
  title: string;
  subtitle: string;
  linkUrl?: string;
  position: 'home_top' | 'practice_banner';
  enabled: boolean;
  createdAt: string;
}

const memoryUsers = new Map<string, UserProfile>();
const memoryNotifications = new Map<string, NotificationRecord>([
  [
    'notif-welcome',
    {
      id: 'notif-welcome',
      title: 'Welcome to Quizom',
      message: 'Explore curated examinations, mock tests, and AI learning tools.',
      createdBy: 'system',
      createdAt: '2026-12-28T08:00:00.000Z',
    },
  ],
]);
const memoryBanners = new Map<string, BannerRecord>([
  [
    'ban-phase6',
    {
      id: 'ban-phase6',
      title: 'SSC CGL 2027 Foundation Series Now Live',
      subtitle: 'Attempt the sectional mock test with server-evaluated scoring and detailed solutions.',
      position: 'home_top',
      enabled: true,
      createdAt: '2026-12-28T09:00:00.000Z',
    },
  ],
]);

export const adminService = {
  async getDashboard() {
    const [cms, assessments, aiProviders, features, auditLogs, users, communityPosts] =
      await Promise.all([
        cmsService.getDashboardStats(),
        assessmentService.getDashboardStats(),
        aiService.listProviders(),
        featureService.listAll(),
        auditService.list(10),
        this.listUsers(),
        communityService.countPosts(),
      ]);

    return {
      usersCount: users.length,
      questions: cms.totalQuestions,
      publishedQuestions: cms.byStatus.published,
      pendingReviews: cms.byStatus.submitted_for_review + cms.byStatus.under_review,
      openReports: cms.openReports,
      quizzes: assessments.quizzes.total,
      mockTests: assessments.mockTests.total,
      testSeries: assessments.testSeries.total,
      communityPosts,
      aiProvidersConfigured: aiProviders.length,
      enabledFeatures: features.filter((f) => f.enabled).length,
      totalFeatures: features.length,
      recentAuditLogs: auditLogs,
    };
  },

  async listUsers(): Promise<UserProfile[]> {
    const db = getFirestoreDb();
    if (db) {
      const snap = await db.collection(COLLECTIONS.USERS).get();
      if (!snap.empty) {
        return snap.docs.map((d: { data: () => unknown }) => d.data() as UserProfile);
      }
    }
    return Array.from(memoryUsers.values());
  },

  async updateUserStatus(uid: string, status: AccountStatus): Promise<UserProfile> {
    const db = getFirestoreDb();
    if (db) {
      const ref = db.collection(COLLECTIONS.USERS).doc(uid);
      const snap = await ref.get();
      if (!snap.exists) throw Errors.notFound(`User "${uid}" not found.`);
      const next = { ...(snap.data() as UserProfile), status, updatedAt: new Date().toISOString() };
      await ref.set(next);
      return next;
    }
    const existing = memoryUsers.get(uid);
    if (!existing) throw Errors.notFound(`User "${uid}" not found.`);
    const next = { ...existing, status, updatedAt: new Date().toISOString() };
    memoryUsers.set(uid, next);
    return next;
  },

  async updateUserRoles(uid: string, roles: UserRole[]): Promise<UserProfile> {
    const db = getFirestoreDb();
    if (db) {
      const ref = db.collection(COLLECTIONS.USERS).doc(uid);
      const snap = await ref.get();
      if (!snap.exists) throw Errors.notFound(`User "${uid}" not found.`);
      const next = { ...(snap.data() as UserProfile), roles, updatedAt: new Date().toISOString() };
      await ref.set(next);
      return next;
    }
    const existing = memoryUsers.get(uid);
    if (!existing) throw Errors.notFound(`User "${uid}" not found.`);
    const next = { ...existing, roles, updatedAt: new Date().toISOString() };
    memoryUsers.set(uid, next);
    return next;
  },

  async listNotifications(): Promise<NotificationRecord[]> {
    const db = getFirestoreDb();
    if (db) {
      const snap = await db.collection(COLLECTIONS.NOTIFICATIONS).orderBy('createdAt', 'desc').get();
      if (!snap.empty) return snap.docs.map((d: { data: () => unknown }) => d.data() as NotificationRecord);
    }
    return Array.from(memoryNotifications.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  },

  async createNotification(
    input: { title: string; message: string; targetExamId?: string },
    actorUid: string,
  ): Promise<NotificationRecord> {
    const rec: NotificationRecord = {
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title,
      message: input.message,
      ...(input.targetExamId ? { targetExamId: input.targetExamId } : {}),
      createdBy: actorUid,
      createdAt: new Date().toISOString(),
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.NOTIFICATIONS).doc(rec.id).set(rec);
    else memoryNotifications.set(rec.id, rec);
    return rec;
  },

  async deleteNotification(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.NOTIFICATIONS).doc(id).delete();
    else memoryNotifications.delete(id);
  },

  async listBanners(enabledOnly = false): Promise<BannerRecord[]> {
    const db = getFirestoreDb();
    let list: BannerRecord[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.BANNERS).get();
      if (!snap.empty) list = snap.docs.map((d: { data: () => unknown }) => d.data() as BannerRecord);
    }
    if (list.length === 0) list = Array.from(memoryBanners.values());
    if (enabledOnly) list = list.filter((b) => b.enabled);
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createBanner(input: Omit<BannerRecord, 'id' | 'createdAt'>): Promise<BannerRecord> {
    const rec: BannerRecord = {
      ...input,
      id: `ban-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.BANNERS).doc(rec.id).set(rec);
    else memoryBanners.set(rec.id, rec);
    return rec;
  },

  async toggleBanner(id: string, enabled: boolean): Promise<BannerRecord> {
    const list = await this.listBanners(false);
    const existing = list.find((b) => b.id === id);
    if (!existing) throw Errors.notFound('Banner not found.');
    const next: BannerRecord = { ...existing, enabled };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.BANNERS).doc(id).set(next);
    else memoryBanners.set(id, next);
    return next;
  },

  async deleteBanner(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.BANNERS).doc(id).delete();
    else memoryBanners.delete(id);
  },
};
