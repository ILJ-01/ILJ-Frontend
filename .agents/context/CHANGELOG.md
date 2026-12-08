# Session Change Log

## 2026-12-08 — Structural Reorganization, Security Hardening & Backup Retention Overhaul

### 1. Structural Reorganization & Repository Hygiene
- **Relocated Route Components:** Moved `src/components/Project.jsx` → `src/pages/Project.jsx` and `src/components/Form.jsx` → `src/pages/Form.jsx`.
- **Route Code-Splitting:** Updated `src/App.jsx` to lazy-load all non-home public, admin, and dashboard pages via `React.lazy` + `Suspense` (`LoadingSpinner`) and removed the duplicate `src/styles/global.css` import (kept in `src/main.jsx`).
- **Removed Dead Events / Opportunities Code:** Cleaned unreachable `opportunities` / `task_opportunity` / `announcement_interests` queries and handlers from `TasksPage.jsx`, `ManagerHub.jsx`, and `PodManagementHub.jsx`, and dead event form state from `src/pages/Project.jsx` (preserving `AssignedProjectsPage.jsx` untouched).
- **Removed Root & Template Clutter:** Deleted `modify.js`, `eslint_out.json`, `test_auth_simple.cjs`, `test_supabase.js`, duplicate root `I Love Jinshasan Brochure.pdf`, unused starter CSS (`src/index.css`, `src/App.css`, `src/pages/Home.css`), and duplicate image files (`public/vite1.svg`, `public/Logo-11.png`, `public/email.jpeg`, `src/assets/heart-logo.png`).
- **Relocated SQL Scripts:** Moved `src/scripts/create_reels_table.sql` and `src/scripts/fix_event_interest.sql` → `supabase/sql/` and removed empty `src/scripts/`.
- **Dependencies (`package.json`):** Upgraded `swiper` (`^12.1.2`) and `vite` (`^7.3.7`), and removed unused `mammoth`, `prop-types`, `@types/react`, and `@types/react-dom`.

### 2. Frontend, Edge Function & Database Security Hardening
- **Security Utility Module (`src/lib/security.js`):** Added `sanitizeExternalUrl`, `sanitizePostgrestToken`, `validateUploadFile`, `generateSecurePassword` (`crypto.getRandomValues()` with rejection sampling), `getSafeErrorMessage`, `isAuthorizedAdmin`, and `verifyAdminAccess`.
- **Route Guards (`src/components/auth/RouteGuards.jsx`):** Added `ProtectedRoute`, `RoleRoute`, and `AdminRoute` (with async `verifyAdminAccess` fallback for direct `/admin` login by IT Admins / CP / VCP); protected all `/admin/*` routes and role-gated `/dashboard/*` hubs in `src/App.jsx`.
- **Session & Auth Hardening:**
  - `src/context/AuthContext.jsx`: Required confirmed `supabase.auth.getSession()` (and matching email) before trusting cached `localStorage('ilj_user')`; sanitized `refreshUser` `.or(...)` user ID token and error logs.
  - `src/lib/supabase.js`: Switched volunteer password generation to `generateSecurePassword(12)` and sanitized error responses.
  - `AdminLogin.jsx`, `AdminDashboard.jsx`, `AdminAddProject.jsx`, `AdminInquiries.jsx`: Enforced `isAuthorizedAdmin` / `verifyAdminAccess` checks (blocking ordinary volunteer JWTs) and signed out unauthorized accounts on login.
  - `LibraryPage.jsx`: Preserved public read-only catalog viewing/export while gating all write/delete/Excel-import actions behind live `supabase.auth.getSession()` + volunteer/admin checks and `.xlsx`/`.xls` upload validation.
  - `LoginModal.jsx`: Sanitized displayed error messages and reset password visibility on close.
- **Input, URL, Upload & Link Hardening:** Applied `sanitizePostgrestToken` (`AskQuestionPage.jsx`), `sanitizeExternalUrl` (`Form.jsx`, `BlogKnowledgeHub.jsx`, `TeamLeaderHub.jsx`, `ArticleDetailPage.jsx`), `validateUploadFile` (`EventRegistrationPage.jsx`, `ReflectRegistrationPage.jsx`, `VeerVanshajRegistrationPage.jsx`, `ReconnectRegistrationPage.jsx`, `AdminAddProject.jsx`, `AdminEditProject.jsx`), and `rel="noopener noreferrer"` across `target="_blank"` links and `window.open` calls.
- **Vercel Security Headers (`vercel.json`):** Added `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` headers alongside the SPA rewrite.
- **Edge Function Hardening (`supabase/functions/send-birthday-email/index.ts`):** Enforced constant-time `x-admin-secret` or service-role Bearer authorization (`401` otherwise), HTML-escaped recipient names, and removed emails/raw internal errors from logs and responses.
- **Pending DB Hardening Migration (`supabase/sql/security_hardening_migration.sql`):** Created review-ready SQL migration (not yet executed against production) to harden privileged `SECURITY DEFINER` RPCs, add `trg_guard_volunteer_privileged_columns`, tighten RLS across 16+ tables, and make `event-payments` private.

