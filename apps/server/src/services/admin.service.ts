import crypto from 'node:crypto';
import {
  COLLECTIONS,
  type AccountStatus,
  type UserProfile,
  type UserRole,
} from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';
import { aiService } from './ai/ai.service.js';
import { assessmentService } from './assessment.service.js';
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
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.USERS).get();
    return snap.docs.map((d: { data: () => unknown }) => d.data() as UserProfile);
  },

  async updateUserStatus(uid: string, status: AccountStatus): Promise<UserProfile> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const ref = db.collection(COLLECTIONS.USERS).doc(uid);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound(`User "${uid}" not found.`);
    const next = { ...(snap.data() as UserProfile), status, updatedAt: new Date().toISOString() };
    await ref.set(next);
    return next;
  },

  async updateUserRoles(uid: string, roles: UserRole[]): Promise<UserProfile> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const ref = db.collection(COLLECTIONS.USERS).doc(uid);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound(`User "${uid}" not found.`);
    const next = { ...(snap.data() as UserProfile), roles, updatedAt: new Date().toISOString() };
    await ref.set(next);
    return next;
  },

  async listNotifications(): Promise<NotificationRecord[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.NOTIFICATIONS).orderBy('createdAt', 'desc').get();
    return snap.docs.map((d: { data: () => unknown }) => d.data() as NotificationRecord);
  },

  async createNotification(
    input: { title: string; message: string; targetExamId?: string },
    actorUid: string,
  ): Promise<NotificationRecord> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const rec: NotificationRecord = {
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title,
      message: input.message,
      ...(input.targetExamId ? { targetExamId: input.targetExamId } : {}),
      createdBy: actorUid,
      createdAt: new Date().toISOString(),
    };
    await db.collection(COLLECTIONS.NOTIFICATIONS).doc(rec.id).set(rec);
    return rec;
  },

  async deleteNotification(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    await db.collection(COLLECTIONS.NOTIFICATIONS).doc(id).delete();
  },

  async listBanners(enabledOnly = false): Promise<BannerRecord[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.BANNERS).get();
    let list = snap.docs.map((d: { data: () => unknown }) => d.data() as BannerRecord);
    if (enabledOnly) list = list.filter((b: BannerRecord) => b.enabled);
    return list.sort((a: BannerRecord, b: BannerRecord) => b.createdAt.localeCompare(a.createdAt));
  },

  async createBanner(input: Omit<BannerRecord, 'id' | 'createdAt'>): Promise<BannerRecord> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const rec: BannerRecord = {
      ...input,
      id: `ban-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    await db.collection(COLLECTIONS.BANNERS).doc(rec.id).set(rec);
    return rec;
  },

  async toggleBanner(id: string, enabled: boolean): Promise<BannerRecord> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const ref = db.collection(COLLECTIONS.BANNERS).doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound('Banner not found.');
    const next: BannerRecord = { ...(snap.data() as BannerRecord), enabled };
    await ref.set(next);
    return next;
  },

  async deleteBanner(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    await db.collection(COLLECTIONS.BANNERS).doc(id).delete();
  },
};
