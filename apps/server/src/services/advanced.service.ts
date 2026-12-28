import crypto from 'node:crypto';
import type { UserProfile } from '@quizom/shared';
import { Errors } from '../lib/errors.js';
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

const memoryBattles = new Map<string, BattleRoom>([
  [
    'battle-ssc-1',
    {
      id: 'battle-ssc-1',
      title: 'SSC CGL Speed Challenge',
      quizId: 'quiz-ssc-cgl-starter',
      createdByUid: 'seed-1',
      createdByName: 'Ananya Verma',
      participants: [{ uid: 'seed-1', name: 'Ananya Verma', score: 6 }],
      status: 'open',
      createdAt: '2026-12-28T10:00:00.000Z',
    },
  ],
]);

const memoryInstitutions = new Map<string, InstitutionRecord>([
  [
    'inst-demo',
    {
      id: 'inst-demo',
      name: 'Apex Competitive Academy',
      code: 'APEX2027',
      contactEmail: 'admin@apexacademy.example',
      studentCount: 120,
      active: true,
      createdAt: '2026-12-25T09:00:00.000Z',
    },
  ],
]);

const memoryPlans = new Map<string, PlanRecord>([
  [
    'plan-free',
    {
      id: 'plan-free',
      name: 'Free Aspirant',
      description: 'Access public practice questions, daily quizzes, and community discussions.',
      priceInr: 0,
      billingCycle: 'monthly',
      active: true,
    },
  ],
  [
    'plan-pro',
    {
      id: 'plan-pro',
      name: 'Pro Series (Infrastructure Ready)',
      description: 'Reserved plan configuration for future payment gateway integration.',
      priceInr: 299,
      billingCycle: 'monthly',
      active: false,
    },
  ],
]);

const memoryCoupons = new Map<string, CouponRecord>();
const memoryPushSubs = new Map<string, PushSubscriptionRecord>();

export const advancedService = {
  // --------- Battles ---------
  listBattles(): BattleRoom[] {
    return Array.from(memoryBattles.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  },

  createBattle(title: string, quizId: string, user: UserProfile): BattleRoom {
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
    memoryBattles.set(room.id, room);
    return room;
  },

  joinBattle(id: string, user: UserProfile): BattleRoom {
    const room = memoryBattles.get(id);
    if (!room) throw Errors.notFound('Battle room not found.');
    if (!room.participants.some((p) => p.uid === user.uid)) {
      room.participants.push({ uid: user.uid, name: user.displayName || user.email });
    }
    if (room.participants.length >= 2) room.status = 'active';
    return room;
  },

  // --------- Institutions ---------
  listInstitutions(): InstitutionRecord[] {
    return Array.from(memoryInstitutions.values());
  },

  createInstitution(input: { name: string; code: string; contactEmail: string }): InstitutionRecord {
    const rec: InstitutionRecord = {
      id: `inst-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name,
      code: input.code.toUpperCase(),
      contactEmail: input.contactEmail,
      studentCount: 0,
      active: true,
      createdAt: new Date().toISOString(),
    };
    memoryInstitutions.set(rec.id, rec);
    return rec;
  },

  // --------- Subscriptions & Coupons (Infrastructure Only) ---------
  listPlans(activeOnly = false): PlanRecord[] {
    const all = Array.from(memoryPlans.values());
    return activeOnly ? all.filter((p) => p.active) : all;
  },

  listCoupons(): CouponRecord[] {
    return Array.from(memoryCoupons.values());
  },

  createCoupon(code: string, discountPercent: number): CouponRecord {
    const rec: CouponRecord = {
      id: `cpn-${crypto.randomUUID().slice(0, 8)}`,
      code: code.toUpperCase(),
      discountPercent,
      active: true,
      createdAt: new Date().toISOString(),
    };
    memoryCoupons.set(rec.id, rec);
    return rec;
  },

  // --------- Push Subscriptions ---------
  registerPushSubscription(uid: string, endpoint: string): PushSubscriptionRecord {
    const rec: PushSubscriptionRecord = {
      uid,
      endpoint,
      createdAt: new Date().toISOString(),
    };
    memoryPushSubs.set(`${uid}_${crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 12)}`, rec);
    return rec;
  },

  // --------- Advanced Analytics ---------
  async getAnalyticsSummary() {
    const dash = await adminService.getDashboard();
    return {
      platform: dash,
      battlesCount: memoryBattles.size,
      institutionsCount: memoryInstitutions.size,
      plansCount: memoryPlans.size,
      couponsCount: memoryCoupons.size,
      pushSubscriptionsCount: memoryPushSubs.size,
      topLearners: gamificationService.getLeaderboard().slice(0, 5),
      generatedAt: new Date().toISOString(),
    };
  },
};
