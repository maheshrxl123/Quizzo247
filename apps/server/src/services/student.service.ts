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
import {
  SEED_ANNOUNCEMENTS,
  SEED_EXAMS,
  SEED_LEARN_RESOURCES,
  stripAnswerFields,
  type ServerQuestionRecord,
} from '../data/studentSeed.js';
import { cmsService } from './cms.service.js';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';

// Bootstrap in-memory stores keyed by userId
const memoryBookmarks = new Map<string, Map<string, BookmarkItem>>();
const memoryMistakes = new Map<string, Map<string, MistakeItem>>();

function getUserBookmarkMap(userId: string): Map<string, BookmarkItem> {
  let map = memoryBookmarks.get(userId);
  if (!map) {
    map = new Map();
    memoryBookmarks.set(userId, map);
  }
  return map;
}

function getUserMistakeMap(userId: string): Map<string, MistakeItem> {
  let map = memoryMistakes.get(userId);
  if (!map) {
    map = new Map();
    memoryMistakes.set(userId, map);
  }
  return map;
}

async function listAllExams(): Promise<ExamItem[]> {
  const db = getFirestoreDb();
  if (db) {
    const snap = await db.collection(COLLECTIONS.EXAMS).where('published', '==', true).get();
    if (!snap.empty) {
      return snap.docs.map((d: { data: () => unknown }) => d.data() as ExamItem);
    }
  }
  return SEED_EXAMS.filter((e) => e.published);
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
    if (params?.category) {
      exams = exams.filter((e) => e.category === params.category);
    }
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
    const exams = await listAllExams();
    return exams.find((e) => e.id === examId) ?? null;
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
    const questions = await listAllServerQuestions();
    const questionById = new Map(questions.map((q) => [q.id, stripAnswerFields(q)]));

    const db = getFirestoreDb();
    let raw: BookmarkItem[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.BOOKMARKS).where('userId', '==', userId).get();
      raw = snap.docs.map((d: { data: () => unknown }) => d.data() as BookmarkItem);
    } else {
      raw = Array.from(getUserBookmarkMap(userId).values());
    }

    return raw
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((item) => ({ ...item, question: questionById.get(item.questionId) }));
  },

  async addBookmark(userId: string, questionId: string, note?: string): Promise<BookmarkItem> {
    const questions = await listAllServerQuestions();
    const q = questions.find((item) => item.id === questionId);
    if (!q) throw Errors.notFound(`Question "${questionId}" not found.`);

    const entry: BookmarkItem = {
      questionId,
      userId,
      ...(note ? { note } : {}),
      createdAt: new Date().toISOString(),
    };

    const db = getFirestoreDb();
    if (db) {
      await db.collection(COLLECTIONS.BOOKMARKS).doc(`${userId}_${questionId}`).set(entry);
    } else {
      getUserBookmarkMap(userId).set(questionId, entry);
    }

    return { ...entry, question: stripAnswerFields(q) };
  },

  async removeBookmark(userId: string, questionId: string): Promise<void> {
    const db = getFirestoreDb();
    if (db) {
      await db.collection(COLLECTIONS.BOOKMARKS).doc(`${userId}_${questionId}`).delete();
    } else {
      getUserBookmarkMap(userId).delete(questionId);
    }
  },

  async recordMistake(
    userId: string,
    questionId: string,
    selectedOptionId: string,
  ): Promise<MistakeItem> {
    const now = new Date().toISOString();
    const docId = `${userId}_${questionId}`;
    const db = getFirestoreDb();

    if (db) {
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
    }

    const map = getUserMistakeMap(userId);
    const prev = map.get(questionId);
    const next: MistakeItem = {
      questionId,
      userId,
      lastSelectedOptionId: selectedOptionId,
      wrongCount: (prev?.wrongCount ?? 0) + 1,
      resolved: false,
      lastAttemptedAt: now,
    };
    map.set(questionId, next);
    return next;
  },

  async listMistakes(userId: string): Promise<MistakeItem[]> {
    const questions = await listAllServerQuestions();
    const questionById = new Map(questions.map((q) => [q.id, stripAnswerFields(q)]));

    const db = getFirestoreDb();
    let raw: MistakeItem[] = [];
    if (db) {
      const snap = await db.collection(COLLECTIONS.MISTAKES).where('userId', '==', userId).get();
      raw = snap.docs.map((d: { data: () => unknown }) => d.data() as MistakeItem);
    } else {
      raw = Array.from(getUserMistakeMap(userId).values());
    }

    return raw
      .sort((a, b) => b.lastAttemptedAt.localeCompare(a.lastAttemptedAt))
      .map((item) => ({ ...item, question: questionById.get(item.questionId) }));
  },

  async setMistakeResolved(
    userId: string,
    questionId: string,
    resolved: boolean,
  ): Promise<MistakeItem> {
    const docId = `${userId}_${questionId}`;
    const db = getFirestoreDb();

    if (db) {
      const ref = db.collection(COLLECTIONS.MISTAKES).doc(docId);
      const snap = await ref.get();
      if (!snap.exists) throw Errors.notFound('Mistake record not found.');
      const next: MistakeItem = { ...(snap.data() as MistakeItem), resolved };
      await ref.set(next);
      return next;
    }

    const map = getUserMistakeMap(userId);
    const existing = map.get(questionId);
    if (!existing) throw Errors.notFound('Mistake record not found.');
    const next: MistakeItem = { ...existing, resolved };
    map.set(questionId, next);
    return next;
  },

  async listLearnResources(examId?: string): Promise<LearnResource[]> {
    const resources = [...SEED_LEARN_RESOURCES];
    if (examId) {
      return resources.filter((r) => !r.examId || r.examId === examId);
    }
    return resources;
  },

  async getDashboard(user: UserProfile | undefined, communityPostsCount: number): Promise<StudentDashboardData> {
    const [exams, questions, bookmarks, mistakes] = await Promise.all([
      listAllExams(),
      listAllServerQuestions(),
      user ? this.listBookmarks(user.uid) : Promise.resolve([]),
      user ? this.listMistakes(user.uid) : Promise.resolve([]),
    ]);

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
      recentResources: SEED_LEARN_RESOURCES.slice(0, 3),
      announcements: [...SEED_ANNOUNCEMENTS],
    };
  },
};
