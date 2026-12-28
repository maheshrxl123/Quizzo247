import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Clock, FileText, Sparkles, Send } from 'lucide-react';
import type { AIGenerateResponse, LearnResource } from '@quizom/shared';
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
  EmptyState,
  Input,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';

type AITool = 'tutor' | 'study_planner' | 'flashcards' | 'notes';

const TYPE_LABELS: Record<LearnResource['type'], string> = {
  revision_note: 'Revision Note',
  formula_sheet: 'Formula Sheet',
  syllabus_guide: 'Syllabus Guide',
};

export function LearnPage() {
  const { firebaseUser } = useAuth();
  const toast = useToast();
  const [resources, setResources] = useState<LearnResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    enabledProviderCount: number;
    defaultProviderName: string | null;
  } | null>(null);
  const [tool, setTool] = useState<AITool>('tutor');
  const [promptInput, setPromptInput] = useState('');
  const [generating, setGenerating] = useState(false);
  const [aiOutput, setAiOutput] = useState<AIGenerateResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiRequest<{ resources: LearnResource[] }>('/api/v1/student/learn/resources'),
      apiRequest<{
        configured: boolean;
        enabledProviderCount: number;
        defaultProviderName: string | null;
      }>('/api/v1/ai/status').catch(() => ({
        configured: false,
        enabledProviderCount: 0,
        defaultProviderName: null,
      })),
    ])
      .then(([res, status]) => {
        if (cancelled) return;
        setResources(res.resources);
        setAiStatus(status);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load resources.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRunAI(e: FormEvent) {
    e.preventDefault();
    if (!firebaseUser) {
      toast.push('Please sign in to use AI learning tools.', 'warning');
      return;
    }
    setGenerating(true);
    setAiError(null);
    setAiOutput(null);

    try {
      let endpoint = '/api/v1/ai/tutor';
      let body: Record<string, unknown> = { question: promptInput.trim() };

      if (tool === 'study_planner') {
        endpoint = '/api/v1/ai/study-plan';
        body = { topic: promptInput.trim(), days: 7, hoursPerDay: 4 };
      } else if (tool === 'flashcards') {
        endpoint = '/api/v1/ai/flashcards';
        body = { topic: promptInput.trim(), count: 5 };
      } else if (tool === 'notes') {
        endpoint = '/api/v1/ai/notes';
        body = { topic: promptInput.trim() };
      }

      const res = await apiRequest<AIGenerateResponse>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setAiOutput(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Learn</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          AI Learning Studio (provider-independent, admin-configured) and curated revision resources.
        </p>
      </div>

      {/* AI Learning Studio */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            <CardTitle>AI Learning Studio</CardTitle>
          </div>
          <Badge
            label={
              aiStatus?.configured
                ? `Active: ${aiStatus.defaultProviderName}`
                : 'Provider Not Configured'
            }
            tone={aiStatus?.configured ? 'success' : 'warning'}
          />
        </CardHeader>
        <CardContent className="space-y-4">
          {!aiStatus?.configured && (
            <Alert tone="warning" title="No AI provider configured">
              AI requests pass through Quizom&apos;s centralized backend AI Integration Manager. An
              administrator must add and enable a provider (Gemini, OpenAI-compatible, or Custom)
              in AI Integrations before these tools return live responses.
            </Alert>
          )}

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'tutor' as const, label: 'AI Faculty Tutor' },
              { id: 'study_planner' as const, label: 'Study Planner' },
              { id: 'flashcards' as const, label: 'Flashcards' },
              { id: 'notes' as const, label: 'Notes Generator' },
            ].map((t) => (
              <Button
                key={t.id}
                variant={tool === t.id ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => {
                  setTool(t.id);
                  setAiError(null);
                  setAiOutput(null);
                }}
              >
                {t.label}
              </Button>
            ))}
          </div>

          <form onSubmit={handleRunAI} className="space-y-3">
            {tool === 'tutor' ? (
              <Textarea
                label="Ask the AI Faculty Tutor"
                rows={3}
                required
                minLength={3}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="Explain the difference between Repo Rate and Reverse Repo Rate with an example..."
              />
            ) : (
              <Input
                label={
                  tool === 'study_planner'
                    ? 'Focus exam or subjects for your 7-day plan'
                    : tool === 'flashcards'
                      ? 'Topic for active-recall flashcards'
                      : 'Topic for concise revision notes'
                }
                required
                minLength={2}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="e.g. Fundamental Rights (Indian Polity)"
              />
            )}
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={generating}
              leftIcon={<Send className="h-3.5 w-3.5" />}
            >
              {tool === 'tutor' ? 'Ask Tutor' : 'Generate'}
            </Button>
          </form>

          {aiError && (
            <Alert tone="error" title="AI Request Error">
              {aiError}
            </Alert>
          )}

          {aiOutput && (
            <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/60 p-4 dark:border-brand-800 dark:bg-brand-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <Badge label={`${aiOutput.providerType} • ${aiOutput.model}`} tone="info" />
                <span className="text-slate-500">{aiOutput.latencyMs}ms</span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-900 dark:text-slate-100">
                {aiOutput.text}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Curated Revision Resources */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Curated Revision Resources
        </h2>
        {error && (
          <Alert tone="warning" title="Could not load learning resources">
            {error}
          </Alert>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        ) : resources.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No learning resources yet"
            description="Published revision notes and syllabus guides will appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {resources.map((res) => (
              <Card key={res.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200">
                        <FileText className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <Badge label={TYPE_LABELS[res.type]} tone="info" />
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {res.readTimeMinutes} min read
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {res.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {res.subject}
                    </p>
                  </div>
                  <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {res.summary}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
