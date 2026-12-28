/**
 * Logical Firestore collection names defined in QUIZOM_PRD.md Section 33.
 * Entities are kept separated (Questions -> Quizzes/Mock Tests -> Test Series).
 */
export const COLLECTIONS = {
  USERS: 'users',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
  ROLE_PERMISSIONS: 'role_permissions',
  USER_ROLES: 'user_roles',
  USER_SESSIONS: 'user_sessions',

  EXAMS: 'exams',
  SUBJECTS: 'subjects',
  CHAPTERS: 'chapters',
  TOPICS: 'topics',
  SYLLABI: 'syllabi',
  SYLLABUS_VERSIONS: 'syllabus_versions',

  QUESTIONS: 'questions',
  QUESTION_VERSIONS: 'question_versions',
  QUESTION_REPORTS: 'question_reports',
  QUESTION_IMPORT_JOBS: 'question_import_jobs',
  QUESTION_REVIEW_HISTORY: 'question_review_history',

  QUIZZES: 'quizzes',
  QUIZ_QUESTIONS: 'quiz_questions',
  MOCK_TESTS: 'mock_tests',
  MOCK_TEST_SECTIONS: 'mock_test_sections',
  TEST_SERIES: 'test_series',
  TEST_SERIES_TESTS: 'test_series_tests',

  ATTEMPTS: 'attempts',
  ATTEMPT_ANSWERS: 'attempt_answers',
  RESULTS: 'results',
  RESULT_SUMMARIES: 'result_summaries',
  EVALUATION_RECORDS: 'evaluation_records',

  BOOKMARKS: 'bookmarks',
  MISTAKES: 'mistakes',
  STUDY_PLANS: 'study_plans',
  NOTES: 'notes',
  FLASHCARDS: 'flashcards',
  LEARNING_PROGRESS: 'learning_progress',

  FORUM_POSTS: 'forum_posts',
  FORUM_REPLIES: 'forum_replies',
  VOTES: 'votes',
  REPORTS: 'reports',
  FRIENDSHIPS: 'friendships',
  FRIEND_REQUESTS: 'friend_requests',
  ACTIVITY_FEED: 'activity_feed',

  XP_TRANSACTIONS: 'xp_transactions',
  ACHIEVEMENTS: 'achievements',
  USER_ACHIEVEMENTS: 'user_achievements',
  STORE_ITEMS: 'store_items',
  STORE_REDEMPTIONS: 'store_redemptions',
  LEADERBOARD_ENTRIES: 'leaderboard_entries',

  AI_PROVIDERS: 'ai_providers',
  AI_MODELS: 'ai_models',
  AI_FEATURE_CONFIGS: 'ai_feature_configs',
  AI_USAGE_LOGS: 'ai_usage_logs',
  AI_REQUEST_LOGS: 'ai_request_logs',

  SYSTEM_CONFIG: 'system_config',
  FEATURE_FLAGS: 'feature_flags',
  FEATURE_DEPENDENCIES: 'feature_dependencies',
  NOTIFICATION_TEMPLATES: 'notification_templates',
  NOTIFICATIONS: 'notifications',
  BANNERS: 'banners',
  ADMIN_AUDIT_LOGS: 'admin_audit_logs',
  MEDIA_ASSETS: 'media_assets',
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
