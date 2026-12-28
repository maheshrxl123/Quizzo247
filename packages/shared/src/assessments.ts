export type AssessmentStatus =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'published'
  | 'scheduled'
  | 'archived';

export const ASSESSMENT_STATUSES: readonly AssessmentStatus[] = [
  'draft',
  'in_review',
  'approved',
  'published',
  'scheduled',
  'archived',
] as const;

export type AccessType = 'free' | 'registered';

export interface Quiz {
  id: string;
  title: string;
  description: string;
  examId: string;
  subject: string;
  topic?: string;
  instructions: string;
  /** Independent references to Question Bank IDs (PRD Decision 5). */
  questionIds: string[];
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMarks: number;
  totalMarks: number;
  passingMarks?: number;
  randomizeQuestions: boolean;
  accessType: AccessType;
  status: AssessmentStatus;
  scheduledAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type MockTestCategory =
  | 'full_length'
  | 'sectional'
  | 'subject_wise'
  | 'topic_wise'
  | 'speed_test'
  | 'exam_specific';

export const MOCK_TEST_CATEGORIES: readonly MockTestCategory[] = [
  'full_length',
  'sectional',
  'subject_wise',
  'topic_wise',
  'speed_test',
  'exam_specific',
] as const;

export interface MockTestSection {
  id: string;
  name: string;
  durationMinutes?: number;
  /** Independent references to Question Bank IDs. */
  questionIds: string[];
  marksPerQuestion: number;
  negativeMarks: number;
}

export interface MockTest {
  id: string;
  title: string;
  description: string;
  examId: string;
  category: MockTestCategory;
  instructions: string;
  durationMinutes: number;
  sections: MockTestSection[];
  totalQuestions: number;
  totalMarks: number;
  randomizeQuestions: boolean;
  accessType: AccessType;
  status: AssessmentStatus;
  scheduledAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestSeries {
  id: string;
  title: string;
  description: string;
  examId: string;
  examYear: number;
  /** Ordered references to existing Mock Test IDs (PRD Decision 5). */
  mockTestIds: string[];
  accessType: AccessType;
  status: AssessmentStatus;
  scheduledAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectRecord {
  id: string;
  examId: string;
  name: string;
  order: number;
  visible: boolean;
}

export interface SyllabusRecord {
  id: string;
  examId: string;
  title: string;
  version: number;
  sections: Array<{
    subject: string;
    topics: string[];
  }>;
  published: boolean;
  updatedAt: string;
}

export interface AssessmentDashboardStats {
  quizzes: { total: number; draft: number; published: number; scheduled: number; archived: number };
  mockTests: { total: number; draft: number; published: number; scheduled: number; archived: number };
  testSeries: { total: number; draft: number; published: number; archived: number };
  subjectsCount: number;
  syllabiCount: number;
}
