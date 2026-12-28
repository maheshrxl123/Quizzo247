import crypto from 'node:crypto';
import type { UserProfile } from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';
import { adminService } from './admin.service.js';
import { gamificationService } from './gamification.service.js';

export interface BattleRoom {
  id: string;
  title: string;
  quizId: string;
  createdByUid: string;
  createdByName: string;
  participants: Array<{ uid: string; name: string; score?: number }>;
  status: 'open' | 'active' | 'completed';
  createdAt: string;
}

export interface InstitutionRecord {
  id: string;
  name: string;
  code: string;
  contactEmail: string;
  studentCount: number;
  active: boolean;
  createdAt: string;
}

export interface PlanRecord {
  id: string;
  name: string;
  description: string;
  priceInr: number;
  billingCycle: 'monthly' | 'quarterly' | 'yearly';
  active: boolean;
}

export interface CouponRecord {
  id: string;
  code: string;
  discountPercent: number;
  active: boolean;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  uid: string;
  endpoint: string;
  createdAt: string;
}

export const advancedService = {
  async listBattles(): Promise<BattleRoom[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection('battles').orderBy('createdAt', 'desc').get();
    return snap.docs.map((d: { data: () => unknown }) => d.data() as BattleRoom);
  },

  async createBattle(title: string, quizId: string, user: UserProfile): Promise<BattleRoom> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const room: BattleRoom = {
      id: `battle-${crypto.randomUUID().slice(0, 8)}`,
      title,
      quizId,
      createdByUid: user.uid,
      createdByName: user.displayName || user.email,
      participants: [{ uid: user.uid, name: user.displayName || user.email }],
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    await db.collection('battles').doc(room.id).set(room);
    return room;
  },

  async joinBattle(id: string, user: UserProfile): Promise<BattleRoom> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const ref = db.collection('battles').doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound('Battle room not found.');
    const room = snap.data() as BattleRoom;
    if (!room.participants.some((p) => p.uid === user.uid)) {
      room.participants.push({ uid: user.uid, name: user.displayName || user.email });
    }
    if (room.participants.length >= 2) room.status = 'active';
    await ref.set(room);
    return room;
  },

  async listInstitutions(): Promise<InstitutionRecord[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection('institutions').get();
    return snap.docs.map((d: { data: () => unknown }) => d.data() as InstitutionRecord);
  },

  async createInstitution(input: { name: string; code: string; contactEmail: string }): Promise<InstitutionRecord> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const rec: InstitutionRecord = {
      id: `inst-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name,
      code: input.code.toUpperCase(),
      contactEmail: input.contactEmail,
      studentCount: 0,
      active: true,
      createdAt: new Date().toISOString(),
    };
    await db.collection('institutions').doc(rec.id).set(rec);
    return rec;
  },

  async listPlans(activeOnly = false): Promise<PlanRecord[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection('plans').get();
    const all = snap.docs.map((d: { data: () => unknown }) => d.data() as PlanRecord);
    return activeOnly ? all.filter((p: PlanRecord) => p.active) : all;
  },

  async listCoupons(): Promise<CouponRecord[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection('coupons').get();
    return snap.docs.map((d: { data: () => unknown }) => d.data() as CouponRecord);
  },

  async createCoupon(code: string, discountPercent: number): Promise<CouponRecord> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const rec: CouponRecord = {
      id: `cpn-${crypto.randomUUID().slice(0, 8)}`,
      code: code.toUpperCase(),
      discountPercent,
      active: true,
      createdAt: new Date().toISOString(),
    };
    await db.collection('coupons').doc(rec.id).set(rec);
    return rec;
  },

  async registerPushSubscription(uid: string, endpoint: string): Promise<PushSubscriptionRecord> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const rec: PushSubscriptionRecord = {
      uid,
      endpoint,
      createdAt: new Date().toISOString(),
    };
    const key = `${uid}_${crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 12)}`;
    await db.collection('push_subscriptions').doc(key).set(rec);
    return rec;
  },

  async getAnalyticsSummary() {
    const [dash, battles, institutions, plans, coupons, topLearners] = await Promise.all([
      adminService.getDashboard(),
      this.listBattles(),
      this.listInstitutions(),
      this.listPlans(false),
      this.listCoupons(),
      gamificationService.getLeaderboard(),
    ]);
    return {
      platform: dash,
      battlesCount: battles.length,
      institutionsCount: institutions.length,
      plansCount: plans.length,
      couponsCount: coupons.length,
      topLearners: topLearners.slice(0, 5),
      generatedAt: new Date().toISOString(),
    };
  },
};
