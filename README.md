# Quizom

Competitive Examination Preparation & Online Assessment Platform — aligned with [QUIZOM_PRD.md](./QUIZOM_PRD.md).

**Status:** Phases 0–8 implemented across `@quizom/shared`, `@quizom/server`, and `@quizom/web`.

## Monorepo Structure

- `packages/shared` (`@quizom/shared`) — Shared TypeScript contracts for 7-role RBAC, PRD Section 33 Firestore collections, centralized feature flags with dependency metadata, AI provider/feature contracts, student/CMS/assessment/exam-engine models, and API response envelopes.
- `apps/server` (`@quizom/server`) — Express + TypeScript `/api/v1` API with Firebase Admin SDK auth verification, RBAC middleware, server-enforced feature gates, AES-256-GCM encrypted AI credentials, secret-redacting structured logging, audit logs, and graceful bootstrap mode.
- `apps/web` (`@quizom/web`) — React 18 + TypeScript + Vite + Tailwind CSS v4 Progressive Web App with Deep Blue/Indigo design tokens, Light/Dark/System mode, English + Hindi typography, WCAG 2.2 AA foundations, Student Platform (5 hubs), Exam Engine, CMS, Admin Workspace, and Gamification UI.
- `firestore.rules` — Default-deny Cloud Firestore Security Rules keeping config, feature flags, AI credentials, audit logs, and RBAC collections strictly server-only.

## Implemented Phases

| Phase | Scope | Key Modules |
| --- | --- | --- |
| Phase 0 | Foundation & Core Architecture | RBAC, Feature Toggles, AI Adapters, Security, Design System, PWA |
| Phase 1 | Student Platform Core | Home, Exam Catalog (14 exams), Practice, Bookmarks, Mistake Vault, Learn, Community, Profile |
| Phase 2 | Question Bank & CMS | 7 statuses, 9 types, versioning, duplicate detection, bulk import (as drafts), export, reports |
| Phase 3 | Quiz & Assessment Management | Independent Quizzes, Mock Tests (sections), Test Series, Subjects & Syllabi |
| Phase 4 | Exam Engine & Results | Instructions, countdown, full-screen player, 5-state palette, autosave, server-side evaluation & solutions |
| Phase 5 | AI Learning & Automation | Provider-independent AI Studio (Tutor, Planner, Flashcards, Notes), admin-managed providers, usage logs, draft AI question generation |
| Phase 6 | Admin Workspace | Dashboard, Users & Roles, Feature Toggles, AI Integrations, Notifications, Banners, System Settings, Audit Logs |
| Phase 7 | Gamification & Community | XP, Bronze–Diamond levels, streaks, achievements, XP Store, Leaderboard, auto XP on test submission |
| Phase 8 | Advanced Platform Capabilities | Battle Arena rooms, Institutions, Subscription/Coupon infrastructure, Web Push registry, Advanced Analytics |

## Quick Start

```bash
cp .env.example .env
npm install
npm run build
npm run dev:server   # http://localhost:4000
npm run dev:web      # http://localhost:5173 (proxies /api -> :4000)
```

> **Note:** Configure everything in the single root `.env`. Only public variables (`APP_URL` and `FIREBASE_*`) are exposed to the Vite frontend bundle. `GEMINI_API_KEY` is optional; AI providers are configured centrally via Admin Settings → AI Integrations.
