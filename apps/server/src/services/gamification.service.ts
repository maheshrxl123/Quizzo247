import crypto from 'node:crypto';
import { COLLECTIONS, type UserProfile } from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';

export type GamificationLevel = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond';

export interface XPTransaction {
  id: string;
  userId: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  unlocked: boolean;
}

export interface StoreItem {
  id: string;
  title: string;
  description: string;
  costXp: number;
  available: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  level: GamificationLevel;
  xp: number;
  streakDays: number;
}

export interface UserGamificationProfile {
  userId: string;
  displayName: string;
  xp: number;
  level: GamificationLevel;
  nextLevelXp: number;
  streakDays: number;
  testsCompleted: number;
  achievements: AchievementItem[];
  recentTransactions: XPTransaction[];
}

export function computeLevel(xp: number): { level: GamificationLevel; nextLevelXp: number } {
  if (xp >= 2000) return { level: 'Diamond', nextLevelXp: 5000 };
  if (xp >= 1000) return { level: 'Platinum', nextLevelXp: 2000 };
  if (xp >= 500) return { level: 'Gold', nextLevelXp: 1000 };
  if (xp >= 150) return { level: 'Silver', nextLevelXp: 500 };
  return { level: 'Bronze', nextLevelXp: 150 };
}

const STORE_ITEMS: readonly StoreItem[] = [
  {
    id: 'store-profile-badge',
    title: 'Scholar Profile Badge',
    description: 'Unlock the Scholar emblem next to your name in Community discussions.',
    costXp: 100,
    available: true,
  },
  {
    id: 'store-revision-pack',
    title: 'Formula Revision Pack',
    description: 'Unlock downloadable quick-reference formula sheets for Quantitative Aptitude.',
    costXp: 250,
    available: true,
  },
  {
    id: 'store-streak-shield',
    title: 'Streak Shield',
    description: 'Protects your daily preparation streak for one missed day.',
    costXp: 400,
    available: true,
  },
];

interface StoredUserStats {
  userId: string;
  displayName: string;
  xp: number;
  streakDays: number;
  lastActiveDate?: string;
  testsCompleted: number;
  perfectScores: number;
}

const memoryStats = new Map<string, StoredUserStats>([
  ['seed-1', { userId: 'seed-1', displayName: 'Ananya Verma', xp: 1420, streakDays: 12, testsCompleted: 14, perfectScores: 2 }],
  ['seed-2', { userId: 'seed-2', displayName: 'Vikram Singh', xp: 880, streakDays: 7, testsCompleted: 9, perfectScores: 1 }],
  ['seed-3', { userId: 'seed-3', displayName: 'Rohan Kulkarni', xp: 410, streakDays: 4, testsCompleted: 5, perfectScores: 0 }],
]);
const memoryTx: XPTransaction[] = [];

function getOrCreateStats(user: Pick<UserProfile, 'uid' | 'displayName' | 'email'>): StoredUserStats {
  let stats = memoryStats.get(user.uid);
  if (!stats) {
    stats = {
      userId: user.uid,
      displayName: user.displayName || user.email.split('@')[0] || 'Student',
      xp: 0,
      streakDays: 0,
      testsCompleted: 0,
      perfectScores: 0,
    };
    memoryStats.set(user.uid, stats);
  }
  return stats;
}

export const gamificationService = {
  async awardXp(
    user: Pick<UserProfile, 'uid' | 'displayName' | 'email'>,
    amount: number,
    reason: string,
    opts?: { completedTest?: boolean; isPerfectScore?: boolean },
  ): Promise<XPTransaction> {
    const stats = getOrCreateStats(user);
    const today = new Date().toISOString().slice(0, 10);

    if (stats.lastActiveDate !== today) {
      stats.streakDays += 1;
      stats.lastActiveDate = today;
    }
    stats.xp = Math.max(0, stats.xp + amount);
    if (opts?.completedTest) stats.testsCompleted += 1;
    if (opts?.isPerfectScore) stats.perfectScores += 1;

    const tx: XPTransaction = {
      id: `xp-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.uid,
      amount,
      reason,
      createdAt: new Date().toISOString(),
    };
    memoryTx.unshift(tx);
    if (memoryTx.length > 500) memoryTx.pop();

    const db = getFirestoreDb();
    if (db) {
      await db.collection(COLLECTIONS.XP_TRANSACTIONS).doc(tx.id).set(tx).catch(() => undefined);
    }
    return tx;
  },

  async getProfile(user: UserProfile): Promise<UserGamificationProfile> {
    const stats = getOrCreateStats(user);
    const { level, nextLevelXp } = computeLevel(stats.xp);
    const achievements: AchievementItem[] = [
      {
        id: 'ach-first-test',
        title: 'First Test Completed',
        description: 'Submit your first mock test or quiz.',
        xpReward: 50,
        unlocked: stats.testsCompleted >= 1,
      },
      {
        id: 'ach-streak-7',
        title: 'Seven-Day Streak',
        description: 'Practice for 7 consecutive days.',
        xpReward: 100,
        unlocked: stats.streakDays >= 7,
      },
      {
        id: 'ach-10-tests',
        title: '10 Tests Completed',
        description: 'Complete 10 full or sectional assessments.',
        xpReward: 200,
        unlocked: stats.testsCompleted >= 10,
      },
      {
        id: 'ach-perfect',
        title: 'Perfect Score',
        description: 'Score 100% on any published assessment.',
        xpReward: 150,
        unlocked: stats.perfectScores >= 1,
      },
    ];

    return {
      userId: user.uid,
      displayName: stats.displayName,
      xp: stats.xp,
      level,
      nextLevelXp,
      streakDays: stats.streakDays,
      testsCompleted: stats.testsCompleted,
      achievements,
      recentTransactions: memoryTx.filter((t) => t.userId === user.uid).slice(0, 10),
    };
  },

  getLeaderboard(): LeaderboardEntry[] {
    return Array.from(memoryStats.values())
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 10)
      .map((s, idx) => ({
        rank: idx + 1,
        userId: s.userId,
        displayName: s.displayName,
        level: computeLevel(s.xp).level,
        xp: s.xp,
        streakDays: s.streakDays,
      }));
  },

  listStoreItems(): readonly StoreItem[] {
    return STORE_ITEMS;
  },

  async redeemStoreItem(user: UserProfile, itemId: string): Promise<{ remainingXp: number; item: StoreItem }> {
    const item = STORE_ITEMS.find((i) => i.id === itemId && i.available);
    if (!item) throw Errors.notFound('Store item not found.');

    const stats = getOrCreateStats(user);
    if (stats.xp < item.costXp) {
      throw Errors.conflict(`Insufficient XP. Need ${item.costXp} XP, you have ${stats.xp} XP.`);
    }

    await this.awardXp(user, -item.costXp, `Redeemed: ${item.title}`);
    return { remainingXp: stats.xp, item };
  },
};
