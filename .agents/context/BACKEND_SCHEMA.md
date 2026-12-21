# Backend Architecture — Supabase Database Schema

> **Project:** `pdcgcqsgzupoyzklvoju` | **Region:** `ap-northeast-1` | **Postgres:** 17.6
> **Verified Against:** `backups/backup_2026-12-07.sql` (2026-12-07 snapshot)

## 1. Table Inventory (35 `public` tables, all RLS-enabled)

| Table | Rows (`2026-12-07`) | Purpose |
|---|---|---|
| `volunteers` | 194 | Core user/volunteer profiles & roles |
| `birthday_email_logs` | 50 | Tracks sent birthday greeting emails per volunteer per year |
| `projects` | 14 | Community projects/pods |
| `project_volunteers` | 26 | Volunteer-to-project assignments |
| `events` | 1 | Scheduled events |
| `tasks` | 25 | Assigned volunteer tasks |
| `timesheets` | 520 | Work hour tracking |
| `announcements` | 3 | Admin/pod announcements |
| `notifications` | 351 | User notifications |
| `event_interests` | 2 | Volunteer interest in events |
| `announcement_interests` | 6 | Volunteer interest in announcements |
| `app_roles` | 1 | Explicit application role assignments |
| `project_inquiries` | 8 | External inquiries about projects |
| `project_feedback` | 205 | Project ratings & feedback |
| `project_photos` | 16 | Project gallery images |
| `event_registrations` | 357 | Public event registrations |
| `ideas` | 21 | Volunteer idea submissions |
| `spiritual_tasks` | 38 | Spiritual task definitions (STC) |
| `spiritual_task_assignments` | 5525 | STC assignment tracking |
| `team_meetings` | 1 | Team meeting records |
| `reva_sessions` | 4 | Reva session scheduling |
| `kiva_registrations` | 23 | Kiva session registrations |
| `kiva_sessions` | 2 | Kiva session scheduling |
| `pathshalas` | 1 | Pathshala (religious school) records |
| `library_books` | 797 | Sanskar Library book catalog |
| `pathshala_assignments` | 1 | Library book set assignments |
| `questions` | 13 | General questions & private follow-up threads (`/ask-question`) |
| `reflect_questions` | 3 | Reflect Q&A submissions (`/reflect-questions`) |
| `samarpanam_nominations` | 25 | SAMARPANAM event nominations |
| `blog_knowledge_tickets` | 19 | Blog & Knowledge Pod content workflow tickets (`BK-NNN`) |
| `blog_knowledge_feedback` | 27 | 5-star performance ratings & written feedback per ticket |
| `digital_jinshasan_tickets` | — | Digital Jinshasan Pod unified project/reel tickets (`DJ-NNN`) |
| `digital_jinshasan_activities` | — | Per-activity requirement status, assignments & workflow under each `DJ-NNN` ticket |
| `digital_jinshasan_feedback` | — | Activity-specific 5-star ratings & feedback linked to `digital_jinshasan_activities` |
| `articles` | 2 | Published articles & reflections (with `src/data/articles.json` fallback) |
| `kusumit_updhan_registrations` | 2 | Kusumit Updhan (18-day camp) registrations |
| `pm_tickets` | 0 | People Management tickets (`PM-NNN`, activity_type Calls/Messages/Other, pods_linked sequence) |
| `pm_ticket_assignees` | 0 | Per-volunteer assignment & status (Pending → Done - Approval Pending → Done & Approved / Changes Required) |
| `pm_ticket_feedback` | 0 | 5-parameter ratings per assignee (`criterion_1..5`) |
| `volunteer_remarks` | 0 | Internal remarks against volunteers (`volunteer_id`, `project_id`, `remark`, `created_by`, `created_by_name`); RLS `is_pod_staff()` |
| `site_settings` | 0 | Key/value JSON site settings (`home_page` = homepage content); public read, `is_pod_staff()` write |
| `question_categories` | 3 | Admin-managed Q&A categories (`name`, `description`, `is_active`, `is_default`, `active_from`, `active_until`, `sort_order`); public SELECT, `is_admin()` write |

---

## 2. Detailed Table Schemas

