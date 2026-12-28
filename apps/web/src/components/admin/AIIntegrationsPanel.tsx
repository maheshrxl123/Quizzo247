import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Cpu, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import type { AIProviderSummary, AIProviderType } from '@quizom/shared';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Modal,
  Select,
  useToast,
} from '../ui';

export function AIIntegrationsPanel() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canRead = hasPermission('ai:read');
  const canManage = hasPermission('ai:manage');

  const [providers, setProviders] = useState<AIProviderSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    type: 'openai_compatible' as AIProviderType,
    endpoint: '',
    apiKey: '',
    models: 'gpt-4o-mini',
    defaultModel: 'gpt-4o-mini',
    enabled: true,
    isDefault: true,
  });

  const loadProviders = useCallback(async () => {
    if (!canRead) return;
    setError(null);
    try {
      const res = await apiRequest<{ providers: AIProviderSummary[] }>('/api/v1/ai/providers');
      setProviders(res.providers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI providers.');
    }
  }, [canRead]);

  useEffect(() => {
    void loadProviders();
  }, [loadProviders]);

  if (!canRead) return null;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const models = form.models
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
      await apiRequest('/api/v1/ai/providers', {
        method: 'PUT',
        body: JSON.stringify({
          name: form.name.trim(),
          type: form.type,
          ...(form.endpoint.trim() ? { endpoint: form.endpoint.trim() } : {}),
          ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
          models: models.length > 0 ? models : [form.defaultModel.trim()],
          defaultModel: form.defaultModel.trim(),
          enabled: form.enabled,
          isDefault: form.isDefault,
        }),
      });
      setModalOpen(false);
      setForm({ ...form, name: '', apiKey: '' });
      toast.push('AI provider saved securely.', 'success');
      void loadProviders();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to save provider.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(id: string) {
    try {
      const res = await apiRequest<{ healthy: boolean; message: string }>(
        `/api/v1/ai/providers/${encodeURIComponent(id)}/test`,
        { method: 'POST' },
      );
      toast.push(res.message, res.healthy ? 'success' : 'warning');
      void loadProviders();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Connectivity test failed.', 'error');
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiRequest(`/api/v1/ai/providers/${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast.push('Provider removed.', 'info');
      void loadProviders();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-brand-600 dark:text-brand-400" />
          <CardTitle>Admin AI Integrations Manager</CardTitle>
        </div>
        {canManage && (
          <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
            Add Provider
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <Alert tone="warning">{error}</Alert>}
        {providers.length === 0 ? (
          <EmptyState
            title="No AI providers configured"
            description="Add Gemini, OpenAI-compatible, or a Custom HTTP endpoint. API keys are encrypted server-side and never returned to the browser."
          />
        ) : (
          <div className="space-y-2">
            {providers.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-white">{p.name}</span>
                    <Badge label={p.type} tone="info" />
                    {p.isDefault && <Badge label="Default" tone="success" />}
                    <Badge
                      label={p.hasCredentials ? 'Key Stored' : 'No Key'}
                      tone={p.hasCredentials ? 'success' : 'warning'}
                    />
                    <Badge label={p.healthStatus} tone={p.healthStatus === 'healthy' ? 'success' : 'neutral'} />
                  </div>
                  <p className="text-slate-500">Default model: {p.defaultModel}</p>
                </div>
                {canManage && (
                  <div className="flex gap-1.5">
                    <Button variant="secondary" size="sm" leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => void handleTest(p.id)}>
                      Test
                    </Button>
                    <Button variant="icon" size="sm" onClick={() => void handleDelete(p.id)} aria-label="Remove provider">
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Configure AI Provider">
        <form onSubmit={handleSave} className="space-y-3">
          <Input label="Provider Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Primary OpenAI / Gemini" />
          <Select label="Adapter Type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AIProviderType })}>
            <option value="gemini">Google Gemini</option>
            <option value="openai_compatible">OpenAI-Compatible</option>
            <option value="custom">Custom HTTP Endpoint</option>
          </Select>
          <Input label="Custom Endpoint URL (optional)" value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} placeholder="https://api.openai.com/v1" />
          <Input label="API Key (encrypted server-side)" type="password" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} placeholder="••••••••" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Default Model" required value={form.defaultModel} onChange={(e) => setForm({ ...form, defaultModel: e.target.value })} />
            <Input label="Models (comma separated)" required value={form.models} onChange={(e) => setForm({ ...form, models: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={saving}>Save Provider</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
