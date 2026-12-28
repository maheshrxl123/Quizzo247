import type { QuestionDifficulty, QuestionOption } from './student.js';

export type PaletteState =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked_for_review'
  | 'answered_and_marked';

export type ExamSourceType = 'quiz' | 'mock_test';

export interface ExamAttemptAnswer {
  questionId: string;
  sectionId: string;
  selectedOptionId?: string;
  markedForReview: boolean;
  visited: boolean;
  timeSpentSeconds: number;
}

/** Answer-stripped question served to the client before submission (PRD Section 7.5). */
export interface ExamAttemptQuestion {
  id: string;
  sectionId: string;
  subject: string;
  topic: string;
  difficulty: QuestionDifficulty;
  statement: string;
  options: QuestionOption[];
  marks: number;
  negativeMarks: number;
}

export interface ExamAttemptSectionInfo {
  id: string;
  name: string;
  questionCount: number;
  marksPerQuestion: number;
  negativeMarks: number;
}

export interface ExamAttemptSession {
  id: string;
  sourceType: ExamSourceType;
  sourceId: string;
  title: string;
  instructions: string;
  durationMinutes: number;
  totalQuestions: number;
  totalMarks: number;
  sections: ExamAttemptSectionInfo[];
  questions: ExamAttemptQuestion[];
  answers: Record<string, ExamAttemptAnswer>;
  startedAt: string;
  expiresAt: string;
  status: 'in_progress' | 'submitted';
}

export interface SectionResult {
  sectionId: string;
  name: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  score: number;
  maxMarks: number;
}

export interface SubjectPerformance {
  subject: string;
  total: number;
  correct: number;
  incorrect: number;
  accuracy: number;
}

export interface SolutionReviewItem {
  questionId: string;
  sectionName: string;
  statement: string;
  options: QuestionOption[];
  selectedOptionId?: string;
  correctOptionId: string;
  isCorrect: boolean;
  marksAwarded: number;
  explanation: string;
  subject: string;
  topic: string;
  difficulty: QuestionDifficulty;
}

export interface ExamResult {
  attemptId: string;
  sourceType: ExamSourceType;
  sourceId: string;
  title: string;
  totalScore: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  timeTakenSeconds: number;
  submittedAt: string;
  sectionResults: SectionResult[];
  subjectPerformance: SubjectPerformance[];
  solutions: SolutionReviewItem[];
}

export interface ResultHistoryItem {
  attemptId: string;
  sourceType: ExamSourceType;
  sourceId: string;
  title: string;
  totalScore: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  timeTakenSeconds: number;
  submittedAt: string;
}

export function getPaletteState(answer?: ExamAttemptAnswer): PaletteState {
  if (!answer || !answer.visited) return 'not_visited';
  const hasAnswer = Boolean(answer.selectedOptionId);
  if (hasAnswer && answer.markedForReview) return 'answered_and_marked';
  if (hasAnswer) return 'answered';
  if (answer.markedForReview) return 'marked_for_review';
  return 'not_answered';
}
