import type { AIGenerateRequest, AIGenerateResponse } from '@quizom/shared';
import type { AIAdapterConfig, AIProviderAdapter } from '../adapter.interface.js';
import { Errors } from '../../../lib/errors.js';

export class GeminiAdapter implements AIProviderAdapter {
  readonly type = 'gemini' as const;
  readonly label = 'Google Gemini';

  async generateText(config: AIAdapterConfig, request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const start = Date.now();
    const baseUrl = (config.endpoint || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
    const url = `${baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
        body: JSON.stringify({
          ...(request.systemInstruction ? { systemInstruction: { parts: [{ text: request.systemInstruction }] } } : {}),
          contents: [{ parts: [{ text: request.prompt }] }],
          generationConfig: {
            ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
            ...(request.maxOutputTokens !== undefined ? { maxOutputTokens: request.maxOutputTokens } : {}),
          },
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw Errors.aiProviderError(`Gemini provider returned HTTP ${response.status}.`, {
          status: response.status,
          snippet: body.slice(0, 300),
        });
      }
      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
      };
      return {
        text: data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '',
        providerId: config.providerId,
        providerType: this.type,
        model: config.model,
        usage: {
          promptTokens: data.usageMetadata?.promptTokenCount,
          completionTokens: data.usageMetadata?.candidatesTokenCount,
          totalTokens: data.usageMetadata?.totalTokenCount,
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
