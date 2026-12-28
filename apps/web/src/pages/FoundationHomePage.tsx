import {
  Cpu,
  Database,
  Lock,
  Palette,
  Server,
  Shield,
  SlidersHorizontal,
  CheckCircle2,
} from 'lucide-react';
import { Badge, Button, Card, CardContent } from '../components/ui';
import type { ActiveView } from '../components/Layout';

const PILLARS = [
  {
    icon: Palette,
    title: 'Unified UI/UX Design System',
    description:
      'Shared Deep Blue/Indigo tokens, English + Hindi typography, WCAG 2.2 AA focus/ARIA rules, light/dark/system themes and reusable UI primitives.',
  },
  {
    icon: Shield,
    title: 'Server-Enforced RBAC',
    description:
      '7 roles (guest through super_admin) and granular permission checks enforced by Express middleware.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Centralized Feature Toggles',
    description:
      'Database-backed feature flags with dependency validation, role scoping and server-side API gates.',
  },
  {
    icon: Cpu,
    title: 'Provider-Independent AI Layer',
    description:
      'Adapter-based backend AI manager supporting Gemini, OpenAI-compatible and custom endpoints. No mandatory env keys.',
  },
  {
    icon: Lock,
    title: 'Security & Credential Vault',
    description:
      'Firebase ID token verification, AES-256-GCM encryption for AI keys, Helmet, CORS, rate limits and audit logs.',
  },
  {
    icon: Database,
    title: 'Firestore & Rules Foundation',
    description:
      'Logical collection registry matching PRD Section 33 with default-deny Firestore security rules.',
  },
  {
    icon: Server,
    title: 'Modular API Architecture',
    description:
      'Typed @quizom/shared contracts powering @quizom/server (/api/v1) and the @quizom/web React PWA.',
  },
];

export function FoundationHomePage({ onNavigate }: { onNavigate: (view: ActiveView) => void }) {
  return (
    <div className="space-y-8">
      <Card className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            label="Phase 0 Active"
            tone="success"
            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          />
          <Badge label="QUIZOM_PRD.md Aligned" tone="info" />
          <Badge label="Light / Dark / System" tone="neutral" />
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
          Quizom Foundation &amp; Core Architecture
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300 sm:text-base">
          This workspace implements the secure, configurable, and design-consistent platform core
          for Quizom — shared UI design system, light/dark mode, authentication, RBAC, centralized
          feature toggles, provider-independent AI adapters, audit logging, and default-deny
          Firestore rules. Future-phase modules remain unexposed until approved.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => onNavigate('console')}>
            Open System Status
          </Button>
          <Button variant="secondary" onClick={() => onNavigate('auth')}>
            Authentication Foundation
          </Button>
        </div>
      </Card>

      <section aria-label="Core architectural pillars">
        <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Phase 0 Core Pillars
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map(({ icon: Icon, title, description }) => (
            <Card key={title} className="transition hover:border-slate-300 dark:hover:border-slate-700">
              <CardContent className="p-5">
                <div
                  className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200"
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400">
                  {description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
