import crypto from 'node:crypto';
import {
  COLLECTIONS,
  type AIFeatureConfig,
  type AIFeatureKey,
  type AIGenerateRequest,
  type AIGenerateResponse,
  type AIProviderSummary,
  type AIProviderUpsertInput,
} from '@quizom/shared';
import { decryptSecret, encryptSecret, type EncryptedPayload } from '../../lib/crypto.js';
import { Errors } from '../../lib/errors.js';
import { getFirestoreDb } from '../../lib/firebase.js';
import { getAIAdapter, listRegisteredAdapters } from './registry.js';

interface StoredAIProvider extends Omit<AIProviderSummary, 'hasCredentials'> {
  encryptedApiKey?: EncryptedPayload;
}

export interface AIUsageLogEntry {
  id: string;
  featureKey: AIFeatureKey;
  providerId: string;
  model: string;
  actorUid?: string;
  success: boolean;
  latencyMs: number;
  totalTokens?: number;
  errorMessage?: string;
  createdAt: string;
}

const memoryProviders = new Map<string, StoredAIProvider>();
const memoryFeatureConfigs = new Map<AIFeatureKey, AIFeatureConfig>();
const memoryUsageLogs: AIUsageLogEntry[] = [];

function toSummary(stored: StoredAIProvider): AIProviderSummary {
  const { encryptedApiKey, ...rest } = stored;
  return { ...rest, hasCredentials: Boolean(encryptedApiKey) };
}

