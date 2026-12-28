import crypto from 'node:crypto';
import {
  COLLECTIONS,
  type ExamAttemptAnswer,
  type ExamAttemptQuestion,
  type ExamAttemptSectionInfo,
  type ExamAttemptSession,
  type ExamResult,
  type ExamSourceType,
  type ResultHistoryItem,
  type SectionResult,
  type SolutionReviewItem,
  type SubjectPerformance,
  type UserProfile,
} from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';
import { assessmentService } from './assessment.service.js';
import { cmsService } from './cms.service.js';
import { gamificationService } from './gamification.service.js';
import { studentService } from './student.service.js';

interface ServerAttemptRecord {
  session: ExamAttemptSession;
  ownerUid: string | null;
  answerKey: Record<
    string,
    { correctOptionId: string; explanation: string; marks: number; negativeMarks: number; sectionId: string; subject: string; topic: string; difficulty: ExamAttemptQuestion['difficulty']; statement: string; options: ExamAttemptQuestion['options'] }
  >;
  result?: ExamResult;
}

const memoryAttempts = new Map<string, ServerAttemptRecord>();

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export const examEngineService = {
  async startAttempt(
    sourceType: ExamSourceType,
    sourceId: string,
    user?: UserProfile,
  ): Promise<ExamAttemptSession> {
    const publishedBank = await cmsService.getPublishedForStudents();
    const bankMap = new Map(publishedBank.map((q) => [q.id, q]));

    let title = '';
    let instructions = '';
    let durationMinutes = 15;
    let sections: ExamAttemptSectionInfo[] = [];
    const questions: ExamAttemptQuestion[] = [];
    const answerKey: ServerAttemptRecord['answerKey'] = {};

    if (sourceType === 'quiz') {
      const quizzes = await assessmentService.listQuizzes({ publishedOnly: true });
      const quiz = quizzes.find((q) => q.id === sourceId);
      if (!quiz) throw Errors.notFound('Published quiz not found.');
      if (quiz.accessType === 'registered' && !user) {
        throw Errors.unauthenticated('Please sign in to attempt this quiz.');
      }

      title = quiz.title;
      instructions =
        quiz.instructions ||
        'Read each question carefully. Select the best option and click Save & Next.';
      durationMinutes = quiz.durationMinutes;

      const secId = 'main';
      for (const qId of quiz.questionIds) {
        const q = bankMap.get(qId);
        if (!q) continue;
        questions.push({
          id: q.id,
          sectionId: secId,
          subject: q.subject,
          topic: q.topic,
          difficulty: q.difficulty,
          statement: q.statement,
          options: q.options,
          marks: quiz.marksPerQuestion,
          negativeMarks: quiz.negativeMarks,
        });
        answerKey[q.id] = {
          correctOptionId: q.correctOptionId,
          explanation: q.explanation,
          marks: quiz.marksPerQuestion,
          negativeMarks: quiz.negativeMarks,
          sectionId: secId,
          subject: q.subject,
          topic: q.topic,
          difficulty: q.difficulty,
          statement: q.statement,
          options: q.options,
        };
      }
      sections = [
        {
          id: secId,
          name: quiz.subject || 'Quiz Questions',
          questionCount: questions.length,
          marksPerQuestion: quiz.marksPerQuestion,
          negativeMarks: quiz.negativeMarks,
        },
      ];
    } else {
      const mocks = await assessmentService.listMockTests({ publishedOnly: true });
      const mock = mocks.find((m) => m.id === sourceId);
      if (!mock) throw Errors.notFound('Published mock test not found.');
      if (mock.accessType === 'registered' && !user) {
        throw Errors.unauthenticated('Please sign in to attempt this mock test.');
      }

      title = mock.title;
      instructions =
        mock.instructions ||
        'Attempt sections in any order. Answers are automatically saved to the server.';
      durationMinutes = mock.durationMinutes;

      for (const sec of mock.sections) {
        let countInSection = 0;
        for (const qId of sec.questionIds) {
          const q = bankMap.get(qId);
          if (!q) continue;
          countInSection += 1;
          questions.push({
            id: q.id,
            sectionId: sec.id,
            subject: q.subject,
            topic: q.topic,
            difficulty: q.difficulty,
            statement: q.statement,
            options: q.options,
            marks: sec.marksPerQuestion,
            negativeMarks: sec.negativeMarks,
          });
          answerKey[q.id] = {
            correctOptionId: q.correctOptionId,
            explanation: q.explanation,
            marks: sec.marksPerQuestion,
            negativeMarks: sec.negativeMarks,
            sectionId: sec.id,
            subject: q.subject,
            topic: q.topic,
            difficulty: q.difficulty,
            statement: q.statement,
            options: q.options,
          };
        }
        sections.push({
          id: sec.id,
          name: sec.name,
          questionCount: countInSection,
          marksPerQuestion: sec.marksPerQuestion,
          negativeMarks: sec.negativeMarks,
        });
      }
    }

    if (questions.length === 0) {
      throw Errors.validation('This assessment has no published questions available.');
    }

    const totalMarks = round2(questions.reduce((sum, q) => sum + q.marks, 0));
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + durationMinutes * 60 * 1000);
    const attemptId = `att-${crypto.randomUUID().slice(0, 10)}`;

    const answers: Record<string, ExamAttemptAnswer> = {};
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      answers[q.id] = {
        questionId: q.id,
        sectionId: q.sectionId,
        markedForReview: false,
        visited: i === 0,
        timeSpentSeconds: 0,
      };
    }

    const session: ExamAttemptSession = {
      id: attemptId,
      sourceType,
      sourceId,
      title,
      instructions,
      durationMinutes,
      totalQuestions: questions.length,
      totalMarks,
      sections,
      questions,
      answers,
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      status: 'in_progress',
    };

    const record: ServerAttemptRecord = {
      session,
      ownerUid: user?.uid ?? null,
      answerKey,
    };

    memoryAttempts.set(attemptId, record);

    const db = getFirestoreDb();
    if (db && user) {
      await db.collection(COLLECTIONS.ATTEMPTS).doc(attemptId).set({
        ...session,
        ownerUid: user.uid,
      });
    }

    return session;
  },

  async saveAnswer(
    attemptId: string,
    patch: {
      questionId: string;
      selectedOptionId?: string | null;
      markedForReview?: boolean;
      visited?: boolean;
    },
    user?: UserProfile,
  ): Promise<ExamAttemptAnswer> {
    const record = memoryAttempts.get(attemptId);
    if (!record) throw Errors.notFound('Attempt session not found.');
    if (record.ownerUid && record.ownerUid !== user?.uid) {
      throw Errors.forbidden('You do not have access to this attempt.');
    }
    if (record.session.status === 'submitted') {
      throw Errors.conflict('This attempt has already been submitted.');
    }

    const current = record.session.answers[patch.questionId];
    if (!current) throw Errors.notFound('Question does not belong to this attempt.');

    const updated: ExamAttemptAnswer = {
      ...current,
      visited: patch.visited ?? true,
      ...(patch.markedForReview !== undefined ? { markedForReview: patch.markedForReview } : {}),
      ...(patch.selectedOptionId === null
        ? { selectedOptionId: undefined }
        : patch.selectedOptionId !== undefined
          ? { selectedOptionId: patch.selectedOptionId }
          : {}),
    };
    record.session.answers[patch.questionId] = updated;
    return updated;
  },

  async submitAttempt(attemptId: string, user?: UserProfile): Promise<ExamResult> {
    const record = memoryAttempts.get(attemptId);
    if (!record) throw Errors.notFound('Attempt session not found.');
    if (record.ownerUid && record.ownerUid !== user?.uid) {
      throw Errors.forbidden('You do not have access to this attempt.');
    }
    if (record.result) return record.result;

    const { session, answerKey } = record;
    const submittedAt = new Date().toISOString();
    const timeTakenSeconds = Math.max(
      1,
      Math.round((Date.now() - new Date(session.startedAt).getTime()) / 1000),
    );

    const sectionAgg = new Map<string, SectionResult>();
    for (const sec of session.sections) {
      sectionAgg.set(sec.id, {
        sectionId: sec.id,
        name: sec.name,
        totalQuestions: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        score: 0,
        maxMarks: 0,
      });
    }

    const subjectAgg = new Map<string, { subject: string; total: number; correct: number; incorrect: number }>();
    const solutions: SolutionReviewItem[] = [];

    let totalScore = 0;
    let correct = 0;
    let incorrect = 0;
    let unattempted = 0;

    for (const q of session.questions) {
      const key = answerKey[q.id];
      const ans = session.answers[q.id];
      const selected = ans?.selectedOptionId;
      const secRes = sectionAgg.get(q.sectionId)!;
      secRes.totalQuestions += 1;
      secRes.maxMarks = round2(secRes.maxMarks + key.marks);

      const subj = subjectAgg.get(key.subject) ?? {
        subject: key.subject,
        total: 0,
        correct: 0,
        incorrect: 0,
      };
      subj.total += 1;

      let isCorrect = false;
      let marksAwarded = 0;

      if (!selected) {
        unattempted += 1;
        secRes.unattempted += 1;
      } else if (selected === key.correctOptionId) {
        isCorrect = true;
        correct += 1;
        secRes.attempted += 1;
        secRes.correct += 1;
        subj.correct += 1;
        marksAwarded = key.marks;
      } else {
        incorrect += 1;
        secRes.attempted += 1;
        secRes.incorrect += 1;
        subj.incorrect += 1;
        marksAwarded = -key.negativeMarks;

        if (user) {
          void studentService.recordMistake(user.uid, q.id, selected).catch(() => undefined);
        }
      }

      secRes.score = round2(secRes.score + marksAwarded);
      totalScore = round2(totalScore + marksAwarded);
      subjectAgg.set(key.subject, subj);

      solutions.push({
        questionId: q.id,
        sectionName: secRes.name,
        statement: key.statement,
        options: key.options,
        selectedOptionId: selected,
        correctOptionId: key.correctOptionId,
        isCorrect,
        marksAwarded: round2(marksAwarded),
        explanation: key.explanation,
        subject: key.subject,
        topic: key.topic,
        difficulty: key.difficulty,
      });
    }

    const attempted = correct + incorrect;
    const maxMarks = session.totalMarks;
    const percentage = maxMarks > 0 ? round2((totalScore / maxMarks) * 100) : 0;
    const accuracy = attempted > 0 ? round2((correct / attempted) * 100) : 0;

    const subjectPerformance: SubjectPerformance[] = Array.from(subjectAgg.values()).map((s) => ({
      ...s,
      accuracy: s.correct + s.incorrect > 0 ? round2((s.correct / (s.correct + s.incorrect)) * 100) : 0,
    }));

    const result: ExamResult = {
      attemptId,
      sourceType: session.sourceType,
      sourceId: session.sourceId,
      title: session.title,
      totalScore,
      maxMarks,
      percentage,
      accuracy,
      correct,
      incorrect,
      unattempted,
      timeTakenSeconds,
      submittedAt,
      sectionResults: Array.from(sectionAgg.values()),
      subjectPerformance,
      solutions,
    };

    session.status = 'submitted';
    record.result = result;

    if (user) {
      const xpEarned = 25 + correct * 10 + (percentage === 100 ? 50 : 0);
      void gamificationService
        .awardXp(user, xpEarned, `Completed: ${session.title}`, {
          completedTest: true,
          isPerfectScore: percentage === 100,
        })
        .catch(() => undefined);
    }

    const db = getFirestoreDb();
    if (db && user) {
      await db.collection(COLLECTIONS.RESULTS).doc(attemptId).set({
        ...result,
        ownerUid: user.uid,
      });
      await db.collection(COLLECTIONS.ATTEMPTS).doc(attemptId).set(
        { status: 'submitted', submittedAt },
        { merge: true },
      );
    }

    return result;
  },

  async getResult(attemptId: string, user?: UserProfile): Promise<ExamResult> {
    const record = memoryAttempts.get(attemptId);
    if (record) {
      if (record.ownerUid && record.ownerUid !== user?.uid) {
        throw Errors.forbidden('You do not have access to this result.');
      }
      if (!record.result) {
        throw Errors.conflict('This attempt has not been submitted yet.');
      }
      return record.result;
    }

    const db = getFirestoreDb();
    if (db && user) {
      const snap = await db.collection(COLLECTIONS.RESULTS).doc(attemptId).get();
      if (snap.exists) {
        const data = snap.data() as ExamResult & { ownerUid?: string };
        if (data.ownerUid && data.ownerUid !== user.uid) {
          throw Errors.forbidden('You do not have access to this result.');
        }
        return data;
      }
    }

    throw Errors.notFound('Result not found.');
  },

  async listHistory(userId: string): Promise<ResultHistoryItem[]> {
    const items: ResultHistoryItem[] = [];
    for (const rec of memoryAttempts.values()) {
      if (rec.ownerUid === userId && rec.result) {
        const r = rec.result;
        items.push({
          attemptId: r.attemptId,
          sourceType: r.sourceType,
          sourceId: r.sourceId,
          title: r.title,
          totalScore: r.totalScore,
          maxMarks: r.maxMarks,
          percentage: r.percentage,
          accuracy: r.accuracy,
          correct: r.correct,
          incorrect: r.incorrect,
          unattempted: r.unattempted,
          timeTakenSeconds: r.timeTakenSeconds,
          submittedAt: r.submittedAt,
        });
      }
    }
    return items.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  },
};
