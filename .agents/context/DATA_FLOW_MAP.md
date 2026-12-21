# Frontend ↔ Backend Data Flow Mapping

This document maps active frontend pages and components to the Supabase tables, storage buckets, RPCs, and Edge Functions they use.

---

## 1. Authentication & Session

### `LoginModal.jsx` (component)
| Operation | Backend | Details |
|---|---|---|
| Login | `AuthContext.login()` | Calls `login_volunteer` RPC → `auth.signInWithPassword()` |
| Password Reset | `AuthContext.updatePassword()` | Calls `reset_volunteer_password` RPC (`p_ilj_id`, `p_email`, `p_new_password`) |

### `AuthContext.jsx` (context)
| Operation | Backend | Details |
|---|---|---|
| Session Startup | `supabase.auth.getSession()` | Verifies active JWT session and email match before trusting `localStorage('ilj_user')` |
| Login | RPC `login_volunteer` → `auth.signInWithPassword` | Falls back to `force_sync_auth_password` RPC + retry |
| Refresh User | SELECT `volunteers` WHERE `id` | Re-fetches profile; checks `activity_status !== 'Suspended'` |
| Fetch Managed Projects | SELECT `projects` WHERE `manager_id` or `sub_head_ids` | Token validated via `sanitizePostgrestToken()` |
| Kalyan Mitra Check | SELECT COUNT `volunteers` WHERE `kalyan_mitra` ILIKE name | Determines `isKalyanMitra` role |
| Logout | `supabase.auth.signOut()` | Clears JWT and `localStorage('ilj_user')` |

### `AdminLogin.jsx` (page)
| Operation | Backend | Details |
|---|---|---|
| Admin Sign-In | `supabase.auth.signInWithPassword()` | Checks `isAuthorizedAdmin()` or `volunteers` (`is_it_admin` / CP/VCP); signs out immediately if unauthorized |

---

## 2. Public Pages

### `Home.jsx`
| Operation | Backend | Details |
|---|---|---|
| Instagram Reels | SELECT `instagram_reels` (via `Instagram.jsx`) | Falls back to static reel list if unavailable |

### `Project.jsx` (`src/pages/Project.jsx`)
| Operation | Backend | Details |
|---|---|---|
| Fetch Project | SELECT `projects` WHERE `id` or `title` | Single project (falls back to `projects-full.json` for legacy data) |
| Fetch Photos | SELECT `project_photos` WHERE `project_id` | Gallery |
| Fetch Feedback | SELECT `project_feedback` WHERE `project_id` | Featured/public testimonials |
| Fetch Sub-Heads | SELECT `volunteers` | Displays public sub-head info when enabled |
| Fetch Sessions | SELECT `reva_sessions` / `kiva_sessions` | Session schedules |
| Fetch Membership | SELECT `project_volunteers` | Checks volunteer assignment |
| Join / Inquiry / Feedback | INSERT `project_volunteers`, `project_inquiries`, `project_feedback` | Public & volunteer actions |

### `EventRegistrationPage.jsx`, `ReflectRegistrationPage.jsx`, `VeerVanshajRegistrationPage.jsx`, `ReconnectRegistrationPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch Project | SELECT `projects` WHERE `id` | Event details (`EventRegistrationPage`) |
| Upload Screenshot / Photo | Storage `project-gallery` | Validated via `validateUploadFile()` (JPEG/PNG/WEBP, ≤ 6 MB) |
| Submit Registration | INSERT `event_registrations` | Public event registration |
| Send Email | Edge Function `send-event-registration-email` | Confirmation email |

### `VolunteerForm.jsx` (component)
| Operation | Backend | Details |
|---|---|---|
| Check Email | SELECT `volunteers` WHERE `email` | Duplicate check (`checkEmailExists`) |
| Register | RPC `register_volunteer_secure` | Creates volunteer (`generateSecurePassword(12)`) + Auth user |
| Send Email | Edge Function `send-welcome-email` | Welcome email with ILJ ID |

### `LibraryPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch Catalog (Public) | SELECT `library_books`, `pathshalas`, `pathshala_assignments` | Public read-only catalog, search, print, and Excel export |
| CRUD Books / Assignments | INSERT / UPDATE / DELETE `library_books`, `pathshala_assignments` | **Auth-gated**: requires live Supabase session + volunteer/admin access (`ensureLibraryWriteAccess()`) |
| Excel Import | UPSERT `library_books` | **Auth-gated** + `.xlsx`/`.xls` validation (≤ 6 MB) via `validateUploadFile()` |

### `LibraryRegistrationPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Register Pathshala | INSERT `pathshalas` | Public Pathshala registration |

