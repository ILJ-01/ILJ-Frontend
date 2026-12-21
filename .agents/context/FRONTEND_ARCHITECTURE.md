# Frontend Architecture — File & Directory Map

## Root Directory Structure

```text
ILJ-Frontend/
├── .env                              # Local env vars (gitignored for future changes; currently tracked)
├── .env.example                      # Sanitized template for VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
├── .gitignore                        # Ignores node_modules, dist, .env/.env.*, pnpm lockfiles, backups/*.sql
├── .github/
│   └── workflows/
│       ├── keep_alive.yml            # Scheduled Supabase keep-alive ping
│       └── monthly_backup.yml        # Automated daily pg_dump workflow (with encryption/artifact guidance)
├── backups/
│   └── backup_2026-12-07.sql         # Retained verified baseline DB snapshot (86 older dumps pruned)
├── scripts/
│   ├── generate_10qr.py              # Python QR generator for 10 scriptural source topics
│   ├── generate_jainific_feedback_qr.py
│   └── generate_qrs.py               # Legacy 5-QR generator
├── supabase/
│   ├── functions/
│   │   └── send-birthday-email/
│   │       └── index.ts              # Hardened Deno Edge Function (requires x-admin-secret or service-role)
│   └── sql/
│       ├── create_reels_table.sql    # Relocated from src/scripts/
│       ├── fix_event_interest.sql    # Relocated from src/scripts/
│       └── security_hardening_migration.sql # Review-ready DB/RLS/storage hardening (pending deployment)
├── index.html                        # SPA entry point
├── package.json                      # Dependencies & scripts (npm standard)
├── package-lock.json                 # Primary npm lockfile
├── vite.config.js                    # Vite config (React SWC + Tailwind v4 + @ alias)
├── tailwind.config.js                # Tailwind config (referenced by components.json)
├── postcss.config.js                 # PostCSS config
├── components.json                   # shadcn/ui component config
├── vercel.json                       # Vercel security headers, CSP, and SPA catch-all rewrite
├── jsconfig.json                     # Path alias: @ → ./src
├── eslint.config.js                  # ESLint configuration
├── PRD.md                            # Historical product requirements specification (kept untouched)
├── README.md                         # Project documentation (setup, stack, security, backups)
├── public/                           # Static assets (images, favicon, brochures, source QRs)
└── src/                              # Application source code
```

> **Removed clutter (2026-12-08):** Deleted root one-off scripts/logs (`modify.js`, `eslint_out.json`, `test_auth_simple.cjs`, `test_supabase.js`), duplicate root `I Love Jinshasan Brochure.pdf`, unused Vite starter CSS (`src/index.css`, `src/App.css`, `src/pages/Home.css`), duplicate public/asset images (`public/vite1.svg`, `public/Logo-11.png`, `public/email.jpeg`, `src/assets/heart-logo.png`), and empty `src/scripts/` after relocating SQL files to `supabase/sql/`.

---

## Source Code Tree (`src/`)

