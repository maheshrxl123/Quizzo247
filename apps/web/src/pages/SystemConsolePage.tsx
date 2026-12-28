import { useEffect, useState } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, ServerOff, Cpu } from 'lucide-react';
import type { HealthStatus } from '@quizom/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useFeatures } from '../context/FeatureContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
  useToast,
} from '../components/ui';
import { AIIntegrationsPanel } from '../components/admin/AIIntegrationsPanel';

export function SystemConsolePage() {
  const { roles, firebaseConfigured } = useAuth();
  const { flags, loading: flagsLoading, error: flagsError, refresh: refreshFlags } = useFeatures();
  const toast = useToast();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [adapters, setAdapters] = useState<Array<{ type: string; label: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadDiagnostics(notify = false) {
    setLoading(true);
    setError(null);
    try {
      const [h, a] = await Promise.all([
        apiRequest<HealthStatus>('/api/v1/health'),
        apiRequest<{ adapters: Array<{ type: string; label: string }> }>('/api/v1/ai/adapters'),
      ]);
      setHealth(h);
      setAdapters(a.adapters);
      if (notify) toast.push('System diagnostics refreshed.', 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not reach the backend API server. Ensure @quizom/server is running on port 4000.';
      setError(msg);
      if (notify) toast.push('Unable to refresh backend diagnostics.', 'warning');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDiagnostics(false);
  }, []);

  const flagEntries = Object.entries(flags);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            System Status
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Live diagnostics for the Phase 0 backend, Firebase readiness, feature toggles and AI
            adapters.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          loading={loading}
          onClick={() => {
            void loadDiagnostics(true);
            void refreshFlags();
          }}
        >
          Refresh
        </Button>
      </div>

      {error && (
        <Alert tone="warning" title="Backend API unreachable">
          {error}
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Backend &amp; Firebase</CardTitle>
            {health && (
              <Badge
                label={health.status === 'ok' ? 'Connected' : 'Bootstrap Mode'}
                tone={health.status === 'ok' ? 'success' : 'warning'}
                icon={
                  health.status === 'ok' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" />
                  )
                }
              />
            )}
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : health ? (
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">API Service</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100">
                    {health.service} v{health.version}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Admin SDK Auth</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100">
                    {health.firebase.authAvailable ? 'Configured' : 'Not configured'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Admin SDK Firestore</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100">
                    {health.firebase.firestoreAvailable ? 'Configured' : 'Bootstrap (in-memory)'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Web SDK Auth</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100">
                    {firebaseConfigured ? 'Configured' : 'Not configured'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Current Session Roles</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100">
                    {roles.join(', ')}
                  </dd>
                </div>
              </dl>
            ) : (
              <EmptyState
                icon={<ServerOff className="h-5 w-5" />}
                title="No health data"
                description="Start @quizom/server on port 4000 to inspect live backend readiness."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>AI Provider Adapters</CardTitle>
            <Badge label="Provider-Independent" tone="success" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : adapters.length > 0 ? (
              <ul className="space-y-2 text-xs">
                {adapters.map((adapter) => (
                  <li
                    key={adapter.type}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {adapter.label}
                    </span>
                    <code className="text-slate-500 dark:text-slate-400">{adapter.type}</code>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={<Cpu className="h-5 w-5" />}
                title="No adapters reported"
                description="AI adapters will appear here once the backend API is reachable."
              />
            )}
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Configured providers:{' '}
              <strong className="text-slate-800 dark:text-slate-100">
                {health?.ai.configuredProviders ?? 0}
              </strong>
              . API credentials are encrypted server-side and never returned to clients.
            </p>
          </CardContent>
        </Card>
      </div>

      <AIIntegrationsPanel />

      <Card>
        <CardHeader>
          <CardTitle>Effective Feature Flags (Server-Authoritative)</CardTitle>
          <Badge label={`${flagEntries.length} Registered`} tone="neutral" />
        </CardHeader>
        <CardContent>
          {flagsLoading ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : flagsError ? (
            <Alert tone="warning" title="Unable to load feature flags">
              {flagsError}
            </Alert>
          ) : flagEntries.length === 0 ? (
            <EmptyState
              title="No feature flags returned"
              description="Connect to @quizom/server to inspect the server-authoritative feature registry."
            />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {flagEntries.map(([key, enabled]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <code className="truncate pr-2 text-slate-700 dark:text-slate-300">{key}</code>
                  <Badge
                    label={enabled ? 'ON' : 'OFF'}
                    tone={enabled ? 'success' : 'neutral'}
                  />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
