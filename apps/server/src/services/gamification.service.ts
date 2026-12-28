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

interface StoredUserStats {
  userId: string;
  displayName: string;
  xp: number;
  streakDays: number;
  lastActiveDate?: string;
  testsCompleted: number;
  perfectScores: number;
}

export const gamificationService = {
  async awardXp(
    user: Pick<UserProfile, 'uid' | 'displayName' | 'email'>,
    amount: number,
    reason: string,
    opts?: { completedTest?: boolean; isPerfectScore?: boolean },
  ): Promise<XPTransaction> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const statsRef = db.collection(COLLECTIONS.LEADERBOARD_ENTRIES).doc(user.uid);
    const snap = await statsRef.get();
    const prev: StoredUserStats = snap.exists
      ? (snap.data() as StoredUserStats)
      : {
          userId: user.uid,
          displayName: user.displayName || user.email.split('@')[0] || 'Student',
          xp: 0,
          streakDays: 0,
          testsCompleted: 0,
          perfectScores: 0,
        };

    const today = new Date().toISOString().slice(0, 10);
    const nextStats: StoredUserStats = {
      ...prev,
      displayName: user.displayName || prev.displayName,
      xp: Math.max(0, prev.xp + amount),
      streakDays: prev.lastActiveDate !== today ? prev.streakDays + 1 : prev.streakDays,
      lastActiveDate: today,
      testsCompleted: prev.testsCompleted + (opts?.completedTest ? 1 : 0),
      perfectScores: prev.perfectScores + (opts?.isPerfectScore ? 1 : 0),
    };

    const tx: XPTransaction = {
      id: `xp-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.uid,
      amount,
      reason,
      createdAt: new Date().toISOString(),
    };

    await Promise.all([
      statsRef.set(nextStats),
      db.collection(COLLECTIONS.XP_TRANSACTIONS).doc(tx.id).set(tx),
    ]);
    return tx;
  },

  async getProfile(user: UserProfile): Promise<UserGamificationProfile> {
    const db = getFirestoreDb();
    let stats: StoredUserStats = {
      userId: user.uid,
      displayName: user.displayName || user.email.split('@')[0] || 'Student',
      xp: 0,
      streakDays: 0,
      testsCompleted: 0,
      perfectScores: 0,
    };
    let recentTransactions: XPTransaction[] = [];

    if (db) {
      const [statsSnap, txSnap] = await Promise.all([
        db.collection(COLLECTIONS.LEADERBOARD_ENTRIES).doc(user.uid).get(),
        db
          .collection(COLLECTIONS.XP_TRANSACTIONS)
          .where('userId', '==', user.uid)
          .orderBy('createdAt', 'desc')
          .limit(10)
          .get()
          .catch(() => null),
      ]);
      if (statsSnap.exists) stats = statsSnap.data() as StoredUserStats;
      if (txSnap) recentTransactions = txSnap.docs.map((d: { data: () => unknown }) => d.data() as XPTransaction);
    }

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
      recentTransactions,
    };
  },

  async getLeaderboard(): Promise<LeaderboardEntry[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db
      .collection(COLLECTIONS.LEADERBOARD_ENTRIES)
      .orderBy('xp', 'desc')
      .limit(10)
      .get();
    return snap.docs.map((d: { data: () => unknown }, idx: number) => {
      const s = d.data() as StoredUserStats;
      return {
        rank: idx + 1,
        userId: s.userId,
        displayName: s.displayName,
        level: computeLevel(s.xp).level,
        xp: s.xp,
        streakDays: s.streakDays,
      };
    });
  },

  async listStoreItems(): Promise<StoreItem[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.STORE_ITEMS).where('available', '==', true).get();
    return snap.docs.map((d: { data: () => unknown }) => d.data() as StoreItem);
  },

  async redeemStoreItem(user: UserProfile, itemId: string): Promise<{ remainingXp: number; item: StoreItem }> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const itemSnap = await db.collection(COLLECTIONS.STORE_ITEMS).doc(itemId).get();
    if (!itemSnap.exists) throw Errors.notFound('Store item not found.');
    const item = itemSnap.data() as StoreItem;
    if (!item.available) throw Errors.conflict('Store item is not currently available.');

    const statsSnap = await db.collection(COLLECTIONS.LEADERBOARD_ENTRIES).doc(user.uid).get();
    const currentXp = statsSnap.exists ? ((statsSnap.data() as StoredUserStats).xp ?? 0) : 0;
    if (currentXp < item.costXp) {
      throw Errors.conflict(`Insufficient XP. Need ${item.costXp} XP, you have ${currentXp} XP.`);
    }

    await this.awardXp(user, -item.costXp, `Redeemed: ${item.title}`);
    await db.collection(COLLECTIONS.STORE_REDEMPTIONS).add({
      userId: user.uid,
      itemId: item.id,
      costXp: item.costXp,
      redeemedAt: new Date().toISOString(),
    });
    return { remainingXp: currentXp - item.costXp, item };
  },
};