### `InterestsPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| — | — | **Static public page** displaying core areas of interest and specialized roles; performs no Supabase queries |

### `KivaRegForm.jsx` (component)
| Operation | Backend | Details |
|---|---|---|
| Submit Registration | INSERT `kiva_registrations` | Kiva session signup |

### `AskQuestionPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Load Categories | SELECT `question_categories` | Live categories (`isCategoryLive`) shown as "Purpose / Session"; `?category=` or default preselects |
| Submit Question | INSERT `questions` (incl. `category`) | Generates ticket + `access_token` |
| Fetch Thread | SELECT `questions` | Validates `token` via `sanitizePostgrestToken()` before `.or(...)` |
| Follow-Up | RPC `add_question_followup` | Appends user follow-up message |

> `ReflectAskQuestionPage.jsx` was removed (2026-12-21); Reflect questions now go through `AskQuestionPage` with category `Reflect`.

### `SamarpanamPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Submit Nomination | INSERT `samarpanam_nominations` | Public SAMARPANAM nomination form |

### `ArticlesPage.jsx` & `ArticleDetailPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch Articles | SELECT `articles` | Published articles (with `src/data/articles.json` fallback); image URLs sanitized via `sanitizeExternalUrl(..., { allowRelative: true })` |

---

## 3. Volunteer Dashboard Pages (`ProtectedRoute` / `RoleRoute`)

> Note: `src/pages/dashboard/VolunteerDashboard.jsx` is an unrouted legacy file; `/dashboard` redirects to `/dashboard/assigned-projects`. `EventsPage.jsx` was removed.

### `AssignedProjectsPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch Volunteer & Pods | SELECT `volunteers`, `projects` | Shows assigned pods |
| Upcoming Events Tab | SELECT `events`, `event_interests` | Event list & volunteer interest |
| Toggle Interest | RPC `register_event_interest` / `revoke_event_interest` | Register/revoke interest |

### `JainificTicketsPage.jsx` (was `TasksPage.jsx`)
| Operation | Backend | Details |
|---|---|---|
| Fetch Jainific Tickets | SELECT `tasks` WHERE `assignee_id` AND `project_id` = Jainific | Task System retired; only Jainific tickets remain |
| Update Status | UPDATE `tasks.status` WHERE `id` | Status change (`pending` / `in_progress` / `completed`) |

### `TimesheetPage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch Timesheets | SELECT `timesheets` + JOIN `projects(title)` WHERE `volunteer_id` | User's timesheets |
| Fetch Projects | SELECT `projects` | For dropdown |
| Submit Timesheet | INSERT `timesheets` | New entry |

### `ProfilePage.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch / Update Profile | SELECT / UPDATE `volunteers` WHERE `id` | Self-edit |
| Fetch Stats | SELECT `timesheets` (approved), COUNT `spiritual_task_assignments` (completed) | Hours & STC stats |
| Cross-Pod Evaluation | SELECT via `fetchCrossPodEvaluationData({ volunteerId })` (`volunteerEvaluation.js`) | Shows total projects, Pod-wise contributions, total hours, overall average star rating & individual activity feedback (`SingleVolunteerEvaluationCard`) |

### `VolunteerIdeas.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch / Submit Ideas | SELECT / INSERT `ideas` WHERE `submitted_by` | User's ideas + `projects` dropdown |

### `VolunteerSTC.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch / Complete STC | SELECT / UPDATE `spiritual_task_assignments` + JOIN `spiritual_tasks` | Mark tasks complete |

---

## 4. Role-Based Hub Pages (`RoleRoute` + Standalone Workspace)

### `ManagerHub.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch Pod Data | SELECT `project_volunteers`, `tasks`, `ideas`, `timesheets`, `volunteers` | Scoped to manager's projects (legacy `opportunities` tab/queries removed) |
| Manage Tasks & Timesheets | INSERT/UPDATE/DELETE `tasks`, UPDATE `timesheets` | Task assignment & hour approval |
| Send Task Email | Edge Function `send-task-email` | Email notification |

### `TeamLeaderHub.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch Team & Work | SELECT `volunteers`, `tasks`, `timesheets` | Team listing, tasks, timesheets |
| Meetings | SELECT / INSERT / UPDATE `team_meetings` | Meeting links sanitized via `sanitizeExternalUrl()` before rendering `<a>` |
| Task Email | Edge Function `send-task-email` | Email notification |

### `KalyanMitraHub.jsx`
| Operation | Backend | Details |
|---|---|---|
| Fetch Mentees & Progress | SELECT `volunteers`, `timesheets`, `spiritual_task_assignments` | Mentee tracking |

