# ILJ (I Love Jinshasan) — Project Overview

## 1. Project Identity

| Field | Value |
|---|---|
| **Name** | I Love Jinshasan (ILJ) |
| **Purpose** | Volunteer Management & Community Platform for a Jain organization |
| **Domain** | Non-profit / Community / Volunteer Coordination |
| **Live URL** | Deployed on **Vercel** (SPA with `vercel.json` security headers + catch-all rewrite) |
| **Supabase Project** | `pdcgcqsgzupoyzklvoju` · Region `ap-northeast-1` · Postgres 17.6 |

## 2. Technology Stack

### Frontend
| Layer | Technology |
|---|---|
| Framework | **React 19** (`19.1.1`, pure JSX — no TypeScript) |
| Build Tool | **Vite 7** (`^7.3.7`) with `@vitejs/plugin-react-swc` |
| Styling | **Tailwind CSS v4** (`^4.1.17` via `@tailwindcss/vite`) + custom CSS |
| UI Components | **Radix UI** primitives + **shadcn/ui** pattern (`src/components/ui/`) |
| Routing | **React Router v7** (`react-router-dom` `^7.12.0`) with `React.lazy` + `Suspense` route splitting |
| Forms | **React Hook Form** + **Zod** validation |
| Animation | **Framer Motion** |
| Icons | **Lucide React** + **React Icons** |
| Carousel | **Embla Carousel** (with autoplay) + **Swiper** (`^12.1.2`) |
| Export / Import | **jsPDF** + **jspdf-autotable**, **xlsx** |
| Calendar | **React Day Picker** + **date-fns** + custom `src/lib/ics.js` |
| Security Helpers | Custom `src/lib/security.js` + `src/components/auth/RouteGuards.jsx` |

### Backend (Supabase — Serverless)
| Layer | Technology |
|---|---|
| Database | **PostgreSQL 17.6** via Supabase (**32 `public` tables**, all RLS-enabled) |
| Auth | **Supabase Auth** (JWT) synchronized with custom `public.volunteers` table |
| API | Supabase **auto-generated REST API (PostgREST)** + **25 `public` functions/triggers** |
| Storage | Supabase Storage (`project-banners`, `event-banners`, `project-gallery`, `event-payments`) |
| Edge Functions | Deno Edge Functions (`supabase/functions/send-birthday-email/index.ts` stored in repo; 6 others deployed in Supabase) |
| SQL Scripts | `supabase/sql/` (`create_reels_table.sql`, `fix_event_interest.sql`, and pending `security_hardening_migration.sql`) |

### Hosting, DevOps & Backup Retention
| Layer | Technology |
|---|---|
| Hosting | **Vercel** (`vercel.json` applies `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` headers + SPA rewrite) |
| VCS & CI | **Git** (GitHub) + `.github/workflows/keep_alive.yml` + `.github/workflows/monthly_backup.yml` |
| Package Manager | **npm** (`package-lock.json`; `pnpm-lock.yaml` / `pnpm-workspace.yaml` gitignored) |
| Backups | Single verified baseline `backups/backup_2026-12-07.sql` retained on `main` (86 older dumps pruned; `backups/*.sql` gitignored) |
| Path Aliases | `@` → `./src` (`vite.config.js` + `jsconfig.json`) |

## 3. High-Level Architecture

```text
┌─────────────────────────────────────────────────────────┐
│                    VERCEL (CDN)                         │
│  Static SPA (React 19 + Vite 7, lazy-loaded routes)     │
│  Security Headers + CSP + SPA Rewrites (vercel.json)    │
└───────────────────────────┬─────────────────────────────┘
                            │ HTTPS
┌───────────────────────────▼─────────────────────────────┐
│                   SUPABASE CLOUD                        │
│                                                         │
│  ┌──────────┐  ┌──────────┐  ┌───────────────────────┐  │
│  │ Auth     │  │ PostgREST│  │ Edge Functions        │  │
│  │ (JWT)    │  │ (REST)   │  │ (send-birthday-email) │  │
│  └────┬─────┘  └────┬─────┘  └───────────┬───────────┘  │
│       │             │                    │              │
│  ┌────▼─────────────▼────────────────────▼───────────┐  │
│  │                  PostgreSQL 17.6                  │  │
│  │  32 public tables · 25 public functions · RLS     │  │
│  └───────────────────────────────────────────────────┘  │
│                                                         │
│  ┌───────────────────────────────────────────────────┐  │
│  │                Supabase Storage                   │  │
│  │  project-banners · event-banners · project-gallery│  │
│  │  event-payments                                   │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

## 4. Application Domains

1. **Public Website (`/`, `/projects`, `/project/:title`, `/articles`, `/library`, `/sources`, `/ask-question`, `/samarpanam`, etc.)**:
   - Organization showcase, articles & reflections, scriptural QR source pages, project catalogs/inquiries/feedback, volunteer & event registrations, Sanskar Library catalog (public read-only), and public Q&A threads.
2. **Volunteer Dashboard (`/dashboard/*` — `ProtectedRoute` / `RoleRoute`)**:
   - Personal volunteer workspace (`/dashboard/assigned-projects`, `tasks`, `timesheet`, `profile`, `share-idea`, `stc`, `policies`) plus role-gated hubs (`ManagerHub`, `TeamLeaderHub`, `KalyanMitraHub`, `IdeasHub`, `ItAdminHub`, `OnboardingHub`, `MasterSheet`, `PodManagementHub`) and standalone `/blog-knowledge`.
3. **Admin Portal (`/admin`, `/admin/*` — `AdminRoute`)**:
   - Dedicated Supabase Auth sign-in (`AdminLogin`) verified against admin email/metadata or `isITAdmin` / `isCPOrVCP`, managing volunteers (including suspend/reactivate/terminate), projects, tasks, timesheets, appraisals, inquiries/Q&A, registrations, ideas, STC, Kalyan Mitras, Reva/Kiva sessions, Samarpanam, and Blog & Knowledge Pod.

## 5. Key Conventions

1. **No backend server** — all backend logic lives in Supabase (RPCs, triggers, RLS, Edge Functions).
2. **Dual-layer auth with session verification** — `AuthContext` validates a live Supabase Auth JWT before trusting cached `localStorage('ilj_user')`, and `RouteGuards.jsx` gates `/dashboard/*` and `/admin/*`.
3. **ILJ IDs** — auto-generated sequential IDs (`ILJ-001`, `ILJ-002`, ...) via `generate_ilj_id()`.
4. **Role hierarchy** — Volunteer → Team Leader → Pod Sub-Head / Manager → IT Admin / Onboarding → CP/VCP (`ILJ-001`, `ILJ-002`, `ILJ-007`).
5. **Security helpers** — use `src/lib/security.js` for external URL sanitization, PostgREST token validation, file upload validation, cryptographic passwords, and safe error formatting.
6. **Brand color** — `#ae2b2b` (deep red) used across buttons, active states, and accents.
