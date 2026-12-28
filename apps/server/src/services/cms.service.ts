import crypto from 'node:crypto';
import {
  COLLECTIONS,
  QUESTION_STATUSES,
  type BulkImportResult,
  type BulkImportRowError,
  type CMSDashboardStats,
  type CMSQuestion,
  type CMSQuestionType,
  type CMSQuestionUpsertInput,
  type QuestionReport,
  type QuestionReportReason,
  type QuestionReportStatus,
  type QuestionStatus,
  type QuestionVersionRecord,
  type UserProfile,
} from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';
import type { ServerQuestionRecord } from '../lib/questionUtils.js';

function normalizeStatement(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim();
}

export interface CMSQuestionFilters {
  examId?: string;
  subject?: string;
  difficulty?: string;
  type?: CMSQuestionType;
  status?: QuestionStatus;
  pyqYear?: number;
  search?: string;
}

async function loadAllQuestions(): Promise<CMSQuestion[]> {
  const db = getFirestoreDb();
  if (!db) return [];
  const snap = await db.collection(COLLECTIONS.QUESTIONS).get();
  return snap.docs.map((d: { data: () => unknown }) => d.data() as CMSQuestion);
}

async function recordVersion(
  q: CMSQuestion,
  editor: UserProfile,
  changeSummary: string,
): Promise<void> {
  const db = getFirestoreDb();
  if (!db) return;
  const entry: QuestionVersionRecord = {
    id: `ver-${crypto.randomUUID().slice(0, 8)}`,
    questionId: q.id,
    version: q.version,
    statement: q.statement,
    explanation: q.explanation,
    correctOptionId: q.correctOptionId,
    status: q.status,
    editorUid: editor.uid,
    editorName: editor.displayName || editor.email,
    changeSummary,
    createdAt: new Date().toISOString(),
  };
  await db.collection(COLLECTIONS.QUESTION_VERSIONS).doc(entry.id).set(entry);
}

