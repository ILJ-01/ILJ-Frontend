-- ============================================================================
-- ILJ Security Hardening Migration (Review-Ready — DO NOT EXECUTE BLINDLY)
-- ============================================================================
-- Target Project : pdcgcqsgzupoyzklvoju (Postgres 17.6 / Supabase)
-- Purpose        : Remediate critical & high-severity DB security findings:
--   1. Add public.is_super_admin() authorization checks to privileged SECURITY DEFINER RPCs:
--        - suspend_volunteer(uuid)
--        - reactivate_volunteer(uuid)
--        - terminate_volunteer(uuid)
--        - admin_reply_question(uuid, text, text, boolean)
--        - toggle_question_status(uuid, text)
--   2. Require password verification in force_sync_auth_password(text, text)
--      and eliminate raw SQLERRM leakage.
--   3. Restrict public.volunteers SELECT (remove anon & broad authenticated reads)
--      and block non-admin self-privilege escalation via a BEFORE UPDATE trigger.
--   4. Tighten overly broad USING (true) / WITH CHECK (true) RLS policies across
--      questions, reflect_questions, samarpanam_nominations, event_registrations,
--      project_inquiries, ideas, spiritual_tasks, spiritual_task_assignments,
--      articles, library_books, pathshalas, pathshala_assignments,
--      blog_knowledge_tickets, blog_knowledge_feedback, birthday_email_logs,
--      announcement_interests, and notifications.
--   5. Tighten storage.objects policies and mark event-payments bucket private.
--
-- PRE-DEPLOYMENT REVIEW NOTES:
--   * Pair this migration with the frontend RouteGuards & admin/role checks.
--   * Public/unauthenticated pages that previously queried `volunteers` directly
--     (e.g. KivaRegForm ILJ-ID lookup, Project.jsx sub-head display, ProfilePage
--     Kalyan Mitra / Chair Person contact lookup) will need narrow SECURITY
--     DEFINER read RPCs returning ONLY non-sensitive display fields (never
--     password_hash) before dropping broad volunteers SELECT in production.
--   * OnboardingHub / KalyanMitraHub / ItAdminHub / MasterSheet rely on
--     `is_onboarding_team`, `is_pod_team`, or Kalyan Mitra relationships rather
--     than `is_admin()`. Update `is_privileged_staff()` below or add dedicated
--     scoped policies/RPCs if those hubs query `volunteers` directly.
--   * Follow-up items outside this migration:
--       - Replace hardcoded `x-admin-secret` in `register_volunteer_secure` with
--         Supabase Vault (`vault.decrypted_secrets`).
--       - Replace `reset_volunteer_password(ilj_id, email, new_password)` with
--         email OTP / `supabase.auth.resetPasswordForEmail()`.
-- ============================================================================

BEGIN;

-- ============================================================================
-- SECTION 1: Helper Functions & Search Path Hardening
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_user_privilege_level()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role text;
    v_is_leader boolean;
    v_is_manager boolean;
    v_is_it_admin boolean;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN 'anon';
    END IF;

    -- 1. Explicit roles (app_roles)
    SELECT role INTO v_role FROM public.app_roles WHERE user_id = auth.uid() LIMIT 1;
    IF v_role IS NOT NULL THEN
        RETURN v_role;
    END IF;

    -- 2. IT Admin status
    SELECT is_it_admin INTO v_is_it_admin
    FROM public.volunteers
    WHERE id = auth.uid();

    IF v_is_it_admin = true THEN
        RETURN 'admin';
    END IF;

    -- 3. Project Manager / Sub-head status
    SELECT EXISTS(
        SELECT 1 FROM public.projects
        WHERE manager_id = auth.uid() OR auth.uid() = ANY(sub_head_ids)
    ) INTO v_is_manager;

    IF v_is_manager THEN
        RETURN 'manager';
    END IF;

    -- 4. Team Leader status
    SELECT (team_leader_for IS NOT NULL AND team_leader_for <> '') INTO v_is_leader
    FROM public.volunteers
    WHERE id = auth.uid();

    IF v_is_leader THEN
        RETURN 'team_leader';
    END IF;

    RETURN 'volunteer';
