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
  async listQuizzes(filter?: { examId?: string; status?: AssessmentStatus; publishedOnly?: boolean }): Promise<Quiz[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.QUIZZES).get();
    let list = snap.docs.map((d: { data: () => unknown }) => d.data() as Quiz);
    if (filter?.publishedOnly) list = list.filter((q: Quiz) => q.status === 'published');
    if (filter?.examId) list = list.filter((q: Quiz) => q.examId === filter.examId);
    if (filter?.status) list = list.filter((q: Quiz) => q.status === filter.status);
    return list.sort((a: Quiz, b: Quiz) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async createQuiz(
    input: Omit<Quiz, 'id' | 'totalMarks' | 'status' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    actor: UserProfile,
  ): Promise<Quiz> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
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
    await db.collection(COLLECTIONS.QUIZZES).doc(quiz.id).set(quiz);
    return quiz;
  },

  async updateQuiz(id: string, patch: Partial<Omit<Quiz, 'id' | 'createdBy' | 'createdAt'>>): Promise<Quiz> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const ref = db.collection(COLLECTIONS.QUIZZES).doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound(`Quiz "${id}" not found.`);
    const existing = snap.data() as Quiz;
    const qIds = patch.questionIds ?? existing.questionIds;
    const mpq = patch.marksPerQuestion ?? existing.marksPerQuestion;
    const next: Quiz = {
      ...existing,
      ...patch,
      id: existing.id,
      totalMarks: qIds.length * mpq,
      updatedAt: new Date().toISOString(),
    };
    await ref.set(next);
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
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    await db.collection(COLLECTIONS.QUIZZES).doc(id).delete();
  },

  async listMockTests(filter?: { examId?: string; status?: AssessmentStatus; publishedOnly?: boolean }): Promise<MockTest[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.MOCK_TESTS).get();
    let list = snap.docs.map((d: { data: () => unknown }) => d.data() as MockTest);
    if (filter?.publishedOnly) list = list.filter((m: MockTest) => m.status === 'published');
    if (filter?.examId) list = list.filter((m: MockTest) => m.examId === filter.examId);
    if (filter?.status) list = list.filter((m: MockTest) => m.status === filter.status);
    return list.sort((a: MockTest, b: MockTest) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async createMockTest(
    input: Omit<MockTest, 'id' | 'totalQuestions' | 'totalMarks' | 'status' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    actor: UserProfile,
  ): Promise<MockTest> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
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
    await db.collection(COLLECTIONS.MOCK_TESTS).doc(mockTest.id).set(mockTest);
    return mockTest;
  },

  async updateMockTest(id: string, patch: Partial<Omit<MockTest, 'id' | 'createdBy' | 'createdAt'>>): Promise<MockTest> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const ref = db.collection(COLLECTIONS.MOCK_TESTS).doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound(`Mock test "${id}" not found.`);
    const existing = snap.data() as MockTest;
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
    await ref.set(next);
    return next;
  },

  async deleteMockTest(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    await db.collection(COLLECTIONS.MOCK_TESTS).doc(id).delete();
  },

  async listTestSeries(filter?: { examId?: string; status?: AssessmentStatus; publishedOnly?: boolean }): Promise<TestSeries[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.TEST_SERIES).get();
    let list = snap.docs.map((d: { data: () => unknown }) => d.data() as TestSeries);
    if (filter?.publishedOnly) list = list.filter((t: TestSeries) => t.status === 'published');
    if (filter?.examId) list = list.filter((t: TestSeries) => t.examId === filter.examId);
    if (filter?.status) list = list.filter((t: TestSeries) => t.status === filter.status);
    return list.sort((a: TestSeries, b: TestSeries) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async createTestSeries(
    input: Omit<TestSeries, 'id' | 'status' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    actor: UserProfile,
  ): Promise<TestSeries> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const now = new Date().toISOString();
    const series: TestSeries = {
      ...input,
      id: `series-${crypto.randomUUID().slice(0, 8)}`,
      status: 'draft',
      createdBy: actor.uid,
      createdAt: now,
      updatedAt: now,
    };
    await db.collection(COLLECTIONS.TEST_SERIES).doc(series.id).set(series);
    return series;
  },

  async updateTestSeries(id: string, patch: Partial<Omit<TestSeries, 'id' | 'createdBy' | 'createdAt'>>): Promise<TestSeries> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const ref = db.collection(COLLECTIONS.TEST_SERIES).doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound(`Test series "${id}" not found.`);
    const next: TestSeries = {
      ...(snap.data() as TestSeries),
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    await ref.set(next);
    return next;
  },

  async deleteTestSeries(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    await db.collection(COLLECTIONS.TEST_SERIES).doc(id).delete();
  },

  async listSubjects(examId?: string): Promise<SubjectRecord[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.SUBJECTS).get();
    let list = snap.docs.map((d: { data: () => unknown }) => d.data() as SubjectRecord);
    if (examId) list = list.filter((s: SubjectRecord) => s.examId === examId);
    return list.sort((a: SubjectRecord, b: SubjectRecord) => a.order - b.order);
  },

  async createSubject(input: Omit<SubjectRecord, 'id'>): Promise<SubjectRecord> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const rec: SubjectRecord = { ...input, id: `sub-${crypto.randomUUID().slice(0, 8)}` };
    await db.collection(COLLECTIONS.SUBJECTS).doc(rec.id).set(rec);
    return rec;
  },

  async listSyllabi(examId?: string): Promise<SyllabusRecord[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.SYLLABI).get();
    let list = snap.docs.map((d: { data: () => unknown }) => d.data() as SyllabusRecord);
    if (examId) list = list.filter((s: SyllabusRecord) => s.examId === examId);
    return list;
  },

  async createSyllabus(input: Omit<SyllabusRecord, 'id' | 'version' | 'updatedAt'>): Promise<SyllabusRecord> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    const rec: SyllabusRecord = {
      ...input,
      id: `syl-${crypto.randomUUID().slice(0, 8)}`,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    await db.collection(COLLECTIONS.SYLLABI).doc(rec.id).set(rec);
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