```text
src/
├── main.jsx                          # React entry point (imports ./styles/global.css, renders <App />)
├── App.jsx                           # Root router with React.lazy + Suspense & AuthProvider
│
├── assets/                           # Static images (logos, project banners)
│
├── context/
│   └── AuthContext.jsx               # Session-verified auth state (login, logout, refreshUser, role flags)
│
├── lib/
│   ├── security.js                   # URL/PostgREST/upload/password/error + admin-check helpers
│   ├── supabase.js                   # Supabase client + registerVolunteer + checkEmailExists
│   ├── ics.js                        # ICS calendar file generation & download
│   ├── questionUtils.js              # Question thread & WhatsApp wa.me helpers
│   ├── blogPodUtils.js               # Blog & Knowledge Pod WhatsApp, ticket & Excel export helpers
│   ├── digitalJinshasanUtils.js      # Digital Jinshasan Pod activities, 6x5 criteria, WhatsApp & Excel helpers
│   ├── personNormalization.js        # Sangh, location/address & phone/email normalization + unified directory merge
│   ├── podVolunteerFilter.js         # Pod-wise relevant volunteering category mappings & Common Create Ticket configs
│   ├── volunteerEvaluation.js        # Cross-Pod volunteer evaluation aggregator & Excel export helper
│   └── utils.js                      # Utility (cn helper from shadcn/ui)
│
├── data/
│   ├── articles.json                 # Static article fallback data
│   ├── projects-full.json            # Legacy static project data (5 projects)
│   ├── projects-minimal.json         # Minimal static project data
│   └── sourceData.js                 # Scriptural source metadata for /sources & /source/:slug
│
├── styles/
│   └── global.css                    # Global CSS variables & Tailwind v4 base styles
│
├── components/
│   ├── auth/
│   │   └── RouteGuards.jsx           # ProtectedRoute, AdminRoute, RoleRoute
│   ├── dashboard/
│   │   └── DashboardLayout.jsx       # Sidebar + header + notifications layout for volunteer dashboard
│   ├── digital-jinshasan/
│   │   ├── ActivityApproveModal.jsx  # 6-activity dynamic 5-star approval modal
│   │   ├── FinalQcHandoverModal.jsx  # Final QC & pod closure/handover modal
│   │   └── TicketFormModal.jsx       # Ticket creation/editing & 6-activity allocation matrix
│   ├── ui/                           # shadcn/ui primitives (Radix-based)
│   │   ├── button.jsx
│   │   ├── calendar.jsx
│   │   ├── card.jsx
│   │   ├── carousel.jsx
│   │   ├── checkbox.jsx
│   │   ├── dialog.jsx
│   │   ├── form.jsx
│   │   ├── input.jsx
│   │   ├── label.jsx
│   │   ├── popover.jsx
│   │   ├── radio-group.jsx
│   │   ├── select.jsx
│   │   ├── separator.jsx
│   │   ├── tabs.jsx
│   │   └── textarea.jsx
│   ├── AboutUs.jsx                   # About Us section content
│   ├── Blog.css                      # Legacy blog styles
│   ├── BlogDetail.jsx                # Legacy blog detail view (unrouted)
│   ├── BlogList.jsx                  # Legacy blog listing (unrouted)
│   ├── CommonCreateTicketModal.jsx   # Dashboard common Create Ticket modal with Pod selector & Pod workflows
│   ├── pods/                         # PodVolunteerSummary, VolunteerRemarks, VolunteerPodAccess, BulkAssignPodsModal
│   ├── tickets/                      # PodTicketsPanel (cross-Pod ticket summary + list)
│   ├── NotifyModal.jsx               # WhatsApp notify modal: editable {name} template, image/video attachment, multi-recipient walk-through
│   ├── Contact.jsx                   # Contact form component
│   ├── CookieConsent.jsx             # GDPR cookie consent banner
│   ├── ErrorBoundary.jsx             # React error boundary wrapper
│   ├── Footer.css                    # Footer styles
│   ├── Footer.jsx                    # Site footer with links & brochure download
│   ├── HeroCarousel.css              # Legacy carousel styles
│   ├── HeroCarousel.jsx              # Legacy hero carousel
│   ├── Instagram.jsx                 # Instagram feed embed
│   ├── KivaRegForm.jsx               # Kiva session registration form
│   ├── LoadingSpinner.jsx            # Shared Suspense/route loading spinner
│   ├── LoginModal.jsx                # Login/Reset password modal (shadcn Dialog)
│   ├── Navbar.css                    # Navbar styles
│   ├── Navbar.jsx                    # Site navigation (responsive with hamburger menu)
│   ├── PodVolunteerSelect.jsx        # Pod-filtered volunteer select dropdown with Others toggle
│   ├── ProjectFeedbackSection.jsx    # Project feedback display & submission
│   ├── Projects.jsx                  # Projects listing grid
│   ├── ProjectsPage.jsx              # Projects page section
│   ├── ScrollToTop.jsx               # Resets window scroll on route change
│   ├── VolunteerEvaluationSummary.jsx # Cross-Pod Volunteer Evaluation Summary & SingleVolunteerEvaluationCard
│   └── VolunteerForm.jsx             # Volunteer registration form
│
├── pages/
│   ├── Home.jsx                      # Eagerly loaded landing page
│   ├── AboutUs.jsx                   # About page
│   ├── ArticlesPage.jsx              # Articles & Reflections listing
│   ├── ArticleDetailPage.jsx         # Individual article reader (sanitized image URLs)
│   ├── AskQuestionPage.jsx           # General Q&A & follow-up thread (/ask-question)
│   ├── BlogKnowledgePodPage.jsx      # Standalone Blog & Knowledge Pod workspace
│   ├── DigitalJinshasanPodPage.jsx   # Standalone Digital Jinshasan Pod workspace
│   ├── Blogs.jsx                     # Legacy blog page (unrouted; /blogs redirects to /articles)
│   ├── EventRegistrationPage.jsx     # Event registration router (dispatches Reflect / Veer Vanshaj)
│   ├── Form.jsx                      # Generic iframe form wrapper (relocated from components/)
│   ├── InterestsPage.jsx             # Static volunteering areas of interest page
│   ├── LibraryPage.jsx               # Sanskar Library catalog (public read; auth-gated writes)
│   ├── LibraryRegistrationPage.jsx   # Library/Pathshala registration
│   ├── PrivacyPolicy.jsx             # Privacy policy page
│   ├── Profile.jsx                   # Public profile page
│   ├── Project.jsx                   # Individual project detail page (relocated from components/)
│   ├── Projects.jsx                  # Projects catalog wrapper
│   ├── ReconnectRegistrationPage.jsx # Reconnect event registration (standalone layout)
│   ├── ReflectRegistrationPage.jsx   # Reflect registration form (rendered by EventRegistrationPage)
│   ├── SamarpanamPage.jsx            # SAMARPANAM event nomination form
│   ├── SourceDetailPage.jsx          # Scriptural source detail page (QR target)
│   ├── SourcesIndexPage.jsx          # Scriptural sources directory
│   ├── TermsOfService.jsx            # Terms of service page
│   ├── VeerVanshajRegistrationPage.jsx # Veer Vanshaj registration (rendered by EventRegistrationPage)
│   ├── VolunteerRegistration.jsx     # Volunteer registration page wrapper
│   │
│   ├── AdminLogin.jsx                # Admin portal login (verifies admin authorization)
│   ├── AdminDashboard.jsx            # Admin panel (tabbed, role-verified)
│   ├── AdminAddProject.jsx           # Admin add project page
│   ├── AdminEditProject.jsx          # Admin edit project page (also Reva/Kiva PMs)
│   │
│   ├── admin/                        # Admin sub-pages (tab content & routed views)
│   │   ├── AdminAppraisals.jsx
│   │   ├── AdminBirthdays.jsx          # Combined Birthdays directory (Volunteers + Reflect/Reconnect/Veer-Vanshaj)
│   │   ├── AdminEventRegistrations.jsx # Common Registrations tab (programme sub-sections + Samarpanam)
│   │   ├── AdminFeedbacks.jsx          # Common Feedbacks tab (programme → session)
│   │   ├── AdminIdeas.jsx
│   │   ├── AdminQuestions.jsx        # Q&A (questions + categories); also routed at /admin/inquiries (AdminRoute)
│   │   ├── AdminRequests.jsx         # Common Inquiries & Requests tab (inquiries, Kiva, Pathshala)
│   │   ├── AdminKalyanMitras.jsx
│   │   ├── AdminKivaSessions.jsx
│   │   ├── AdminPeopleDirectory.jsx  # Unified volunteers & registrations directory with Sangh/location normalization
│   │   ├── AdminRevaSessions.jsx
│   │   ├── AdminSamarpanam.jsx
│   │   ├── AdminSTC.jsx
│   │   ├── AdminTimesheets.jsx
│   │   └── AdminVolunteerEvaluation.jsx # Central Cross-Pod Volunteer Evaluation tab wrapper
│   │
│   └── dashboard/                    # Volunteer dashboard pages (ProtectedRoute / RoleRoute)
│       ├── AssignedProjectsPage.jsx  # Default /dashboard destination (Pods & Upcoming Events)
│       ├── BlogKnowledgeHub.jsx      # Blog & Knowledge Pod ticket & review hub
│       ├── DigitalJinshasanHub.jsx   # Digital Jinshasan Pod unified ticket, activity & contributions hub
│       ├── IdeasHub.jsx              # Ideas management for CP/VCP
│       ├── ItAdminHub.jsx            # IT Admin verification hub
│       ├── KalyanMitraHub.jsx        # Kalyan Mitra mentoring hub
│       ├── ManagerHub.jsx            # Manager dashboard
│       ├── MasterSheet.jsx           # Master volunteer sheet (IT Admin / Onboarding)
│       ├── OnboardingHub.jsx         # Onboarding team hub
│       ├── PodManagementHub.jsx      # Pod management hub
│       ├── PoliciesPage.jsx          # Org policies viewer (also public at /policies)
│       ├── ProfilePage.jsx           # Profile editing
│       ├── JainificTicketsPage.jsx   # My Jainific tickets (legacy tasks table, Jainific project only)
│       ├── TeamLeaderHub.jsx         # Team leader dashboard
│       ├── TimesheetPage.jsx         # Timesheet submission
│       ├── VolunteerDashboard.jsx    # Legacy dashboard home (unrouted)
│       ├── VolunteerIdeas.jsx        # Idea submission
│       └── VolunteerSTC.jsx          # Spiritual task completion
```

