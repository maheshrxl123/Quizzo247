import { useEffect, useState } from 'react';
import { Clock, History, Layers, PlayCircle } from 'lucide-react';
import type {
  ExamSourceType,
  MockTest,
  Quiz,
  ResultHistoryItem,
  TestSeries,
} from '@quizom/shared';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '../ui';

export function MockTestsTab({
  onStartExam,
}: {
  onStartExam: (sourceType: ExamSourceType, sourceId: string) => void;
}) {
  const { firebaseUser } = useAuth();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [mockTests, setMockTests] = useState<MockTest[]>([]);
  const [series, setSeries] = useState<TestSeries[]>([]);
  const [history, setHistory] = useState<ResultHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      apiRequest<{ quizzes: Quiz[] }>('/api/v1/assessments/public/quizzes'),
      apiRequest<{ mockTests: MockTest[] }>('/api/v1/assessments/public/mock-tests'),
      apiRequest<{ testSeries: TestSeries[] }>('/api/v1/assessments/public/test-series'),
      firebaseUser
        ? apiRequest<{ history: ResultHistoryItem[] }>('/api/v1/exam-engine/history').catch(() => ({
            history: [],
          }))
        : Promise.resolve({ history: [] }),
    ])
      .then(([q, m, s, h]) => {
        if (cancelled) return;
        setQuizzes(q.quizzes);
        setMockTests(m.mockTests);
        setSeries(s.testSeries);
        setHistory(h.history);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load assessments.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <Alert tone="warning" title="Could not load mock tests">
          {error}
        </Alert>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Mock Tests ({mockTests.length})
        </h2>
        {mockTests.length === 0 ? (
          <EmptyState
            title="No published mock tests"
            description="Mock tests published from the CMS will appear here."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {mockTests.map((mt) => (
              <Card key={mt.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge label={mt.category.replace(/_/g, ' ')} tone="info" />
                    <Badge label={`${mt.totalQuestions} Qs`} tone="neutral" />
                    <Badge
                      label={`${mt.durationMinutes} min`}
                      tone="neutral"
                      icon={<Clock className="h-3 w-3" />}
                    />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {mt.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {mt.sections.length} section(s) • Total Marks: {mt.totalMarks}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<PlayCircle className="h-4 w-4" />}
                    onClick={() => onStartExam('mock_test', mt.id)}
                  >
                    Start Mock Test
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Quizzes ({quizzes.length})
        </h2>
        {quizzes.length === 0 ? (
          <EmptyState title="No published quizzes" description="Quizzes published in CMS appear here." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {quizzes.map((quiz) => (
              <Card key={quiz.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge label={quiz.examId} tone="info" />
                    <Badge label={`${quiz.questionIds.length} Qs`} tone="neutral" />
                    <Badge label={`${quiz.durationMinutes} min`} tone="neutral" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {quiz.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      +{quiz.marksPerQuestion} / -{quiz.negativeMarks} • Total Marks: {quiz.totalMarks}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<PlayCircle className="h-4 w-4" />}
                    onClick={() => onStartExam('quiz', quiz.id)}
                  >
                    Start Quiz
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {series.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Test Series ({series.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {series.map((ts) => (
              <Card key={ts.id}>
                <CardContent className="space-y-2 p-5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {ts.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{ts.description}</p>
                  <Badge label={`${ts.mockTestIds.length} mock test(s) • ${ts.examYear}`} tone="neutral" />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {firebaseUser && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              <CardTitle>Result History ({history.length})</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">
                Complete a mock test or quiz to see your server-evaluated result history here.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {history.map((item) => (
                  <div
                    key={item.attemptId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <span className="font-medium text-slate-900 dark:text-white">{item.title}</span>
                    <div className="flex items-center gap-2">
                      <Badge label={`${item.totalScore}/${item.maxMarks} (${item.percentage}%)`} tone="success" />
                      <span className="text-slate-400">
                        {new Date(item.submittedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
