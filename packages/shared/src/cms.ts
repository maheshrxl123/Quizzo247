import type { QuestionDifficulty, QuestionOption } from './student.js';

export type QuestionStatus =
  | 'draft'
  | 'submitted_for_review'
  | 'under_review'
  | 'changes_requested'
  | 'approved'
  | 'published'
  | 'archived';

export const QUESTION_STATUSES: readonly QuestionStatus[] = [
  'draft',
  'submitted_for_review',
  'under_review',
  'changes_requested',
  'approved',
  'published',
  'archived',
] as const;

export type CMSQuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'assertion_reason'
  | 'match_following'
  | 'fill_blank'
  | 'passage'
  | 'image_based'
  | 'numerical';

export const CMS_QUESTION_TYPES: readonly CMSQuestionType[] = [
  'single_choice',
  'multiple_choice',
  'true_false',
  'assertion_reason',
  'match_following',
  'fill_blank',
  'passage',
  'image_based',
  'numerical',
] as const;

export interface CMSQuestion {
  id: string;
  examId: string;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: QuestionDifficulty;
  type: CMSQuestionType;
  statement: string;
  description?: string;
  options: QuestionOption[];
  correctOptionId: string;
  correctOptionIds?: string[];
  explanation: string;
  marks: number;
  negativeMarks: number;
  language: 'en' | 'hi' | 'bilingual';
  isPyq: boolean;
  pyqYear?: number;
  pyqSource?: string;
  imageUrl?: string;
  tags: string[];
  status: QuestionStatus;
  published: boolean;
  version: number;
  createdBy: string;
  updatedBy: string;
  reviewerComment?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CMSQuestionUpsertInput {
  examId: string;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: QuestionDifficulty;
  type: CMSQuestionType;
  statement: string;
  description?: string;
  options: QuestionOption[];
  correctOptionId: string;
  correctOptionIds?: string[];
  explanation: string;
  marks?: number;
  negativeMarks?: number;
  language?: 'en' | 'hi' | 'bilingual';
  isPyq?: boolean;
  pyqYear?: number;
  pyqSource?: string;
  imageUrl?: string;
  tags?: string[];
}

export interface QuestionVersionRecord {
  id: string;
  questionId: string;
  version: number;
  statement: string;
  explanation: string;
  correctOptionId: string;
  status: QuestionStatus;
  editorUid: string;
  editorName: string;
  changeSummary: string;
  createdAt: string;
}

export type QuestionReportReason =
  | 'incorrect_answer'
  | 'incorrect_explanation'
  | 'typographical_error'
  | 'missing_image'
  | 'ambiguous'
  | 'other';

export type QuestionReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export interface QuestionReport {
  id: string;
  questionId: string;
  questionStatement?: string;
  reason: QuestionReportReason;
  details: string;
  reportedBy: string;
  reporterName: string;
  status: QuestionReportStatus;
  resolutionNote?: string;
  resolvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CMSDashboardStats {
  totalQuestions: number;
  byStatus: Record<QuestionStatus, number>;
  openReports: number;
  duplicateGroups: number;
  recentVersions: QuestionVersionRecord[];
}

export interface BulkImportRowError {
  rowIndex: number;
  message: string;
}

export interface BulkImportResult {
  totalReceived: number;
  importedCount: number;
  skippedDuplicates: number;
  errors: BulkImportRowError[];
  importedIds: string[];
}
