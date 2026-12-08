# Authentication & Authorization System

## 1. Dual-Layer Auth Architecture

ILJ uses a **hybrid authentication model** that bridges a custom `volunteers` table with Supabase Auth:

```text
┌───────────────────────────────────────────────────────────┐
│                   VOLUNTEER LOGIN FLOW                    │
│                                                           │
│  1. User enters ILJ ID + Password                         │
│            │                                              │
│  2. RPC: login_volunteer(p_ilj_id, p_password)            │
│     ├─ Validates against volunteers table                 │
│     ├─ Blocks Suspended accounts                          │
│     └─ Returns volunteer profile on success               │
│            │                                              │
│  3. supabase.auth.signInWithPassword({ email, password }) │
│     ├─ Creates Supabase Auth JWT session                  │
│     └─ Enables RLS-protected queries                      │
│            │                                              │
│  4. Fallback if sign-in fails:                            │
│     force_sync_auth_password() → retry signInWithPassword │
│            │                                              │
│  5. Compute role flags and persist profile to             │
│     localStorage ('ilj_user')                             │
└───────────────────────────────────────────────────────────┘
```

### Why Dual-Layer?
- **Custom login** via ILJ ID (not email) looks up the volunteer record in `public.volunteers`.
- **Supabase Auth** provides the JWT required for RLS-protected queries and `auth.uid()`.
- Triggers keep both layers synchronized:
  - `handle_new_volunteer()` — creates a Supabase Auth user on volunteer `INSERT`.
  - `sync_volunteer_password_to_auth()` — syncs password updates to `auth.users` on `UPDATE`.

### Account Suspension & Termination
- **Temporary Suspension (`suspend_volunteer(volunteer_id)`)**:
  - Sets `volunteers.activity_status = 'Suspended'` and `auth.users.banned_until = '3000-01-01 00:00:00+00'`.
  - Rejected by `login_volunteer` RPC and by `AuthContext.jsx` on startup and `refreshUser()`.
  - Restored via `reactivate_volunteer(volunteer_id)`.
- **Permanent Termination (`terminate_volunteer(volunteer_id)`)**:
  - Unlinks `projects.manager_id` and removes the volunteer from `projects.sub_head_ids`, deletes `app_roles` and `volunteers` rows, and deletes the user from `auth.users`.

---

## 2. User Roles & Permissions

### Role Hierarchy (highest → lowest)

| Role | How Determined | Access |
|---|---|---|
| **CP/VCP** (Chair Person / Vice Chair Person) | `ilj_id` in `['ILJ-001', 'ILJ-002', 'ILJ-007']` (plus `secondary_designation` in `'Chair Person'`, `'Vice Chair Person'`) | Full admin + Ideas Hub + Pod Management |
| **Manager** | `managed_projects.length > 0` (`manager_id = user.id` or `user.id` in `sub_head_ids`) OR `isCPOrVCP` | Manager Hub + Pod Management + Project Manager edit (when enabled) |
| **Pod Sub-Head** | Volunteer UUID in `projects.sub_head_ids` | Pod Management Hub / Blog & Knowledge Pod access for assigned projects |
| **Team Leader** | Non-empty `team_leader_for` | Team Leader Hub |
| **Kalyan Mitra** | Other volunteers reference user's full name in `kalyan_mitra` | Kalyan Mitra Hub (mentoring) |
| **IT Admin** | `is_it_admin = true` | IT Verification Hub + Master Sheet + Admin Portal |
| **Onboarding Team** | `is_onboarding_team = true` | Onboarding Hub + Master Sheet |
| **Pod Team** | `is_pod_team = true` | Pod-related access |
| **Volunteer** | Default authenticated user | Dashboard (`tasks`, `timesheet`, `assigned-projects`, `profile`, `share-idea`, `stc`, `policies`) |

### Composite Flag (computed in `AuthContext.jsx`)
```javascript
isAdmin = isManager || isTeamLeader || isITAdmin
```

