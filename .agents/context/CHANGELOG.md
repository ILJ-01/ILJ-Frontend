# Session Change Log

## 2026-12-21 (Part 3) — People Management Pod Dashboard (PRJ-011)
- **Onboarding (`components/pm/PMOnboarding.jsx`, RPC `onboard_volunteer`):** Every non-onboarded volunteer appears under **Onboarding Pending**; **Onboarded** captures time commitment, preference alignment and notes (`volunteers.onboarded_at/by`, `onboarding_time_commitment`, `onboarding_alignment`, `onboarding_notes`) and links Pods (suggested from preferences via `lib/peopleManagement.suggestPodsForVolunteer`). First-preference Pod = `project_volunteers.is_primary` (New Joinee until "Connected with Volunteer"); other Pods get `connected_at` = onboarding time (Active). **Pod allocation moved from registration to onboarding** (`trg_auto_allocate_volunteer_pods` dropped).
- **PM Volunteer Summary (`PMVolunteerSummary.jsx`):** All onboarded volunteers (plus existing Pod members) with overall Active (with Pod names) / Inactive (latest remark as reason) / Awaiting Pod Head; Excel export. Pod Volunteer Summary now shows "★ 1st preference Pod" / "Primary Pod: X".
- **PM tickets (`PMTickets.jsx`, `MyPMTickets.jsx`; tables `pm_tickets` (PM-NNN), `pm_ticket_assignees`, `pm_ticket_feedback`):** Multi-volunteer tickets (Calls / Messages / Other), details, deadline, Pod linkage sequence + Close & Forward; volunteers **Mark as Done** on `/dashboard/my-tickets` (renamed from Jainific Tickets; old paths redirect); Pod Head **Approve & Give Feedback** (5 parameters in `PM_FEEDBACK_CRITERIA`) or Request Changes. Trigger `trg_guard_pm_assignee_update` lets volunteers only move their own row to "Done - Approval Pending". Ratings feed `volunteerEvaluation.js`; tickets feed `podTickets.js` summaries/status.
- **Hub wiring:** `PodManagementHub.jsx` shows Volunteer Onboarding / Volunteer Summary / Ticket Management / Ticket Summary when the People Management Pod is selected; Admin Tickets Dashboard has a People Management view.

## 2026-12-21 (Part 2) — Volunteer Registration, Pod Head Dashboard & Admin Portal Tab Structure
- **Duplicate check (`VolunteerForm.jsx`, `lib/supabase.checkVolunteerDuplicate`, RPC `check_volunteer_duplicate`, `register_volunteer_secure`):** Email (case-insensitive) or mobile (last 10 digits) already registered → field-level errors; RPC enforces the same server-side (`code: duplicate_email|duplicate_phone`). 4 legacy shared phone numbers left untouched.
- **Auto Pod allocation (trigger `trg_auto_allocate_volunteer_pods`, `pod_codes_for_preference`):** New registrations only → `project_volunteers` (`source = 'auto'`): Public Speaking/Marketing/Graphic/Photography → PRJ-001 Digital Jinshasan; Research/Content Writing → PRJ-004; IT & Technical → PRJ-006; Event Planning → **PRJ-013 Event Management** (new, private); Pathshala/Inhouse Pathshala & Homeschooling → **PRJ-014 Myra** (new, private).
- **Pod Head dashboard (`PodManagementHub.jsx` + `components/pods/PodVolunteerSummary.jsx`, `VolunteerRemarks.jsx`, `components/tickets/PodTicketsPanel.jsx`, `lib/podTickets.js`):** New **Volunteer Summary** tab (Active / Inactive / New Joinee from ticket assignments in last 90 days or `project_volunteers.connected_at`; "Connected with Volunteer"; internal remarks in new `volunteer_remarks`) and **Tickets** tab (Created / Assigned / Pending / Completed + Pod-specific Create Ticket via `CommonCreateTicketModal initialPodCode`).
- **Admin Portal (`AdminDashboard.jsx`):** Volunteer profile — removed "Assign To New Team" and IT Admin / Onboarding / Pod Manager toggles; replaced with `VolunteerPodAccess` (per-Pod Member + Pod Head / Co-Head via `lib/podRoles.js`) and remarks. Volunteer list — multi-select + `BulkAssignPodsModal` (many volunteers → many Pods). **Tickets Dashboard** (`AdminTicketsDashboard.jsx`) replaces the Blog & Knowledge and Digital Jinshasan tabs (overview across Pods + both workspaces). **Samarpanam** tab restored. **Pods → Home Page Changes** (`AdminHomePageSettings.jsx`, `lib/homePageContent.js`, `site_settings` key `home_page`) edits the homepage (`Home.jsx` now reads it, falling back to the original content).
- **Fix:** `BLOG_KNOWLEDGE_PROJECT_ID` typo in `blogPodUtils.js` (`1736f19b-817…` → `1736f19b-b817…`).

