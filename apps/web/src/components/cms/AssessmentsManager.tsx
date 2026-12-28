import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Copy, Layers, Plus, Trash2 } from 'lucide-react';
import {
  MOCK_TEST_CATEGORIES,
  type AssessmentStatus,
  type CMSQuestion,
  type ExamItem,
  type MockTest,
  type MockTestCategory,
  type Quiz,
  type SubjectRecord,
  type SyllabusRecord,
  type TestSeries,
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
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../ui';

type SubTab = 'quizzes' | 'mock_tests' | 'test_series' | 'academic';

const STATUS_TONE: Record<AssessmentStatus, 'neutral' | 'info' | 'warning' | 'success'> = {
  draft: 'neutral',
  in_review: 'info',
  approved: 'info',
  published: 'success',
  scheduled: 'warning',
  archived: 'neutral',
};

export function AssessmentsManager({ exams }: { exams: ExamItem[] }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canPublish = hasPermission('assessment:publish');

  const [subTab, setSubTab] = useState<SubTab>('quizzes');
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [mockTests, setMockTests] = useState<MockTest[]>([]);
  const [testSeries, setTestSeries] = useState<TestSeries[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [syllabi, setSyllabi] = useState<SyllabusRecord[]>([]);
  const [bankQuestions, setBankQuestions] = useState<CMSQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Quiz modal
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizForm, setQuizForm] = useState({
    title: '',
    description: '',
    examId: exams[0]?.id ?? 'ssc-cgl',
    subject: 'Mixed',
    durationMinutes: '15',
    marksPerQuestion: '2',
    negativeMarks: '0.5',
    questionIds: [] as string[],
  });

  // Create Mock Test modal
  const [mockOpen, setMockOpen] = useState(false);
  const [mockForm, setMockForm] = useState({
    title: '',
    examId: exams[0]?.id ?? 'ssc-cgl',
    category: 'full_length' as MockTestCategory,
    durationMinutes: '60',
    sectionName: 'General Section',
    questionIds: [] as string[],
  });

  // Create Test Series modal
  const [seriesOpen, setSeriesOpen] = useState(false);
  const [seriesForm, setSeriesForm] = useState({
    title: '',
    description: '',
    examId: exams[0]?.id ?? 'ssc-cgl',
    examYear: '2027',
    mockTestIds: [] as string[],
  });

  // Create Subject form
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectExamId, setNewSubjectExamId] = useState(exams[0]?.id ?? 'ssc-cgl');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [q, m, t, s, syl, bank] = await Promise.all([
        apiRequest<{ quizzes: Quiz[] }>('/api/v1/assessments/quizzes'),
        apiRequest<{ mockTests: MockTest[] }>('/api/v1/assessments/mock-tests'),
        apiRequest<{ testSeries: TestSeries[] }>('/api/v1/assessments/test-series'),
        apiRequest<{ subjects: SubjectRecord[] }>('/api/v1/assessments/academic/subjects'),
        apiRequest<{ syllabi: SyllabusRecord[] }>('/api/v1/assessments/academic/syllabi'),
        apiRequest<{ questions: CMSQuestion[] }>('/api/v1/cms/questions'),
      ]);
      setQuizzes(q.quizzes);
      setMockTests(m.mockTests);
      setTestSeries(t.testSeries);
      setSubjects(s.subjects);
      setSyllabi(syl.syllabi);
      setBankQuestions(bank.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assessments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function toggleId(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  async function handleCreateQuiz(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/assessments/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          title: quizForm.title.trim(),
          description: quizForm.description.trim(),
          examId: quizForm.examId,
          subject: quizForm.subject.trim() || 'Mixed',
          durationMinutes: Number(quizForm.durationMinutes) || 15,
          marksPerQuestion: Number(quizForm.marksPerQuestion) || 2,
          negativeMarks: Number(quizForm.negativeMarks) || 0.5,
          questionIds: quizForm.questionIds,
        }),
      });
      setQuizOpen(false);
      setQuizForm({ ...quizForm, title: '', description: '', questionIds: [] });
      toast.push('Draft quiz created.', 'success');
      void loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to create quiz.', 'error');
    }
  }

  async function handleCreateMockTest(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/assessments/mock-tests', {
        method: 'POST',
        body: JSON.stringify({
          title: mockForm.title.trim(),
          examId: mockForm.examId,
          category: mockForm.category,
          durationMinutes: Number(mockForm.durationMinutes) || 60,
          sections: [
            {
              id: `sec-${Date.now()}`,
              name: mockForm.sectionName.trim() || 'General Section',
              questionIds: mockForm.questionIds,
              marksPerQuestion: 2,
              negativeMarks: 0.5,
            },
          ],
        }),
      });
      setMockOpen(false);
      setMockForm({ ...mockForm, title: '', questionIds: [] });
      toast.push('Draft mock test created.', 'success');
      void loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to create mock test.', 'error');
    }
  }

  async function handleCreateSeries(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/assessments/test-series', {
        method: 'POST',
        body: JSON.stringify({
          title: seriesForm.title.trim(),
          description: seriesForm.description.trim(),
          examId: seriesForm.examId,
          examYear: Number(seriesForm.examYear) || 2027,
          mockTestIds: seriesForm.mockTestIds,
        }),
      });
      setSeriesOpen(false);
      setSeriesForm({ ...seriesForm, title: '', description: '', mockTestIds: [] });
      toast.push('Draft test series created.', 'success');
      void loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to create test series.', 'error');
    }
  }

  async function handleAddSubject(e: FormEvent) {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    try {
      await apiRequest('/api/v1/assessments/academic/subjects', {
        method: 'POST',
        body: JSON.stringify({
          examId: newSubjectExamId,
          name: newSubjectName.trim(),
          order: subjects.length + 1,
          visible: true,
        }),
      });
      setNewSubjectName('');
      toast.push('Subject added.', 'success');
      void loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to add subject.', 'error');
    }
  }

  async function handlePublish(kind: 'quizzes' | 'mock-tests' | 'test-series', id: string) {
    try {
      await apiRequest(`/api/v1/assessments/${kind}/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'published' }),
      });
      toast.push('Published successfully.', 'success');
      void loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to publish.', 'error');
    }
  }

  async function handleDelete(kind: 'quizzes' | 'mock-tests' | 'test-series', id: string) {
    try {
      await apiRequest(`/api/v1/assessments/${kind}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      toast.push('Deleted.', 'info');
      void loadAll();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to delete.', 'error');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'quizzes' as const, label: `Quizzes (${quizzes.length})` },
            { id: 'mock_tests' as const, label: `Mock Tests (${mockTests.length})` },
            { id: 'test_series' as const, label: `Test Series (${testSeries.length})` },
            { id: 'academic' as const, label: 'Academic Structure' },
          ].map((t) => (
            <Button
              key={t.id}
              variant={subTab === t.id ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setSubTab(t.id)}
            >
              {t.label}
            </Button>
          ))}
        </div>
        {subTab === 'quizzes' && (
          <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setQuizOpen(true)}>
            New Quiz
          </Button>
        )}
        {subTab === 'mock_tests' && (
          <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setMockOpen(true)}>
            New Mock Test
          </Button>
        )}
        {subTab === 'test_series' && (
          <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setSeriesOpen(true)}>
            New Test Series
          </Button>
        )}
      </div>

      {error && (
        <Alert tone="warning" title="Assessments error">
          {error}
        </Alert>
      )}

      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : subTab === 'quizzes' ? (
        quizzes.length === 0 ? (
          <EmptyState title="No quizzes yet" description="Build your first quiz from Question Bank entries." />
        ) : (
          <div className="space-y-3">
            {quizzes.map((quiz) => (
              <Card key={quiz.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge label={quiz.status} tone={STATUS_TONE[quiz.status]} />
                      <Badge label={quiz.examId} tone="info" />
                      <Badge label={`${quiz.questionIds.length} Qs`} tone="neutral" />
                      <Badge label={`${quiz.durationMinutes} min`} tone="neutral" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{quiz.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Total Marks: {quiz.totalMarks} (+{quiz.marksPerQuestion} / -{quiz.negativeMarks})
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      variant="icon"
                      size="sm"
                      title="Duplicate quiz"
                      aria-label="Duplicate quiz"
                      onClick={() => {
                        void apiRequest(`/api/v1/assessments/quizzes/${encodeURIComponent(quiz.id)}/duplicate`, {
                          method: 'POST',
                        }).then(() => {
                          toast.push('Quiz duplicated.', 'success');
                          void loadAll();
                        });
                      }}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    {canPublish && quiz.status !== 'published' && (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() => void handlePublish('quizzes', quiz.id)}
                      >
                        Publish
                      </Button>
                    )}
                    {canPublish && (
                      <Button
                        variant="icon"
                        size="sm"
                        title="Delete quiz"
                        aria-label="Delete quiz"
                        onClick={() => void handleDelete('quizzes', quiz.id)}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : subTab === 'mock_tests' ? (
        mockTests.length === 0 ? (
          <EmptyState title="No mock tests yet" description="Create a sectional or full-length mock test." />
        ) : (
          <div className="space-y-3">
            {mockTests.map((mt) => (
              <Card key={mt.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge label={mt.status} tone={STATUS_TONE[mt.status]} />
                      <Badge label={mt.category.replace(/_/g, ' ')} tone="info" />
                      <Badge label={`${mt.sections.length} section(s)`} tone="neutral" />
                      <Badge label={`${mt.totalQuestions} Qs`} tone="neutral" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{mt.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {mt.durationMinutes} min • Total Marks: {mt.totalMarks}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {canPublish && mt.status !== 'published' && (
                      <Button variant="primary" size="sm" onClick={() => void handlePublish('mock-tests', mt.id)}>
                        Publish
                      </Button>
                    )}
                    {canPublish && (
                      <Button
                        variant="icon"
                        size="sm"
                        title="Delete mock test"
                        aria-label="Delete mock test"
                        onClick={() => void handleDelete('mock-tests', mt.id)}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : subTab === 'test_series' ? (
        testSeries.length === 0 ? (
          <EmptyState title="No test series yet" description="Group existing mock tests into an ordered series." />
        ) : (
          <div className="space-y-3">
            {testSeries.map((ts) => (
              <Card key={ts.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge label={ts.status} tone={STATUS_TONE[ts.status]} />
                      <Badge label={ts.examId} tone="info" />
                      <Badge label={`${ts.mockTestIds.length} test(s)`} tone="neutral" />
                      <Badge label={String(ts.examYear)} tone="neutral" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{ts.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{ts.description}</p>
                  </div>
                  <div className="flex gap-1.5">
                    {canPublish && ts.status !== 'published' && (
                      <Button variant="primary" size="sm" onClick={() => void handlePublish('test-series', ts.id)}>
                        Publish
                      </Button>
                    )}
                    {canPublish && (
                      <Button
                        variant="icon"
                        size="sm"
                        title="Delete test series"
                        aria-label="Delete test series"
                        onClick={() => void handleDelete('test-series', ts.id)}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Subjects ({subjects.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={handleAddSubject} className="grid gap-2 sm:grid-cols-3">
                <Select
                  label="Exam"
                  value={newSubjectExamId}
                  onChange={(e) => setNewSubjectExamId(e.target.value)}
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.shortName}
                    </option>
                  ))}
                </Select>
                <Input
                  label="Subject Name"
                  required
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                />
                <div className="flex items-end">
                  <Button type="submit" variant="primary" size="sm" className="w-full">
                    Add
                  </Button>
                </div>
              </form>
              <ul className="space-y-1.5 text-xs">
                {subjects.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-100">{sub.name}</span>
                    <Badge label={sub.examId} tone="neutral" />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Syllabi ({syllabi.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {syllabi.map((syl) => (
                <div
                  key={syl.id}
                  className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{syl.title}</span>
                    <Badge label={`v${syl.version}`} tone={syl.published ? 'success' : 'neutral'} />
                  </div>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">
                    {syl.sections.map((sec) => `${sec.subject} (${sec.topics.length})`).join(' • ')}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Create Quiz Modal */}
      <Modal open={quizOpen} onClose={() => setQuizOpen(false)} title="Create Quiz from Question Bank">
        <form onSubmit={handleCreateQuiz} className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
          <Input label="Title" required value={quizForm.title} onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })} />
          <Textarea label="Description" rows={2} value={quizForm.description} onChange={(e) => setQuizForm({ ...quizForm, description: e.target.value })} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Select label="Exam" value={quizForm.examId} onChange={(e) => setQuizForm({ ...quizForm, examId: e.target.value })}>
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.shortName}</option>)}
            </Select>
            <Input label="Duration (min)" type="number" min={1} value={quizForm.durationMinutes} onChange={(e) => setQuizForm({ ...quizForm, durationMinutes: e.target.value })} />
            <Input label="Marks / Q" type="number" min={0} step={0.5} value={quizForm.marksPerQuestion} onChange={(e) => setQuizForm({ ...quizForm, marksPerQuestion: e.target.value })} />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              Select Questions ({quizForm.questionIds.length} selected)
            </p>
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              {bankQuestions.map((q) => (
                <label key={q.id} className="flex cursor-pointer items-start gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={quizForm.questionIds.includes(q.id)}
                    onChange={() => setQuizForm({ ...quizForm, questionIds: toggleId(quizForm.questionIds, q.id) })}
                  />
                  <span className="line-clamp-1">{q.statement}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setQuizOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Draft Quiz</Button>
          </div>
        </form>
      </Modal>

      {/* Create Mock Test Modal */}
      <Modal open={mockOpen} onClose={() => setMockOpen(false)} title="Create Mock Test">
        <form onSubmit={handleCreateMockTest} className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
          <Input label="Title" required value={mockForm.title} onChange={(e) => setMockForm({ ...mockForm, title: e.target.value })} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Select label="Exam" value={mockForm.examId} onChange={(e) => setMockForm({ ...mockForm, examId: e.target.value })}>
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.shortName}</option>)}
            </Select>
            <Select label="Category" value={mockForm.category} onChange={(e) => setMockForm({ ...mockForm, category: e.target.value as MockTestCategory })}>
              {MOCK_TEST_CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
            </Select>
            <Input label="Duration (min)" type="number" min={1} value={mockForm.durationMinutes} onChange={(e) => setMockForm({ ...mockForm, durationMinutes: e.target.value })} />
          </div>
          <Input label="Primary Section Name" value={mockForm.sectionName} onChange={(e) => setMockForm({ ...mockForm, sectionName: e.target.value })} />
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              Assign Questions ({mockForm.questionIds.length})
            </p>
            <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              {bankQuestions.map((q) => (
                <label key={q.id} className="flex cursor-pointer items-start gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={mockForm.questionIds.includes(q.id)}
                    onChange={() => setMockForm({ ...mockForm, questionIds: toggleId(mockForm.questionIds, q.id) })}
                  />
                  <span className="line-clamp-1">{q.statement}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setMockOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Draft Mock Test</Button>
          </div>
        </form>
      </Modal>

      {/* Create Test Series Modal */}
      <Modal open={seriesOpen} onClose={() => setSeriesOpen(false)} title="Create Test Series">
        <form onSubmit={handleCreateSeries} className="space-y-3">
          <Input label="Title" required value={seriesForm.title} onChange={(e) => setSeriesForm({ ...seriesForm, title: e.target.value })} />
          <Textarea label="Description" rows={2} value={seriesForm.description} onChange={(e) => setSeriesForm({ ...seriesForm, description: e.target.value })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Exam" value={seriesForm.examId} onChange={(e) => setSeriesForm({ ...seriesForm, examId: e.target.value })}>
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.shortName}</option>)}
            </Select>
            <Input label="Exam Year" type="number" min={2024} max={2040} value={seriesForm.examYear} onChange={(e) => setSeriesForm({ ...seriesForm, examYear: e.target.value })} />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <Layers className="mr-1 inline h-3.5 w-3.5" /> Include Mock Tests ({seriesForm.mockTestIds.length})
            </p>
            <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              {mockTests.map((mt) => (
                <label key={mt.id} className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={seriesForm.mockTestIds.includes(mt.id)}
                    onChange={() => setSeriesForm({ ...seriesForm, mockTestIds: toggleId(seriesForm.mockTestIds, mt.id) })}
                  />
                  <span>{mt.title}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSeriesOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Draft Series</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