---

## 3. Auth Context (`src/context/AuthContext.jsx`)

### Provided Values
| Value | Type | Description |
|---|---|---|
| `user` | object \| null | Verified volunteer profile + computed role flags |
| `loading` | boolean | `true` until session verification finishes |
| `login(iljId, password)` | function | `login_volunteer` RPC → `signInWithPassword` → role computation |
| `logout()` | function | Clears React state, removes `localStorage('ilj_user')`, calls `supabase.auth.signOut()` |
| `updatePassword(iljId, email, newPassword)` | function | Calls `reset_volunteer_password` RPC |
| `refreshUser()` | function | Verifies live Supabase session, re-fetches `volunteers` + `projects`, recomputes flags |
| `isLoggedIn` | boolean | `!!user` |
| `isAdmin` / `isManager` / `isTeamLeader` / `isKalyanMitra` / `isITAdmin` / `isOnboardingTeam` / `isPodTeam` / `isCPOrVCP` | boolean | Computed role flags |

### Session-Verified Startup (No Pre-Session `localStorage` Trust)
1. `loading` remains `true` on mount while `initAuth()` inspects `localStorage('ilj_user')`.
2. If cached data is missing, malformed, or has `activity_status === 'Suspended'`, `user` is cleared/logged out before `loading` becomes `false`.
3. Even when `ilj_user` is present, `AuthContext` calls `supabase.auth.getSession()` and **requires a confirmed `session` and `session.user`** before calling `setUser(parsedUser)`.
4. For non-admin cached profiles (`session.user.email !== 'admin@ilovejinshasan.org'`), `initAuth()` verifies `parsedUser.email` matches `session.user.email`; mismatches trigger `logout()`.
5. Subscribes to `supabase.auth.onAuthStateChange` to clear `user` and `ilj_user` on `SIGNED_OUT`.
6. `refreshUser()` validates `currentUser.id` with `sanitizePostgrestToken()` before building `.or(...)` filters on `projects`, and all errors are logged/formatted through `getSafeErrorMessage()`.

---

## 4. Route Guards (`src/components/auth/RouteGuards.jsx` & `src/lib/security.js`)

All protected routes in `src/App.jsx` use dedicated guards from `src/components/auth/RouteGuards.jsx` backed by admin authorization helpers in `src/lib/security.js`:

### `isAuthorizedAdmin` & `verifyAdminAccess` (`src/lib/security.js`)
- **`isAuthorizedAdmin(session, user, { allowProjectManager = false } = {})`**: Synchronous check returning `true` only if `session?.user` exists AND at least one of the following holds:
  - `session.user.email` (trimmed, lowercased) is `'admin@ilovejinshasan.org'`
  - `session.user.app_metadata?.role === 'admin'`
  - `user?.isCPOrVCP` or `user?.isITAdmin`
  - `allowProjectManager && Boolean(user?.isManager)`
- **`verifyAdminAccess(supabaseClient, session, user, { allowProjectManager = false } = {})`**: Asynchronous check that evaluates `isAuthorizedAdmin(...)` first and, when `user` in `AuthContext` is `null` (e.g., an IT Admin or CP/VCP signing in directly at `/admin` without a prior volunteer session), falls back to querying `volunteers` (`is_it_admin`, `ilj_id` in `['ILJ-001', 'ILJ-002', 'ILJ-007']`) and `projects` (when `allowProjectManager` is `true`).

### `ProtectedRoute`
- Wraps volunteer `/dashboard/*` routes.
- Shows `<FullPageLoader />` (`LoadingSpinner`) while `loading` is `true`; redirects to `/` if `!user`.