END;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.role() = 'service_role' THEN
        RETURN true;
    END IF;

    IF auth.uid() IS NULL THEN
        RETURN false;
    END IF;

    IF lower(COALESCE(auth.jwt() ->> 'email', '')) = 'admin@ilovejinshasan.org' THEN
        RETURN true;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.app_roles
        WHERE user_id = auth.uid()
          AND role = 'admin'
    ) THEN
        RETURN true;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.volunteers v
        WHERE v.id = auth.uid()
          AND (
              v.is_it_admin = true
              OR upper(trim(COALESCE(v.ilj_id, ''))) IN ('ILJ-001', 'ILJ-002', 'ILJ-007')
          )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.role() = 'service_role' THEN
        RETURN true;
    END IF;

    IF auth.uid() IS NULL THEN
        RETURN false;
    END IF;

    IF (auth.jwt() ->> 'email') = 'admin@ilovejinshasan.org' THEN
        RETURN true;
    END IF;

    RETURN public.get_user_privilege_level() IN ('admin', 'manager', 'team_leader');
END;
$$;

-- Helper for library/blog/onboarding staff checks without exposing admin powers
CREATE OR REPLACE FUNCTION public.is_pod_or_staff_member()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF public.is_admin() THEN
        RETURN true;
    END IF;

    IF auth.uid() IS NULL THEN
        RETURN false;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.volunteers v
        WHERE v.id = auth.uid()
          AND (
              v.is_it_admin = true
              OR v.is_onboarding_team = true
              OR v.is_pod_team = true
          )
    );
END;
$$;

-- ============================================================================
-- SECTION 2: Admin Authorization Inside Privileged SECURITY DEFINER RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.suspend_volunteer(p_volunteer_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    IF NOT public.is_super_admin() THEN
        RETURN json_build_object('success', false, 'error', 'Unauthorized');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.volunteers WHERE id = p_volunteer_id) THEN
        RETURN json_build_object('success', false, 'error', 'Volunteer not found');
    END IF;

    UPDATE public.volunteers
    SET activity_status = 'Suspended',
        updated_at = now()
    WHERE id = p_volunteer_id;

    UPDATE auth.users
    SET banned_until = '3000-01-01 00:00:00+00'
    WHERE id = p_volunteer_id;

    RETURN json_build_object('success', true, 'message', 'Volunteer account suspended successfully');
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', 'Failed to suspend volunteer');
END;
$$;

CREATE OR REPLACE FUNCTION public.reactivate_volunteer(p_volunteer_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    IF NOT public.is_super_admin() THEN
        RETURN json_build_object('success', false, 'error', 'Unauthorized');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.volunteers WHERE id = p_volunteer_id) THEN
        RETURN json_build_object('success', false, 'error', 'Volunteer not found');
    END IF;

    UPDATE public.volunteers
    SET activity_status = 'Active',
        updated_at = now()
    WHERE id = p_volunteer_id;

    UPDATE auth.users
    SET banned_until = NULL
    WHERE id = p_volunteer_id;

    RETURN json_build_object('success', true, 'message', 'Volunteer account reactivated successfully');
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', 'Failed to reactivate volunteer');
END;
$$;

