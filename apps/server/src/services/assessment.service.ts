import crypto from 'node:crypto';
import {
  COLLECTIONS,
  type AssessmentDashboardStats,
  type AssessmentStatus,
  type MockTest,
  type MockTestSection,
  type Quiz,
  type SubjectRecord,
  type SyllabusRecord,
  type TestSeries,
  type UserProfile,
} from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';

const NOW = '2026-12-26T10:00:00.000Z';

const memoryQuizzes = new Map<string, Quiz>([
  [
    'quiz-ssc-cgl-starter',
    {
      id: 'quiz-ssc-cgl-starter',
      title: 'SSC CGL Quick Practice Quiz',
      description: 'Short mixed-topic quiz assembled from the centralized Question Bank.',
      examId: 'ssc-cgl',
      subject: 'Mixed',
      instructions: 'Attempt all questions carefully. Negative marking applies as configured.',
      questionIds: ['q-ssc-cgl-1', 'q-ssc-cgl-2', 'q-ssc-cgl-3', 'q-ssc-cgl-4'],
      durationMinutes: 10,
      marksPerQuestion: 2,
      negativeMarks: 0.5,
      totalMarks: 8,
      passingMarks: 4,
      randomizeQuestions: false,
      accessType: 'free',
      status: 'published',
      createdBy: 'system',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
]);

const memoryMockTests = new Map<string, MockTest>([
  [
    'mock-ssc-cgl-1',
    {
      id: 'mock-ssc-cgl-1',
      title: 'SSC CGL Tier-I Mini Mock Test 1',
      description: 'Structured sectional mock test referencing Question Bank entries.',
      examId: 'ssc-cgl',
      category: 'sectional',
      instructions: 'Each section carries configured positive and negative marks.',
      durationMinutes: 15,
      sections: [
        {
          id: 'sec-quant',
          name: 'Quantitative Aptitude',
          questionIds: ['q-ssc-cgl-1'],
          marksPerQuestion: 2,
          negativeMarks: 0.5,
        },
        {
          id: 'sec-ga-reasoning',
          name: 'General Awareness & Reasoning',
          questionIds: ['q-ssc-cgl-2', 'q-ssc-cgl-3', 'q-ssc-cgl-4'],
          marksPerQuestion: 2,
          negativeMarks: 0.5,
        },
      ],
      totalQuestions: 4,
      totalMarks: 8,
      randomizeQuestions: false,
      accessType: 'free',
      status: 'published',
      createdBy: 'system',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
]);

const memoryTestSeries = new Map<string, TestSeries>([
  [
    'series-ssc-cgl-2027',
    {
      id: 'series-ssc-cgl-2027',
      title: 'SSC CGL 2027 Foundation Series',
      description: 'Ordered collection of SSC CGL mock tests built from the centralized bank.',
      examId: 'ssc-cgl',
      examYear: 2027,
      mockTestIds: ['mock-ssc-cgl-1'],
      accessType: 'free',
      status: 'published',
      createdBy: 'system',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
]);

const memorySubjects = new Map<string, SubjectRecord>([
  ['sub-cgl-quant', { id: 'sub-cgl-quant', examId: 'ssc-cgl', name: 'Quantitative Aptitude', order: 1, visible: true }],
  ['sub-cgl-gi', { id: 'sub-cgl-gi', examId: 'ssc-cgl', name: 'General Intelligence', order: 2, visible: true }],
  ['sub-cgl-eng', { id: 'sub-cgl-eng', examId: 'ssc-cgl', name: 'English Comprehension', order: 3, visible: true }],
  ['sub-cgl-ga', { id: 'sub-cgl-ga', examId: 'ssc-cgl', name: 'General Awareness', order: 4, visible: true }],
]);

const memorySyllabi = new Map<string, SyllabusRecord>([
  [
    'syl-ssc-cgl',
    {
      id: 'syl-ssc-cgl',
      examId: 'ssc-cgl',
      title: 'SSC CGL Tier-I Syllabus',
      version: 1,
      sections: [
        { subject: 'Quantitative Aptitude', topics: ['Percentage', 'Ratio & Proportion', 'Time & Work', 'Geometry'] },
        { subject: 'General Awareness', topics: ['Indian Polity', 'History', 'Geography', 'General Science'] },
      ],
      published: true,
      updatedAt: NOW,
    },
  ],
]);

function computeMockTotals(sections: MockTestSection[]): { totalQuestions: number; totalMarks: number } {
  let totalQuestions = 0;
  let totalMarks = 0;
  for (const s of sections) {
    totalQuestions += s.questionIds.length;
    totalMarks += s.questionIds.length * s.marksPerQuestion;
  }
  return { totalQuestions, totalMarks };
}

export const assessmentService = {
  // ---------------- Quizzes ----------------
  async listQuizzes(filter?: { examId?: string; status?: AssessmentStatus; publishedOnly?: boolean }): Promise<Quiz[]> {
    const db = getFirestoreDb();
    let list: Quiz[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.QUIZZES).get();
      if (!snap.empty) list = snap.docs.map((d: { data: () => unknown }) => d.data() as Quiz);
    }
    if (list.length === 0) list = Array.from(memoryQuizzes.values());
    if (filter?.publishedOnly) list = list.filter((q) => q.status === 'published');
    if (filter?.examId) list = list.filter((q) => q.examId === filter.examId);
    if (filter?.status) list = list.filter((q) => q.status === filter.status);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async createQuiz(
    input: Omit<Quiz, 'id' | 'totalMarks' | 'status' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    actor: UserProfile,
  ): Promise<Quiz> {
    const now = new Date().toISOString();
    const quiz: Quiz = {
      ...input,
      id: `quiz-${crypto.randomUUID().slice(0, 8)}`,
      totalMarks: input.questionIds.length * input.marksPerQuestion,
      status: 'draft',
      createdBy: actor.uid,
      createdAt: now,
      updatedAt: now,
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.QUIZZES).doc(quiz.id).set(quiz);
    else memoryQuizzes.set(quiz.id, quiz);
    return quiz;
  },

  async updateQuiz(
    id: string,
    patch: Partial<Omit<Quiz, 'id' | 'createdBy' | 'createdAt'>>,
  ): Promise<Quiz> {
    const all = await this.listQuizzes();
    const existing = all.find((q) => q.id === id);
    if (!existing) throw Errors.notFound(`Quiz "${id}" not found.`);
    const qIds = patch.questionIds ?? existing.questionIds;
    const mpq = patch.marksPerQuestion ?? existing.marksPerQuestion;
    const next: Quiz = {
      ...existing,
      ...patch,
      id: existing.id,
      totalMarks: qIds.length * mpq,
      updatedAt: new Date().toISOString(),
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.QUIZZES).doc(id).set(next);
    else memoryQuizzes.set(id, next);
    return next;
  },

  async duplicateQuiz(id: string, actor: UserProfile): Promise<Quiz> {
    const all = await this.listQuizzes();
    const existing = all.find((q) => q.id === id);
    if (!existing) throw Errors.notFound(`Quiz "${id}" not found.`);
    return this.createQuiz(
      {
        title: `${existing.title} (Copy)`,
        description: existing.description,
        examId: existing.examId,
        subject: existing.subject,
        topic: existing.topic,
        instructions: existing.instructions,
        questionIds: [...existing.questionIds],
        durationMinutes: existing.durationMinutes,
        marksPerQuestion: existing.marksPerQuestion,
        negativeMarks: existing.negativeMarks,
        passingMarks: existing.passingMarks,
        randomizeQuestions: existing.randomizeQuestions,
        accessType: existing.accessType,
      },
      actor,
    );
  },

  async deleteQuiz(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.QUIZZES).doc(id).delete();
    else memoryQuizzes.delete(id);
  },

  // ---------------- Mock Tests ----------------
  async listMockTests(filter?: { examId?: string; status?: AssessmentStatus; publishedOnly?: boolean }): Promise<MockTest[]> {
    const db = getFirestoreDb();
    let list: MockTest[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.MOCK_TESTS).get();
      if (!snap.empty) list = snap.docs.map((d: { data: () => unknown }) => d.data() as MockTest);
    }
    if (list.length === 0) list = Array.from(memoryMockTests.values());
    if (filter?.publishedOnly) list = list.filter((m) => m.status === 'published');
    if (filter?.examId) list = list.filter((m) => m.examId === filter.examId);
    if (filter?.status) list = list.filter((m) => m.status === filter.status);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async createMockTest(
    input: Omit<MockTest, 'id' | 'totalQuestions' | 'totalMarks' | 'status' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    actor: UserProfile,
  ): Promise<MockTest> {
    const now = new Date().toISOString();
    const { totalQuestions, totalMarks } = computeMockTotals(input.sections);
    const mockTest: MockTest = {
      ...input,
      id: `mock-${crypto.randomUUID().slice(0, 8)}`,
      totalQuestions,
      totalMarks,
      status: 'draft',
      createdBy: actor.uid,
      createdAt: now,
      updatedAt: now,
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.MOCK_TESTS).doc(mockTest.id).set(mockTest);
    else memoryMockTests.set(mockTest.id, mockTest);
    return mockTest;
  },

  async updateMockTest(
    id: string,
    patch: Partial<Omit<MockTest, 'id' | 'createdBy' | 'createdAt'>>,
  ): Promise<MockTest> {
    const all = await this.listMockTests();
    const existing = all.find((m) => m.id === id);
    if (!existing) throw Errors.notFound(`Mock test "${id}" not found.`);
    const sections = patch.sections ?? existing.sections;
    const { totalQuestions, totalMarks } = computeMockTotals(sections);
    const next: MockTest = {
      ...existing,
      ...patch,
      id: existing.id,
      sections,
      totalQuestions,
      totalMarks,
      updatedAt: new Date().toISOString(),
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.MOCK_TESTS).doc(id).set(next);
    else memoryMockTests.set(id, next);
    return next;
  },

  async deleteMockTest(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.MOCK_TESTS).doc(id).delete();
    else memoryMockTests.delete(id);
  },

  // ---------------- Test Series ----------------
  async listTestSeries(filter?: { examId?: string; status?: AssessmentStatus; publishedOnly?: boolean }): Promise<TestSeries[]> {
    const db = getFirestoreDb();
    let list: TestSeries[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.TEST_SERIES).get();
      if (!snap.empty) list = snap.docs.map((d: { data: () => unknown }) => d.data() as TestSeries);
    }
    if (list.length === 0) list = Array.from(memoryTestSeries.values());
    if (filter?.publishedOnly) list = list.filter((t) => t.status === 'published');
    if (filter?.examId) list = list.filter((t) => t.examId === filter.examId);
    if (filter?.status) list = list.filter((t) => t.status === filter.status);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async createTestSeries(
    input: Omit<TestSeries, 'id' | 'status' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    actor: UserProfile,
  ): Promise<TestSeries> {
    const now = new Date().toISOString();
    const series: TestSeries = {
      ...input,
      id: `series-${crypto.randomUUID().slice(0, 8)}`,
      status: 'draft',
      createdBy: actor.uid,
      createdAt: now,
      updatedAt: now,
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.TEST_SERIES).doc(series.id).set(series);
    else memoryTestSeries.set(series.id, series);
    return series;
  },

  async updateTestSeries(
    id: string,
    patch: Partial<Omit<TestSeries, 'id' | 'createdBy' | 'createdAt'>>,
  ): Promise<TestSeries> {
    const all = await this.listTestSeries();
    const existing = all.find((t) => t.id === id);
    if (!existing) throw Errors.notFound(`Test series "${id}" not found.`);
    const next: TestSeries = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.TEST_SERIES).doc(id).set(next);
    else memoryTestSeries.set(id, next);
    return next;
  },

  async deleteTestSeries(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.TEST_SERIES).doc(id).delete();
    else memoryTestSeries.delete(id);
  },

  // ---------------- Academic Structure ----------------
  async listSubjects(examId?: string): Promise<SubjectRecord[]> {
    const db = getFirestoreDb();
    let list: SubjectRecord[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.SUBJECTS).get();
      if (!snap.empty) list = snap.docs.map((d: { data: () => unknown }) => d.data() as SubjectRecord);
    }
    if (list.length === 0) list = Array.from(memorySubjects.values());
    if (examId) list = list.filter((s) => s.examId === examId);
    return list.sort((a, b) => a.order - b.order);
  },

  async createSubject(input: Omit<SubjectRecord, 'id'>): Promise<SubjectRecord> {
    const rec: SubjectRecord = { ...input, id: `sub-${crypto.randomUUID().slice(0, 8)}` };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.SUBJECTS).doc(rec.id).set(rec);
    else memorySubjects.set(rec.id, rec);
    return rec;
  },

  async listSyllabi(examId?: string): Promise<SyllabusRecord[]> {
    const db = getFirestoreDb();
    let list: SyllabusRecord[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.SYLLABI).get();
      if (!snap.empty) list = snap.docs.map((d: { data: () => unknown }) => d.data() as SyllabusRecord);
    }
    if (list.length === 0) list = Array.from(memorySyllabi.values());
    if (examId) list = list.filter((s) => s.examId === examId);
    return list;
  },

  async createSyllabus(
    input: Omit<SyllabusRecord, 'id' | 'version' | 'updatedAt'>,
  ): Promise<SyllabusRecord> {
    const rec: SyllabusRecord = {
      ...input,
      id: `syl-${crypto.randomUUID().slice(0, 8)}`,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.SYLLABI).doc(rec.id).set(rec);
    else memorySyllabi.set(rec.id, rec);
    return rec;
  },

  async getDashboardStats(): Promise<AssessmentDashboardStats> {
    const [quizzes, mockTests, testSeries, subjects, syllabi] = await Promise.all([
      this.listQuizzes(),
      this.listMockTests(),
      this.listTestSeries(),
      this.listSubjects(),
      this.listSyllabi(),
    ]);

    return {
      quizzes: {
        total: quizzes.length,
        draft: quizzes.filter((q) => q.status === 'draft').length,
        published: quizzes.filter((q) => q.status === 'published').length,
        scheduled: quizzes.filter((q) => q.status === 'scheduled').length,
        archived: quizzes.filter((q) => q.status === 'archived').length,
      },
      mockTests: {
        total: mockTests.length,
        draft: mockTests.filter((m) => m.status === 'draft').length,
        published: mockTests.filter((m) => m.status === 'published').length,
        scheduled: mockTests.filter((m) => m.status === 'scheduled').length,
        archived: mockTests.filter((m) => m.status === 'archived').length,
      },
      testSeries: {
        total: testSeries.length,
        draft: testSeries.filter((t) => t.status === 'draft').length,
        published: testSeries.filter((t) => t.status === 'published').length,
        archived: testSeries.filter((t) => t.status === 'archived').length,
      },
      subjectsCount: subjects.length,
      syllabiCount: syllabi.length,
    };
  },
};
