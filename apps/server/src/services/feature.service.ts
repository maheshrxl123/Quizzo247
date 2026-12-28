import {
  COLLECTIONS,
  FEATURE_REGISTRY,
  type FeatureFlagDefinition,
  type FeatureFlagState,
  type FeatureToggleUpdateInput,
  type UserRole,
} from '@quizom/shared';
import { Errors } from '../lib/errors.js';
import { getFirestoreDb } from '../lib/firebase.js';

interface StoredFeatureOverride {
  enabled: boolean;
  allowedRoles?: UserRole[];
  updatedAt: string;
  updatedBy: string;
}

const memoryOverrides = new Map<string, StoredFeatureOverride>();

function buildState(def: FeatureFlagDefinition, override?: StoredFeatureOverride): FeatureFlagState {
  const enabled = def.implemented ? (override?.enabled ?? def.defaultEnabled) : false;
  return {
    ...def,
    enabled,
    allowedRoles: override?.allowedRoles ?? [...def.allowedRoles],
    updatedAt: override?.updatedAt ?? new Date(0).toISOString(),
    updatedBy: override?.updatedBy ?? 'system',
  };
}

async function loadOverrides(): Promise<Map<string, StoredFeatureOverride>> {
  const db = getFirestoreDb();
  if (!db) return memoryOverrides;
  const snap = await db.collection(COLLECTIONS.FEATURE_FLAGS).get();
  const map = new Map<string, StoredFeatureOverride>();
  for (const doc of snap.docs) map.set(doc.id, doc.data() as StoredFeatureOverride);
  return map;
}

export const featureService = {
  async listAll(): Promise<FeatureFlagState[]> {
    const overrides = await loadOverrides();
    return FEATURE_REGISTRY.map((def) => buildState(def, overrides.get(def.key)));
  },

  async listPublicForRoles(roles: readonly UserRole[]): Promise<Record<string, boolean>> {
    const all = await this.listAll();
    const map: Record<string, boolean> = {};
    for (const flag of all) {
      map[flag.key] = flag.implemented ? this.evaluateFlagForRoles(flag, roles) : false;
    }
    return map;
  },

  evaluateFlagForRoles(flag: FeatureFlagState, roles: readonly UserRole[]): boolean {
    if (!flag.implemented || !flag.enabled) return false;
    if (flag.allowedRoles.length === 0) return true;
    return roles.some((role) => flag.allowedRoles.includes(role));
  },

  async getByKey(key: string): Promise<FeatureFlagState | null> {
    const def = FEATURE_REGISTRY.find((f) => f.key === key);
    if (!def) return null;
    const overrides = await loadOverrides();
    return buildState(def, overrides.get(key));
  },

  async isFeatureEnabledForRoles(key: string, roles: readonly UserRole[]): Promise<boolean> {
    const flag = await this.getByKey(key);
    return flag ? this.evaluateFlagForRoles(flag, roles) : false;
  },

  async updateFeature(
    key: string,
    input: FeatureToggleUpdateInput,
    actorUid: string,
  ): Promise<{ feature: FeatureFlagState; warnings: string[] }> {
    const def = FEATURE_REGISTRY.find((f) => f.key === key);
    if (!def) throw Errors.notFound(`Unknown feature key "${key}".`);
    if (!def.implemented && input.enabled) {
      throw Errors.dependency(
        `Feature "${def.name}" is scheduled for Phase ${def.phase} and is not yet implemented.`,
      );
    }

    const overrides = await loadOverrides();
    const warnings: string[] = [];

    if (input.enabled) {
      for (const depKey of def.dependsOn) {
        const depDef = FEATURE_REGISTRY.find((f) => f.key === depKey);
        if (!depDef) continue;
        if (!buildState(depDef, overrides.get(depKey)).enabled) {
          throw Errors.dependency(
            `Cannot enable "${def.name}" because required dependency "${depDef.name}" (${depKey}) is disabled.`,
          );
        }
      }
    } else {
      for (const candidate of FEATURE_REGISTRY) {
        if (candidate.dependsOn.includes(key) && buildState(candidate, overrides.get(candidate.key)).enabled) {
          warnings.push(`Enabled feature "${candidate.name}" (${candidate.key}) depends on "${key}".`);
        }
      }
    }

    const nextOverride: StoredFeatureOverride = {
      enabled: input.enabled,
      allowedRoles: input.allowedRoles ?? [...def.allowedRoles],
      updatedAt: new Date().toISOString(),
      updatedBy: actorUid,
    };

    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.FEATURE_FLAGS).doc(key).set(nextOverride);
    else memoryOverrides.set(key, nextOverride);

    return { feature: buildState(def, nextOverride), warnings };
  },
};