### 2.1 `volunteers` — Core User Table
The central table holding all volunteer profiles. Also linked to Supabase Auth (`auth.users`).

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | Primary key, maps to Supabase Auth `auth.uid()` |
| `ilj_id` | text | NO | — | Auto-generated via `generate_ilj_id()` trigger (e.g. `ILJ-001`) |
| `first_name` | text | NO | — | |
| `middle_name` | text | YES | — | |
| `last_name` | text | NO | — | |
| `dob` | date | NO | — | Date of birth |
| `age` | integer | YES | — | |
| `gender` | text | NO | — | |
| `mobile_number` | text | NO | — | |
| `email` | text | NO | — | Unique, used for Supabase Auth |
| `address_line1` | text | NO | — | |
| `address_line2` | text | YES | — | |
| `district` | text | NO | — | |
| `city` | text | NO | — | |
| `state` | text | NO | — | |
| `pincode` | text | NO | — | |
| `country` | text | NO | — | |
| `sangh_name` | text | YES | — | Religious community affiliation |
| `dharmik_studies` | text | YES | — | Religious education background |
| `qualification` | text | NO | — | Academic qualification |
| `specialization` | text | NO | — | Academic specialization |
| `occupation` | text | NO | — | |
| `occupation_other` | text | YES | — | |
| `hobbies` | text | YES | — | |
| `skills` | text | YES | — | |
| `referred_by` | text | YES | — | |
| `volunteering_preference1` | text | NO | — | Primary volunteering interest |
| `volunteering_preference2` | text | YES | — | |
| `volunteering_preference3` | text | YES | — | |
| `availability_days` | text | NO | — | Weekdays/Weekends |
| `time_commitment` | text | YES | — | |
| `participation_mode` | text | NO | — | On-site/Online |
| `additional_areas` | ARRAY | YES | — | Text array of additional areas |
| `password_hash` | text | NO | — | Synced to Supabase Auth (`auth.users`) |
| `kalyan_mitra` | text | YES | — | Name of assigned Kalyan Mitra |
| `team_leader_for` | text | YES | — | Team name if team leader |
| `rank` | text | YES | `'Volunteer'` | Volunteer rank tier |
| `designation` | text | YES | — | Primary organizational designation |
| `secondary_designation` | text | YES | — | e.g. `'Chair Person'`, `'Vice Chair Person'` |
| `is_it_admin` | boolean | YES | `false` | IT admin flag |
| `is_onboarding_team` | boolean | YES | `false` | Onboarding team member flag |
| `is_pod_team` | boolean | YES | `false` | Pod team member flag |
| `onboarding_status` | text | YES | `'pending'` | Onboarding workflow status |
| `assigned_pod` | text | YES | — | Pod assignment |
| `activity_status` | text | YES | `'Active'` | `Active` / `Inactive` / `Suspended` |
| `created_at` | timestamptz | YES | `now()` | |
| `updated_at` | timestamptz | YES | `now()` | Auto-updated via trigger |