### `RoleRoute`
- Wraps role-gated `/dashboard/*` hubs (`/dashboard/manager`, `/dashboard/team-leader`, `/dashboard/kalyan-mitra`, `/dashboard/ideas`, `/dashboard/it-admin`, `/dashboard/onboarding`, `/dashboard/master-sheet`, `/dashboard/pod-management`).
- Shows `<FullPageLoader />` while `loading`, redirects to `/` if `!user`, and redirects to `redirectTo` (default `/dashboard/assigned-projects`) if `allow(user)` returns falsy.

### `AdminRoute`
- Wraps `/admin/dashboard`, `/admin/add-project`, `/admin/edit-project/:id` (with `allowProjectManager`), and `/admin/inquiries`.
- Subscribes to `supabase.auth.getSession()` and `onAuthStateChange`.
- Checks `isAuthorizedAdmin(...)` synchronously and, if a non-`admin@ilovejinshasan.org` session exists without an `AuthContext` `user` (direct `/admin` sign-in), calls `verifyAdminAccess(...)` while displaying `<FullPageLoader />`.
- Redirects unauthenticated visitors to `/admin`, and redirects authenticated ordinary volunteers (who hold a regular volunteer Auth JWT but fail admin verification) to `/dashboard` (or `/admin` if `!user`).

---

## 5. Page-Level Auth & Admin Hardening

- **`src/pages/AdminLogin.jsx`**:
  - Signs in via `supabase.auth.signInWithPassword()`.
  - Checks `isAuthorizedAdmin(data.session || { user: data.user }, null)`; if not already authorized by email/metadata, queries `volunteers` for `ilj_id` and `is_it_admin` (`is_it_admin` or `ILJ-001` / `ILJ-002` / `ILJ-007`).
  - Unauthorized accounts are immediately signed out (`supabase.auth.signOut()`) and shown `"Unauthorized: Admin access is required."` instead of navigating to `/admin/dashboard`.
- **`src/pages/AdminDashboard.jsx`, `src/pages/AdminAddProject.jsx`, `src/pages/admin/AdminInquiries.jsx`**:
  - Wait for `AuthContext` loading, verify `supabase.auth.getSession()`, and enforce `verifyAdminAccess(supabase, session, user)` before rendering or fetching sensitive admin data.
- **`src/pages/AdminEditProject.jsx`**:
  - Allows `admin@ilovejinshasan.org`, `isITAdmin`, `isCPOrVCP`, and project managers for Reva (`PRJ-010`) or Kiva (`PRJ-009`) matching `projectManagerId === user?.id`.
- **`src/pages/LibraryPage.jsx`**:
  - Preserves public read-only catalog viewing, search, print, and Excel export at `/library`.
  - Hides add/delete/assign/Excel-import controls unless `canManageLibrary` (`session?.user` + `isAuthorizedAdmin(session, user) || user?.id`) and enforces a live `ensureLibraryWriteAccess()` session check at the start of every write/delete/import handler.

---

## 6. Remaining Architectural & Database Risks (Pending Migration)

> [!WARNING]
> **`supabase/sql/security_hardening_migration.sql` is review-ready in the repository and has NOT yet been executed against production Supabase (`pdcgcqsgzupoyzklvoju`).**

Until `supabase/sql/security_hardening_migration.sql` is reviewed and deployed (and its follow-up items completed), the following database-level risks remain active in production even though the frontend is hardened:

1. **Unauthenticated / Under-Protected `SECURITY DEFINER` RPCs (live until migration runs)**:
   - `suspend_volunteer`, `reactivate_volunteer`, `terminate_volunteer`, `admin_reply_question`, and `toggle_question_status` lack admin checks in the live schema.
   - `force_sync_auth_password` in the live schema does not verify `p_password` against `volunteers.password_hash` before updating `auth.users.encrypted_password`.
   - *Migration remediation*: Sections 1–3 of `security_hardening_migration.sql` introduce `public.is_super_admin()` (restricted to `service_role`, `admin@ilovejinshasan.org`, `app_roles.role = 'admin'`, `volunteers.is_it_admin`, and `ILJ-001`/`ILJ-002`/`ILJ-007` — excluding `team_leader` and `manager`), add `public.is_super_admin()` checks and `REVOKE/GRANT` restrictions to the privileged RPCs, enforce `extensions.crypt` password verification, and return generic error messages.