---

## Route Splitting & Suspense

In `src/App.jsx`, `Home` is imported eagerly for fast initial paint. All other public, admin, and dashboard pages are loaded with `React.lazy(...)` inside a single `<Suspense fallback={<PageSuspenseFallback />}>` boundary rendering `<LoadingSpinner />`.

---

## Route Map (Matches `src/App.jsx`)

### Public Routes (`MainLayout` — Navbar + Footer)
| Route | Component | Purpose |
|---|---|---|
| `/` | `Home` | Landing page |
| `/articles` | `ArticlesPage` | Published articles & reflections listing |
| `/articles/:slug` | `ArticleDetailPage` | Individual article reader |
| `/blogs`, `/blog/*` | `Navigate` → `/articles` | Legacy blog redirects |
| `/aboutus` | `AboutUs` | About the organization |
| `/projects` | `Projects` | Projects catalog |
| `/project/:title` | `Project` | Individual project detail (accepts ID or title) |
| `/projects/:id/event-registration` | `EventRegistrationPage` | Event registration (delegates to `ReflectRegistrationPage` / `VeerVanshajRegistrationPage` when applicable) |
| `/profile` | `Profile` | Public profile |
| `/form` | `Form` | Embedded external form (`formLink` validated via `sanitizeExternalUrl`) |
| `/volunteer-registration` | `VolunteerRegistration` | Volunteer signup |
| `/policies` | `PoliciesPage` | Organization policies (public view) |
| `/interests` | `InterestsPage` | Static volunteering areas of interest |
| `/privacy-policy` | `PrivacyPolicy` | Privacy policy |
| `/terms` | `TermsOfService` | Terms of service |
| `/library` | `LibraryPage` | Sanskar Library catalog (public read-only; writes require sign-in) |
| `/library-registration` | `LibraryRegistrationPage` | Library / Pathshala registration (`/library-registartion` redirects here) |
| `/reflect-questions`, `/reflect/ask-question` | `Navigate` → `/ask-question?category=Reflect` | Legacy Reflect Q&A redirects |
| `/ask-question`, `/ask-question/:token` | `AskQuestionPage` | Single Q&A platform & private thread with optional category (`?category=`); `/have-a-question`, `/ask` redirect here |
| `/samarpanam` | `SamarpanamPage` | SAMARPANAM event nomination (`/samarpanam-nomination` redirects here) |
| `/jainific`, `/jainific-feedback`, `/jainific/feedback` | `Navigate` → `/project/134f3fc8-8546-4bb3-b39a-e671bfcb0808` | Direct Jainific project & feedback redirects |

