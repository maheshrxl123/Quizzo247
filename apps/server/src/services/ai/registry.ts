import type { AIProviderType } from '@quizom/shared';
import type { AIProviderAdapter } from './adapter.interface.js';
import { GeminiAdapter } from './adapters/gemini.adapter.js';
import { OpenAICompatibleAdapter } from './adapters/openai-compatible.adapter.js';
import { CustomAdapter } from './adapters/custom.adapter.js';

const adapters = new Map<AIProviderType, AIProviderAdapter>();

export function registerAIAdapter(adapter: AIProviderAdapter): void {
  adapters.set(adapter.type, adapter);
}
export function getAIAdapter(type: AIProviderType): AIProviderAdapter | undefined {
  return adapters.get(type);
}
export function listRegisteredAdapters(): Array<{ type: AIProviderType; label: string }> {
  return Array.from(adapters.values()).map((a) => ({ type: a.type, label: a.label }));
}

registerAIAdapter(new GeminiAdapter());
registerAIAdapter(new OpenAICompatibleAdapter());
registerAIAdapter(new CustomAdapter());