## 2026-12-21 — Admin Portal Reorganisation (Website Changes ILJ, points 1–5, 7, 8)
- **Task System retired (`AdminTasks.jsx` deleted, `ManagerHub.jsx`, `PodManagementHub.jsx`, `TeamLeaderHub.jsx`, `AdminDashboard.jsx`):** Removed the admin Tasks tab + Excel sheet and all task assignment/tracking UI in the hubs. `tasks` table data is untouched. Jainific Pod tickets (created via `CommonCreateTicketModal`, still stored in `tasks`) are shown on the renamed volunteer page `JainificTicketsPage.jsx` at `/dashboard/jainific-tickets` (`/dashboard/tasks` redirects). Also fixed missing `motion` imports in `ManagerHub.jsx` / `TeamLeaderHub.jsx`.
- **Registrations tab (`AdminEventRegistrations.jsx`):** Programme sub-sections (All, Reflect, Reconnect, Veer-Vanshaj, Kusumit Updhan, any new programme automatically) plus **Samarpanam** (embeds `AdminSamarpanam`; the standalone Samarpanam tab was removed).
- **Inquiries & Requests tab (new `AdminRequests.jsx`):** `project_inquiries` per programme + `kiva_registrations` (Kiva Sessions) + `pathshalas` (Pathshala registrations), with search, WhatsApp/Call/Email actions and Excel export.
- **Feedbacks tab (new `AdminFeedbacks.jsx`):** `project_feedback` grouped by programme → session (parsed from the `[Session: ...]` comment prefix), average ratings, rating filter, feature/unfeature, delete, export.
- **Q&A (`AdminInquiries.jsx` → `AdminQuestions.jsx`, `AskQuestionPage.jsx`, `questionUtils.isCategoryLive`):** Single Life & Jainism Questions platform. Migration `unified_qna_categories` added `questions.category` + `question_categories` (admin-managed, active flag, optional `active_from`/`active_until` window, single default). Public form shows a "Purpose / Session" dropdown of live categories; `?category=Name` preselects. The 3 legacy `reflect_questions` were copied into `questions` (category `Reflect`; old table kept as backup). `/reflect-questions` & `/reflect/ask-question` redirect to `/ask-question?category=Reflect`; `ReflectAskQuestionPage.jsx` deleted.
- **Birthday message (`send-birthday-email/index.ts`, `AdminBirthdays.jsx`):** New official wording in the email and WhatsApp wish; Birthdays tab now uses `NotifyModal` (editable message, "Wish all shown").
- **Locations & Notify (`AdminPeopleDirectory.jsx`, `personNormalization.js`, new `src/components/NotifyModal.jsx`):** Multi-select location filter with "Whole area" shortcuts (`getLocationArea`, e.g. all Borivali variants), unmatched addresses now land in `UNRECOGNISED_LOCATION` ("Needs Review") instead of "Not Mentioned", per-person **Notify** and **Notify filtered** with customisable `{name}` templates and optional image/video attachment (Web Share API, or clipboard image + `wa.me` fallback).

