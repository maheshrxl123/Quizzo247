import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Flag,
  LogOut,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  getPaletteState,
  type ExamAttemptAnswer,
  type ExamAttemptSession,
  type ExamResult,
  type ExamSourceType,
  type PaletteState,
} from '@quizom/shared';
import { apiRequest } from '../../lib/api';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Modal,
  useToast,
} from '../ui';

type Stage = 'instructions' | 'countdown' | 'exam' | 'result';

const PALETTE_STYLES: Record<PaletteState, string> = {
  not_visited:
    'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
  not_answered:
    'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200',
  answered:
    'border-emerald-500 bg-emerald-500 text-white dark:border-emerald-600 dark:bg-emerald-600',
  marked_for_review:
    'border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-200',
  answered_and_marked:
    'border-brand-600 bg-brand-600 text-white ring-2 ring-amber-400 dark:border-brand-500',
};

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ExamEngineView({
  sourceType,
  sourceId,
  onExit,
}: {
  sourceType: ExamSourceType;
  sourceId: string;
  onExit: () => void;
}) {
  const toast = useToast();
  const [stage, setStage] = useState<Stage>('instructions');
  const [session, setSession] = useState<ExamAttemptSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, ExamAttemptAnswer>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [showSolutions, setShowSolutions] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const startSession = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<{ session: ExamAttemptSession }>('/api/v1/exam-engine/attempts', {
        method: 'POST',
        body: JSON.stringify({ sourceType, sourceId }),
      });
      setSession(res.session);
      setAnswers(res.session.answers);
      setCurrentIndex(0);
      setRemainingSeconds(res.session.durationMinutes * 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start examination.');
    }
  }, [sourceType, sourceId]);

  useEffect(() => {
    void startSession();
  }, [startSession]);

  // Countdown transition into full-screen exam
  useEffect(() => {
    if (stage !== 'countdown') return;
    if (countdown <= 0) {
      setStage('exam');
      document.documentElement.requestFullscreen?.().catch(() => undefined);
      return;
    }
    const timer = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [stage, countdown]);

  const handleSubmit = useCallback(async () => {
    if (!session || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ result: ExamResult }>(
        `/api/v1/exam-engine/attempts/${encodeURIComponent(session.id)}/submit`,
        { method: 'POST' },
      );
      setResult(res.result);
      setStage('result');
      setSubmitModalOpen(false);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
      toast.push('Assessment submitted and evaluated on server.', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }, [session, submitting, toast]);

  // Live exam timer
  useEffect(() => {
    if (stage !== 'exam') return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [stage, handleSubmit]);

  const currentQuestion = session?.questions[currentIndex] ?? null;
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;

  async function persistAnswer(
    questionId: string,
    patch: { selectedOptionId?: string | null; markedForReview?: boolean; visited?: boolean },
  ) {
    if (!session) return;
    setAnswers((prev) => {
      const existing = prev[questionId] ?? {
        questionId,
        sectionId: currentQuestion?.sectionId ?? 'main',
        markedForReview: false,
        visited: true,
        timeSpentSeconds: 0,
      };
      return {
        ...prev,
        [questionId]: {
          ...existing,
          visited: patch.visited ?? true,
          ...(patch.markedForReview !== undefined ? { markedForReview: patch.markedForReview } : {}),
          ...(patch.selectedOptionId === null
            ? { selectedOptionId: undefined }
            : patch.selectedOptionId !== undefined
              ? { selectedOptionId: patch.selectedOptionId }
              : {}),
        },
      };
    });

    setSaving(true);
    try {
      await apiRequest(`/api/v1/exam-engine/attempts/${encodeURIComponent(session.id)}/answer`, {
        method: 'PATCH',
        body: JSON.stringify({ questionId, ...patch }),
      });
    } catch {
      // Keep local state; user can retry or submit
    } finally {
      setSaving(false);
    }
  }

  function jumpToQuestion(idx: number) {
    if (!session || idx < 0 || idx >= session.questions.length) return;
    setCurrentIndex(idx);
    const target = session.questions[idx];
    if (!answers[target.id]?.visited) {
      void persistAnswer(target.id, { visited: true });
    }
  }

  const paletteCounts = useMemo(() => {
    const counts = { answered: 0, marked: 0, notAnswered: 0, notVisited: 0 };
    for (const q of session?.questions ?? []) {
      const st = getPaletteState(answers[q.id]);
      if (st === 'answered') counts.answered += 1;
      else if (st === 'marked_for_review' || st === 'answered_and_marked') counts.marked += 1;
      else if (st === 'not_answered') counts.notAnswered += 1;
      else counts.notVisited += 1;
    }
    return counts;
  }, [session, answers]);

  function downloadResultJson() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quizom-result-${result.attemptId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Alert tone="error" title="Could not start assessment">
          {error}
        </Alert>
        <Button variant="secondary" onClick={onExit}>
          Back to Practice
        </Button>
      </div>
    );
  }

  if (!session) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-slate-500">
          Preparing examination session...
        </CardContent>
      </Card>
    );
  }

  // Stage 1 — Instructions
  if (stage === 'instructions') {
    return (
      <Card className="mx-auto max-w-3xl">
        <CardHeader>
          <div>
            <Badge label={sourceType === 'mock_test' ? 'Mock Test' : 'Quiz'} tone="info" />
            <CardTitle className="mt-2 text-xl">{session.title}</CardTitle>
          </div>
          <Button variant="secondary" size="sm" onClick={onExit}>
            Cancel
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs text-slate-500">Total Questions</p>
              <p className="text-xl font-bold">{session.totalQuestions}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs text-slate-500">Total Marks</p>
              <p className="text-xl font-bold">{session.totalMarks}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs text-slate-500">Duration</p>
              <p className="text-xl font-bold">{session.durationMinutes} min</p>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sections &amp; Marking Scheme
            </h3>
            <div className="space-y-2 text-xs">
              {session.sections.map((sec) => (
                <div
                  key={sec.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                >
                  <span className="font-medium">{sec.name}</span>
                  <span className="text-slate-500">
                    {sec.questionCount} Qs • +{sec.marksPerQuestion} / -{sec.negativeMarks}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <Alert tone="info" title="General Instructions">
            {session.instructions} Correct answers are never sent to your browser before submission;
            evaluation happens securely on the server.
          </Alert>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onExit}>
              Back
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setCountdown(3);
                setStage('countdown');
              }}
            >
              Start Examination
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Stage 2 — Countdown
  if (stage === 'countdown') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Card className="w-full max-w-md text-center">
          <CardContent className="space-y-4 p-8">
            <p className="text-xs font-medium uppercase tracking-widest text-slate-500">
              Starting Examination
            </p>
            <h2 className="text-lg font-semibold">{session.title}</h2>
            <p className="text-6xl font-bold text-brand-600 dark:text-brand-400">{countdown}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setStage('instructions')}
            >
              Cancel
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Stage 4 — Result Dashboard
  if (stage === 'result' && result) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div>
              <Badge label="Server-Evaluated Result" tone="success" />
              <CardTitle className="mt-2 text-2xl">{result.title}</CardTitle>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={downloadResultJson}>
                Download Report
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={() => {
                  setResult(null);
                  setStage('instructions');
                  void startSession();
                }}
              >
                Reattempt
              </Button>
              <Button variant="primary" size="sm" onClick={onExit}>
                Done
              </Button>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Score', value: `${result.totalScore} / ${result.maxMarks}` },
              { label: 'Percentage', value: `${result.percentage}%` },
              { label: 'Accuracy', value: `${result.accuracy}%` },
              { label: 'Correct / Incorrect', value: `${result.correct} / ${result.incorrect}` },
              { label: 'Time Taken', value: formatTime(result.timeTakenSeconds) },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
              >
                <p className="text-xs text-slate-500">{m.label}</p>
                <p className="mt-1 text-lg font-bold">{m.value}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Section-Wise Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {result.sectionResults.map((s) => (
                <div
                  key={s.sectionId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                >
                  <span className="font-semibold">{s.name}</span>
                  <span>
                    {s.score}/{s.maxMarks} ({s.correct}✓ {s.incorrect}✗ {s.unattempted}–)
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Subject-Wise Accuracy</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {result.subjectPerformance.map((sp) => (
                <div key={sp.subject} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium">{sp.subject}</span>
                    <span>{sp.accuracy}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-brand-600 dark:bg-brand-500"
                      style={{ width: `${Math.min(100, Math.max(0, sp.accuracy))}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Detailed Solutions ({result.solutions.length})</CardTitle>
            <Button variant="secondary" size="sm" onClick={() => setShowSolutions((v) => !v)}>
              {showSolutions ? 'Hide Solutions' : 'Show Solutions'}
            </Button>
          </CardHeader>
          {showSolutions && (
            <CardContent className="space-y-3">
              {result.solutions.map((sol, idx) => (
                <div
                  key={sol.questionId}
                  className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge label={`Q${idx + 1}`} tone="neutral" />
                      <Badge label={sol.subject} tone="info" />
                      <Badge
                        label={`${sol.marksAwarded >= 0 ? '+' : ''}${sol.marksAwarded}`}
                        tone={sol.isCorrect ? 'success' : sol.selectedOptionId ? 'danger' : 'neutral'}
                      />
                    </div>
                    {sol.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : sol.selectedOptionId ? (
                      <XCircle className="h-4 w-4 text-rose-500" />
                    ) : null}
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{sol.statement}</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Your Answer:{' '}
                    <strong className="uppercase">{sol.selectedOptionId ?? 'Unattempted'}</strong> •
                    Correct Answer: <strong className="uppercase">{sol.correctOptionId}</strong>
                  </p>
                  <Alert tone="info" title="Explanation">
                    {sol.explanation}
                  </Alert>
                </div>
              ))}
            </CardContent>
          )}
        </Card>
      </div>
    );
  }

  // Stage 3 — Full-Screen Exam Engine
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">{session.title}</h1>
            <p className="text-xs text-slate-500">
              {saving ? 'Autosaving...' : 'All changes saved'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              label={formatTime(remainingSeconds)}
              tone={remainingSeconds < 120 ? 'danger' : 'info'}
              icon={<Clock className="h-3.5 w-3.5" />}
            />
            <Button variant="secondary" size="sm" leftIcon={<LogOut className="h-3.5 w-3.5" />} onClick={() => setExitModalOpen(true)}>
              Exit
            </Button>
            <Button variant="primary" size="sm" onClick={() => setSubmitModalOpen(true)}>
              Submit
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-4">
        {/* Question Canvas */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-1.5">
              {session.sections.map((sec) => {
                const firstIdx = session.questions.findIndex((q) => q.sectionId === sec.id);
                const active = currentQuestion?.sectionId === sec.id;
                return (
                  <Button
                    key={sec.id}
                    variant={active ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => jumpToQuestion(firstIdx)}
                  >
                    {sec.name}
                  </Button>
                );
              })}
            </div>
            {currentQuestion && (
              <Badge label={`+${currentQuestion.marks} / -${currentQuestion.negativeMarks}`} tone="neutral" />
            )}
          </CardHeader>

          {currentQuestion && (
            <CardContent className="space-y-5">
              <div>
                <p className="text-xs text-slate-500">
                  Question {currentIndex + 1} of {session.totalQuestions} • {currentQuestion.subject}
                </p>
                <p className="mt-2 text-base font-medium leading-7 text-slate-900 dark:text-white">
                  {currentQuestion.statement}
                </p>
              </div>

              <div className="space-y-2.5">
                {currentQuestion.options.map((opt) => {
                  const selected = currentAnswer?.selectedOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void persistAnswer(currentQuestion.id, { selectedOptionId: opt.id })}
                      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                        selected
                          ? 'border-brand-500 bg-brand-50 text-brand-900 dark:border-brand-400 dark:bg-brand-950/60 dark:text-brand-100'
                          : 'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-800 dark:bg-slate-950/60'
                      }`}
                    >
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current/30 text-xs font-semibold uppercase">
                        {opt.id}
                      </span>
                      <span>{opt.text}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void persistAnswer(currentQuestion.id, { selectedOptionId: null })}
                  >
                    Clear Response
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Flag className="h-3.5 w-3.5" />}
                    onClick={() =>
                      void persistAnswer(currentQuestion.id, {
                        markedForReview: !currentAnswer?.markedForReview,
                      })
                    }
                  >
                    {currentAnswer?.markedForReview ? 'Unmark Review' : 'Mark for Review'}
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentIndex === 0}
                    onClick={() => jumpToQuestion(currentIndex - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      if (currentIndex < session.questions.length - 1) {
                        jumpToQuestion(currentIndex + 1);
                      } else {
                        setSubmitModalOpen(true);
                      }
                    }}
                  >
                    {currentIndex < session.questions.length - 1 ? 'Save & Next' : 'Finish & Submit'}
                  </Button>
                </div>
              </div>
            </CardContent>
          )}
        </Card>

        {/* Question Palette */}
        <Card>
          <CardHeader>
            <CardTitle>Question Palette</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-5 gap-2">
              {session.questions.map((q, idx) => {
                const state = getPaletteState(answers[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => jumpToQuestion(idx)}
                    className={`h-9 rounded-lg border text-xs font-semibold transition ${
                      PALETTE_STYLES[state]
                    } ${idx === currentIndex ? 'ring-2 ring-brand-500 ring-offset-1' : ''}`}
                    aria-label={`Question ${idx + 1}, ${state.replace(/_/g, ' ')}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="space-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <div className="flex justify-between">
                <span>Answered</span>
                <strong>{paletteCounts.answered}</strong>
              </div>
              <div className="flex justify-between">
                <span>Marked for Review</span>
                <strong>{paletteCounts.marked}</strong>
              </div>
              <div className="flex justify-between">
                <span>Not Answered</span>
                <strong>{paletteCounts.notAnswered}</strong>
              </div>
              <div className="flex justify-between">
                <span>Not Visited</span>
                <strong>{paletteCounts.notVisited}</strong>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Submit Confirmation */}
      <Modal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        title="Submit Examination?"
        description="Once submitted, your answers will be evaluated on the server."
      >
        <p className="mb-4 text-xs text-slate-600 dark:text-slate-300">
          Answered: <strong>{paletteCounts.answered}</strong> • Marked:{' '}
          <strong>{paletteCounts.marked}</strong> • Unanswered:{' '}
          <strong>{paletteCounts.notAnswered + paletteCounts.notVisited}</strong>
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setSubmitModalOpen(false)}>
            Continue Test
          </Button>
          <Button variant="primary" loading={submitting} onClick={() => void handleSubmit()}>
            Confirm Submit
          </Button>
        </div>
      </Modal>

      {/* Exit Confirmation */}
      <Modal
        open={exitModalOpen}
        onClose={() => setExitModalOpen(false)}
        title="Exit Examination?"
        description="Leaving now will discard this unsubmitted attempt view."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setExitModalOpen(false)}>
            Stay in Test
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (document.fullscreenElement) {
                void document.exitFullscreen().catch(() => undefined);
              }
              onExit();
            }}
          >
            Exit
          </Button>
        </div>
      </Modal>
    </div>
  );
}