### 2.2 `projects` — Community Projects / Pods

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` |
| `project_code` | text | NO | — |
| `title` | text | NO | — |
| `description` | text | YES | — |
| `banner_url` | text | YES | — |
| `manager_id` | uuid | YES | — (FK → `volunteers.id`) |
| `status` | text | YES | `'upcoming'` |
| `visibility` | text | YES | `'public'` |
| `next_event_date` | text | YES | — |
| `is_event_registration_enabled` | boolean | YES | `false` |
| `parent_project_id` | uuid | YES | — (self-referencing FK) |
| `registration_link` | text | YES | — |
| `qna_link` | text | YES | — |
| `sub_head_ids` | ARRAY (uuid[]) | YES | `'{}'::uuid[]` |
| `display_sub_heads` | boolean | YES | `false` |
| `created_at` | timestamptz | YES | `now()` |
| `updated_at` | timestamptz | YES | `now()` |

### 2.3 `project_volunteers` — Project Assignments
Columns: `id`, `project_id` (FK → `projects.id`), `volunteer_id` (FK → `volunteers.id`), `assigned_at`, `status` (`'approved'`), `engagement_status` (`'pending'`), `source` (`manual`/`auto`), `connected_at`, `connected_by` (Pod Head "Connected with Volunteer"). Unique `(project_id, volunteer_id)`. Auto-filled for new volunteers by `trg_auto_allocate_volunteer_pods`.

### 2.4 `tasks` — Volunteer Task Assignments
Columns: `id`, `title`, `description`, `project_id` (FK → `projects.id`), `event_id` (FK → `events.id`), `assignee_id` (FK → `volunteers.id`), `deadline`, `status` (`pending` → `in_progress` → `completed`), `rating`, `feedback_comments`, `created_at`.

### 2.5 `timesheets` — Work Hour Tracking
Columns: `id`, `volunteer_id`, `project_id`, `event_id`, `role`, `hours`, `work_mode`, `description`, `status` (`pending` → `approved` / `rejected`), `date_worked`, `created_at`.

### 2.6 `events`, `announcements`, `notifications`, `ideas`
- **`events`**: `id`, `project_id`, `title`, `date`, `role_needed`, `description`, `banner_url`, `created_at`.
- **`announcements`**: `id`, `title`, `message`, `created_by`, `type`, `project_id`, `deadline`, `created_at`.
- **`notifications`**: `id`, `user_id`, `message`, `is_read`, `type`, `created_at`.
- **`ideas`**: `id`, `title`, `description`, `project_id`, `submitted_by`, `status` (`pending` → `approved` / `rejected`), `admin_notes`, `created_at`, `updated_at`.

### 2.7 `spiritual_tasks` & `spiritual_task_assignments`
- **`spiritual_tasks`**: `id`, `title`, `description`, `assignment_type`, `created_by`, `created_at`, `updated_at`.
- **`spiritual_task_assignments`**: `id`, `task_id`, `volunteer_id`, `status`, `completed_at`, `created_at`.

### 2.8 Q&A, Library, Sessions, Nominations, Blog & Knowledge, and Content Tables
- **`questions`**: `id`, `name`, `phone_no`, `email`, `gender`, `address`, `age`, `question`, `status`, `admin_reply`, `replied_at`, `created_at`, `ticket_no`, `access_token`, `conversation` (jsonb thread), `updated_at`, `category` (matches `question_categories.name`; added 2026-12-21).
- **`reflect_questions`** (legacy, read-only backup; rows copied into `questions` with category `Reflect` on 2026-12-21): `id` (`gen_random_uuid()`), `project_id`, `session`, `is_anonymous` (default `false`), `name`, `mobile`, `age`, `email`, `city`, `question` (`NOT NULL`), `created_at`, `admin_reply`, `replied_at`, `reference_code`.
- **`event_registrations`**: `id`, `project_id`, `full_name`, `whatsapp_number`, `age`, `address`, `sangh_name`, `payment_screenshot_url`, `created_at`, `email`, `dob`, `mobile_number`, `is_vihar_sevika`, `photograph_url`, `fathers_name`, `emergency_contact_*`, `supported_file_url`, `payment_date`, `vihar_seva_head_*`, `mothers_name`, `contact_no_3`, `education_details`, `dharmik_education`, `hobbies`, `medical_information`, `gender`.
- **`event_interests` / `announcement_interests`**: `(id, event_id|announcement_id, volunteer_id, created_at)`.
- **`project_inquiries` / `project_feedback` / `project_photos`**: Project contact inquiries, featured/public feedback ratings, and gallery photo URLs.
- **`kiva_registrations` / `kiva_sessions` / `reva_sessions`**: Kiva/Reva session schedules and registrations.
- **`team_meetings`**: `team_leader_id`, `team_name`, `title`, `meeting_date`, `meeting_link`, `minutes`.
- **`pathshalas` / `library_books` / `pathshala_assignments`**: Sanskar Library catalog (`book_no`, `book_name`, `author`, `publisher`, `language`, `set_no`) and Pathshala set assignments (`date_of_issue`, `date_of_renewal`).
- **`app_roles`**: `id`, `user_id`, `role`, `created_at`.
- **`birthday_email_logs`**: `id`, `volunteer_id`, `email`, `sent_year`, `sent_at`, `status`, `resend_id`.
- **`samarpanam_nominations`**: Nominator, nominee, marital/wife support, seva areas, sangh details, declaration/consent, `status`, `admin_notes`, `created_at`.
- **`blog_knowledge_tickets`**: `id`, `ticket_code` (`BK-NNN`), `title`, `topic_description`, `content_type`, `pods_linked`, `current_pod_index`, `preparer_id`, `reviewer_id`, `submission_deadline`, `review_deadline`, `doc_link` (Google Drive folder link), `status`, `created_by`, `submitted_at`, `approved_at`, `closed_at`, `handover_notes`, `created_at`, `updated_at`.
- **`blog_knowledge_feedback`**: `id`, `ticket_id`, `volunteer_id`, `reviewer_id`, `quality_of_work`, `understanding_creativity`, `timeliness`, `ownership_responsibility`, `responsiveness_revisions`, `additional_feedback`, `created_at`.
- **`digital_jinshasan_tickets`**: `id`, `ticket_code` (`DJ-NNN`), `title`, `topic_description`, `doc_link` (Google Drive folder link), `instructions`, `source_ticket_code`, `pods_linked`, `current_pod_index`, `status`, `final_qc_notes`, `handover_notes`, `created_by`, `closed_at`, `completed_at`, `created_at`, `updated_at`.
- **`digital_jinshasan_activities`**: `id`, `ticket_id`, `activity_key`, `activity_name`, `requirement_status` (`Required`/`Not Required`/`To Be Decided`), `preparer_id`, `reviewer_id`, `submission_deadline`, `review_deadline`, `instructions`, `workflow_status`, `submitted_at`, `resubmitted_at`, `approved_at`, `created_at`, `updated_at`.
- **`digital_jinshasan_feedback`**: `id`, `ticket_id`, `activity_id`, `activity_key`, `volunteer_id`, `reviewer_id`, `criterion_1`–`criterion_5`, `criteria_breakdown`, `additional_feedback`, `created_at`.
- **`articles`**: `id`, `slug`, `title`, `subtitle`, `excerpt`, `content`, `cover_image`, `author`, `author_role`, `category`, `tags`, `read_time`, `published_at`, `created_at`, `updated_at`, `is_published`.

---

## 3. Entity Relationship Diagram

```mermaid
erDiagram
    volunteers ||--o{ project_volunteers : "assigned to"
    volunteers ||--o{ tasks : "assigned"
    volunteers ||--o{ timesheets : "logs"
    volunteers ||--o{ notifications : "receives"
    volunteers ||--o{ ideas : "submits"
    volunteers ||--o{ spiritual_task_assignments : "assigned"
    volunteers ||--o{ event_interests : "interested in"
    volunteers ||--o{ announcement_interests : "interested in"
    volunteers ||--o{ birthday_email_logs : "logged in"
    volunteers ||--o{ blog_knowledge_tickets : "prepares or reviews"
    volunteers ||--o{ digital_jinshasan_activities : "prepares or reviews"

    projects ||--o{ project_volunteers : "has"
    projects ||--o{ events : "contains"
    projects ||--o{ tasks : "contains"
    projects ||--o{ timesheets : "tracked under"
    projects ||--o{ announcements : "related to"
    projects ||--o{ project_inquiries : "receives"
    projects ||--o{ project_feedback : "receives"
    projects ||--o{ project_photos : "has"
    projects ||--o{ event_registrations : "has"
    projects ||--o{ ideas : "related to"
    projects ||--o{ kiva_registrations : "has"
    projects ||--o{ reflect_questions : "receives"
    projects }o--|| volunteers : "managed by (manager_id)"
    projects }o--o| projects : "child of (parent_project_id)"

    events ||--o{ event_interests : "has"
    events ||--o{ tasks : "for"
    events ||--o{ timesheets : "for"

    spiritual_tasks ||--o{ spiritual_task_assignments : "has"
    announcements ||--o{ announcement_interests : "has"
    pathshalas ||--o{ pathshala_assignments : "has"
    blog_knowledge_tickets ||--o{ blog_knowledge_feedback : "rated in"
    digital_jinshasan_tickets ||--o{ digital_jinshasan_activities : "contains 6 activities"
    digital_jinshasan_activities ||--o| digital_jinshasan_feedback : "rated in"
```

---

## 4. Database Triggers

In `backups/backup_2026-12-07.sql` (8 triggers on `public` tables):

| Trigger | Table | Timing | Event | Function |
|---|---|---|---|---|
| `set_ilj_id` | `volunteers` | BEFORE | INSERT | `generate_ilj_id()` — auto-assigns `ILJ-NNN` |
| `on_volunteer_created` | `volunteers` | AFTER | INSERT | `handle_new_volunteer()` — creates Supabase Auth user |
| `update_volunteers_updated_at` | `volunteers` | BEFORE | UPDATE | `update_updated_at_column()` |
| `on_volunteer_password_change` | `volunteers` | AFTER | UPDATE | `sync_volunteer_password_to_auth()` — syncs to Auth |
| `trigger_update_st_updated_at` | `spiritual_tasks` | BEFORE | UPDATE | `set_updated_at()` |
| `set_bk_ticket_code` | `blog_knowledge_tickets` | BEFORE | INSERT | `generate_bk_ticket_code()` — auto-assigns `BK-NNN` |
| `update_bk_tickets_updated_at` | `blog_knowledge_tickets` | BEFORE | UPDATE | `update_updated_at_column()` |
| `set_dj_ticket_code` | `digital_jinshasan_tickets` | BEFORE | INSERT | `generate_dj_ticket_code()` — auto-assigns `DJ-NNN` |
| `update_dj_tickets_updated_at` | `digital_jinshasan_tickets` | BEFORE | UPDATE | `update_updated_at_column()` |
| `update_dj_activities_updated_at` | `digital_jinshasan_activities` | BEFORE | UPDATE | `update_updated_at_column()` |
| `trg_question_defaults` | `questions` | BEFORE | INSERT | `set_question_defaults()` — sets ticket defaults/tokens |

> **Pending Trigger (`supabase/sql/security_hardening_migration.sql`):** `trg_guard_volunteer_privileged_columns` (`BEFORE UPDATE` on `volunteers` executing `guard_volunteer_privileged_columns()`) blocks non-admin self-escalation of privilege/auth columns.

---

## 5. RPC & Database Functions (25 `public` functions in `backup_2026-12-07.sql`)

| Function | Return Type | Purpose |
|---|---|---|
| `suspend_volunteer` | json | Suspends volunteer (`activity_status='Suspended'`, bans in `auth.users`) |
| `reactivate_volunteer` | json | Reactivates volunteer (`activity_status='Active'`, clears ban) |
| `terminate_volunteer` | json | Permanently deletes volunteer + auth user and unlinks projects |
| `get_todays_birthdays` | table | Finds volunteers with birthdays today in IST not yet emailed this year |
| `register_volunteer_secure` | json | Registers new volunteer (DB record + Auth user) |
| `login_volunteer` | json | Validates ILJ ID + password, blocks suspended accounts |
| `reset_volunteer_password` | json | Resets volunteer password |
| `force_sync_auth_password` | json | Syncs volunteer password to Supabase Auth |
| `verify_ilj_login` | table | Legacy login verification |
| `add_question_followup` | jsonb | Appends follow-up message to a `questions` thread by `access_token` |
| `admin_reply_question` | jsonb | Appends admin reply / optionally closes a `questions` thread |
| `toggle_question_status` | jsonb | Updates `questions.status` (`open` / `answered` / `closed`) |
| `is_admin` | boolean | Checks if current user is admin |
| `get_user_privilege_level` | text | Returns `'admin'`, `'manager'`, `'team_leader'`, `'volunteer'`, or `'anon'` |
| `is_allowed_origin` | boolean | Origin validation helper |
| `register_event_interest` | jsonb | Registers volunteer interest in an event |
| `revoke_event_interest` | jsonb | Removes volunteer interest in an event |
| `register_announcement_interest` | jsonb | Registers interest in an announcement |
| `generate_ilj_id` | trigger | Auto-generates sequential `ILJ-NNN` IDs |
| `handle_new_volunteer` | trigger | Creates Supabase Auth user on `volunteers` INSERT |
| `sync_volunteer_password_to_auth` | trigger | Syncs password changes to `auth.users` on UPDATE |
| `set_question_defaults` | trigger | Populates default ticket number / access token on `questions` INSERT |
| `generate_bk_ticket_code` | trigger | Auto-generates sequential `BK-NNN` ticket codes |
| `update_updated_at_column` | trigger | Updates `updated_at` timestamp |
| `set_updated_at` | trigger | Updates `updated_at` timestamp (`spiritual_tasks`) |

---

## 6. SQL Scripts & Pending Security Migration (`supabase/sql/`)

SQL scripts previously placed under `src/scripts/` were consolidated into `supabase/sql/`:

| File | Status | Purpose |
|---|---|---|
| `supabase/sql/create_reels_table.sql` | Reference script | Creates `instagram_reels` table with RLS policies and initial reel URLs |
| `supabase/sql/fix_event_interest.sql` | Reference script | Defines `register_event_interest`, `revoke_event_interest`, and `register_announcement_interest` RPCs |
| `supabase/sql/security_hardening_migration.sql` | **Pending review/deployment (NOT executed against prod)** | Comprehensive DB hardening migration: introduces `public.is_super_admin()` and `public.is_pod_or_staff_member()`; adds `is_super_admin()` checks + `REVOKE/GRANT` on privileged RPCs; enforces bcrypt verification in `force_sync_auth_password`; restricts `volunteers` SELECT and adds `trg_guard_volunteer_privileged_columns` trigger; tightens `USING (true)` RLS across 16+ tables; sets `event-payments` bucket `public = false` and restricts `storage.objects` policies (preserving public `event-payments/%` registration uploads to `project-gallery` while locking reads/deletes to `is_super_admin()`) |

> [!IMPORTANT]
> Review the pre-deployment notes at the top of `supabase/sql/security_hardening_migration.sql` before running it in production—specifically adding narrow `SECURITY DEFINER` display RPCs for any public pages that query `volunteers` directly, and checking `OnboardingHub` / `KalyanMitraHub` / `ItAdminHub` / `MasterSheet` access paths.

---

## 7. Edge Functions

Only `supabase/functions/send-birthday-email/index.ts` is stored locally in this repository. Other historically deployed Supabase Edge Functions (`send-welcome-email`, `send-task-email`, `send-event-registration-email`, `assign-kalyan-mitra`, `notify-pod-assignment`, `system-migration`) do not currently have local source files in `supabase/functions/`.

| Function | Local Source | Purpose | Caller Auth |
|---|---|---|---|
| `send-birthday-email` | `supabase/functions/send-birthday-email/index.ts` | Sends daily birthday wishes + donation QR via Resend (`pg_cron` / manual test) | **Required**: `x-admin-secret` matching `ADMIN_SECRET` OR `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>` (constant-time `timingSafeEqual`; returns `401` otherwise). HTML-escapes recipient names and strips raw internal errors/emails from logs & JSON responses. |
| `send-welcome-email` | Not in repo | Welcome email after `register_volunteer_secure` | Deployed in Supabase |
| `send-task-email` | Not in repo | Task assignment email | Deployed in Supabase |
| `send-event-registration-email` | Not in repo | Event registration confirmation | Deployed in Supabase |
| `assign-kalyan-mitra` | Not in repo | Kalyan Mitra assignment notification | Deployed in Supabase |
| `notify-pod-assignment` | Not in repo | Pod assignment notification | Deployed in Supabase |
| `system-migration` | Not in repo | Database migration utility | Deployed in Supabase |

---

## 8. Supabase Storage Buckets

Confirmed in `backups/backup_2026-12-07.sql` (`storage.buckets`, 400 objects in `storage.objects`):
- `project-banners` (public)
- `event-banners` (public)
- `project-gallery` (public; also holds registration photo/payment uploads in current frontend forms)
- `event-payments` (currently `public = true` in `backup_2026-12-07.sql`; `supabase/sql/security_hardening_migration.sql` sets `public = false` with admin-only `SELECT`)

---

## 9. Backup & Retention Policy

- **Retained Baseline Snapshot:** `backups/backup_2026-12-07.sql` (`2,748,632` bytes, `21,321` lines) was verified as a valid, complete PostgreSQL `17.6` (`pg_dump 17.12`) dump (valid header/footer, `75/75` balanced `COPY` blocks across `public` + 9 non-public schemas, `98` RLS policies, `76` functions, `20` triggers, `8` `setval` sequences) and retained as the single tracked baseline snapshot on `main`.
- **Pruned Snapshots:** **86** older daily and monthly snapshots (`backup_2026-02-05.sql` through `backup_2026-12-06.sql`) were pruned from the working tree on `main`.
- **Gitignore Containment:** `.gitignore` excludes `backups/*.sql` (along with `.env`, `.env.*`, `!.env.example`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`) so future local or generated SQL dumps are not tracked in git.
- **CI Workflow (`.github/workflows/monthly_backup.yml`):**
  - Runs daily at `02:00 UTC` (`0 2 * * *`) via PostgreSQL 17 `pg_dump`, compresses with `gzip -9`, encrypts with AES-256 `gpg` when `BACKUP_ENCRYPTION_KEY` is configured in GitHub Secrets, and uploads to GitHub Actions artifacts (`actions/upload-artifact@v7`, `retention-days: 30`) with read-only `contents: read` permissions and Node 24 actions (`actions/checkout@v6`).
  - Backups are no longer committed or pushed to git history (which previously failed on `git add backups/*.sql` due to `.gitignore` and exposed PII/`auth.*`/`vault.secrets` in commits).
  - Note: Historical snapshots and `.env` remain in prior git commits until repository history is rewritten (`git filter-repo`) and secrets/passwords are rotated.
