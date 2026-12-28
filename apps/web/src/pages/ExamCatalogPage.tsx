import { useEffect, useState } from 'react';
import { ArrowRight, Compass, Search } from 'lucide-react';
import type { ExamCategory, ExamItem } from '@quizom/shared';
import { apiRequest } from '../lib/api';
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
} from '../components/ui';

const CATEGORIES: Array<{ value: '' | ExamCategory; label: string }> = [
  { value: '', label: 'All Categories' },
  { value: 'ssc', label: 'SSC' },
  { value: 'railway', label: 'Railway' },
  { value: 'banking', label: 'Banking' },
  { value: 'upsc_defence', label: 'UPSC & Defence' },
  { value: 'state', label: 'State-Level' },
  { value: 'medical_engineering', label: 'Medical & Engineering' },
  { value: 'other', label: 'Other' },
];

export function ExamCatalogPage({
  onPracticeExam,
}: {
  onPracticeExam: (examId: string) => void;
}) {
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [category, setCategory] = useState<'' | ExamCategory>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();

    apiRequest<{ exams: ExamItem[] }>(`/api/v1/exams${qs ? `?${qs}` : ''}`)
      .then((res) => {
        if (!cancelled) setExams(res.exams);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load exams.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Examination Catalog
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Data-driven catalog covering competitive examinations across India (PRD Section 36).
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Search examinations"
              placeholder="Search SSC CGL, RRB NTPC, IBPS PO, NEET..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as '' | ExamCategory)}
          >
            {CATEGORIES.map((c) => (
              <option key={c.label} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {error && (
        <Alert tone="warning" title="Could not load examination catalog">
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : exams.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No matching examinations"
          description="Try clearing your search or selecting a different examination category."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch('');
                setCategory('');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {exams.map((exam) => (
            <Card key={exam.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200">
                    <Compass className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <Badge label={exam.categoryLabel} tone="neutral" />
                </div>
                <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                  {exam.shortName}
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {exam.name}
                </p>
                <p className="mt-2 flex-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                  {exam.description}
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {exam.subjects.slice(0, 3).map((s) => (
                    <Badge key={s} label={s} tone="info" />
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {exam.questionCount} sample question{exam.questionCount === 1 ? '' : 's'}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    onClick={() => onPracticeExam(exam.id)}
                  >
                    Practice
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
