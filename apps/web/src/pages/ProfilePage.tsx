import { useEffect, useState, type FormEvent } from 'react';
import { LogOut, ShieldCheck, User } from 'lucide-react';
import type { ExamItem } from '@quizom/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme, type ThemePreference } from '../context/ThemeContext';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  useToast,
} from '../components/ui';
import { GamificationPanel } from '../components/profile/GamificationPanel';

export function ProfilePage({ onRequireAuth }: { onRequireAuth: () => void }) {
  const { firebaseUser, profile, roles, signOut } = useAuth();
  const { preference, setPreference } = useTheme();
  const toast = useToast();
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [targetExamId, setTargetExamId] = useState(profile?.targetExamId ?? '');
  const [targetExamYear, setTargetExamYear] = useState(String(profile?.targetExamYear ?? 2027));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName ?? firebaseUser?.displayName ?? '');
    setTargetExamId(profile?.targetExamId ?? '');
    setTargetExamYear(String(profile?.targetExamYear ?? 2027));
  }, [profile, firebaseUser]);

  useEffect(() => {
    apiRequest<{ exams: ExamItem[] }>('/api/v1/exams')
      .then((res) => setExams(res.exams))
      .catch(() => undefined);
  }, []);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    setSaving(true);
    try {
      await apiRequest('/api/v1/auth/sync-profile', {
        method: 'POST',
        body: JSON.stringify({
          displayName: displayName.trim(),
          targetExamId: targetExamId || undefined,
          targetExamYear: Number(targetExamYear) || 2027,
        }),
      });
      toast.push('Profile preferences updated.', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Profile
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage your personal details, target examination, and appearance preferences.
        </p>
      </div>

      {!firebaseUser ? (
        <EmptyState
          icon={<User className="h-5 w-5" />}
          title="You are browsing as a Guest"
          description="Sign in or create an account to save your target examination, Bookmarks, Mistake Vault, and participate in Community discussions."
          action={
            <Button variant="primary" onClick={onRequireAuth}>
              Sign In / Register
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle>Personal &amp; Examination Preferences</CardTitle>
              <Badge
                label={roles.join(', ')}
                tone="info"
                icon={<ShieldCheck className="h-3 w-3" />}
              />
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <Input label="Email" type="email" value={firebaseUser.email ?? ''} disabled />
                <Input
                  label="Display Name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    label="Target Examination"
                    value={targetExamId}
                    onChange={(e) => setTargetExamId(e.target.value)}
                  >
                    <option value="">Select an examination</option>
                    {exams.map((exam) => (
                      <option key={exam.id} value={exam.id}>
                        {exam.shortName} — {exam.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Target Year"
                    type="number"
                    min={2025}
                    max={2035}
                    value={targetExamYear}
                    onChange={(e) => setTargetExamYear(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="primary" loading={saving}>
                  Save Changes
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Account Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select
                label="Theme"
                value={preference}
                onChange={(e) => setPreference(e.target.value as ThemePreference)}
              >
                <option value="system">Follow Device Theme</option>
                <option value="light">Light Mode</option>
                <option value="dark">Dark Mode</option>
              </Select>
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <Button
                  variant="destructive"
                  size="sm"
                  leftIcon={<LogOut className="h-4 w-4" />}
                  onClick={() => void signOut()}
                  className="w-full"
                >
                  Sign Out
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {!firebaseUser && (
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
          </CardHeader>
          <CardContent className="max-w-xs">
            <Select
              label="Theme"
              value={preference}
              onChange={(e) => setPreference(e.target.value as ThemePreference)}
            >
              <option value="system">Follow Device Theme</option>
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
            </Select>
          </CardContent>
        </Card>
      )}

      <GamificationPanel />
    </div>
  );
}