2. **Broad `volunteers` SELECT & Self-Privilege Escalation via UPDATE RLS (live until migration runs)**:
   - Live policies allow public/broad `SELECT` on `volunteers` (exposing PII and `password_hash`) and unrestricted self-`UPDATE` (`auth.uid() = id`), allowing a logged-in user calling PostgREST directly to modify columns like `is_it_admin` or `team_leader_for`.
   - *Migration remediation*: Section 4 restricts `volunteers` SELECT (`auth.uid() = id OR public.is_super_admin()`) and installs `trg_guard_volunteer_privileged_columns` (`BEFORE UPDATE`, bypassing only for non-client roles or `public.is_super_admin()`) to reject changes to `id`, `is_it_admin`, `is_onboarding_team`, `is_pod_team`, `team_leader_for`, `activity_status`, and `password_hash` by non-super-admins. **Pre-deployment note:** Public/unauthenticated pages that directly query `volunteers` (such as `KivaRegForm`, `Project.jsx` sub-heads, or `ProfilePage.jsx` contact lookup) need narrow `SECURITY DEFINER` display RPCs before dropping broad `volunteers` SELECT in production.
3. **Over-Permissive `USING (true)` RLS & Public Payment Media (live until migration runs)**:
   - Live policies on `questions`, `reflect_questions`, `samarpanam_nominations`, `event_registrations`, `project_inquiries`, `ideas`, `spiritual_tasks`, `spiritual_task_assignments`, `articles`, `library_books`, `pathshalas`, `pathshala_assignments`, `blog_knowledge_tickets`, `blog_knowledge_feedback`, `birthday_email_logs`, `announcement_interests`, and `notifications` have overly broad access, and `event-payments` / `project-gallery` (`event-payments/%`) allow broad access.
   - *Migration remediation*: Sections 5 & 6 tighten these RLS policies (using `public.is_super_admin()`, `public.is_admin()`, and `public.is_pod_or_staff_member()`), set `event-payments` `public = false`, and restrict `SELECT`/`UPDATE`/`DELETE` on `event-payments` and `project-gallery` `event-payments/%` objects to `public.is_super_admin()` while preserving public `INSERT` for registration uploads under `event-payments/%` (admins must then use signed URLs for payment screenshots).
4. **Architectural Follow-Ups Outside the SQL Migration**:
   - **Password reset flow**: `reset_volunteer_password(p_ilj_id, p_email, p_new_password)` still resets passwords without an email OTP/token; replace with `supabase.auth.resetPasswordForEmail()`.
   - **Hardcoded DB secret**: `register_volunteer_secure` embeds an `x-admin-secret` header in SQL; migrate to Supabase Vault (`vault.decrypted_secrets`).
   - **Dual-layer role drift**: Hardcoded `['ILJ-001', 'ILJ-002', 'ILJ-007']` and `'admin@ilovejinshasan.org'` checks exist in both frontend and SQL; long-term, consolidate into `app_roles` / JWT custom claims.
   - **Git history & `.env` tracking**: `.env` (containing only `REACT_APP_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and historical backups in prior commits remain in git history until history is rewritten (`git filter-repo`) and database/API secrets are rotated.

---

## 7. Volunteer Rank System

Ranks are calculated client-side based on approved timesheet hours and completed spiritual tasks (STC):

| Rank | Min Hours | Min STC |
|---|---|---|
| Volunteer | 0 | 0 |
| ILJ Elite Volunteer | 100 | 25 |
| ILJ Premier Volunteer | 750 | 100 |
| ILJ Prestige Volunteer | 1750 | 150 |
| ILJ Legacy Volunteer | 3000 | 250 |