### 3. Backup Retention & Secrets Hygiene
- **Backup Verification & Pruning:** Verified `backups/backup_2026-12-07.sql` (2,748,632 bytes, 21,321 lines, 32 `public` tables, 75 balanced `COPY` blocks) and pruned 86 older snapshots (`backup_2026-02-05.sql`–`backup_2026-12-06.sql`).
- **Config Hygiene:** Sanitized `.env.example` with placeholder values, updated `.gitignore` (`backups/*.sql`, `.env`, `.env.*`, `!.env.example`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`), and documented encrypted artifact/object-storage guidance in `.github/workflows/monthly_backup.yml`.

---

## 2026-12-02 to 2026-12-04 — Blog & Knowledge Pod & Feature Cleanup

### 1. Blog & Knowledge Pod (`PRJ-004`) Implementation
- **Database (`create_blog_knowledge_pod_tables` migration):**
  - Created `blog_knowledge_tickets` (`BK-001` sequential code trigger, `title`, `content_type`, ordered `pods_linked`, `current_pod_index`, `preparer_id`, `reviewer_id`, `submission_deadline`, `review_deadline`, `doc_link`, `status`, `handover_notes`) and `blog_knowledge_feedback` (5-criteria 1–5 star ratings + optional `additional_feedback`) with RLS policies for `authenticated`.
- **WhatsApp & Ticket Helpers (`src/lib/blogPodUtils.js`):**
  - Reused `formatWhatsAppPhone` from `src/lib/questionUtils.js` to build `wa.me` prefilled notification links for all 5 workflow triggers (New ticket assigned, Upcoming/overdue deadline, First cut submitted, Work approved with `/dashboard/timesheet` link, Closed & forwarded to next Pod Head).
- **UI & Access Control:**
  - Created `src/pages/dashboard/BlogKnowledgeHub.jsx` with 3 views: **Overall Pod Dashboard** (KPIs, filters, create/edit/delete tickets, manual Google Docs link, pod sequence ordering, Close & Forward handover), **My Preparer Tickets** (shows **Mark as Done** which starts the 10-day review deadline, and **Notify Reviewer** once submitted), and **Reviewer Queue** (**Request Changes**, **Approve & Rate** 5-star modal).
  - Restricted **Overall Pod Dashboard** and ticket creation/editing to **Admin** (`adminMode` tab inside `AdminDashboard.jsx`), **PRJ-004 Project Manager**, and **PRJ-004 Pod Sub-Heads**; all other users only see tickets assigned to them on the standalone `/blog-knowledge` page (`src/pages/BlogKnowledgePodPage.jsx`, with `/dashboard/blog-knowledge` redirecting there).

### 2. Admin Panel Pod Management Fix
- Fixed `src/pages/AdminEditProject.jsx` so logged-in Admin sessions (`admin@ilovejinshasan.org`) and `isCPOrVCP` are authorized to edit pods instead of hitting the `Unauthorized` alert.

### 3. Supabase User Update
- Updated email for `ILJ-042` (`Mokshang Jain`) from `mokshangj@gmail.com` to `mokshangj09@gmail.com` across `public.volunteers`, `auth.users`, and `auth.identities`.

### 4. Removed Events & Opportunities Sections
- **Admin Panel (`AdminDashboard.jsx`)**: Removed `Events` and `Opportunities` tabs and deleted `src/pages/admin/AdminEvents.jsx` and `src/pages/admin/AdminOpportunities.jsx`.
- **Volunteer Panel**: Removed `/dashboard/events` route (`App.jsx`), deleted `src/pages/dashboard/EventsPage.jsx`, updated `/dashboard` redirect to `/dashboard/assigned-projects`, and removed `Opportunities` tabs from `TasksPage.jsx`, `PodManagementHub.jsx`, and `ManagerHub.jsx`.

### 5. Published Article: Anekantavada (Part 2)
- Generated 3 editorial images in `public/assets/articles/` (`anekantavada-part2-cover.png`, `anekantavada-part2-chain.png`, `anekantavada-part2-reflection.png`).
- Published **"Anekantavada (Part 2): Are We Angry at What Happened or What We Think Happened?"** (`slug: anekantavada-part-2-are-we-angry-at-what-happened-or-what-we-think-happened`) to both `src/data/articles.json` and Supabase `public.articles`.