### Scriptural Source Routes (`MainLayout`)
| Route | Component | Purpose |
|---|---|---|
| `/sources` (`/source` redirects here) | `SourcesIndexPage` | Scriptural sources directory |
| `/source/:slug`, `/sources/:slug`, `/5qr/:slug` | `SourceDetailPage` | Scriptural source detail by slug |
| `/rebirth`, `/tripadi`, `/aura`, `/leshya`, `/aura-and-leshya`, `/psychology`, `/psychology-of-emotions`, `/evolution`, `/theory-of-evolution`, `/karma`, `/theory-of-karma`, `/aparigraha`, `/anekantvad`, `/sustainability`, `/food-science` | `SourceDetailPage` (`forcedSlug`) | Direct QR-code topic routes |

### Public Standalone Routes (No `MainLayout`)
| Route | Component | Purpose |
|---|---|---|
| `/reconnect-registration` | `ReconnectRegistrationPage` | Standalone Reconnect event registration |
| `/blog-knowledge` | `BlogKnowledgePodPage` | Standalone Blog & Knowledge Pod workspace (internally auth/role-aware) |
| `/digital-jinshasan` | `DigitalJinshasanPodPage` | Standalone Digital Jinshasan Pod workspace (internally auth/role-aware) |

> **Note:** `src/pages/ReflectRegistrationPage.jsx` and `src/pages/VeerVanshajRegistrationPage.jsx` are sub-views rendered inside `EventRegistrationPage` at `/projects/:id/event-registration` rather than top-level routes in `src/App.jsx`.

