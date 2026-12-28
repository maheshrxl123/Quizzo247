import type { ReactNode } from 'react';
import {
  Activity,
  BookOpen,
  ClipboardList,
  Compass,
  Database,
  Home,
  KeyRound,
  LogOut,
  MessageSquare,
  Shield,
  User,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Alert, Badge, Button, ThemeToggle } from './ui';

export type ActiveView =
  | 'home'
  | 'exams'
  | 'practice'
  | 'learn'
  | 'community'
  | 'profile'
  | 'cms'
  | 'admin'
  | 'console'
  | 'auth';

interface NavItem {
  id: ActiveView;
  label: string;
  icon: typeof Home;
}

const PRIMARY_NAV: readonly NavItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'practice', label: 'Practice', icon: ClipboardList },
  { id: 'learn', label: 'Learn', icon: BookOpen },
  { id: 'community', label: 'Community', icon: MessageSquare },
  { id: 'profile', label: 'Profile', icon: User },
];

interface LayoutProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  children: ReactNode;
}

export function Layout({ activeView, onNavigate, children }: LayoutProps) {
  const { firebaseUser, profile, hasPermission, signOut } = useAuth();
  const online = useOnlineStatus();
  const canAccessCMS = hasPermission('question:create');
  const canAccessAdmin = hasPermission('users:read') || hasPermission('features:read');

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 pb-16 text-slate-900 dark:bg-slate-950 dark:text-slate-50 md:pb-0">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <img src="/icon.svg" alt="Quizom logo" className="h-8 w-8 rounded-lg" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  Quizom
                </span>
                <Badge label="Phase 1" tone="info" className="hidden sm:inline-flex" />
              </div>
              <p className="hidden text-[11px] leading-tight text-slate-500 dark:text-slate-400 lg:block">
                Student Platform Core
              </p>
            </div>
          </button>

          {/* Desktop Primary Navigation (5 Hubs) */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {PRIMARY_NAV.map(({ id, label, icon: Icon }) => (
              <Button
                key={id}
                variant={activeView === id ? 'primary' : 'tertiary'}
                size="sm"
                leftIcon={<Icon className="h-4 w-4" />}
                onClick={() => onNavigate(id)}
              >
                {label}
              </Button>
            ))}
          </nav>

          {/* Right utility controls */}
          <div className="flex items-center gap-1.5">
            <Button
              variant={activeView === 'exams' ? 'secondary' : 'icon'}
              size="sm"
              onClick={() => onNavigate('exams')}
              title="Examination Catalog"
              aria-label="Examination Catalog"
              leftIcon={<Compass className="h-4 w-4" />}
            >
              {activeView === 'exams' && <span className="hidden lg:inline">Exams</span>}
            </Button>

            {canAccessCMS && (
              <Button
                variant={activeView === 'cms' ? 'secondary' : 'icon'}
                size="sm"
                onClick={() => onNavigate('cms')}
                title="Question Bank & CMS"
                aria-label="Question Bank & CMS"
                leftIcon={<Database className="h-4 w-4" />}
              >
                {activeView === 'cms' && <span className="hidden lg:inline">CMS</span>}
              </Button>
            )}

            {canAccessAdmin && (
              <Button
                variant={activeView === 'admin' ? 'secondary' : 'icon'}
                size="sm"
                onClick={() => onNavigate('admin')}
                title="Admin Workspace"
                aria-label="Admin Workspace"
                leftIcon={<Shield className="h-4 w-4" />}
              >
                {activeView === 'admin' && <span className="hidden lg:inline">Admin</span>}
              </Button>
            )}

            <Button
              variant={activeView === 'console' ? 'secondary' : 'icon'}
              size="sm"
              onClick={() => onNavigate('console')}
              title="System Status"
              aria-label="System Status"
              leftIcon={<Activity className="h-4 w-4" />}
            />

            <ThemeToggle />

            {firebaseUser ? (
              <div className="ml-1 flex items-center gap-1.5 border-l border-slate-200 pl-2 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="hidden max-w-[120px] truncate text-xs font-medium text-slate-700 hover:text-brand-600 dark:text-slate-200 dark:hover:text-brand-300 lg:inline"
                >
                  {profile?.displayName || firebaseUser.email}
                </button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<LogOut className="h-3.5 w-3.5" />}
                  onClick={() => void signOut()}
                  aria-label="Sign Out"
                >
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            ) : (
              <Button
                variant={activeView === 'auth' ? 'primary' : 'secondary'}
                size="sm"
                leftIcon={<KeyRound className="h-4 w-4" />}
                onClick={() => onNavigate('auth')}
                className="ml-1"
              >
                <span>Sign In</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {!online && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
          <Alert tone="warning" title="You are offline">
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              Network connection lost. Cached resources remain available; API requests will resume
              when connectivity returns.
            </span>
          </Alert>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>

      <footer className="hidden border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:block">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:items-center sm:px-6">
          <span>Quizom Platform — Phase 1 Student Platform Core</span>
          <span>Only implemented Phase 0 &amp; Phase 1 capabilities are exposed in this build.</span>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (5 Hubs — PRD Section 21.1) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
      >
        <div className="grid grid-cols-5">
          {PRIMARY_NAV.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                  active
                    ? 'text-brand-600 dark:text-brand-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
