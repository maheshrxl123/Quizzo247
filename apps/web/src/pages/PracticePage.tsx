import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ClipboardList,
  PlayCircle,
  XCircle,
} from 'lucide-react';
import type {
  BookmarkItem,
  ExamItem,
  ExamSourceType,
  MistakeItem,
  PracticeCheckResult,
  PracticeQuestion,
  QuestionDifficulty,
} from '@quizom/shared';
import { ExamEngineView } from '../components/exam/ExamEngineView';
import { MockTestsTab } from '../components/practice/MockTestsTab';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Select,
  Skeleton,
  useToast,
} from '../components/ui';

type PracticeTab = 'browse' | 'tests' | 'bookmarks' | 'mistakes';

export function PracticePage({
  initialExamId = '',
  onRequireAuth,
}: {
  initialExamId?: string;
  onRequireAuth: () => void;
}) {
  const { firebaseUser } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<PracticeTab>('browse');
  const [activeExam, setActiveExam] = useState<{
    sourceType: ExamSourceType;
    sourceId: string;
  } | null>(null);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [examId, setExamId] = useState(initialExamId);
  const [difficulty, setDifficulty] = useState<'' | QuestionDifficulty>('');
  const [pyqOnly, setPyqOnly] = useState<'all' | 'true'>('all');
  const [search, setSearch] = useState('');

  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [checkResults, setCheckResults] = useState<Record<string, PracticeCheckResult>>({});
  const [checkingId, setCheckingId] = useState<string | null>(null);

  useEffect(() => {
    setExamId(initialExamId);
  }, [initialExamId]);

  useEffect(() => {
    apiRequest<{ exams: ExamItem[] }>('/api/v1/exams')
      .then((res) => setExams(res.exams))
      .catch(() => undefined);
  }, []);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'browse') {
        const params = new URLSearchParams();
        if (examId) params.set('examId', examId);
        if (difficulty) params.set('difficulty', difficulty);
        if (pyqOnly === 'true') params.set('isPyq', 'true');
        if (search.trim()) params.set('search', search.trim());
        const qs = params.toString();
        const res = await apiRequest<{ questions: PracticeQuestion[] }>(
          `/api/v1/questions${qs ? `?${qs}` : ''}`,
        );
        setQuestions(res.questions);
        if (firebaseUser) {
          const bm = await apiRequest<{ bookmarks: BookmarkItem[] }>('/api/v1/student/bookmarks').catch(
            () => ({ bookmarks: [] }),
          );
          setBookmarks(bm.bookmarks);
        }
      } else if (tab === 'bookmarks') {
        if (!firebaseUser) {
          setBookmarks([]);
          return;
        }
        const res = await apiRequest<{ bookmarks: BookmarkItem[] }>('/api/v1/student/bookmarks');
        setBookmarks(res.bookmarks);
      } else {
        if (!firebaseUser) {
          setMistakes([]);
          return;
        }
        const res = await apiRequest<{ mistakes: MistakeItem[] }>('/api/v1/student/mistakes');
        setMistakes(res.mistakes);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load practice items.');
    } finally {
      setLoading(false);
    }
  }, [tab, examId, difficulty, pyqOnly, search, firebaseUser]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  const bookmarkedIds = new Set(bookmarks.map((b) => b.questionId));

  async function handleCheckAnswer(questionId: string) {
    const selectedOptionId = selectedOptions[questionId];
    if (!selectedOptionId) {
      toast.push('Select an option first.', 'warning');
      return;
    }
    setCheckingId(questionId);
    try {
      const result = await apiRequest<PracticeCheckResult>(
        `/api/v1/questions/${encodeURIComponent(questionId)}/check`,
        {
          method: 'POST',
          body: JSON.stringify({ selectedOptionId }),
        },
      );
      setCheckResults((prev) => ({ ...prev, [questionId]: result }));
      if (result.recordedToMistakes) {
        toast.push('Incorrect answer saved to your Mistake Vault.', 'info');
      }
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not check answer.', 'error');
    } finally {
      setCheckingId(null);
    }
  }

  async function handleToggleBookmark(questionId: string) {
    if (!firebaseUser) {
      toast.push('Sign in to save bookmarks.', 'warning');
      onRequireAuth();
      return;
    }
    try {
      if (bookmarkedIds.has(questionId)) {
        await apiRequest(`/api/v1/student/bookmarks/${encodeURIComponent(questionId)}`, {
          method: 'DELETE',
        });
        setBookmarks((prev) => prev.filter((b) => b.questionId !== questionId));
        toast.push('Bookmark removed.', 'info');
      } else {
        const res = await apiRequest<{ bookmark: BookmarkItem }>('/api/v1/student/bookmarks', {
          method: 'POST',
          body: JSON.stringify({ questionId }),
        });
        setBookmarks((prev) => [res.bookmark, ...prev]);
        toast.push('Saved to Bookmarks.', 'success');
      }
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not update bookmark.', 'error');
    }
  }

  async function handleResolveMistake(questionId: string, resolved: boolean) {
    try {
      await apiRequest(`/api/v1/student/mistakes/${encodeURIComponent(questionId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ resolved }),
      });
      setMistakes((prev) =>
        prev.map((m) => (m.questionId === questionId ? { ...m, resolved } : m)),
      );
      toast.push(resolved ? 'Marked as resolved.' : 'Moved back to active mistakes.', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not update mistake.', 'error');
    }
  }

  function renderQuestionCard(q: PracticeQuestion, extra?: { wrongCount?: number; resolved?: boolean }) {
    const selected = selectedOptions[q.id];
    const result = checkResults[q.id];
    const isBookmarked = bookmarkedIds.has(q.id);
    const examName = exams.find((e) => e.id === q.examId)?.shortName ?? q.examId;

    return (
      <Card key={q.id}>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge label={examName} tone="info" />
              <Badge label={q.subject} tone="neutral" />
              <Badge
                label={q.difficulty}
                tone={q.difficulty === 'easy' ? 'success' : q.difficulty === 'medium' ? 'warning' : 'danger'}
              />
              {q.isPyq && (
                <Badge label={`PYQ${q.pyqYear ? ` ${q.pyqYear}` : ''}`} tone="neutral" />
              )}
              {extra?.wrongCount !== undefined && (
                <Badge label={`Missed ${extra.wrongCount}x`} tone={extra.resolved ? 'success' : 'danger'} />
              )}
            </div>
            <div className="flex items-center gap-1">
              {tab === 'mistakes' && extra && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleResolveMistake(q.id, !extra.resolved)}
                >
                  {extra.resolved ? 'Reopen' : 'Mark Resolved'}
                </Button>
              )}
              <Button
                variant="icon"
                size="sm"
                onClick={() => void handleToggleBookmark(q.id)}
                aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark question'}
                title={isBookmarked ? 'Remove bookmark' : 'Bookmark question'}
              >
                {isBookmarked ? (
                  <BookmarkCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {q.chapter} • {q.topic}
            </p>
            <p className="mt-1.5 text-sm font-medium leading-6 text-slate-900 dark:text-slate-50">
              {q.statement}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {q.options.map((opt) => {
              const isSelected = selected === opt.id;
              const isCorrectOption = result?.correctOptionId === opt.id;
              const isWrongSelection = result && isSelected && !result.isCorrect;

              let style =
                'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-brand-700';
              if (isCorrectOption) {
                style =
                  'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-100';
              } else if (isWrongSelection) {
                style =
                  'border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-100';
              } else if (isSelected) {
                style =
                  'border-brand-500 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-950/60 dark:text-brand-100';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setSelectedOptions((prev) => ({ ...prev, [q.id]: opt.id }))
                  }
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs transition sm:text-sm ${style}`}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current/25 text-[11px] font-semibold uppercase">
                    {opt.id}
                  </span>
                  <span>{opt.text}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="primary"
              size="sm"
              loading={checkingId === q.id}
              onClick={() => void handleCheckAnswer(q.id)}
            >
              Check Answer
            </Button>
            {result && (
              <Badge
                label={result.isCorrect ? 'Correct' : 'Incorrect'}
                tone={result.isCorrect ? 'success' : 'danger'}
                icon={
                  result.isCorrect ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <XCircle className="h-3 w-3" />
                  )
                }
              />
            )}
          </div>

          {result && (
            <Alert tone={result.isCorrect ? 'success' : 'info'} title="Explanation">
              {result.explanation}
            </Alert>
          )}
        </CardContent>
      </Card>
    );
  }

  if (activeExam) {
    return (
      <ExamEngineView
        sourceType={activeExam.sourceType}
        sourceId={activeExam.sourceId}
        onExit={() => setActiveExam(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Practice
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Browse curated questions, take timed Mock Tests &amp; Quizzes, save Bookmarks, and
            revisit your Mistake Vault.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Practice views">
          {[
            { id: 'browse' as const, label: 'Question Browser', icon: ClipboardList },
            { id: 'tests' as const, label: 'Mock Tests & Quizzes', icon: PlayCircle },
            { id: 'bookmarks' as const, label: `Bookmarks (${bookmarks.length})`, icon: Bookmark },
            { id: 'mistakes' as const, label: `Mistake Vault (${mistakes.filter((m) => !m.resolved).length})`, icon: AlertTriangle },
          ].map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              role="tab"
              aria-selected={tab === id}
              variant={tab === id ? 'primary' : 'secondary'}
              size="sm"
              leftIcon={<Icon className="h-3.5 w-3.5" />}
              onClick={() => setTab(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {tab === 'browse' && (
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Search"
              placeholder="Topic, keyword, formula..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select label="Examination" value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">All Examinations</option>
              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.shortName}
                </option>
              ))}
            </Select>
            <Select
              label="Difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as '' | QuestionDifficulty)}
            >
              <option value="">All Levels</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
            <Select
              label="Source"
              value={pyqOnly}
              onChange={(e) => setPyqOnly(e.target.value as 'all' | 'true')}
            >
              <option value="all">All Questions</option>
              <option value="true">PYQs Only</option>
            </Select>
          </CardContent>
        </Card>
      )}

      {error && (
        <Alert tone="warning" title="Unable to load questions">
          {error}
        </Alert>
      )}

      {tab === 'tests' ? (
        <MockTestsTab
          onStartExam={(sourceType, sourceId) => setActiveExam({ sourceType, sourceId })}
        />
      ) : loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : tab === 'browse' ? (
        questions.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No questions match your filters"
            description="Adjust the exam, difficulty, or search keyword to explore available practice questions."
          />
        ) : (
          <div className="space-y-4">{questions.map((q) => renderQuestionCard(q))}</div>
        )
      ) : !firebaseUser ? (
        <EmptyState
          icon={tab === 'bookmarks' ? <Bookmark className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          title={`Sign in to access ${tab === 'bookmarks' ? 'Bookmarks' : 'Mistake Vault'}`}
          description="Your saved questions and incorrect practice history are synced securely to your account."
          action={
            <Button variant="primary" size="sm" onClick={onRequireAuth}>
              Sign In
            </Button>
          }
        />
      ) : tab === 'bookmarks' ? (
        bookmarks.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="h-5 w-5" />}
            title="No bookmarked questions yet"
            description="Tap the bookmark icon on any question in the Question Browser to save it here for quick revision."
          />
        ) : (
          <div className="space-y-4">
            {bookmarks.map((b) => (b.question ? renderQuestionCard(b.question) : null))}
          </div>
        )
      ) : mistakes.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5" />}
          title="Your Mistake Vault is empty"
          description="Any question answered incorrectly while signed in is automatically saved here so you can revise it."
        />
      ) : (
        <div className="space-y-4">
          {mistakes.map((m) =>
            m.question
              ? renderQuestionCard(m.question, { wrongCount: m.wrongCount, resolved: m.resolved })
              : null,
          )}
        </div>
      )}
    </div>
  );
}
