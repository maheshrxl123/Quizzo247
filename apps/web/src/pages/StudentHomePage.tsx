import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  ClipboardList,
  Compass,
  AlertTriangle,
  Megaphone,
  MessageSquare,
  Target,
} from 'lucide-react';
import type { StudentDashboardData } from '@quizom/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
} from '../components/ui';
import type { ActiveView } from '../components/Layout';

export function StudentHomePage({
  onNavigate,
  onSelectExam,
}: {
  onNavigate: (view: ActiveView) => void;
  onSelectExam: (examId: string) => void;
}) {
  const { firebaseUser, profile } = useAuth();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiRequest<StudentDashboardData>('/api/v1/student/dashboard')
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser?.uid]);

  const greetingName = profile?.displayName || firebaseUser?.displayName || 'Aspirant';

  return (
    <div className="space-y-6">
      {/* Welcome & Target Exam */}
      <Card className="p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge label="Student Dashboard" tone="info" />
              {data?.targetExam ? (
                <Badge
                  label={`Target: ${data.targetExam.shortName}`}
                  tone="success"
                  icon={<Target className="h-3 w-3" />}
                />
              ) : (
                <Badge label="No target exam selected" tone="neutral" />
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Welcome back, {greetingName}
            </h1>
            <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              {data?.targetExam
                ? `Continue preparing for ${data.targetExam.name}. Browse questions, bookmark tough items, and review mistakes.`
                : 'Explore the Examination Catalog, practice curated questions, save Bookmarks, and discuss doubts with fellow aspirants.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              rightIcon={<ArrowRight className="h-4 w-4" />}
              onClick={() => {
                if (data?.targetExam) onSelectExam(data.targetExam.id);
                onNavigate('practice');
              }}
            >
              Start Practice
            </Button>
            <Button variant="secondary" onClick={() => onNavigate('exams')}>
              Explore Exams
            </Button>
          </div>
        </div>
      </Card>

      {error && (
        <Alert tone="warning" title="Could not load dashboard">
          {error}
        </Alert>
      )}

      {/* Preparation Summary Stats */}
      <section aria-label="Preparation summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Practice Questions',
            value: data?.stats.availableQuestionsCount ?? 0,
            icon: ClipboardList,
            action: () => onNavigate('practice'),
          },
          {
            label: 'Saved Bookmarks',
            value: data?.stats.bookmarksCount ?? 0,
            icon: Bookmark,
            action: () => onNavigate('practice'),
            hint: firebaseUser ? undefined : 'Sign in to sync',
          },
          {
            label: 'Active Mistakes',
            value: data?.stats.mistakesCount ?? 0,
            icon: AlertTriangle,
            action: () => onNavigate('practice'),
            hint: firebaseUser ? undefined : 'Sign in to track',
          },
          {
            label: 'Community Threads',
            value: data?.stats.communityPostsCount ?? 0,
            icon: MessageSquare,
            action: () => onNavigate('community'),
          },
        ].map(({ label, value, icon: Icon, action, hint }) => (
          <Card
            key={label}
            className="cursor-pointer transition hover:border-brand-300 dark:hover:border-brand-700"
            onClick={action}
          >
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
                {loading ? (
                  <Skeleton className="mt-2 h-7 w-14" />
                ) : (
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
                )}
                {hint && (
                  <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">{hint}</p>
                )}
              </div>
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200"
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Popular Examinations */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              <CardTitle>Popular Examinations</CardTitle>
            </div>
            <Button variant="tertiary" size="sm" onClick={() => onNavigate('exams')}>
              View all
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {(data?.popularExams ?? []).map((exam) => (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => {
                      onSelectExam(exam.id);
                      onNavigate('practice');
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-brand-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-brand-700 dark:hover:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {exam.shortName}
                      </span>
                      <Badge label={exam.categoryLabel} tone="neutral" />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {exam.name}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Announcements & Quick Links */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                <CardTitle>Announcements</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {loading ? (
                <>
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </>
              ) : (
                (data?.announcements ?? []).map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {ann.title}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">
                      {ann.body}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                <CardTitle>Quick Revision</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {(data?.recentResources ?? []).map((res) => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => onNavigate('learn')}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-left text-xs transition hover:border-brand-300 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <span className="truncate pr-2 font-medium text-slate-800 dark:text-slate-100">
                    {res.title}
                  </span>
                  <span className="shrink-0 text-slate-400">{res.readTimeMinutes}m</span>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
