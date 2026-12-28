import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileWarning,
  History,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { AssessmentsManager } from '../components/cms/AssessmentsManager';
import {
  CMS_QUESTION_TYPES,
  QUESTION_STATUSES,
  type BulkImportResult,
  type CMSDashboardStats,
  type CMSQuestion,
  type CMSQuestionType,
  type ExamItem,
  type QuestionDifficulty,
  type QuestionReport,
  type QuestionStatus,
  type QuestionVersionRecord,
} from '@quizom/shared';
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
  Modal,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';

type CMSTab = 'dashboard' | 'questions' | 'assessments' | 'import' | 'reports';

const STATUS_TONE: Record<QuestionStatus, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
  draft: 'neutral',
  submitted_for_review: 'info',
  under_review: 'warning',
  changes_requested: 'danger',
  approved: 'info',
  published: 'success',
  archived: 'neutral',
};

export function CMSPage({ onRequireAuth }: { onRequireAuth: () => void }) {
  const { firebaseUser, hasPermission } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<CMSTab>('dashboard');
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [stats, setStats] = useState<CMSDashboardStats | null>(null);
  const [questions, setQuestions] = useState<CMSQuestion[]>([]);
  const [reports, setReports] = useState<QuestionReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [examFilter, setExamFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | QuestionStatus>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Editor modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CMSQuestion | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile' | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    examId: 'ssc-cgl',
    subject: '',
    chapter: '',
    topic: '',
    difficulty: 'medium' as QuestionDifficulty,
    type: 'single_choice' as CMSQuestionType,
    statement: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctOptionId: 'a',
    explanation: '',
    isPyq: false,
    pyqYear: '',
    tags: '',
  });

  // Version history modal
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<QuestionVersionRecord[]>([]);

  // Import state
  const [importJson, setImportJson] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<BulkImportResult | null>(null);

  const canAccess = hasPermission('question:create');
  const canReview = hasPermission('question:review');
  const canPublish = hasPermission('question:publish');
  const canImport = hasPermission('question:import');
  const canExport = hasPermission('question:export');

  useEffect(() => {
    apiRequest<{ exams: ExamItem[] }>('/api/v1/exams')
      .then((res) => setExams(res.exams))
      .catch(() => undefined);
  }, []);

  const loadData = useCallback(async () => {
    if (!firebaseUser || !canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (tab === 'dashboard') {
        const res = await apiRequest<CMSDashboardStats>('/api/v1/cms/dashboard');
        setStats(res);
      } else if (tab === 'questions') {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (examFilter) params.set('examId', examFilter);
        if (statusFilter) params.set('status', statusFilter);
        const qs = params.toString();
        const res = await apiRequest<{ questions: CMSQuestion[] }>(
          `/api/v1/cms/questions${qs ? `?${qs}` : ''}`,
        );
        setQuestions(res.questions);
        setSelectedIds(new Set());
      } else if (tab === 'reports' && canReview) {
        const res = await apiRequest<{ reports: QuestionReport[] }>('/api/v1/cms/reports');
        setReports(res.reports);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CMS data.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, canAccess, canReview, tab, search, examFilter, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setPreviewMode(null);
    setForm({
      examId: exams[0]?.id ?? 'ssc-cgl',
      subject: '',
      chapter: '',
      topic: '',
      difficulty: 'medium',
      type: 'single_choice',
      statement: '',
      optA: '',
      optB: '',
      optC: '',
      optD: '',
      correctOptionId: 'a',
      explanation: '',
      isPyq: false,
      pyqYear: '',
      tags: '',
    });
    setEditorOpen(true);
  }

  function openEdit(q: CMSQuestion) {
    setEditing(q);
    setPreviewMode(null);
    setForm({
      examId: q.examId,
      subject: q.subject,
      chapter: q.chapter,
      topic: q.topic,
      difficulty: q.difficulty,
      type: q.type,
      statement: q.statement,
      optA: q.options[0]?.text ?? '',
      optB: q.options[1]?.text ?? '',
      optC: q.options[2]?.text ?? '',
      optD: q.options[3]?.text ?? '',
      correctOptionId: q.correctOptionId,
      explanation: q.explanation,
      isPyq: q.isPyq,
      pyqYear: q.pyqYear ? String(q.pyqYear) : '',
      tags: q.tags.join(', '),
    });
    setEditorOpen(true);
  }

  async function handleSaveQuestion(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const options = [
        { id: 'a', text: form.optA.trim() },
        { id: 'b', text: form.optB.trim() },
        ...(form.optC.trim() ? [{ id: 'c', text: form.optC.trim() }] : []),
        ...(form.optD.trim() ? [{ id: 'd', text: form.optD.trim() }] : []),
      ];
      const payload = {
        examId: form.examId,
        subject: form.subject.trim(),
        chapter: form.chapter.trim() || 'General',
        topic: form.topic.trim() || 'General',
        difficulty: form.difficulty,
        type: form.type,
        statement: form.statement.trim(),
        options,
        correctOptionId: form.correctOptionId,
        explanation: form.explanation.trim(),
        isPyq: form.isPyq,
        pyqYear: form.pyqYear ? Number(form.pyqYear) : undefined,
        tags: form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };

      if (editing) {
        await apiRequest(`/api/v1/cms/questions/${encodeURIComponent(editing.id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.push('Question updated.', 'success');
      } else {
        await apiRequest('/api/v1/cms/questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.push('Draft question created.', 'success');
      }
      setEditorOpen(false);
      void loadData();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Unable to save question.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id: string, status: QuestionStatus) {
    try {
      await apiRequest(`/api/v1/cms/questions/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.push(`Question moved to ${status.replace(/_/g, ' ')}.`, 'success');
      void loadData();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  }

  async function handleBulkDelete() {
    if (selectedIds.size === 0) return;
    try {
      const res = await apiRequest<{ deletedCount: number }>('/api/v1/cms/questions/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      toast.push(`Deleted ${res.deletedCount} question(s).`, 'info');
      void loadData();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Bulk delete failed.', 'error');
    }
  }

  async function handleExportJson() {
    try {
      const res = await apiRequest<{ questions: CMSQuestion[] }>(
        '/api/v1/cms/questions/export?format=json',
      );
      const blob = new Blob([JSON.stringify(res.questions, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'quizom-questions.json';
      a.click();
      URL.revokeObjectURL(url);
      toast.push(`Exported ${res.questions.length} question(s).`, 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  }

  async function handleOpenVersions(questionId: string) {
    try {
      const res = await apiRequest<{ versions: QuestionVersionRecord[] }>(
        `/api/v1/cms/questions/${encodeURIComponent(questionId)}/versions`,
      );
      setVersions(res.versions);
      setVersionsOpen(true);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Unable to load history.', 'error');
    }
  }

  async function handleBulkImport(e: FormEvent) {
    e.preventDefault();
    setImporting(true);
    setImportResult(null);
    try {
      const parsed = JSON.parse(importJson) as unknown;
      if (!Array.isArray(parsed)) throw new Error('JSON must be an array of question objects.');
      const res = await apiRequest<BulkImportResult>('/api/v1/cms/questions/import', {
        method: 'POST',
        body: JSON.stringify({ rows: parsed }),
      });
      setImportResult(res);
      toast.push(`Imported ${res.importedCount} draft(s).`, 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleResolveReport(reportId: string, status: 'resolved' | 'dismissed') {
    try {
      await apiRequest(`/api/v1/cms/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNote: `Marked ${status} from CMS.` }),
      });
      toast.push(`Report ${status}.`, 'success');
      void loadData();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not update report.', 'error');
    }
  }

  if (!firebaseUser) {
    return (
      <EmptyState
        icon={<Database className="h-5 w-5" />}
        title="Sign in to access the CMS"
        description="The Question Bank and CMS require Content Creator, Content Reviewer, or Administrator privileges."
        action={
          <Button variant="primary" onClick={onRequireAuth}>
            Sign In
          </Button>
        }
      />
    );
  }

  if (!canAccess) {
    return (
      <Alert tone="error" title="Access denied">
        Your account does not have permission to access the Question Bank &amp; CMS workspace.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Question Bank &amp; CMS
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Create, review, version, import, export, and publish questions into the centralized bank.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="CMS views">
          <Button
            role="tab"
            aria-selected={tab === 'dashboard'}
            variant={tab === 'dashboard' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('dashboard')}
          >
            Dashboard
          </Button>
          <Button
            role="tab"
            aria-selected={tab === 'questions'}
            variant={tab === 'questions' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('questions')}
          >
            Question Bank
          </Button>
          <Button
            role="tab"
            aria-selected={tab === 'assessments'}
            variant={tab === 'assessments' ? 'primary' : 'secondary'}
            size="sm"
            leftIcon={<Layers className="h-3.5 w-3.5" />}
            onClick={() => setTab('assessments')}
          >
            Assessments
          </Button>
          {canImport && (
            <Button
              role="tab"
              aria-selected={tab === 'import'}
              variant={tab === 'import' ? 'primary' : 'secondary'}
              size="sm"
              leftIcon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => setTab('import')}
            >
              Bulk Import
            </Button>
          )}
          {canReview && (
            <Button
              role="tab"
              aria-selected={tab === 'reports'}
              variant={tab === 'reports' ? 'primary' : 'secondary'}
              size="sm"
              leftIcon={<FileWarning className="h-3.5 w-3.5" />}
              onClick={() => setTab('reports')}
            >
              Reports
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert tone="warning" title="CMS request failed">
          {error}
        </Alert>
      )}

      {tab === 'dashboard' && (
        loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : stats ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Total Questions', value: stats.totalQuestions },
                { label: 'Published', value: stats.byStatus.published },
                {
                  label: 'Pending Review',
                  value: stats.byStatus.submitted_for_review + stats.byStatus.under_review,
                },
                { label: 'Drafts', value: stats.byStatus.draft },
              ].map((s) => (
                <Card key={s.label}>
                  <CardContent className="p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {s.label}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                      {s.value}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Status Breakdown</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {QUESTION_STATUSES.map((st) => (
                    <Badge
                      key={st}
                      label={`${st.replace(/_/g, ' ')}: ${stats.byStatus[st] ?? 0}`}
                      tone={STATUS_TONE[st]}
                    />
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Quality Indicators</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex justify-between">
                    <span>Open question reports</span>
                    <strong>{stats.openReports}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Duplicate statement groups</span>
                    <strong>{stats.duplicateGroups}</strong>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : null
      )}

      {tab === 'questions' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Search"
                placeholder="Statement, subject, tag..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select label="Exam" value={examFilter} onChange={(e) => setExamFilter(e.target.value)}>
                <option value="">All Exams</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.shortName}
                  </option>
                ))}
              </Select>
              <Select
                label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as '' | QuestionStatus)}
              >
                <option value="">All Statuses</option>
                {QUESTION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
              <div className="flex items-end gap-2">
                <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                  New
                </Button>
                {canExport && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Download className="h-4 w-4" />}
                    onClick={() => void handleExportJson()}
                  >
                    Export
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {selectedIds.size > 0 && canPublish && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs dark:border-rose-800 dark:bg-rose-950/50">
              <span>{selectedIds.size} selected</span>
              <Button
                variant="destructive"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => void handleBulkDelete()}
              >
                Delete Selected
              </Button>
            </div>
          )}

          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : questions.length === 0 ? (
            <EmptyState
              title="No questions found"
              description="Adjust your filters or create a new draft question."
            />
          ) : (
            <div className="space-y-3">
              {questions.map((q) => (
                <Card key={q.id}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${q.id}`}
                          checked={selectedIds.has(q.id)}
                          onChange={(e) => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(q.id);
                              else next.delete(q.id);
                              return next;
                            });
                          }}
                        />
                        <Badge label={q.status.replace(/_/g, ' ')} tone={STATUS_TONE[q.status]} />
                        <Badge label={q.examId} tone="info" />
                        <Badge label={q.difficulty} tone="neutral" />
                        <Badge label={`v${q.version}`} tone="neutral" />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button variant="secondary" size="sm" onClick={() => openEdit(q)}>
                          Edit
                        </Button>
                        <Button
                          variant="icon"
                          size="sm"
                          title="Version history"
                          aria-label="Version history"
                          onClick={() => void handleOpenVersions(q.id)}
                        >
                          <History className="h-4 w-4" />
                        </Button>
                        {q.status === 'draft' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleStatusChange(q.id, 'submitted_for_review')}
                          >
                            Submit
                          </Button>
                        )}
                        {canPublish && q.status !== 'published' && (
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={() => void handleStatusChange(q.id, 'published')}
                          >
                            Publish
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {q.statement}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {q.subject} • {q.chapter} • {q.topic}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'assessments' && <AssessmentsManager exams={exams} />}

      {tab === 'import' && (
        <Card>
          <CardHeader>
            <CardTitle>Bulk Question Import (JSON)</CardTitle>
            <Badge label="Saved as Drafts" tone="warning" />
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleBulkImport} className="space-y-3">
              <Textarea
                label="Paste JSON array of questions"
                rows={8}
                required
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder='[{"examId":"ssc-cgl","subject":"Quantitative Aptitude","statement":"What is 15% of 200?","options":[{"id":"a","text":"25"},{"id":"b","text":"30"}],"correctOptionId":"b","explanation":"0.15 * 200 = 30"}]'
              />
              <Button type="submit" variant="primary" loading={importing}>
                Validate &amp; Import as Drafts
              </Button>
            </form>
            {importResult && (
              <Alert tone={importResult.errors.length > 0 ? 'warning' : 'success'} title="Import report">
                Imported {importResult.importedCount} of {importResult.totalReceived}. Skipped
                duplicates: {importResult.skippedDuplicates}. Validation errors:{' '}
                {importResult.errors.length}.
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'reports' && (
        loading ? (
          <Skeleton className="h-36 w-full" />
        ) : reports.length === 0 ? (
          <EmptyState
            title="No question reports"
            description="Student-submitted issue reports will appear here for review."
          />
        ) : (
          <div className="space-y-3">
            {reports.map((rep) => (
              <Card key={rep.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge label={rep.reason.replace(/_/g, ' ')} tone="warning" />
                      <Badge label={rep.status} tone={rep.status === 'resolved' ? 'success' : 'neutral'} />
                    </div>
                    <span className="text-xs text-slate-400">{rep.reporterName}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {rep.questionStatement ?? rep.questionId}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{rep.details}</p>
                  {rep.status === 'open' && (
                    <div className="flex gap-2 pt-1">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleResolveReport(rep.id, 'resolved')}
                      >
                        Mark Resolved
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleResolveReport(rep.id, 'dismissed')}
                      >
                        Dismiss
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}

      {/* Question Editor + Preview Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? 'Edit Question' : 'Create Draft Question'}
        description="Questions are saved as drafts and require review before publishing."
      >
        <div className="mb-3 flex gap-2">
          <Button
            variant={previewMode === null ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setPreviewMode(null)}
          >
            Editor
          </Button>
          <Button
            variant={previewMode === 'desktop' ? 'primary' : 'secondary'}
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => setPreviewMode('desktop')}
          >
            Desktop Preview
          </Button>
          <Button
            variant={previewMode === 'mobile' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setPreviewMode('mobile')}
          >
            Mobile Preview
          </Button>
        </div>

        {previewMode ? (
          <div
            className={`mx-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-950 ${
              previewMode === 'mobile' ? 'max-w-[320px]' : 'w-full'
            }`}
          >
            <p className="font-medium text-slate-900 dark:text-white">
              {form.statement || 'Question statement preview...'}
            </p>
            <div className="mt-3 space-y-2 text-xs">
              {[
                { id: 'a', text: form.optA },
                { id: 'b', text: form.optB },
                { id: 'c', text: form.optC },
                { id: 'd', text: form.optD },
              ]
                .filter((o) => o.text)
                .map((o) => (
                  <div
                    key={o.id}
                    className={`rounded-lg border px-3 py-2 ${
                      form.correctOptionId === o.id
                        ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <strong className="uppercase">{o.id}.</strong> {o.text}
                  </div>
                ))}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveQuestion} className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Examination"
                value={form.examId}
                onChange={(e) => setForm({ ...form, examId: e.target.value })}
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.shortName}
                  </option>
                ))}
              </Select>
              <Select
                label="Type"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as CMSQuestionType })}
              >
                {CMS_QUESTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label="Subject"
                required
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
              <Input
                label="Chapter"
                value={form.chapter}
                onChange={(e) => setForm({ ...form, chapter: e.target.value })}
              />
              <Select
                label="Difficulty"
                value={form.difficulty}
                onChange={(e) =>
                  setForm({ ...form, difficulty: e.target.value as QuestionDifficulty })
                }
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </div>
            <Textarea
              label="Statement"
              required
              rows={2}
              value={form.statement}
              onChange={(e) => setForm({ ...form, statement: e.target.value })}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                label="Option A"
                required
                value={form.optA}
                onChange={(e) => setForm({ ...form, optA: e.target.value })}
              />
              <Input
                label="Option B"
                required
                value={form.optB}
                onChange={(e) => setForm({ ...form, optB: e.target.value })}
              />
              <Input
                label="Option C"
                value={form.optC}
                onChange={(e) => setForm({ ...form, optC: e.target.value })}
              />
              <Input
                label="Option D"
                value={form.optD}
                onChange={(e) => setForm({ ...form, optD: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Correct Option"
                value={form.correctOptionId}
                onChange={(e) => setForm({ ...form, correctOptionId: e.target.value })}
              >
                <option value="a">Option A</option>
                <option value="b">Option B</option>
                <option value="c">Option C</option>
                <option value="d">Option D</option>
              </Select>
              <Input
                label="Tags (comma separated)"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
              />
            </div>
            <Textarea
              label="Explanation"
              required
              rows={2}
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {editing ? 'Save Changes' : 'Create Draft'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Version History Modal */}
      <Modal
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        title="Question Version History"
      >
        {versions.length === 0 ? (
          <EmptyState title="No recorded versions yet" description="Edits will appear here." />
        ) : (
          <ul className="max-h-72 space-y-2 overflow-y-auto text-xs">
            {versions.map((v) => (
              <li
                key={v.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-center justify-between">
                  <strong>v{v.version} — {v.editorName}</strong>
                  <span className="text-slate-400">
                    {new Date(v.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{v.changeSummary}</p>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
