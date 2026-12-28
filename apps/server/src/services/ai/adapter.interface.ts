import type { AIGenerateRequest, AIGenerateResponse, AIProviderType } from '@quizom/shared';

export interface AIAdapterConfig {
  providerId: string;
  endpoint?: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
}

export interface AIProviderAdapter {
  readonly type: AIProviderType;
  readonly label: string;
  generateText(config: AIAdapterConfig, request: AIGenerateRequest): Promise<AIGenerateResponse>;
  healthCheck(config: AIAdapterConfig): Promise<{ healthy: boolean; message: string }>;
}