### Admin Routes (`AdminRoute` in `src/components/auth/RouteGuards.jsx`)
| Route | Guard | Component | Purpose |
|---|---|---|---|
| `/admin` | None (Login) | `AdminLogin` | Admin portal sign-in |
| `/admin/dashboard` | `AdminRoute` | `AdminDashboard` | Tabbed admin portal |
| `/admin/add-project` | `AdminRoute` | `AdminAddProject` | Create project |
| `/admin/edit-project/:id` | `AdminRoute allowProjectManager` | `AdminEditProject` | Edit project (also Reva/Kiva project managers) |
| `/admin/inquiries` | `AdminRoute` | `AdminQuestions` | Q&A management (standalone) |

### Volunteer Dashboard Routes (`DashboardLayout`)
| Route | Guard | Component | Access |
|---|---|---|---|
| `/dashboard` | `Navigate` → `/dashboard/assigned-projects` | — | Default redirect |
| `/dashboard/share-idea` | `ProtectedRoute` | `VolunteerIdeas` | All authenticated volunteers |
| `/dashboard/jainific-tickets` | `ProtectedRoute` | `JainificTicketsPage` | All authenticated volunteers (`/dashboard/tasks` redirects here) |
| `/dashboard/policies` | `ProtectedRoute` | `PoliciesPage` | All authenticated volunteers |
| `/dashboard/timesheet` | `ProtectedRoute` | `TimesheetPage` | All authenticated volunteers |
| `/dashboard/profile` | `ProtectedRoute` | `ProfilePage` | All authenticated volunteers |
| `/dashboard/stc` | `ProtectedRoute` | `VolunteerSTC` | All authenticated volunteers |
| `/dashboard/assigned-projects` | `ProtectedRoute` | `AssignedProjectsPage` | All authenticated volunteers |
| `/dashboard/manager` | `RoleRoute` | `ManagerHub` | `user?.isManager` |
| `/dashboard/team-leader` | `RoleRoute` | `TeamLeaderHub` | `user?.isTeamLeader` or non-empty `team_leader_for` |
| `/dashboard/kalyan-mitra` | `RoleRoute` | `KalyanMitraHub` | `user?.isKalyanMitra` |
| `/dashboard/ideas` | `RoleRoute` | `IdeasHub` | `Chair Person`, `Vice Chair Person`, or `isCPOrVCP` |
| `/dashboard/it-admin` | `RoleRoute` | `ItAdminHub` | `user?.isITAdmin` |
| `/dashboard/onboarding` | `RoleRoute` | `OnboardingHub` | `user?.isOnboardingTeam` |
| `/dashboard/master-sheet` | `RoleRoute` | `MasterSheet` | `user?.isITAdmin \|\| user?.isOnboardingTeam` |
| `/dashboard/pod-management` | `RoleRoute` | `PodManagementHub` | `managed_projects.length > 0 \|\| user?.isCPOrVCP` |
| `/dashboard/blog-knowledge` | `Navigate` → `/blog-knowledge` | — | Redirect to standalone workspace |
| `/dashboard/digital-jinshasan` | `Navigate` → `/digital-jinshasan` | — | Redirect to standalone workspace |

---

## Layout & Guard Architecture

```text
<AuthProvider>                        ← Session-verified auth context
  <Router>
    <ScrollToTop />
    <CookieConsent />
    <Suspense fallback={<PageSuspenseFallback />}>
      <Routes>
        {/* Public */}
        <MainLayout>                  ← Navbar + <main className="content"> + Footer
          <PublicPage />
        </MainLayout>

        {/* Admin (verified Supabase Auth session + admin/role authorization) */}
        <AdminRoute>
          <AdminPage />
        </AdminRoute>

        {/* Volunteer Dashboard */}
        <ProtectedRoute>              ← Requires verified volunteer session
          <DashboardLayout>           ← Sidebar + Header + Notifications
            <DashboardPage />
          </DashboardLayout>
        </ProtectedRoute>

        {/* Role-gated Hubs */}
        <RoleRoute allow={predicate}> ← Requires login + role predicate
          <DashboardLayout>
            <HubPage />
          </DashboardLayout>
        </RoleRoute>
      </Routes>
    </Suspense>
  </Router>
</AuthProvider>
```