### `PodManagementHub.jsx`
| Operation | Backend | Details |
|---|---|---|
| Manage Pods & Members | SELECT/UPDATE `projects`, `volunteers`, INSERT/DELETE `project_volunteers` | Pod assignments (legacy `opportunities` modal/tab/queries removed) |
| Tasks, Ideas, Timesheets | SELECT/INSERT/UPDATE/DELETE `tasks`, `ideas`, `timesheets`, `notifications` | Operational management |
| Registrations | SELECT/UPDATE `event_registrations`, `kiva_registrations`, `kiva_sessions` | Pod event/session tracking |
| Notifications | Edge Functions `notify-pod-assignment`, `assign-kalyan-mitra` | Email notifications |

### `BlogKnowledgeHub.jsx` (used in `BlogKnowledgePodPage.jsx` at `/blog-knowledge` and `AdminDashboard.jsx`)
| Operation | Backend | Details |
|---|---|---|
| Tickets & Ratings | SELECT/INSERT/UPDATE/DELETE `blog_knowledge_tickets`, SELECT/INSERT `blog_knowledge_feedback` | Workflow management (`doc_link` validated via `sanitizeExternalUrl()`) |
| Supporting Lookups & Alerts | SELECT `volunteers`, `projects`, INSERT `notifications` | Assignee lookups & in-app notifications |

### `DigitalJinshasanHub.jsx` (used in `DigitalJinshasanPodPage.jsx` at `/digital-jinshasan` and `AdminDashboard.jsx`)
| Operation | Backend | Details |
|---|---|---|
| Tickets, Activities & Ratings | SELECT/INSERT/UPDATE/DELETE `digital_jinshasan_tickets`, `digital_jinshasan_activities`, SELECT/UPSERT `digital_jinshasan_feedback` | Unified ticket (`DJ-NNN`) + 6-activity workflow (`doc_link` validated via `sanitizeExternalUrl()`; Pod-filtered volunteer dropdown via `PodVolunteerSelect`) |
| Lookups & Alerts | SELECT `volunteers`, `projects`, INSERT `notifications` | Assignee lookups & in-app activity alerts (Volunteer Contributions moved out to central `AdminVolunteerEvaluation` / `ProfilePage`) |

### `CommonCreateTicketModal.jsx` (mounted in `DashboardLayout.jsx` & `AdminDashboard.jsx`)
| Operation | Backend | Details |
|---|---|---|
| Pod Selection & Creation | SELECT `volunteers`, `projects`; INSERT `blog_knowledge_tickets`, `digital_jinshasan_tickets`, `digital_jinshasan_activities`, `tasks`, `notifications` | Common header **Create Ticket** button supporting Blog & Knowledge (`PRJ-004`), Digital Jinshasan (`PRJ-001`), and Jainific (`PRJ-003`) workflows with `PodVolunteerSelect` filtering |

### `IdeasHub.jsx`, `ItAdminHub.jsx`, `OnboardingHub.jsx`, `MasterSheet.jsx`
| Page | Backend | Details |
|---|---|---|
| `IdeasHub.jsx` | SELECT/UPDATE `ideas` | CP/VCP idea approval |
| `ItAdminHub.jsx` | SELECT/UPDATE `volunteers` | IT Admin verification queue |
| `OnboardingHub.jsx` | SELECT/UPDATE `volunteers`, `projects`, `project_volunteers`, Edge Function `notify-pod-assignment` | Onboarding queue & pod assignment |
| `MasterSheet.jsx` | SELECT `volunteers` | Full volunteer sheet + Excel/PDF export |

---

## 5. Admin Panel Pages (`AdminRoute`)

### `AdminDashboard.jsx` (verified via `isAuthorizedAdmin`)
| Tab / Action | Backend | Details |
|---|---|---|
| Volunteers | SELECT / UPDATE `volunteers` | Search, filter, edit, PDF/Excel export |
| Account Lifecycle | RPC `suspend_volunteer`, `reactivate_volunteer`, `terminate_volunteer` | Suspend, reactivate, permanently delete |
| Projects | SELECT / UPDATE `projects` | View, archive, navigate to `/admin/add-project` or `/admin/edit-project/:id` |
| Delegated Tabs | `AdminTimesheets`, `AdminAppraisals`, `AdminEventRegistrations` (Registrations, embeds `AdminSamarpanam`), `AdminRequests`, `AdminFeedbacks`, `AdminQuestions`, `AdminIdeas`, `AdminSTC`, `AdminKalyanMitras`, `AdminPeopleDirectory`, `AdminVolunteerEvaluation`, `AdminBirthdays`, `BlogKnowledgeHub`, `DigitalJinshasanHub` | Loaded inside dashboard tabs (`AdminEvents` & `AdminOpportunities` removed); `selectedVolunteer` modal embeds `SingleVolunteerEvaluationCard` |

