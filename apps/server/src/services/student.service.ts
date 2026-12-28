import {
  COLLECTIONS,
  type BookmarkItem,
  type ExamCategory,
  type ExamItem,
  type LearnResource,
  type MistakeItem,
  type PracticeCheckResult,
  type PracticeQuestion,
  type QuestionDifficulty,
  type StudentDashboardData,
  type UserProfile,
} from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';
import { stripAnswerFields, type ServerQuestionRecord } from '../lib/questionUtils.js';
import { cmsService } from './cms.service.js';

async function listAllExams(): Promise<ExamItem[]> {
  const db = getFirestoreDb();
  if (!db) return [];
  const snap = await db.collection(COLLECTIONS.EXAMS).where('published', '==', true).get();
  return snap.docs.map((d: { data: () => unknown }) => d.data() as ExamItem);
}

async function listAllServerQuestions(): Promise<ServerQuestionRecord[]> {
  return cmsService.getPublishedForStudents();
}

export interface QuestionFilterParams {
  examId?: string;
  subject?: string;
  difficulty?: QuestionDifficulty;
  isPyq?: boolean;
  search?: string;
}

export const studentService = {
  async listExams(params?: { category?: ExamCategory; search?: string }): Promise<ExamItem[]> {
    let exams = await listAllExams();
    if (params?.category) exams = exams.filter((e) => e.category === params.category);
    if (params?.search) {
      const q = params.search.toLowerCase();
      exams = exams.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.shortName.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.categoryLabel.toLowerCase().includes(q),
      );
    }
    return exams;
  },

  async getExamById(examId: string): Promise<ExamItem | null> {
    const db = getFirestoreDb();
    if (!db) return null;
    const snap = await db.collection(COLLECTIONS.EXAMS).doc(examId).get();
    if (!snap.exists) return null;
    const exam = snap.data() as ExamItem;
    return exam.published ? exam : null;
  },

  async listQuestions(filters: QuestionFilterParams): Promise<PracticeQuestion[]> {
    let items = await listAllServerQuestions();
    if (filters.examId) items = items.filter((q) => q.examId === filters.examId);
    if (filters.subject) {
      const sub = filters.subject.toLowerCase();
      items = items.filter((q) => q.subject.toLowerCase() === sub);
    }
    if (filters.difficulty) items = items.filter((q) => q.difficulty === filters.difficulty);
    if (filters.isPyq !== undefined) items = items.filter((q) => q.isPyq === filters.isPyq);
    if (filters.search) {
      const term = filters.search.toLowerCase();
      items = items.filter(
        (q) =>
          q.statement.toLowerCase().includes(term) ||
          q.subject.toLowerCase().includes(term) ||
          q.chapter.toLowerCase().includes(term) ||
          q.topic.toLowerCase().includes(term) ||
          q.tags.some((t) => t.toLowerCase().includes(term)),
      );
    }
    return items.map(stripAnswerFields);
  },

  async checkQuestionAnswer(
    questionId: string,
    selectedOptionId: string,
    user?: UserProfile,
  ): Promise<PracticeCheckResult> {
    const questions = await listAllServerQuestions();
    const question = questions.find((q) => q.id === questionId);
    if (!question) throw Errors.notFound(`Question "${questionId}" not found.`);

    const isCorrect = question.correctOptionId === selectedOptionId;
    let recordedToMistakes = false;

    if (user && !isCorrect) {
      await this.recordMistake(user.uid, questionId, selectedOptionId);
      recordedToMistakes = true;
    }

    return {
      questionId,
      selectedOptionId,
      correctOptionId: question.correctOptionId,
      isCorrect,
      explanation: question.explanation,
      recordedToMistakes,
    };
  },

  async listBookmarks(userId: string): Promise<BookmarkItem[]> {
    const db = getFirestoreDb();
    if (!db) return [];

    const [questions, snap] = await Promise.all([
      listAllServerQuestions(),
      db.collection(COLLECTIONS.BOOKMARKS).where('userId', '==', userId).get(),
    ]);
    const questionById = new Map(questions.map((q) => [q.id, stripAnswerFields(q)]));
    return snap.docs
      .map((d: { data: () => unknown }) => d.data() as BookmarkItem)
      .sort((a: BookmarkItem, b: BookmarkItem) => b.createdAt.localeCompare(a.createdAt))
      .map((item: BookmarkItem) => ({ ...item, question: questionById.get(item.questionId) }));
  },

  async addBookmark(userId: string, questionId: string, note?: string): Promise<BookmarkItem> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const questions = await listAllServerQuestions();
    const q = questions.find((item) => item.id === questionId);
    if (!q) throw Errors.notFound(`Question "${questionId}" not found.`);

    const entry: BookmarkItem = {
      questionId,
      userId,
      ...(note ? { note } : {}),
      createdAt: new Date().toISOString(),
    };
    await db.collection(COLLECTIONS.BOOKMARKS).doc(`${userId}_${questionId}`).set(entry);
    return { ...entry, question: stripAnswerFields(q) };
  },

  async removeBookmark(userId: string, questionId: string): Promise<void> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    await db.collection(COLLECTIONS.BOOKMARKS).doc(`${userId}_${questionId}`).delete();
  },

  async recordMistake(
    userId: string,
    questionId: string,
    selectedOptionId: string,
  ): Promise<MistakeItem> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const now = new Date().toISOString();
    const docId = `${userId}_${questionId}`;
    const ref = db.collection(COLLECTIONS.MISTAKES).doc(docId);
    const snap = await ref.get();
    const prev = snap.exists ? (snap.data() as MistakeItem) : null;
    const next: MistakeItem = {
      questionId,
      userId,
      lastSelectedOptionId: selectedOptionId,
      wrongCount: (prev?.wrongCount ?? 0) + 1,
      resolved: false,
      lastAttemptedAt: now,
    };
    await ref.set(next);
    return next;
  },

  async listMistakes(userId: string): Promise<MistakeItem[]> {
    const db = getFirestoreDb();
    if (!db) return [];

    const [questions, snap] = await Promise.all([
      listAllServerQuestions(),
      db.collection(COLLECTIONS.MISTAKES).where('userId', '==', userId).get(),
    ]);
    const questionById = new Map(questions.map((q) => [q.id, stripAnswerFields(q)]));
    return snap.docs
      .map((d: { data: () => unknown }) => d.data() as MistakeItem)
      .sort((a: MistakeItem, b: MistakeItem) => b.lastAttemptedAt.localeCompare(a.lastAttemptedAt))
      .map((item: MistakeItem) => ({ ...item, question: questionById.get(item.questionId) }));
  },

  async setMistakeResolved(
    userId: string,
    questionId: string,
    resolved: boolean,
  ): Promise<MistakeItem> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const ref = db.collection(COLLECTIONS.MISTAKES).doc(`${userId}_${questionId}`);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound('Mistake record not found.');
    const next: MistakeItem = { ...(snap.data() as MistakeItem), resolved };
    await ref.set(next);
    return next;
  },

  async listLearnResources(examId?: string): Promise<LearnResource[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.NOTES).get();
    let resources = snap.docs.map((d: { data: () => unknown }) => d.data() as LearnResource);
    if (examId) resources = resources.filter((r: LearnResource) => !r.examId || r.examId === examId);
    return resources;
  },

  async getDashboard(user: UserProfile | undefined, communityPostsCount: number): Promise<StudentDashboardData> {
    const db = getFirestoreDb();
    const [exams, questions, bookmarks, mistakes, resources] = await Promise.all([
      listAllExams(),
      listAllServerQuestions(),
      user ? this.listBookmarks(user.uid) : Promise.resolve([]),
      user ? this.listMistakes(user.uid) : Promise.resolve([]),
      this.listLearnResources(),
    ]);

    let announcements: StudentDashboardData['announcements'] = [];
    if (db) {
      const snap = await db
        .collection(COLLECTIONS.NOTIFICATIONS)
        .orderBy('createdAt', 'desc')
        .limit(5)
        .get()
        .catch(() => null);
      if (snap) {
        announcements = snap.docs.map((d: { data: () => Record<string, unknown> }) => {
          const data = d.data();
          return {
            id: String(data.id ?? d.data()),
            title: String(data.title ?? ''),
            body: String(data.message ?? data.body ?? ''),
            publishedAt: String(data.createdAt ?? new Date().toISOString()),
          };
        });
      }
    }

    const targetExam = user?.targetExamId
      ? (exams.find((e) => e.id === user.targetExamId) ?? null)
      : null;

    return {
      targetExam,
      popularExams: exams.filter((e) => e.isPopular).slice(0, 6),
      stats: {
        bookmarksCount: bookmarks.length,
        mistakesCount: mistakes.filter((m) => !m.resolved).length,
        availableQuestionsCount: questions.length,
        communityPostsCount,
      },
      recentResources: resources.slice(0, 3),
      announcements,
    };
  },
};
