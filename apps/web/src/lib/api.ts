import type { ApiResponse } from '@quizom/shared';
import { webEnv } from './env';
import { getClientAuth } from './firebase';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const auth = getClientAuth();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) headers.set('Content-Type', 'application/json');
  if (auth?.currentUser) headers.set('Authorization', `Bearer ${await auth.currentUser.getIdToken()}`);

  const response = await fetch(`${webEnv.apiBaseUrl}${path}`, { ...options, headers });
  const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!payload || !payload.ok) {
    throw new ApiClientError(
      response.status,
      payload && !payload.ok ? payload.error.code : 'NETWORK_ERROR',
      payload && !payload.ok ? payload.error.message : `Request failed with status ${response.status}.`,
      payload && !payload.ok ? payload.error.details : undefined,
    );
  }
  return payload.data;
}