## 2026-12-15 (Part 3) — Common Create Ticket, Pod Volunteer Filter, Cross-Pod Volunteer Evaluation & Birthdays
- **Common Ticket Creation & Pod-Wise Volunteer Selection (`src/lib/podVolunteerFilter.js`, `src/components/PodVolunteerSelect.jsx`, `src/components/CommonCreateTicketModal.jsx`, `DashboardLayout.jsx`, `AdminDashboard.jsx`, `BlogKnowledgeHub.jsx`, `DigitalJinshasanHub.jsx`, `TicketFormModal.jsx`):**
  - Added a global **Create Ticket** button in both the Volunteer/Pod Dashboard header (`DashboardLayout.jsx`) and Admin toolbar (`AdminDashboard.jsx`) that opens `CommonCreateTicketModal` to choose a Pod (`Blog & Knowledge`, `Digital Jinshasan`, `Jainific`) and launch its dedicated ticket creation form/workflow.
  - Added `PodVolunteerSelect` grouping Pod-relevant categories first (`Content Writing, Research` for Blog & Knowledge; `Marketing, Public Speaking, Graphics, Photography` for Digital Jinshasan; `Event Management, Public Speaking, Photography` for Jainific) with an **+ Others** toggle to show volunteers from remaining categories.
- **Cross-Pod Volunteer Evaluation (`src/lib/volunteerEvaluation.js`, `src/components/VolunteerEvaluationSummary.jsx`, `src/pages/admin/AdminVolunteerEvaluation.jsx`, `ProfilePage.jsx`, `AdminDashboard.jsx`, `DigitalJinshasanHub.jsx`):**
  - Moved Volunteer Contributions out of Digital Jinshasan (`DigitalJinshasanHub.jsx`, removing `VolunteerContributionsView.jsx`) into a standalone **Volunteer Evaluation** Admin tab (`AdminVolunteerEvaluation.jsx`) aggregating total projects/pods, Pod-wise contributions, total approved/logged hours, individual activity star ratings & feedback across all ILJ Pods, and Excel export.
  - Added `SingleVolunteerEvaluationCard` and **Overall Average Star Rating** to both each volunteer's `ProfilePage.jsx` and the Admin `selectedVolunteer` profile modal in `AdminDashboard.jsx`.
- **Birthdays Section & Volunteer Excel Exports (`src/pages/admin/AdminBirthdays.jsx`, `AdminDashboard.jsx`, `AdminPeopleDirectory.jsx`, `personNormalization.js`, `TeamLeaderHub.jsx`, `KalyanMitraHub.jsx`, `MasterSheet.jsx`):**
  - Added **Birthdays** Admin tab (`AdminBirthdays.jsx`) merging birthday data from `volunteers` plus Reflect (`PRJ-008-02`), Reconnect (`PRJ-008-01`), and Veer-Vanshaj (`PRJ-002`) registrations, defaulting to Today's Birthdays with a date selector (and Whole Month / All views), source filter, **Notify via WhatsApp** links, and Excel export.
  - Added the **Birthday** column to volunteer Excel/CSV exports in `AdminDashboard.jsx`, `AdminPeopleDirectory.jsx`, `TeamLeaderHub.jsx`, `KalyanMitraHub.jsx`, and `MasterSheet.jsx`.

## 2026-12-15 (Part 2) — Backup Workflow Fix (`monthly_backup.yml`)
- Fixed `Automated Database Backup` failure (`git add backups/*.sql` blocked by `.gitignore` with exit code 1) and Node 20 deprecation warning:
  - Upgraded `actions/checkout@v4` → `actions/checkout@v6` and reduced permissions from `contents: write` → `contents: read`.
  - Replaced `git commit` / `git push` of unencrypted SQL dumps with `gzip -9` compression, optional AES-256 `gpg` encryption (when `BACKUP_ENCRYPTION_KEY` secret is set), and `actions/upload-artifact@v7` (`retention-days: 30`).

