import type { AIGenerateRequest, AIGenerateResponse } from '@quizom/shared';
import type { AIAdapterConfig, AIProviderAdapter } from '../adapter.interface.js';
import { Errors } from '../../../lib/errors.js';

export class OpenAICompatibleAdapter implements AIProviderAdapter {
  readonly type = 'openai_compatible' as const;
  readonly label = 'OpenAI-Compatible';

  async generateText(config: AIAdapterConfig, request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const start = Date.now();
    const baseUrl = (config.endpoint || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const url = `${baseUrl}/chat/completions`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const messages = [
        ...(request.systemInstruction ? [{ role: 'system', content: request.systemInstruction }] : []),
        { role: 'user', content: request.prompt },
      ];
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify({
          model: config.model,
          messages,
          ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
          ...(request.maxOutputTokens !== undefined ? { max_tokens: request.maxOutputTokens } : {}),
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw Errors.aiProviderError(`Provider returned HTTP ${response.status}.`, {
          status: response.status,
          snippet: body.slice(0, 300),
        });
      }
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      return {
        text: data.choices?.[0]?.message?.content?.trim() ?? '',
        providerId: config.providerId,
        providerType: this.type,
        model: config.model,
        usage: {
          promptTokens: data.usage?.prompt_tokens,
          completionTokens: data.usage?.completion_tokens,
          totalTokens: data.usage?.total_tokens,
        },
        latencyMs: Date.now() - start,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async healthCheck(config: AIAdapterConfig): Promise<{ healthy: boolean; message: string }> {
    if (!config.apiKey) return { healthy: false, message: 'No API credential configured.' };
    try {
      const result = await this.generateText(config, {
        featureKey: 'question_explainer',
        prompt: 'Reply with OK.',
        maxOutputTokens: 8,
      });
      return { healthy: result.text.length > 0, message: `Connected (${result.latencyMs}ms).` };
    } catch (err) {
      return { healthy: false, message: err instanceof Error ? err.message : 'Health check failed.' };
    }
  }
}
