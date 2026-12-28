import { COLLECTIONS, type SystemConfig } from '@quizom/shared';
import { getFirestoreDb } from '../lib/firebase.js';

const SYSTEM_CONFIG_DOC_ID = 'global';
const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  platformName: 'Quizom',
  siteDescription: 'Competitive Examination Preparation & Online Assessment Platform',
  supportEmail: 'support@quizom.example',
  defaultLanguage: 'en',
  timezone: 'Asia/Kolkata',
  maintenanceMode: false,
  maintenanceMessage: 'Quizom is undergoing scheduled maintenance. Please check back shortly.',
  registrationEnabled: true,
  guestAccessEnabled: true,
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

let memoryConfig: SystemConfig = { ...DEFAULT_SYSTEM_CONFIG };

export const configService = {
  async getSystemConfig(): Promise<SystemConfig> {
    const db = getFirestoreDb();
    if (!db) return { ...memoryConfig };
    const snap = await db.collection(COLLECTIONS.SYSTEM_CONFIG).doc(SYSTEM_CONFIG_DOC_ID).get();
    if (!snap.exists) return { ...DEFAULT_SYSTEM_CONFIG };
    return { ...DEFAULT_SYSTEM_CONFIG, ...(snap.data() as Partial<SystemConfig>) };
  },

  async updateSystemConfig(
    patch: Partial<Omit<SystemConfig, 'updatedAt' | 'updatedBy'>>,
    actorUid: string,
  ): Promise<SystemConfig> {
    const current = await this.getSystemConfig();
    const next: SystemConfig = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy: actorUid,
    };
    const db = getFirestoreDb();
    if (db) await db.collection(COLLECTIONS.SYSTEM_CONFIG).doc(SYSTEM_CONFIG_DOC_ID).set(next);
    else memoryConfig = next;
    return next;
  },
};