## 2026-12-15 — Unified Admin People Directory & STC Null-User Fix
- **Admin Unified People Directory (`src/lib/personNormalization.js`, `src/pages/admin/AdminPeopleDirectory.jsx`, `AdminDashboard.jsx`):**
  - Added **All People & Data** tab in the Admin Panel combining `volunteers`, `event_registrations`, and `kiva_registrations` in one view with **Unique Persons (Merged)** and **All Raw Records** modes.
  - Added Sangh and Location/Address normalization (grouping variants like `Malad East` vs `Malad West`, landmark/pincode inference, `Mumbai (Area Not Mentioned)` when only Mumbai is given, and canonical Sangh clustering like `Riddhi Siddhi Jain Sangh`, `Naminath / Rakhi Jain Sangh`, `Chembur Jain Sangh`, etc.), interactive location/Sangh filter pills, detail view preserving raw inputs, test-entry filtering, and 3-sheet Excel export.
- **STC Task Creation Fix (`src/pages/admin/AdminSTC.jsx`):**
  - Fixed `Cannot read properties of null (reading 'id')` in `handleCreateTask` when logged in directly via `/admin` without a volunteer `AuthContext` profile (`user === null`).

## 2026-12-08 (Part 3) — Digital Jinshasan Pod (`PRJ-001`) Ticket Management System
- **Database (`create_digital_jinshasan_pod_tables` migration):**
  - Created `digital_jinshasan_tickets` (`DJ-001` sequential code trigger, `title`, `topic_description`, `doc_link` Google Drive folder link, `instructions`, `source_ticket_code`, `pods_linked`, `current_pod_index`, `status`, `final_qc_notes`, `handover_notes`), `digital_jinshasan_activities` (6 activity keys with `Required` / `Not Required` / `To Be Decided` status, independent `preparer_id`, `reviewer_id`, `submission_deadline`, `review_deadline`, `workflow_status`, `submitted_at`, `resubmitted_at`, `approved_at`), and `digital_jinshasan_feedback` (per-activity 5-star scores + `criteria_breakdown`).
- **Utilities & Excel Export (`src/lib/digitalJinshasanUtils.js`):**
  - Implemented the 6 Digital Jinshasan activities (`Voiceover`, `On-camera Performance`, `Shooting / Videography`, `Photography`, `AI Image Creation`, `Reel / Video Editing`) with their exact 5 evaluation criteria each, WhatsApp notification generators, 10-day initial review deadline tracking (not restarted on resubmission), and 2-sheet Ticket + Activity Excel export plus Volunteer Contribution Summary Excel export.
- **UI & Wiring (`DigitalJinshasanHub.jsx`, `DigitalJinshasanPodPage.jsx`, `components/digital-jinshasan/*`):**
  - Built Pod Head Dashboard (unified ticket creation/editing, 6-activity allocation matrix, Final Quality Check & Close/Forward), My Preparer Activities, Reviewer Queue (Approve & Rate / Request Changes via WhatsApp), and Volunteer Contributions summary tab.
  - Wired `/digital-jinshasan` & `/dashboard/digital-jinshasan` redirect in `App.jsx`, sidebar link in `DashboardLayout.jsx`, Admin tab in `AdminDashboard.jsx`, and query-param prefill in `TimesheetPage.jsx`.

## 2026-12-08 (Part 2) — Blog & Knowledge Ticketing Enhancements
- **Database (`add_topic_description_to_blog_knowledge_tickets` migration):** Added nullable `topic_description text` column to `public.blog_knowledge_tickets`.
- **Topic Description / Overview (`BlogKnowledgeHub.jsx`, `blogPodUtils.js`):** Added **Topic Description / Overview** field to the Create/Edit Ticket modal, rendered the overview block on ticket cards, included `topic_description` in search filtering, and added it to new-ticket WhatsApp assignment messages.
- **Google Drive Folder Link (`BlogKnowledgeHub.jsx`, `blogPodUtils.js`):** Replaced Google Docs Link labels, placeholders, notification messages, and WhatsApp prompt text with **Google Drive Folder Link** (supporting folders containing the main doc and supporting material) and validated URLs with `sanitizeExternalUrl`.
- **Excel Export (`BlogKnowledgeHub.jsx`, `blogPodUtils.js`):** Added **Export Excel** button and `exportBlogTicketsToExcel()` helper exporting filtered/displayed tickets with all ticket metadata, linked pod sequence, handover notes, 5-star review scores, and feedback into `Blog_Knowledge_Tickets_YYYY-MM-DD.xlsx`.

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
