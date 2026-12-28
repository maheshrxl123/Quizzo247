import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  Cpu,
  LayoutDashboard,
  ScrollText,
  Settings,
  Shield,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AuditLogEntry,
  FeatureFlagState,
  SystemConfig,
  UserProfile,
} from '@quizom/shared';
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
  Input,
  Skeleton,
  Textarea,
  Toggle,
  useToast,
} from '../components/ui';
import { AIIntegrationsPanel } from '../components/admin/AIIntegrationsPanel';

type AdminTab =
  | 'dashboard'
  | 'users'
  | 'features'
  | 'ai'
  | 'settings'
  | 'comms'
  | 'audit';

interface AdminDashboard {
  usersCount: number;
  questions: number;
  publishedQuestions: number;
  pendingReviews: number;
  openReports: number;
  quizzes: number;
  mockTests: number;
  testSeries: number;
  communityPosts: number;
  aiProvidersConfigured: number;
  enabledFeatures: number;
  totalFeatures: number;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
}

interface BannerItem {
  id: string;
  title: string;
  subtitle: string;
  enabled: boolean;
}

export function AdminWorkspacePage({ onRequireAuth }: { onRequireAuth: () => void }) {
  const { firebaseUser, hasPermission } = useAuth();
  const { refresh: refreshEffectiveFlags } = useFeatures();
  const toast = useToast();

  const canAdmin = hasPermission('users:read') || hasPermission('features:read');
  const canAudit = hasPermission('audit:read');
  const canManageConfig = hasPermission('config:manage');
  const canManageFeatures = hasPermission('features:manage');

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [features, setFeatures] = useState<FeatureFlagState[]>([]);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSub, setBannerSub] = useState('');

  const loadTab = useCallback(async () => {
    if (!firebaseUser || !canAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (tab === 'dashboard') {
        setDashboard(await apiRequest<AdminDashboard>('/api/v1/admin/dashboard'));
      } else if (tab === 'users') {
        const res = await apiRequest<{ users: UserProfile[] }>('/api/v1/admin/users');
        setUsers(res.users);
      } else if (tab === 'features') {
        const res = await apiRequest<{ features: FeatureFlagState[] }>('/api/v1/features');
        setFeatures(res.features);
      } else if (tab === 'settings') {
        const res = await apiRequest<{ config: SystemConfig }>('/api/v1/config');
        setConfig(res.config);
      } else if (tab === 'comms') {
        const [n, b] = await Promise.all([
          apiRequest<{ notifications: NotificationItem[] }>('/api/v1/admin/notifications'),
          apiRequest<{ banners: BannerItem[] }>('/api/v1/admin/banners'),
        ]);
        setNotifications(n.notifications);
        setBanners(b.banners);
      } else if (tab === 'audit' && canAudit) {
        const res = await apiRequest<{ logs: AuditLogEntry[] }>('/api/v1/audit?limit=50');
        setAuditLogs(res.logs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, canAdmin, canAudit, tab]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  if (!firebaseUser) {
    return (
      <EmptyState
        icon={<Shield className="h-5 w-5" />}
        title="Sign in to access Admin Workspace"
        description="Administrator or Super Administrator privileges are required."
        action={
          <Button variant="primary" onClick={onRequireAuth}>
            Sign In
          </Button>
        }
      />
    );
  }

  if (!canAdmin) {
    return (
      <Alert tone="error" title="Access denied">
        Your account does not have permission to open the Admin Workspace.
      </Alert>
    );
  }

  async function handleToggleFeature(flag: FeatureFlagState, nextEnabled: boolean) {
    try {
      const res = await apiRequest<{ feature: FeatureFlagState; warnings: string[] }>(
        `/api/v1/features/${encodeURIComponent(flag.key)}`,
        { method: 'PATCH', body: JSON.stringify({ enabled: nextEnabled }) },
      );
      setFeatures((prev) => prev.map((f) => (f.key === flag.key ? res.feature : f)));
      void refreshEffectiveFlags();
      if (res.warnings.length > 0) {
        toast.push(res.warnings[0], 'warning');
      } else {
        toast.push(`"${flag.name}" turned ${nextEnabled ? 'ON' : 'OFF'}.`, 'success');
      }
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to toggle feature.', 'error');
    }
  }

  async function handleSaveConfig(e: FormEvent) {
    e.preventDefault();
    if (!config) return;
    try {
      const res = await apiRequest<{ config: SystemConfig }>('/api/v1/config', {
        method: 'PATCH',
        body: JSON.stringify({
          platformName: config.platformName,
          siteDescription: config.siteDescription,
          supportEmail: config.supportEmail,
          maintenanceMode: config.maintenanceMode,
          maintenanceMessage: config.maintenanceMessage,
          registrationEnabled: config.registrationEnabled,
          guestAccessEnabled: config.guestAccessEnabled,
        }),
      });
      setConfig(res.config);
      toast.push('System settings saved.', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    }
  }

  async function handleCreateNotification(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({ title: notifTitle.trim(), message: notifMsg.trim() }),
      });
      setNotifTitle('');
      setNotifMsg('');
      toast.push('Notification created.', 'success');
      void loadTab();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to create notification.', 'error');
    }
  }

  async function handleCreateBanner(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/admin/banners', {
        method: 'POST',
        body: JSON.stringify({ title: bannerTitle.trim(), subtitle: bannerSub.trim(), enabled: true }),
      });
      setBannerTitle('');
      setBannerSub('');
      toast.push('Banner created.', 'success');
      void loadTab();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Failed to create banner.', 'error');
    }
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'Users & Roles', icon: Users },
    { id: 'features', label: 'Feature Toggles', icon: SlidersHorizontal },
    { id: 'ai', label: 'AI Integrations', icon: Cpu },
    { id: 'comms', label: 'Notifications & Banners', icon: Bell },
    { id: 'settings', label: 'System Settings', icon: Settings },
    ...(canAudit ? [{ id: 'audit' as const, label: 'Audit Logs', icon: ScrollText }] : []),
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      {/* Persistent Admin Sidebar (PRD Section 21.2) */}
      <aside className="lg:col-span-1">
        <Card className="p-3">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Admin Workspace
          </p>
          <nav className="flex flex-wrap gap-1 lg:flex-col" aria-label="Admin navigation">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                  tab === id
                    ? 'bg-brand-600 text-white dark:bg-brand-500'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </Card>
      </aside>

      <div className="space-y-5 lg:col-span-4">
        {error && <Alert tone="warning">{error}</Alert>}

        {tab === 'ai' ? (
          <AIIntegrationsPanel />
        ) : loading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : tab === 'dashboard' && dashboard ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: 'Registered Users', value: dashboard.usersCount },
              { label: 'Questions (Published)', value: `${dashboard.questions} (${dashboard.publishedQuestions})` },
              { label: 'Pending Reviews / Reports', value: `${dashboard.pendingReviews} / ${dashboard.openReports}` },
              { label: 'Quizzes / Mocks / Series', value: `${dashboard.quizzes} / ${dashboard.mockTests} / ${dashboard.testSeries}` },
              { label: 'Enabled Feature Flags', value: `${dashboard.enabledFeatures} / ${dashboard.totalFeatures}` },
              { label: 'AI Providers Configured', value: dashboard.aiProvidersConfigured },
            ].map((item) => (
              <Card key={item.label}>
                <CardContent className="p-5">
                  <p className="text-xs text-slate-500">{item.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{item.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : tab === 'users' ? (
          <Card>
            <CardHeader>
              <CardTitle>Users ({users.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {users.length === 0 ? (
                <EmptyState title="No synced users yet" description="Registered users appear here once Firestore is connected and users sign in." />
              ) : (
                users.map((u) => (
                  <div key={u.uid} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{u.displayName}</p>
                      <p className="text-slate-500">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge label={u.roles.join(', ')} tone="info" />
                      <Badge label={u.status} tone={u.status === 'active' ? 'success' : 'danger'} />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ) : tab === 'features' ? (
          <Card>
            <CardHeader>
              <CardTitle>Centralized Feature Management</CardTitle>
              <Badge label="Server-Authoritative" tone="success" />
            </CardHeader>
            <CardContent className="space-y-4">
              {features.map((flag) => (
                <div key={flag.key} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <Toggle
                    label={`${flag.name} (Phase ${flag.phase})`}
                    description={`${flag.description}${flag.dependsOn.length ? ` • Depends on: ${flag.dependsOn.join(', ')}` : ''}`}
                    checked={flag.enabled}
                    disabled={!canManageFeatures || !flag.implemented}
                    onChange={(checked) => void handleToggleFeature(flag, checked)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        ) : tab === 'settings' && config ? (
          <Card>
            <CardHeader>
              <CardTitle>System Configuration</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveConfig} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Platform Name" value={config.platformName} onChange={(e) => setConfig({ ...config, platformName: e.target.value })} />
                  <Input label="Support Email" type="email" value={config.supportEmail} onChange={(e) => setConfig({ ...config, supportEmail: e.target.value })} />
                </div>
                <Textarea label="Site Description" rows={2} value={config.siteDescription} onChange={(e) => setConfig({ ...config, siteDescription: e.target.value })} />
                <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <Toggle label="Registration Enabled" checked={config.registrationEnabled} onChange={(v) => setConfig({ ...config, registrationEnabled: v })} />
                  <Toggle label="Guest Access Enabled" checked={config.guestAccessEnabled} onChange={(v) => setConfig({ ...config, guestAccessEnabled: v })} />
                  <Toggle label="Maintenance Mode" checked={config.maintenanceMode} onChange={(v) => setConfig({ ...config, maintenanceMode: v })} />
                </div>
                {canManageConfig && (
                  <Button type="submit" variant="primary">Save Settings</Button>
                )}
              </form>
            </CardContent>
          </Card>
        ) : tab === 'comms' ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Notifications ({notifications.length})</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={handleCreateNotification} className="space-y-2">
                  <Input label="Title" required value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} />
                  <Textarea label="Message" required rows={2} value={notifMsg} onChange={(e) => setNotifMsg(e.target.value)} />
                  <Button type="submit" variant="primary" size="sm">Send Notification</Button>
                </form>
                <div className="space-y-2 pt-2 text-xs">
                  {notifications.map((n) => (
                    <div key={n.id} className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                      <div>
                        <p className="font-semibold">{n.title}</p>
                        <p className="text-slate-500">{n.message}</p>
                      </div>
                      <Button variant="icon" size="sm" onClick={() => void apiRequest(`/api/v1/admin/notifications/${n.id}`, { method: 'DELETE' }).then(() => void loadTab())}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Banners ({banners.length})</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={handleCreateBanner} className="space-y-2">
                  <Input label="Banner Title" required value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} />
                  <Input label="Subtitle" value={bannerSub} onChange={(e) => setBannerSub(e.target.value)} />
                  <Button type="submit" variant="primary" size="sm">Add Banner</Button>
                </form>
                <div className="space-y-2 pt-2 text-xs">
                  {banners.map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                      <div>
                        <p className="font-semibold">{b.title}</p>
                        <Badge label={b.enabled ? 'Active' : 'Hidden'} tone={b.enabled ? 'success' : 'neutral'} />
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => void apiRequest(`/api/v1/admin/banners/${b.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !b.enabled }) }).then(() => void loadTab())}>
                        {b.enabled ? 'Hide' : 'Show'}
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardHeader><CardTitle>Audit Logs ({auditLogs.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {auditLogs.length === 0 ? (
                <EmptyState title="No audit events yet" description="Sensitive administrative actions are logged here automatically." />
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                    <div>
                      <Badge label={log.action} tone="info" />
                      <span className="ml-2 font-medium">{log.summary}</span>
                    </div>
                    <span className="text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