CREATE OR REPLACE FUNCTION public.terminate_volunteer(p_volunteer_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_volunteer public.volunteers%ROWTYPE;
BEGIN
    IF NOT public.is_super_admin() THEN
        RETURN json_build_object('success', false, 'error', 'Unauthorized');
    END IF;

    -- Prevent self-termination via RPC
    IF auth.uid() = p_volunteer_id THEN
        RETURN json_build_object('success', false, 'error', 'Cannot terminate your own account');
    END IF;

    SELECT * INTO v_volunteer FROM public.volunteers WHERE id = p_volunteer_id;
    IF v_volunteer.id IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Volunteer not found');
    END IF;

    UPDATE public.projects
    SET manager_id = NULL
    WHERE manager_id = p_volunteer_id;

    UPDATE public.projects
    SET sub_head_ids = array_remove(sub_head_ids, p_volunteer_id)
    WHERE p_volunteer_id = ANY(sub_head_ids);

    DELETE FROM public.app_roles WHERE user_id = p_volunteer_id;
    DELETE FROM public.volunteers WHERE id = p_volunteer_id;
    DELETE FROM auth.users WHERE id = p_volunteer_id;

    RETURN json_build_object('success', true, 'message', 'Volunteer account permanently terminated');
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', 'Failed to terminate volunteer');
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reply_question(
    p_question_id uuid,
    p_reply text,
    p_admin_name text DEFAULT 'ILJ Mentor'::text,
    p_close boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_q public.questions%ROWTYPE;
    v_new_msg jsonb;
    v_conv jsonb;
    v_status text;
BEGIN
    IF NOT public.is_super_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
    END IF;

    SELECT * INTO v_q FROM public.questions WHERE id = p_question_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Question not found');
    END IF;

    v_status := CASE WHEN p_close THEN 'closed' ELSE 'answered' END;

    IF p_reply IS NOT NULL AND trim(p_reply) <> '' THEN
        v_new_msg := jsonb_build_object(
            'id', gen_random_uuid(),
            'sender', 'admin',
            'sender_name', COALESCE(NULLIF(trim(p_admin_name), ''), 'ILJ Mentor'),
            'text', trim(p_reply),
            'created_at', now()
        );
        v_conv := COALESCE(v_q.conversation, '[]'::jsonb) || v_new_msg;
    ELSE
        v_conv := COALESCE(v_q.conversation, '[]'::jsonb);
    END IF;

    UPDATE public.questions
    SET conversation = v_conv,
        admin_reply = COALESCE(NULLIF(trim(p_reply), ''), admin_reply),
        replied_at = now(),
        status = v_status,
        updated_at = now()
    WHERE id = p_question_id;

    RETURN jsonb_build_object(
        'success', true,
        'conversation', v_conv,
        'status', v_status,
        'admin_reply', COALESCE(NULLIF(trim(p_reply), ''), v_q.admin_reply),
        'replied_at', now()
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_question_status(p_question_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_super_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
    END IF;

    IF p_status NOT IN ('open', 'answered', 'closed') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid status');
    END IF;

    UPDATE public.questions
    SET status = p_status,
        updated_at = now()
    WHERE id = p_question_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Question not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'status', p_status);
END;
$$;

-- Restrict execute grants on admin-only RPCs to authenticated users
REVOKE ALL ON FUNCTION public.suspend_volunteer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.suspend_volunteer(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.reactivate_volunteer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reactivate_volunteer(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.terminate_volunteer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.terminate_volunteer(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_reply_question(uuid, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reply_question(uuid, text, text, boolean) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.toggle_question_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_question_status(uuid, text) TO authenticated, service_role;

-- ============================================================================
-- SECTION 3: Password Verification in force_sync_auth_password
-- ============================================================================
-- Previously this RPC overwrote auth.users.encrypted_password without verifying
-- that p_password matched public.volunteers.password_hash.

CREATE OR REPLACE FUNCTION public.force_sync_auth_password(p_ilj_id text, p_password text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
    v_volunteer record;
    v_user_exists boolean;
BEGIN
    IF p_ilj_id IS NULL OR trim(p_ilj_id) = '' OR p_password IS NULL OR p_password = '' THEN
        RETURN json_build_object('success', false, 'error', 'Invalid credentials');
    END IF;

    SELECT id, email, password_hash, first_name, last_name, activity_status
    INTO v_volunteer
    FROM public.volunteers
    WHERE upper(ilj_id) = upper(trim(p_ilj_id));

    IF v_volunteer.id IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Invalid credentials');
    END IF;

    IF v_volunteer.activity_status = 'Suspended' THEN
        RETURN json_build_object('success', false, 'error', 'Your account has been suspended. Please contact the administrator.');
    END IF;

    -- Verify supplied password against stored bcrypt password_hash before syncing
    IF v_volunteer.password_hash IS NULL
       OR v_volunteer.password_hash <> extensions.crypt(p_password, v_volunteer.password_hash) THEN
        RETURN json_build_object('success', false, 'error', 'Invalid credentials');
    END IF;

    SELECT EXISTS(SELECT 1 FROM auth.users WHERE id = v_volunteer.id) INTO v_user_exists;

    IF v_user_exists THEN
        UPDATE auth.users
        SET encrypted_password = v_volunteer.password_hash,
            updated_at = now()
        WHERE id = v_volunteer.id;

        RETURN json_build_object('success', true, 'action', 'updated');
    ELSE
        INSERT INTO auth.users (
            instance_id, id, aud, role, email, encrypted_password,
            email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
            created_at, updated_at
        ) VALUES (
            '00000000-0000-0000-0000-000000000000',
            v_volunteer.id,
            'authenticated',
            'authenticated',
            v_volunteer.email,
            v_volunteer.password_hash,
            now(),
            '{"provider":"email","providers":["email"]}',
            json_build_object(
                'ilj_id', upper(trim(p_ilj_id)),
                'first_name', v_volunteer.first_name,
                'last_name', v_volunteer.last_name
            ),
            now(),
            now()
        );

        INSERT INTO auth.identities (
            id, user_id, identity_data, provider, provider_id,
            last_sign_in_at, created_at, updated_at
        ) VALUES (
            v_volunteer.id,
            v_volunteer.id,
            json_build_object('sub', v_volunteer.id, 'email', v_volunteer.email),
            'email',
            v_volunteer.email,
            now(),
            now(),
            now()
        )
        ON CONFLICT (id) DO NOTHING;

        RETURN json_build_object('success', true, 'action', 'created');
    END IF;

EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', 'Authentication sync failed');
END;
$$;

-- ============================================================================
-- SECTION 4: Volunteers RLS & Self-Privilege Escalation Guard Trigger
-- ============================================================================

-- 4A. Remove public/broad volunteers SELECT and duplicate UPDATE policies
DROP POLICY IF EXISTS "Allow public select volunteers" ON public.volunteers;
DROP POLICY IF EXISTS "Authenticated Users View All Volunteers" ON public.volunteers;
DROP POLICY IF EXISTS "Volunteers Update Self" ON public.volunteers;
DROP POLICY IF EXISTS "Volunteers update own data" ON public.volunteers;
DROP POLICY IF EXISTS "Volunteers update self" ON public.volunteers;
DROP POLICY IF EXISTS "Privileged Edit All Volunteers" ON public.volunteers;

-- Volunteer can read own row; super admins can read all volunteer rows
CREATE POLICY "Volunteers view own or admin reads"
    ON public.volunteers
    FOR SELECT
    TO authenticated
    USING (auth.uid() = id OR public.is_super_admin());

-- Single clean self-update policy (privileged columns protected by trigger below)
CREATE POLICY "Volunteers update own profile"
    ON public.volunteers
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Super-admin update policy
CREATE POLICY "Privileged Edit All Volunteers"
    ON public.volunteers
    FOR UPDATE
    TO authenticated
    USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- 4B. BEFORE UPDATE trigger blocking self-escalation on privileged columns
CREATE OR REPLACE FUNCTION public.guard_volunteer_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Allow server-side SECURITY DEFINER RPCs (running as postgres/supabase_admin),
    -- service_role, and verified super admins.
    IF current_user NOT IN ('anon', 'authenticated') OR public.is_super_admin() THEN
        RETURN NEW;
    END IF;

    -- Hard-reject attempts by non-admins to tamper with privilege/auth columns
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.is_it_admin IS DISTINCT FROM OLD.is_it_admin
       OR NEW.is_onboarding_team IS DISTINCT FROM OLD.is_onboarding_team
       OR NEW.is_pod_team IS DISTINCT FROM OLD.is_pod_team
       OR NEW.team_leader_for IS DISTINCT FROM OLD.team_leader_for
       OR NEW.activity_status IS DISTINCT FROM OLD.activity_status
       OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN
        RAISE EXCEPTION 'Permission denied: cannot modify privileged volunteer attributes';
    END IF;

    -- Silently preserve administrative metadata fields if a client profile form
    -- includes unchanged/defaulted fields in its payload (e.g. ProfilePage.jsx)
    NEW.ilj_id := OLD.ilj_id;
    NEW.rank := OLD.rank;
    NEW.designation := OLD.designation;
    NEW.secondary_designation := OLD.secondary_designation;
    NEW.onboarding_status := OLD.onboarding_status;
    NEW.assigned_pod := OLD.assigned_pod;
    NEW.kalyan_mitra := OLD.kalyan_mitra;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_volunteer_privileged_columns ON public.volunteers;
CREATE TRIGGER trg_guard_volunteer_privileged_columns
    BEFORE UPDATE ON public.volunteers
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_volunteer_privileged_columns();

-- ============================================================================
-- SECTION 5: Tighten Overly Broad USING(true) / WITH CHECK(true) RLS Policies
-- ============================================================================

-- 5.1 questions & reflect_questions (keep public INSERT; restrict SELECT/UPDATE/DELETE to admins)
DROP POLICY IF EXISTS "Allow public/admin select questions" ON public.questions;
DROP POLICY IF EXISTS "Allow admin update questions" ON public.questions;
DROP POLICY IF EXISTS "Allow admin delete questions" ON public.questions;

CREATE POLICY "Admins select questions"
    ON public.questions FOR SELECT TO authenticated
    USING (public.is_super_admin());

CREATE POLICY "Admins update questions"
    ON public.questions FOR UPDATE TO authenticated
    USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Admins delete questions"
    ON public.questions FOR DELETE TO authenticated
    USING (public.is_super_admin());

DROP POLICY IF EXISTS "Allow public/admin select reflect questions" ON public.reflect_questions;
DROP POLICY IF EXISTS "Allow admin update reflect questions" ON public.reflect_questions;
DROP POLICY IF EXISTS "Allow admin delete reflect questions" ON public.reflect_questions;

CREATE POLICY "Admins select reflect questions"
    ON public.reflect_questions FOR SELECT TO authenticated
    USING (public.is_super_admin());

CREATE POLICY "Admins update reflect questions"
    ON public.reflect_questions FOR UPDATE TO authenticated
    USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Admins delete reflect questions"
    ON public.reflect_questions FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- 5.2 samarpanam_nominations (keep public INSERT; restrict SELECT/UPDATE/DELETE to admins)
DROP POLICY IF EXISTS "Allow select samarpanam nominations" ON public.samarpanam_nominations;
DROP POLICY IF EXISTS "Allow update samarpanam nominations" ON public.samarpanam_nominations;
DROP POLICY IF EXISTS "Allow delete samarpanam nominations" ON public.samarpanam_nominations;

CREATE POLICY "Admins select samarpanam nominations"
    ON public.samarpanam_nominations FOR SELECT TO authenticated
    USING (public.is_super_admin());

CREATE POLICY "Admins update samarpanam nominations"
    ON public.samarpanam_nominations FOR UPDATE TO authenticated
    USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Admins delete samarpanam nominations"
    ON public.samarpanam_nominations FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- 5.3 event_registrations (keep public INSERT; restrict SELECT/DELETE to admins)
DROP POLICY IF EXISTS "Enable select for everyone" ON public.event_registrations;
DROP POLICY IF EXISTS "Enable delete for everyone" ON public.event_registrations;

CREATE POLICY "Admins select event registrations"
    ON public.event_registrations FOR SELECT TO authenticated
    USING (public.is_super_admin());

CREATE POLICY "Admins delete event registrations"
    ON public.event_registrations FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- 5.4 project_inquiries (keep public INSERT; restrict SELECT to admins)
DROP POLICY IF EXISTS "Allow public select inquiries" ON public.project_inquiries;

CREATE POLICY "Admins select project inquiries"
    ON public.project_inquiries FOR SELECT TO authenticated
    USING (public.is_super_admin());

-- 5.5 ideas (submitter + admins + Chair Person / Vice Chair Person)
DROP POLICY IF EXISTS "Allow all operations on ideas" ON public.ideas;

CREATE POLICY "Submitters and leaders view ideas"
    ON public.ideas FOR SELECT TO authenticated
    USING (
        auth.uid() = submitted_by
        OR public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.volunteers v
            WHERE v.id = auth.uid()
              AND v.secondary_designation IN ('Chair Person', 'Vice Chair Person')
        )
    );

CREATE POLICY "Volunteers submit own ideas"
    ON public.ideas FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = submitted_by);

CREATE POLICY "Admins and CP/VCP manage ideas"
    ON public.ideas FOR UPDATE TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.volunteers v
            WHERE v.id = auth.uid()
              AND v.secondary_designation IN ('Chair Person', 'Vice Chair Person')
        )
    )
    WITH CHECK (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.volunteers v
            WHERE v.id = auth.uid()
              AND v.secondary_designation IN ('Chair Person', 'Vice Chair Person')
        )
    );

CREATE POLICY "Admins and CP/VCP delete ideas"
    ON public.ideas FOR DELETE TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.volunteers v
            WHERE v.id = auth.uid()
              AND v.secondary_designation IN ('Chair Person', 'Vice Chair Person')
        )
    );

-- 5.6 spiritual_tasks & spiritual_task_assignments
DROP POLICY IF EXISTS "Allow all operations on spiritual_tasks" ON public.spiritual_tasks;

CREATE POLICY "Authenticated read spiritual tasks"
    ON public.spiritual_tasks FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "Admins manage spiritual tasks"
    ON public.spiritual_tasks FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Allow all operations on spiritual_task_assignments" ON public.spiritual_task_assignments;

CREATE POLICY "Volunteers view own STC assignments"
    ON public.spiritual_task_assignments FOR SELECT TO authenticated
    USING (auth.uid() = volunteer_id OR public.is_admin());

CREATE POLICY "Volunteers update own STC assignments"
    ON public.spiritual_task_assignments FOR UPDATE TO authenticated
    USING (auth.uid() = volunteer_id OR public.is_admin())
    WITH CHECK (auth.uid() = volunteer_id OR public.is_admin());

CREATE POLICY "Admins insert and delete STC assignments"
    ON public.spiritual_task_assignments FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete STC assignments"
    ON public.spiritual_task_assignments FOR DELETE TO authenticated
    USING (public.is_admin());

-- 5.7 articles (keep public SELECT; restrict write operations to admins/pod staff)
DROP POLICY IF EXISTS "Allow public write on articles" ON public.articles;

CREATE POLICY "Staff manage articles insert"
    ON public.articles FOR INSERT TO authenticated
    WITH CHECK (public.is_pod_or_staff_member());

CREATE POLICY "Staff manage articles update"
    ON public.articles FOR UPDATE TO authenticated
    USING (public.is_pod_or_staff_member())
    WITH CHECK (public.is_pod_or_staff_member());

CREATE POLICY "Staff manage articles delete"
    ON public.articles FOR DELETE TO authenticated
    USING (public.is_pod_or_staff_member());

-- 5.8 library_books, pathshalas, pathshala_assignments
-- Preserve public read-only catalog viewing; restrict mutations to authenticated staff/admins.
DROP POLICY IF EXISTS "Public full access to library_books" ON public.library_books;
CREATE POLICY "Public read library_books"
    ON public.library_books FOR SELECT
    USING (true);
CREATE POLICY "Staff manage library_books"
    ON public.library_books FOR ALL TO authenticated
    USING (public.is_pod_or_staff_member())
    WITH CHECK (public.is_pod_or_staff_member());

DROP POLICY IF EXISTS "Public full access to pathshalas" ON public.pathshalas;
CREATE POLICY "Public read pathshalas"
    ON public.pathshalas FOR SELECT
    USING (true);
CREATE POLICY "Staff manage pathshalas"
    ON public.pathshalas FOR ALL TO authenticated
    USING (public.is_pod_or_staff_member())
    WITH CHECK (public.is_pod_or_staff_member());

DROP POLICY IF EXISTS "Public full access to pathshala_assignments" ON public.pathshala_assignments;
CREATE POLICY "Public read pathshala_assignments"
    ON public.pathshala_assignments FOR SELECT
    USING (true);
CREATE POLICY "Staff manage pathshala_assignments"
    ON public.pathshala_assignments FOR ALL TO authenticated
    USING (public.is_pod_or_staff_member())
    WITH CHECK (public.is_pod_or_staff_member());

-- 5.9 blog_knowledge_tickets & blog_knowledge_feedback
DROP POLICY IF EXISTS "Authenticated users can delete blog_knowledge_tickets" ON public.blog_knowledge_tickets;
DROP POLICY IF EXISTS "Authenticated users can insert blog_knowledge_tickets" ON public.blog_knowledge_tickets;
DROP POLICY IF EXISTS "Authenticated users can update blog_knowledge_tickets" ON public.blog_knowledge_tickets;
DROP POLICY IF EXISTS "Authenticated users can view blog_knowledge_tickets" ON public.blog_knowledge_tickets;

CREATE POLICY "Pod members and admins view BK tickets"
    ON public.blog_knowledge_tickets FOR SELECT TO authenticated
    USING (
        public.is_pod_or_staff_member()
        OR preparer_id = auth.uid()
        OR reviewer_id = auth.uid()
        OR created_by = auth.uid()
    );

CREATE POLICY "Pod members and admins insert BK tickets"
    ON public.blog_knowledge_tickets FOR INSERT TO authenticated
    WITH CHECK (public.is_pod_or_staff_member());

CREATE POLICY "Pod members and admins update BK tickets"
    ON public.blog_knowledge_tickets FOR UPDATE TO authenticated
    USING (
        public.is_pod_or_staff_member()
        OR preparer_id = auth.uid()
        OR reviewer_id = auth.uid()
        OR created_by = auth.uid()
    )
    WITH CHECK (
        public.is_pod_or_staff_member()
        OR preparer_id = auth.uid()
        OR reviewer_id = auth.uid()
        OR created_by = auth.uid()
    );

CREATE POLICY "Admins delete BK tickets"
    ON public.blog_knowledge_tickets FOR DELETE TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can insert blog_knowledge_feedback" ON public.blog_knowledge_feedback;
DROP POLICY IF EXISTS "Authenticated users can update blog_knowledge_feedback" ON public.blog_knowledge_feedback;
DROP POLICY IF EXISTS "Authenticated users can view blog_knowledge_feedback" ON public.blog_knowledge_feedback;

CREATE POLICY "Pod members and admins view BK feedback"
    ON public.blog_knowledge_feedback FOR SELECT TO authenticated
    USING (public.is_pod_or_staff_member());

CREATE POLICY "Pod members and admins manage BK feedback"
    ON public.blog_knowledge_feedback FOR INSERT TO authenticated
    WITH CHECK (public.is_pod_or_staff_member());

CREATE POLICY "Pod members and admins update BK feedback"
    ON public.blog_knowledge_feedback FOR UPDATE TO authenticated
    USING (public.is_pod_or_staff_member())
    WITH CHECK (public.is_pod_or_staff_member());

-- 5.10 birthday_email_logs, announcement_interests, notifications
DROP POLICY IF EXISTS "Admins can view birthday logs" ON public.birthday_email_logs;
CREATE POLICY "Admins view birthday logs"
    ON public.birthday_email_logs FOR SELECT TO authenticated
    USING (public.is_super_admin());

DROP POLICY IF EXISTS "Managers can view interests for their announcements" ON public.announcement_interests;
CREATE POLICY "Admins view announcement interests"
    ON public.announcement_interests FOR SELECT TO authenticated
    USING (auth.uid() = volunteer_id OR public.is_admin());

DROP POLICY IF EXISTS "Allow authenticated inserts on notifications" ON public.notifications;
CREATE POLICY "Admins or self insert notifications"
    ON public.notifications FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- ============================================================================
-- SECTION 6: Storage Bucket & storage.objects Policy Hardening
-- ============================================================================

-- Make event-payments bucket private (admin access via signed URLs)
UPDATE storage.buckets
SET public = false
WHERE id = 'event-payments';

-- Drop permissive anonymous write / public payment read policies
DROP POLICY IF EXISTS "Authenticated Upload" ON storage.objects;
DROP POLICY IF EXISTS "Event Banners Insert" ON storage.objects;
DROP POLICY IF EXISTS "Event Banners Public Insert" ON storage.objects;
DROP POLICY IF EXISTS "Event Banners Public Update" ON storage.objects;
DROP POLICY IF EXISTS "Give users access to own folder 1ljdf_0" ON storage.objects;
DROP POLICY IF EXISTS "Give users access to own folder 1ljdf_1" ON storage.objects;
DROP POLICY IF EXISTS "Give users access to own folder 1ljdf_2" ON storage.objects;
DROP POLICY IF EXISTS "Give users access to own folder 1ljdf_3" ON storage.objects;
DROP POLICY IF EXISTS "Give universally" ON storage.objects;
DROP POLICY IF EXISTS "Public Access 90asdf9" ON storage.objects;
DROP POLICY IF EXISTS "Give universally upload" ON storage.objects;
DROP POLICY IF EXISTS "Public Upload 90asdf9" ON storage.objects;

-- Admin-only writes for public-facing media buckets (project-banners, event-banners, project-gallery)
CREATE POLICY "Admins upload project banners"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'project-banners' AND public.is_admin());

