export type ExamCategory =
  | 'ssc'
  | 'railway'
  | 'banking'
  | 'upsc_defence'
  | 'state'
  | 'medical_engineering'
  | 'other';

export interface ExamItem {
  id: string;
  name: string;
  shortName: string;
  category: ExamCategory;
  categoryLabel: string;
  description: string;
  subjects: string[];
  questionCount: number;
  isPopular: boolean;
  published: boolean;
}

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'numerical';

export interface QuestionOption {
  id: string;
  text: string;
}

/** Student-facing question representation (correct answer withheld until checked). */
export interface PracticeQuestion {
  id: string;
  examId: string;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: QuestionDifficulty;
  type: QuestionType;
  statement: string;
  options: QuestionOption[];
  isPyq: boolean;
  pyqYear?: number;
  language: 'en' | 'hi' | 'bilingual';
  tags: string[];
}

export interface PracticeCheckResult {
  questionId: string;
  selectedOptionId: string;
  correctOptionId: string;
  isCorrect: boolean;
  explanation: string;
  recordedToMistakes: boolean;
}

export interface BookmarkItem {
  questionId: string;
  userId: string;
  note?: string;
  createdAt: string;
  question?: PracticeQuestion;
}

export interface MistakeItem {
  questionId: string;
  userId: string;
  lastSelectedOptionId: string;
  wrongCount: number;
  resolved: boolean;
  lastAttemptedAt: string;
  question?: PracticeQuestion;
}

export interface LearnResource {
  id: string;
  examId?: string;
  subject: string;
  title: string;
  summary: string;
  type: 'revision_note' | 'formula_sheet' | 'syllabus_guide';
  readTimeMinutes: number;
  updatedAt: string;
}

export type DiscussionCategory =
  | 'general'
  | 'doubt'
  | 'strategy'
  | 'exam_update'
  | 'resources';

export interface ForumReply {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  body: string;
  upvotes: number;
  isAccepted: boolean;
  createdAt: string;
}

export interface ForumPost {
  id: string;
  title: string;
  body: string;
  category: DiscussionCategory;
  examId?: string;
  authorUid: string;
  authorName: string;
  upvotes: number;
  downvotes: number;
  replyCount: number;
  reportCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ForumPostDetail extends ForumPost {
  replies: ForumReply[];
  userVote?: 'up' | 'down' | null;
}

export interface StudentDashboardData {
  targetExam: ExamItem | null;
  popularExams: ExamItem[];
  stats: {
    bookmarksCount: number;
    mistakesCount: number;
    availableQuestionsCount: number;
    communityPostsCount: number;
  };
  recentResources: LearnResource[];
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    publishedAt: string;
  }>;
}
