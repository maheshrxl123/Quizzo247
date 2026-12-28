import type { UserRole } from './rbac.js';

export type AccountStatus = 'active' | 'suspended' | 'pending_verification';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  roles: UserRole[];
  status: AccountStatus;
  targetExamId?: string;
  targetExamYear?: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface SystemConfig {
  platformName: string;
  siteDescription: string;
  supportEmail: string;
  defaultLanguage: string;
  timezone: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationEnabled: boolean;
  guestAccessEnabled: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRoles: UserRole[];
  action: string;
  resourceType: string;
  resourceId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  ip?: string;
  requestId?: string;
  createdAt: string;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  phase: string;
  uptimeSeconds: number;
  firebase: {
    configured: boolean;
    authAvailable: boolean;
    firestoreAvailable: boolean;
  };
  ai: {
    registeredAdapters: string[];
    configuredProviders: number;
  };
  timestamp: string;
}
