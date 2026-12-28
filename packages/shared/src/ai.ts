export type AIProviderType = 'gemini' | 'openai_compatible' | 'custom';

export type AIFeatureKey =
  | 'faculty_tutor'
  | 'question_explainer'
  | 'question_generator'
  | 'quiz_generator'
  | 'mock_test_generator'
  | 'study_planner'
  | 'flashcard_generator'
  | 'notes_generator'
  | 'notes_summarizer'
  | 'pdf_to_quiz'
  | 'video_to_quiz'
  | 'content_reviewer'
  | 'duplicate_detector'
  | 'translation'
  | 'revision_assistant';

export interface AIProviderSummary {
  id: string;
  name: string;
  type: AIProviderType;
  endpoint?: string;
  enabled: boolean;
  isDefault: boolean;
  priority: number;
  models: string[];
  defaultModel: string;
  timeoutMs: number;
  maxRetries: number;
  hasCredentials: boolean;
  healthStatus: 'unknown' | 'healthy' | 'degraded' | 'unreachable';
  lastCheckedAt?: string;
  updatedAt: string;
}

export interface AIProviderUpsertInput {
  id?: string;
  name: string;
  type: AIProviderType;
  endpoint?: string;
  apiKey?: string;
  enabled: boolean;
  isDefault?: boolean;
  priority?: number;
  models: string[];
  defaultModel: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface AIFeatureConfig {
  featureKey: AIFeatureKey;
  providerId: string | null;
  model: string | null;
  enabled: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  fallbackProviderId?: string | null;
  updatedAt: string;
}

export interface AIGenerateRequest {
  featureKey: AIFeatureKey;
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  metadata?: Record<string, string>;
}

export interface AIGenerateResponse {
  text: string;
  providerId: string;
  providerType: AIProviderType;
  model: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  latencyMs: number;
}