### `AdminAddProject.jsx` & `AdminEditProject.jsx`
| Page | Backend | Details |
|---|---|---|
| `AdminAddProject.jsx` | Storage `project-banners` (`validateUploadFile`), INSERT `projects`, `project_volunteers` | Requires `isAuthorizedAdmin` |
| `AdminEditProject.jsx` | Storage `project-banners`, `project-gallery` (`validateUploadFile`), CRUD `projects`, `project_volunteers`, `project_photos`, `project_feedback`, `event_registrations`, `kiva_registrations`, `kiva_sessions` | Also embeds `AdminRevaSessions` / `AdminKivaSessions` |

### `AdminQuestions.jsx` (Q&A tab & `/admin/inquiries` via `AdminRoute`)
| Operation | Backend | Details |
|---|---|---|
| Fetch & Delete | SELECT/DELETE `questions`; UPDATE `questions.category` | Category filter pills, per-question category change |
| Categories | SELECT/INSERT/UPDATE/DELETE `question_categories` | Active toggle, date window, single default |
| Reply / Status | RPC `admin_reply_question`, `toggle_question_status` | Thread replies & status updates |

### `AdminRequests.jsx` (Inquiries & Requests tab)
| Operation | Backend | Details |
|---|---|---|
| Fetch | SELECT `projects`, `project_inquiries`, `kiva_registrations`, `pathshalas` | Read-only, per-programme sub-sections, export |

### `AdminFeedbacks.jsx` (Feedbacks tab)
| Operation | Backend | Details |
|---|---|---|
| Fetch | SELECT `project_feedback`, `projects`, `events` | Programme → session grouping via `[Session: ...]` prefix |
| Feature / Delete | UPDATE `is_featured` / DELETE `project_feedback` | Admin RLS (`is_admin()`) |

### Other Admin Sub-Pages
- `AdminTimesheets.jsx`: SELECT/UPDATE `timesheets` + INSERT `notifications`
- `AdminAppraisals.jsx`: SELECT `volunteers`, `timesheets`, `spiritual_task_assignments`; UPDATE `volunteers.rank`
- `AdminEventRegistrations.jsx`: SELECT/DELETE `event_registrations`, `kusumit_updhan_registrations`, COUNT `samarpanam_nominations`, Storage `project-gallery`
- `AdminIdeas.jsx`: SELECT/UPDATE `ideas`
- `AdminSTC.jsx`: CRUD `spiritual_tasks`, `spiritual_task_assignments`
- `AdminKalyanMitras.jsx`: UPDATE `volunteers.kalyan_mitra` + Edge Function `assign-kalyan-mitra`
- `AdminRevaSessions.jsx` / `AdminKivaSessions.jsx`: CRUD `reva_sessions` / `kiva_sessions` + INSERT `notifications`
- `AdminSamarpanam.jsx`: SELECT/UPDATE/DELETE `samarpanam_nominations`
- `AdminPeopleDirectory.jsx`: SELECT `volunteers`, `event_registrations`, `kiva_registrations`, `projects` (client-side Sangh/location normalization, deduplication, and 3-sheet Excel export with `Birthday`)
- `AdminVolunteerEvaluation.jsx`: Cross-Pod volunteer evaluation aggregator (`volunteerEvaluation.js` across `volunteers`, `projects`, `project_volunteers`, `timesheets`, `tasks`, `blog_knowledge_*`, `digital_jinshasan_*`, `spiritual_task_assignments`) + Excel export
- `AdminBirthdays.jsx`: SELECT `volunteers`, `projects`, `event_registrations` (`Reflect`, `Reconnect`, `Veer-Vanshaj`) with date picker, WhatsApp notification links (`wa.me`), and Excel export

---

## 6. Edge Function Invocation Map

| Edge Function | Called From | Trigger |
|---|---|---|
| `send-birthday-email` | Postgres `pg_cron` via `pg_net` / authorized admin call | Daily at 08:00 AM IST (`30 2 * * *`); requires `x-admin-secret` or service-role Bearer |
| `send-welcome-email` | `VolunteerForm.jsx` | After `register_volunteer_secure` RPC |
| `send-task-email` | — (no longer called; Task System retired 2026-12-21) | — |
| `send-event-registration-email` | `EventRegistrationPage.jsx` | After event registration |
| `assign-kalyan-mitra` | `AdminDashboard.jsx`, `AdminKalyanMitras.jsx`, `PodManagementHub.jsx` | After KM assignment |
| `notify-pod-assignment` | `OnboardingHub.jsx`, `PodManagementHub.jsx` | After pod assignment |
| `system-migration` | Manual / Admin | DB migration utility |