export const cmsService = {
  async getPublishedForStudents(): Promise<ServerQuestionRecord[]> {
    const all = await loadAllQuestions();
    return all
      .filter((q) => q.published && q.status === 'published')
      .map((q) => ({
        id: q.id,
        examId: q.examId,
        subject: q.subject,
        chapter: q.chapter,
        topic: q.topic,
        difficulty: q.difficulty,
        type: (['single_choice', 'multiple_choice', 'true_false', 'numerical'].includes(q.type)
          ? q.type
          : 'single_choice') as ServerQuestionRecord['type'],
        statement: q.statement,
        options: q.options,
        correctOptionId: q.correctOptionId,
        explanation: q.explanation,
        isPyq: q.isPyq,
        pyqYear: q.pyqYear,
        language: q.language,
        tags: q.tags,
        published: true,
      }));
  },

  async listQuestions(filters: CMSQuestionFilters): Promise<CMSQuestion[]> {
    let items = await loadAllQuestions();
    if (filters.examId) items = items.filter((q) => q.examId === filters.examId);
    if (filters.subject) {
      const sub = filters.subject.toLowerCase();
      items = items.filter((q) => q.subject.toLowerCase().includes(sub));
    }
    if (filters.difficulty) items = items.filter((q) => q.difficulty === filters.difficulty);
    if (filters.type) items = items.filter((q) => q.type === filters.type);
    if (filters.status) items = items.filter((q) => q.status === filters.status);
    if (filters.pyqYear) items = items.filter((q) => q.pyqYear === filters.pyqYear);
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
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async getQuestionById(id: string): Promise<CMSQuestion | null> {
    const db = getFirestoreDb();
    if (!db) return null;
    const snap = await db.collection(COLLECTIONS.QUESTIONS).doc(id).get();
    return snap.exists ? (snap.data() as CMSQuestion) : null;
  },

  async createQuestion(input: CMSQuestionUpsertInput, actor: UserProfile): Promise<CMSQuestion> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const now = new Date().toISOString();
    const id = `q-${crypto.randomUUID().slice(0, 8)}`;
    const question: CMSQuestion = {
      id,
      examId: input.examId,
      subject: input.subject,
      chapter: input.chapter,
      topic: input.topic,
      difficulty: input.difficulty,
      type: input.type,
      statement: input.statement,
      ...(input.description ? { description: input.description } : {}),
      options: input.options,
      correctOptionId: input.correctOptionId,
      ...(input.correctOptionIds ? { correctOptionIds: input.correctOptionIds } : {}),
      explanation: input.explanation,
      marks: input.marks ?? 2,
      negativeMarks: input.negativeMarks ?? 0.5,
      language: input.language ?? 'en',
      isPyq: Boolean(input.isPyq),
      ...(input.pyqYear ? { pyqYear: input.pyqYear } : {}),
      ...(input.pyqSource ? { pyqSource: input.pyqSource } : {}),
      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      tags: input.tags ?? [],
      status: 'draft',
      published: false,
      version: 1,
      createdBy: actor.uid,
      updatedBy: actor.uid,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection(COLLECTIONS.QUESTIONS).doc(id).set(question);
    await recordVersion(question, actor, 'Initial draft created');
    return question;
  },

  async updateQuestion(
    id: string,
    input: Partial<CMSQuestionUpsertInput>,
    actor: UserProfile,
    changeSummary = 'Question edited',
  ): Promise<CMSQuestion> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const existing = await this.getQuestionById(id);
    if (!existing) throw Errors.notFound(`Question "${id}" not found.`);

    const updated: CMSQuestion = {
      ...existing,
      ...input,
      id: existing.id,
      version: existing.version + 1,
      updatedBy: actor.uid,
      updatedAt: new Date().toISOString(),
    };
    await db.collection(COLLECTIONS.QUESTIONS).doc(id).set(updated);
    await recordVersion(updated, actor, changeSummary);
    return updated;
  },

  async transitionStatus(
    id: string,
    status: QuestionStatus,
    actor: UserProfile,
    reviewerComment?: string,
  ): Promise<CMSQuestion> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const existing = await this.getQuestionById(id);
    if (!existing) throw Errors.notFound(`Question "${id}" not found.`);

    const updated: CMSQuestion = {
      ...existing,
      status,
      published: status === 'published',
      ...(reviewerComment !== undefined ? { reviewerComment } : {}),
      version: existing.version + 1,
      updatedBy: actor.uid,
      updatedAt: new Date().toISOString(),
    };
    await db.collection(COLLECTIONS.QUESTIONS).doc(id).set(updated);
    await recordVersion(
      updated,
      actor,
      `Status changed: ${existing.status} → ${status}${reviewerComment ? ` (${reviewerComment})` : ''}`,
    );
    return updated;
  },

  async deleteQuestion(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');
    await db.collection(COLLECTIONS.QUESTIONS).doc(id).delete();
  },

  async bulkDelete(ids: string[]): Promise<number> {
    for (const id of ids) await this.deleteQuestion(id);
    return ids.length;
  },

  async listVersions(questionId: string): Promise<QuestionVersionRecord[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db
      .collection(COLLECTIONS.QUESTION_VERSIONS)
      .where('questionId', '==', questionId)
      .get();
    return snap.docs
      .map((d: { data: () => unknown }) => d.data() as QuestionVersionRecord)
      .sort((a: QuestionVersionRecord, b: QuestionVersionRecord) => b.version - a.version);
  },

  async detectDuplicates(): Promise<Array<{ normalized: string; ids: string[]; statement: string }>> {
    const all = await loadAllQuestions();
    const groups = new Map<string, CMSQuestion[]>();
    for (const q of all) {
      const key = normalizeStatement(q.statement);
      if (!key) continue;
      const list = groups.get(key) ?? [];
      list.push(q);
      groups.set(key, list);
    }
    const result: Array<{ normalized: string; ids: string[]; statement: string }> = [];
    for (const [normalized, list] of groups.entries()) {
      if (list.length > 1) {
        result.push({ normalized, ids: list.map((q) => q.id), statement: list[0].statement });
      }
    }
    return result;
  },

  async bulkImport(rows: Array<Partial<CMSQuestionUpsertInput>>, actor: UserProfile): Promise<BulkImportResult> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const existing = await loadAllQuestions();
    const seen = new Set(existing.map((q) => normalizeStatement(q.statement)));
    const errors: BulkImportRowError[] = [];
    const importedIds: string[] = [];
    let skippedDuplicates = 0;

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row.statement || !row.examId || !row.subject || !row.explanation) {
        errors.push({ rowIndex: i + 1, message: 'Missing required field (examId, subject, statement, or explanation).' });
        continue;
      }
      if (!Array.isArray(row.options) || row.options.length < 2) {
        errors.push({ rowIndex: i + 1, message: 'At least 2 options are required.' });
        continue;
      }
      if (!row.correctOptionId || !row.options.some((o) => o.id === row.correctOptionId)) {
        errors.push({ rowIndex: i + 1, message: 'correctOptionId must match one of the provided options.' });
        continue;
      }
      const norm = normalizeStatement(row.statement);
      if (seen.has(norm)) {
        skippedDuplicates += 1;
        continue;
      }
      seen.add(norm);

      const created = await this.createQuestion(
        {
          examId: row.examId,
          subject: row.subject,
          chapter: row.chapter || 'General',
          topic: row.topic || 'General',
          difficulty: row.difficulty || 'medium',
          type: row.type || 'single_choice',
          statement: row.statement,
          options: row.options,
          correctOptionId: row.correctOptionId,
          explanation: row.explanation,
          marks: row.marks ?? 2,
          negativeMarks: row.negativeMarks ?? 0.5,
          language: row.language ?? 'en',
          isPyq: Boolean(row.isPyq),
          pyqYear: row.pyqYear,
          tags: row.tags ?? [],
        },
        actor,
      );
      importedIds.push(created.id);
    }

    return {
      totalReceived: rows.length,
      importedCount: importedIds.length,
      skippedDuplicates,
      errors,
      importedIds,
    };
  },

  async createReport(
    questionId: string,
    reason: QuestionReportReason,
    details: string,
    reporter: UserProfile,
  ): Promise<QuestionReport> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const q = await this.getQuestionById(questionId);
    if (!q) throw Errors.notFound(`Question "${questionId}" not found.`);

    const now = new Date().toISOString();
    const report: QuestionReport = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      questionId,
      questionStatement: q.statement,
      reason,
      details,
      reportedBy: reporter.uid,
      reporterName: reporter.displayName || reporter.email,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };
    await db.collection(COLLECTIONS.QUESTION_REPORTS).doc(report.id).set(report);
    return report;
  },

  async listReports(status?: QuestionReportStatus): Promise<QuestionReport[]> {
    const db = getFirestoreDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTIONS.QUESTION_REPORTS).orderBy('createdAt', 'desc').get();
    const list = snap.docs.map((d: { data: () => unknown }) => d.data() as QuestionReport);
    return status ? list.filter((r: QuestionReport) => r.status === status) : list;
  },

  async resolveReport(
    reportId: string,
    status: QuestionReportStatus,
    resolutionNote: string,
    actor: UserProfile,
  ): Promise<QuestionReport> {
    const db = getFirestoreDb();
    if (!db) throw Errors.databaseUnavailable('Cloud Firestore is not configured on the server.');

    const ref = db.collection(COLLECTIONS.QUESTION_REPORTS).doc(reportId);
    const snap = await ref.get();
    if (!snap.exists) throw Errors.notFound('Question report not found.');
    const next: QuestionReport = {
      ...(snap.data() as QuestionReport),
      status,
      resolutionNote,
      resolvedBy: actor.uid,
      updatedAt: new Date().toISOString(),
    };
    await ref.set(next);
    return next;
  },

  async getDashboardStats(): Promise<CMSDashboardStats> {
    const db = getFirestoreDb();
    const [all, duplicates, reports] = await Promise.all([
      loadAllQuestions(),
      this.detectDuplicates(),
      this.listReports('open'),
    ]);

    let recentVersions: QuestionVersionRecord[] = [];
    if (db) {
      const vSnap = await db
        .collection(COLLECTIONS.QUESTION_VERSIONS)
        .orderBy('createdAt', 'desc')
        .limit(8)
        .get()
        .catch(() => null);
      if (vSnap) {
        recentVersions = vSnap.docs.map((d: { data: () => unknown }) => d.data() as QuestionVersionRecord);
      }
    }

    const byStatus = Object.fromEntries(
      QUESTION_STATUSES.map((s) => [s, 0]),
    ) as Record<QuestionStatus, number>;
    for (const q of all) byStatus[q.status] = (byStatus[q.status] ?? 0) + 1;

    return {
      totalQuestions: all.length,
      byStatus,
      openReports: reports.length,
      duplicateGroups: duplicates.length,
      recentVersions,
    };
  },
};
