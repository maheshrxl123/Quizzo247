import type { AIGenerateRequest, AIGenerateResponse } from '@quizom/shared';
import type { AIAdapterConfig, AIProviderAdapter } from '../adapter.interface.js';
import { Errors } from '../../../lib/errors.js';

export class CustomAdapter implements AIProviderAdapter {
  readonly type = 'custom' as const;
  readonly label = 'Custom HTTP Endpoint';

  async generateText(config: AIAdapterConfig, request: AIGenerateRequest): Promise<AIGenerateResponse> {
    if (!config.endpoint) throw Errors.aiNotConfigured('Custom AI provider requires a configured endpoint URL.');
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const response = await fetch(config.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: config.model,
          prompt: request.prompt,
          systemInstruction: request.systemInstruction,
          temperature: request.temperature,
          maxOutputTokens: request.maxOutputTokens,
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw Errors.aiProviderError(`Custom AI endpoint returned HTTP ${response.status}.`);
      const data = (await response.json()) as { text?: string };
      return {
        text: data.text?.trim() ?? '',
        providerId: config.providerId,
        providerType: this.type,
        model: config.model,
        latencyMs: Date.now() - start,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async healthCheck(config: AIAdapterConfig): Promise<{ healthy: boolean; message: string }> {
    if (!config.endpoint) return { healthy: false, message: 'No endpoint URL configured.' };
    try {
      const result = await this.generateText(config, {
        featureKey: 'question_explainer',
        prompt: 'ping',
        maxOutputTokens: 4,
      });
      return { healthy: true, message: `Connected (${result.latencyMs}ms).` };
    } catch (err) {
      return { healthy: false, message: err instanceof Error ? err.message : 'Health check failed.' };
    }
  }
}