async function recordUsageLog(entry: Omit<AIUsageLogEntry, 'id' | 'createdAt'>): Promise<void> {
  const full: AIUsageLogEntry = {
    ...entry,
    id: `ai-log-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
  };
  const db = getFirestoreDb();
  if (db) {
    await db.collection(COLLECTIONS.AI_USAGE_LOGS).doc(full.id).set(full).catch(() => undefined);
  } else {
    memoryUsageLogs.unshift(full);
    if (memoryUsageLogs.length > 300) memoryUsageLogs.pop();
  }
}

export const aiService = {
  getRegisteredAdapters() {
    return listRegisteredAdapters();
  },

  async listProviders(): Promise<AIProviderSummary[]> {
    const db = getFirestoreDb();
    if (!db) {
      return Array.from(memoryProviders.values())
        .sort((a, b) => a.priority - b.priority)
        .map(toSummary);
    }
    const snap = await db.collection(COLLECTIONS.AI_PROVIDERS).orderBy('priority', 'asc').get();
    return snap.docs.map((doc: { data: () => unknown }) => toSummary(doc.data() as StoredAIProvider));
  },

  async getProviderCount(): Promise<number> {
    return (await this.listProviders()).length;
  },

  async getPublicStatus(): Promise<{
    configured: boolean;
    enabledProviderCount: number;
    defaultProviderName: string | null;
    adapters: Array<{ type: string; label: string }>;
  }> {
    const providers = await this.listProviders();
    const enabled = providers.filter((p) => p.enabled);
    const defaultProv = enabled.find((p) => p.isDefault) ?? enabled[0] ?? null;
    return {
      configured: enabled.length > 0,
      enabledProviderCount: enabled.length,
      defaultProviderName: defaultProv?.name ?? null,
      adapters: this.getRegisteredAdapters(),
    };
  },

  async upsertProvider(input: AIProviderUpsertInput): Promise<AIProviderSummary> {
    if (!getAIAdapter(input.type)) {
      throw Errors.validation(`Unsupported AI provider adapter type "${input.type}".`);
    }
    const id = input.id || crypto.randomUUID();
    const existing = await this.getStoredProvider(id);
    const now = new Date().toISOString();
    const stored: StoredAIProvider = {
      id,
      name: input.name,
      type: input.type,
      ...(input.endpoint ? { endpoint: input.endpoint } : {}),
      enabled: input.enabled,
      isDefault: Boolean(input.isDefault),
      priority: input.priority ?? 100,
      models: input.models,
      defaultModel: input.defaultModel,
      timeoutMs: input.timeoutMs ?? 30000,
      maxRetries: input.maxRetries ?? 1,
      healthStatus: existing?.healthStatus ?? 'unknown',
      lastCheckedAt: existing?.lastCheckedAt,
      updatedAt: now,
      encryptedApiKey: input.apiKey ? encryptSecret(input.apiKey) : existing?.encryptedApiKey,
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.AI_PROVIDERS).doc(id).set(stored);
    else memoryProviders.set(id, stored);
    return toSummary(stored);
  },

  async getStoredProvider(id: string): Promise<StoredAIProvider | null> {
    const db = getFirestoreDb();
    if (!db) return memoryProviders.get(id) ?? null;
    const snap = await db.collection(COLLECTIONS.AI_PROVIDERS).doc(id).get();
    return snap.exists ? (snap.data() as StoredAIProvider) : null;
  },

  async deleteProvider(id: string): Promise<void> {
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.AI_PROVIDERS).doc(id).delete();
    else memoryProviders.delete(id);
  },

  async testProviderConnectivity(id: string): Promise<{ healthy: boolean; message: string }> {
    const stored = await this.getStoredProvider(id);
    if (!stored) throw Errors.notFound(`AI provider "${id}" not found.`);
    const adapter = getAIAdapter(stored.type);
    if (!adapter) throw Errors.aiProviderError(`Adapter "${stored.type}" is not registered.`);
    const apiKey = stored.encryptedApiKey ? decryptSecret(stored.encryptedApiKey) : '';
    const result = await adapter.healthCheck({
      providerId: stored.id,
      endpoint: stored.endpoint,
      apiKey,
      model: stored.defaultModel,
      timeoutMs: stored.timeoutMs,
      maxRetries: stored.maxRetries,
    });
    stored.healthStatus = result.healthy ? 'healthy' : 'unreachable';
    stored.lastCheckedAt = new Date().toISOString();
    stored.updatedAt = stored.lastCheckedAt;
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.AI_PROVIDERS).doc(id).set(stored);
    else memoryProviders.set(id, stored);
    return result;
  },

  async listFeatureConfigs(): Promise<AIFeatureConfig[]> {
    const db = getFirestoreDb();
    if (!db) return Array.from(memoryFeatureConfigs.values());
    const snap = await db.collection(COLLECTIONS.AI_FEATURE_CONFIGS).get();
    return snap.docs.map((doc: { data: () => unknown }) => doc.data() as AIFeatureConfig);
  },

  async upsertFeatureConfig(
    featureKey: AIFeatureKey,
    patch: Partial<Omit<AIFeatureConfig, 'featureKey' | 'updatedAt'>>,
  ): Promise<AIFeatureConfig> {
    const existing = memoryFeatureConfigs.get(featureKey);
    const next: AIFeatureConfig = {
      featureKey,
      providerId: patch.providerId !== undefined ? patch.providerId : (existing?.providerId ?? null),
      model: patch.model !== undefined ? patch.model : (existing?.model ?? null),
      enabled: patch.enabled ?? existing?.enabled ?? true,
      temperature: patch.temperature ?? existing?.temperature,
      maxOutputTokens: patch.maxOutputTokens ?? existing?.maxOutputTokens,
      fallbackProviderId:
        patch.fallbackProviderId !== undefined
          ? patch.fallbackProviderId
          : (existing?.fallbackProviderId ?? null),
      updatedAt: new Date().toISOString(),
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.AI_FEATURE_CONFIGS).doc(featureKey).set(next);
    else memoryFeatureConfigs.set(featureKey, next);
    return next;
  },

  async listUsageLogs(limit = 50): Promise<AIUsageLogEntry[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const db = getFirestoreDb();
    if (db) {
      const snap = await db
        .collection(COLLECTIONS.AI_USAGE_LOGS)
        .orderBy('createdAt', 'desc')
        .limit(safeLimit)
        .get();
      if (!snap.empty) {
        return snap.docs.map((d: { data: () => unknown }) => d.data() as AIUsageLogEntry);
      }
    }
    return memoryUsageLogs.slice(0, safeLimit);
  },

  async generate(
    request: AIGenerateRequest,
    actorUid?: string,
  ): Promise<AIGenerateResponse> {
    const featureConfig = (await this.listFeatureConfigs()).find(
      (c) => c.featureKey === request.featureKey,
    );
    if (featureConfig && !featureConfig.enabled) {
      throw Errors.featureDisabled(`ai.${request.featureKey}`);
    }

    const providers = await this.listProviders();
    const primaryId =
      featureConfig?.providerId ??
      providers.find((p) => p.enabled && p.isDefault)?.id ??
      providers.find((p) => p.enabled)?.id;

    if (!primaryId) {
      throw Errors.aiNotConfigured(
        'No enabled AI provider is configured. Configure one in Admin Settings -> AI Integrations.',
      );
    }

    const tryIds = [primaryId];
    if (featureConfig?.fallbackProviderId && featureConfig.fallbackProviderId !== primaryId) {
      tryIds.push(featureConfig.fallbackProviderId);
    }

    let lastError: unknown;
    for (const candidateId of tryIds) {
      const stored = await this.getStoredProvider(candidateId);
      if (!stored || !stored.enabled) continue;
      const adapter = getAIAdapter(stored.type);
      if (!adapter) continue;

      const model =
        candidateId === primaryId
          ? (featureConfig?.model ?? stored.defaultModel)
          : stored.defaultModel;
      const started = Date.now();

      try {
        const res = await adapter.generateText(
          {
            providerId: stored.id,
            endpoint: stored.endpoint,
            apiKey: stored.encryptedApiKey ? decryptSecret(stored.encryptedApiKey) : '',
            model,
            timeoutMs: stored.timeoutMs,
            maxRetries: stored.maxRetries,
          },
          {
            ...request,
            temperature: request.temperature ?? featureConfig?.temperature,
            maxOutputTokens: request.maxOutputTokens ?? featureConfig?.maxOutputTokens,
          },
        );

        await recordUsageLog({
          featureKey: request.featureKey,
          providerId: stored.id,
          model,
          actorUid,
          success: true,
          latencyMs: res.latencyMs,
          totalTokens: res.usage?.totalTokens,
        });
        return res;
      } catch (err) {
        lastError = err;
        await recordUsageLog({
          featureKey: request.featureKey,
          providerId: stored.id,
          model,
          actorUid,
          success: false,
          latencyMs: Date.now() - started,
          errorMessage: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (lastError) throw lastError;
    throw Errors.aiNotConfigured('Selected AI provider is unavailable.');
  },
};
