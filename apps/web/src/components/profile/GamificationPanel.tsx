import { useCallback, useEffect, useState } from 'react';
import { Award, Flame, ShoppingBag, Trophy } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
  useToast,
} from '../ui';

interface GamificationProfile {
  xp: number;
  level: string;
  nextLevelXp: number;
  streakDays: number;
  testsCompleted: number;
  achievements: Array<{
    id: string;
    title: string;
    description: string;
    xpReward: number;
    unlocked: boolean;
  }>;
}

interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  level: string;
  xp: number;
  streakDays: number;
}

interface StoreItem {
  id: string;
  title: string;
  description: string;
  costXp: number;
}

export function GamificationPanel() {
  const { firebaseUser } = useAuth();
  const toast = useToast();
  const [profile, setProfile] = useState<GamificationProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [store, setStore] = useState<StoreItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [lb, st, gp] = await Promise.all([
        apiRequest<{ entries: LeaderboardEntry[] }>('/api/v1/gamification/leaderboard'),
        apiRequest<{ items: StoreItem[] }>('/api/v1/gamification/store'),
        firebaseUser
          ? apiRequest<{ profile: GamificationProfile }>('/api/v1/gamification/profile').catch(
              () => ({ profile: null }),
            )
          : Promise.resolve({ profile: null }),
      ]);
      setLeaderboard(lb.entries);
      setStore(st.items);
      setProfile(gp.profile);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRedeem(itemId: string) {
    if (!firebaseUser) {
      toast.push('Sign in to redeem XP rewards.', 'warning');
      return;
    }
    try {
      await apiRequest(`/api/v1/gamification/store/${encodeURIComponent(itemId)}/redeem`, {
        method: 'POST',
      });
      toast.push('Reward redeemed!', 'success');
      void load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Unable to redeem reward.', 'error');
    }
  }

  if (loading) {
    return <Skeleton className="h-44 w-full" />;
  }

  return (
    <div className="space-y-6">
      {profile && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs text-slate-500">Level</p>
                <p className="mt-1 text-xl font-bold">{profile.level}</p>
                <p className="text-xs text-slate-400">
                  {profile.xp} / {profile.nextLevelXp} XP
                </p>
              </div>
              <Trophy className="h-6 w-6 text-amber-500" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs text-slate-500">Daily Streak</p>
                <p className="mt-1 text-xl font-bold">{profile.streakDays} day(s)</p>
              </div>
              <Flame className="h-6 w-6 text-orange-500" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs text-slate-500">Achievements</p>
                <p className="mt-1 text-xl font-bold">
                  {profile.achievements.filter((a) => a.unlocked).length} /{' '}
                  {profile.achievements.length}
                </p>
              </div>
              <Award className="h-6 w-6 text-brand-500" />
            </CardContent>
          </Card>
        </div>
      )}

      {profile && (
        <Card>
          <CardHeader>
            <CardTitle>Achievements</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {profile.achievements.map((a) => (
              <div
                key={a.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{a.title}</p>
                  <p className="text-slate-500">{a.description}</p>
                </div>
                <Badge
                  label={a.unlocked ? 'Unlocked' : `+${a.xpReward} XP`}
                  tone={a.unlocked ? 'success' : 'neutral'}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <CardTitle>Leaderboard</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {leaderboard.map((entry) => (
              <div
                key={entry.userId}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-500">#{entry.rank}</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {entry.displayName}
                  </span>
                  <Badge label={entry.level} tone="info" />
                </div>
                <span className="font-semibold">{entry.xp} XP</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-brand-500" />
              <CardTitle>XP Store</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {store.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                  <p className="text-slate-500">{item.description}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleRedeem(item.id)}
                >
                  {item.costXp} XP
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