CREATE POLICY "Admins manage event banners insert"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'event-banners' AND public.is_admin());

CREATE POLICY "Admins manage event banners update"
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'event-banners' AND public.is_admin())
    WITH CHECK (bucket_id = 'event-banners' AND public.is_admin());

-- project-gallery: public read excluding event-payments/%; super-admin read/update/delete on event-payments/%;
-- admin uploads & non-payment management; public registration INSERT restricted to event-payments/%.
CREATE POLICY "Public view project gallery non-payment objects"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'project-gallery' AND name NOT LIKE 'event-payments/%');

CREATE POLICY "Super admins view project gallery event payments"
    ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'project-gallery' AND name LIKE 'event-payments/%' AND public.is_super_admin());

CREATE POLICY "Admins manage project gallery insert"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'project-gallery' AND public.is_admin());

CREATE POLICY "Registration upload event payments to project gallery"
    ON storage.objects FOR INSERT TO anon, authenticated
    WITH CHECK (bucket_id = 'project-gallery' AND name LIKE 'event-payments/%');

CREATE POLICY "Admins manage project gallery update"
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'project-gallery' AND name NOT LIKE 'event-payments/%' AND public.is_admin())
    WITH CHECK (bucket_id = 'project-gallery' AND name NOT LIKE 'event-payments/%' AND public.is_admin());

CREATE POLICY "Super admins update project gallery event payments"
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'project-gallery' AND name LIKE 'event-payments/%' AND public.is_super_admin())
    WITH CHECK (bucket_id = 'project-gallery' AND name LIKE 'event-payments/%' AND public.is_super_admin());

CREATE POLICY "Admins manage project gallery delete"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'project-gallery' AND name NOT LIKE 'event-payments/%' AND public.is_admin());

CREATE POLICY "Super admins delete project gallery event payments"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'project-gallery' AND name LIKE 'event-payments/%' AND public.is_super_admin());

-- Private event-payments bucket: super admins read/update/delete; public registration form may upload only
CREATE POLICY "Admins view event payment screenshots"
    ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'event-payments' AND public.is_super_admin());

CREATE POLICY "Super admins update event payment screenshots"
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'event-payments' AND public.is_super_admin())
    WITH CHECK (bucket_id = 'event-payments' AND public.is_super_admin());

CREATE POLICY "Super admins delete event payment screenshots"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'event-payments' AND public.is_super_admin());

CREATE POLICY "Registration upload event payment screenshots"
    ON storage.objects FOR INSERT TO anon, authenticated
    WITH CHECK (bucket_id = 'event-payments');

COMMIT;
