-- =====================================================================
-- Stage A: Core Schema, Organization Scoping, and Hardened RLS Policies
-- Single sequential migration applied after 20261129000000_baseline_schema.sql
-- =====================================================================

-- 1. Ensure required enum types exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.app_role AS ENUM ('super_admin', 'admin', 'employee', 'hospital_viewer');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'family_relation' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.family_relation AS ENUM ('spouse', 'child', 'father', 'mother', 'sibling', 'other');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'allergy_kind' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.allergy_kind AS ENUM ('drug', 'food', 'environmental', 'other');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'qr_link_mode' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.qr_link_mode AS ENUM ('emergency', 'hospital_visit');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'visibility_preset' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.visibility_preset AS ENUM ('emergency_only', 'standard_hospital_visit', 'full_disclosure', 'custom');
  END IF;
END $$;

-- 2. Organizations Table
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

-- Seed default primary organization
INSERT INTO public.organizations (id, name, slug)
VALUES ('00000000-0000-0000-0000-000000000001', 'Primary Organization', 'primary-org')
ON CONFLICT (id) DO NOTHING;

-- 3. Scope user_roles by organization_id & enforce backfill
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Backfill existing user_roles with default organization
UPDATE public.user_roles
SET organization_id = '00000000-0000-0000-0000-000000000001'::uuid
WHERE organization_id IS NULL AND role != 'super_admin'::public.app_role;

-- Fail loudly if any non-super_admin role has NULL organization_id
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE role IN ('admin'::public.app_role, 'employee'::public.app_role, 'hospital_viewer'::public.app_role)
      AND organization_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Backfill failed: Found non-super-admin user_roles with NULL organization_id';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_roles_lookup ON public.user_roles(user_id, role, organization_id) WHERE deleted_at IS NULL;

-- 4. Scope tables by organization_id
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.consents ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.personal_profiles ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.medical_profiles ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.allergies ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.conditions ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.medications ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.procedures ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.vaccinations ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.medical_devices ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.emergency_contacts ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.insurance_policies ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.field_visibility ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.qr_tokens ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.qr_access_logs ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.qr_field_visibility ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;

-- Backfill organization_id on employees if NULL
UPDATE public.employees
SET organization_id = '00000000-0000-0000-0000-000000000001'::uuid
WHERE organization_id IS NULL;

-- 5. Physical ID Cards Table
CREATE TABLE IF NOT EXISTS public.id_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  card_number text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 year'),
  revoked_at timestamptz,
  revoked_reason text,
  reissue_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_id_cards_employee ON public.id_cards(employee_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_id_cards_card_number ON public.id_cards(card_number);

-- Link qr_tokens to id_cards and employees
ALTER TABLE public.qr_tokens ADD COLUMN IF NOT EXISTS id_card_id uuid REFERENCES public.id_cards(id) ON DELETE SET NULL;
ALTER TABLE public.qr_tokens ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE;

-- 6. DB-Backed Atomic Rate Limits Table
CREATE TABLE IF NOT EXISTS public.qr_rate_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_key text NOT NULL UNIQUE,
  ip_address text NOT NULL,
  token_hash text,
  attempt_count integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL,
  blocked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_qr_rate_limits_ip_block ON public.qr_rate_limits(ip_address, blocked_until);
CREATE INDEX IF NOT EXISTS idx_qr_rate_limits_window ON public.qr_rate_limits(window_start);

-- 7. Admin Health Access Audit Log (Immutable, Append-Only)
CREATE TABLE IF NOT EXISTS public.admin_health_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  admin_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 15),
  ip_address text,
  user_agent text,
  accessed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_health_access_lookup 
  ON public.admin_health_access_logs(admin_user_id, target_user_id, accessed_at DESC);

-- Trigger to strictly forbid UPDATE and DELETE on admin_health_access_logs
CREATE OR REPLACE FUNCTION public.prevent_admin_health_log_tampering()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Access audit logs are strictly immutable and append-only. Modification or deletion is forbidden.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_admin_health_log_tampering ON public.admin_health_access_logs;
CREATE TRIGGER trg_prevent_admin_health_log_tampering
BEFORE UPDATE OR DELETE ON public.admin_health_access_logs
FOR EACH ROW EXECUTE FUNCTION public.prevent_admin_health_log_tampering();

-- =====================================================================
-- 8. SECURITY DEFINER Authorization Helpers
-- All helpers use auth.uid() directly (never user-provided user_id)
-- All helpers keep SET search_path = '' and fully qualified names
-- =====================================================================

-- Super admin check (checks auth.uid() directly)
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles AS ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'super_admin'::public.app_role
      AND ur.deleted_at IS NULL
  );
$$;

-- Org admin check: only super_admin is global; org admin MUST match organization_id (NO NULL MATCHES)
CREATE OR REPLACE FUNCTION public.is_org_admin(_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (
    public.is_super_admin()
    OR (_org_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.user_roles AS ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'admin'::public.app_role
        AND ur.organization_id = _org_id
        AND ur.deleted_at IS NULL
    ))
  );
$$;

-- Consent check (DPDP Act 2023)
CREATE OR REPLACE FUNCTION public.has_health_consent(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.consents AS c
    WHERE c.user_id = _user_id
      AND c.health_data_consent = true
      AND c.withdrawn_at IS NULL
  );
$$;

-- Logged admin health access check (both Super Admin and Org Admin require an active logged reason within window)
CREATE OR REPLACE FUNCTION public.has_logged_admin_health_access(
  _target_user_id uuid,
  _max_age interval DEFAULT '15 minutes'::interval
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_health_access_logs AS ahal
    WHERE ahal.admin_user_id = auth.uid()
      AND ahal.target_user_id = _target_user_id
      AND ahal.accessed_at >= (now() - _max_age)
  );
$$;

-- Secure logging procedure: derives organization server-side from target employee, denies if no org, extracts IP and UA server-side, enforces 15+ char reason
CREATE OR REPLACE FUNCTION public.log_admin_health_access(
  _target_user_id uuid,
  _reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_log_id uuid;
  v_target_org_id uuid;
  v_headers json;
  v_ip text;
  v_ua text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to log access reason';
  END IF;

  -- Require reason of at least 15 characters
  IF char_length(trim(_reason)) < 15 THEN
    RAISE EXCEPTION 'A specific clinical or administrative reason of at least 15 characters is required';
  END IF;

  -- Derive organization strictly from target employee (never from client parameter)
  SELECT e.organization_id INTO v_target_org_id
  FROM public.employees AS e
  WHERE e.user_id = _target_user_id
    AND e.deleted_at IS NULL
  LIMIT 1;

  IF v_target_org_id IS NULL THEN
    RAISE EXCEPTION 'Target employee does not belong to any active organization';
  END IF;

  -- Verify caller is authorized administrator for this organization
  IF NOT (public.is_super_admin() OR public.is_org_admin(v_target_org_id)) THEN
    RAISE EXCEPTION 'Permission denied: Caller is not an authorized administrator for this organization';
  END IF;

  -- Server-side capture of request IP and User Agent from PostgREST headers
  BEGIN
    v_headers := current_setting('request.headers', true)::json;
    v_ip := COALESCE(
      v_headers ->> 'cf-connecting-ip',
      split_part(v_headers ->> 'x-forwarded-for', ',', 1),
      v_headers ->> 'x-real-ip'
    );
    v_ua := v_headers ->> 'user-agent';
  EXCEPTION WHEN OTHERS THEN
    v_ip := NULL;
    v_ua := NULL;
  END;

  INSERT INTO public.admin_health_access_logs (
    organization_id,
    admin_user_id,
    target_user_id,
    reason,
    ip_address,
    user_agent,
    accessed_at
  ) VALUES (
    v_target_org_id,
    v_caller_id,
    _target_user_id,
    trim(_reason),
    v_ip,
    v_ua,
    now()
  ) RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- Atomic DB-Backed QR Rate Limiter (Service-Role Only)
CREATE OR REPLACE FUNCTION public.check_and_increment_qr_rate_limit(
  _ip text,
  _token_hash text,
  _max_attempts integer DEFAULT 10,
  _window_seconds integer DEFAULT 60,
  _block_seconds integer DEFAULT 300
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_window_epoch bigint := (extract(epoch from v_now)::bigint / _window_seconds) * _window_seconds;
  v_window_start timestamptz := to_timestamp(v_window_epoch);
  v_bucket_key text := 'ip:' || _ip || ':tok:' || COALESCE(_token_hash, 'none') || ':w:' || v_window_epoch;
  v_blocked boolean;
  v_count integer;
BEGIN
  -- 1. Check if IP is currently blocked
  SELECT EXISTS (
    SELECT 1 FROM public.qr_rate_limits
    WHERE ip_address = _ip
      AND blocked_until IS NOT NULL
      AND blocked_until > v_now
  ) INTO v_blocked;

  IF v_blocked THEN
    RETURN false;
  END IF;

  -- 2. Atomic UPSERT on bucket
  INSERT INTO public.qr_rate_limits (
    bucket_key,
    ip_address,
    token_hash,
    attempt_count,
    window_start,
    updated_at
  ) VALUES (
    v_bucket_key,
    _ip,
    _token_hash,
    1,
    v_window_start,
    v_now
  )
  ON CONFLICT (bucket_key) DO UPDATE
  SET attempt_count = public.qr_rate_limits.attempt_count + 1,
      updated_at = v_now
  RETURNING attempt_count INTO v_count;

  -- 3. If threshold exceeded, set lockout
  IF v_count > _max_attempts THEN
    UPDATE public.qr_rate_limits
    SET blocked_until = v_now + (_block_seconds || ' seconds')::interval,
        updated_at = v_now
    WHERE bucket_key = v_bucket_key;
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

-- Cleanup job for expired rate limits
CREATE OR REPLACE FUNCTION public.cleanup_expired_qr_rate_limits()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  deleted_rows integer;
BEGIN
  DELETE FROM public.qr_rate_limits
  WHERE window_start < (now() - interval '24 hours')
    AND (blocked_until IS NULL OR blocked_until < now());
  GET DIAGNOSTICS deleted_rows = ROW_COUNT;
  RETURN deleted_rows;
END;
$$;

-- Revoke EXECUTE from PUBLIC and anon on ALL helper functions
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_org_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_admin(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_health_consent(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_health_consent(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_logged_admin_health_access(uuid, interval) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_logged_admin_health_access(uuid, interval) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.log_admin_health_access(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_admin_health_access(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.prevent_admin_health_log_tampering() FROM PUBLIC, anon;

-- Rate limiter & cleanup: SERVICE ROLE ONLY
REVOKE ALL ON FUNCTION public.check_and_increment_qr_rate_limit(text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_qr_rate_limit(text, text, integer, integer, integer) TO service_role;

REVOKE ALL ON FUNCTION public.cleanup_expired_qr_rate_limits() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_qr_rate_limits() TO service_role;

-- =====================================================================
-- 9. Row Level Security Policies
-- =====================================================================

-- Drop all legacy permissive baseline policies so no bypasses remain
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'organizations', 'user_roles', 'employees', 'id_cards', 'consents',
        'family_members', 'medical_profiles', 'allergies', 'conditions',
        'medications', 'procedures', 'vaccinations', 'medical_devices',
        'emergency_contacts', 'insurance_policies', 'personal_profiles',
        'admin_health_access_logs', 'qr_tokens', 'qr_access_logs',
        'qr_rate_limits', 'departments', 'documents', 'field_visibility',
        'qr_field_visibility', 'notifications', 'audit_logs'
      )
  ) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- 9.1 Organizations
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "organizations_select" ON public.organizations;
CREATE POLICY "organizations_select" ON public.organizations
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.user_roles AS ur
      WHERE ur.user_id = auth.uid()
        AND ur.organization_id = organizations.id
        AND ur.deleted_at IS NULL
    )
  );

-- 9.2 User Roles: NOBODY can insert or update their own role
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_roles_select_own" ON public.user_roles;
CREATE POLICY "user_roles_select_own" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "user_roles_admin_insert" ON public.user_roles;
CREATE POLICY "user_roles_admin_insert" ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin() AND user_id != auth.uid());

DROP POLICY IF EXISTS "user_roles_admin_update" ON public.user_roles;
CREATE POLICY "user_roles_admin_update" ON public.user_roles
  FOR UPDATE TO authenticated
  USING (public.is_super_admin() AND user_id != auth.uid())
  WITH CHECK (public.is_super_admin() AND user_id != auth.uid());

DROP POLICY IF EXISTS "user_roles_admin_delete" ON public.user_roles;
CREATE POLICY "user_roles_admin_delete" ON public.user_roles
  FOR DELETE TO authenticated
  USING (public.is_super_admin() AND user_id != auth.uid());

-- 9.3 Employees (Directory)
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "employees_read_own" ON public.employees;
CREATE POLICY "employees_read_own" ON public.employees
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "employees_admin_manage" ON public.employees;
CREATE POLICY "employees_admin_manage" ON public.employees
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- 9.4 ID Cards
ALTER TABLE public.id_cards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "id_cards_read_own" ON public.id_cards;
CREATE POLICY "id_cards_read_own" ON public.id_cards
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees AS e
      WHERE e.id = id_cards.employee_id
        AND e.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "id_cards_admin_manage" ON public.id_cards;
CREATE POLICY "id_cards_admin_manage" ON public.id_cards
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- 9.5 Consents
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "consents_own" ON public.consents;
CREATE POLICY "consents_own" ON public.consents
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "consents_admin_read" ON public.consents;
CREATE POLICY "consents_admin_read" ON public.consents
  FOR SELECT TO authenticated
  USING (public.is_org_admin(organization_id));

-- 9.6 Family Members
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "family_members_own" ON public.family_members;
CREATE POLICY "family_members_own" ON public.family_members
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "family_members_admin_manage" ON public.family_members;
CREATE POLICY "family_members_admin_manage" ON public.family_members
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- 9.7 Health Records Policies
-- Enforces:
-- 1. Employee self-access: owner_user_id = auth.uid() AND has_health_consent(auth.uid())
-- 2. Employee A CANNOT read or update Employee B
-- 3. Both Super Admin and Org Admin require an active logged reason (<15m) AND the target employee's consent!
-- 4. HR cannot update or delete employee health data (SELECT only)
-- 5. Anon and hospital_viewer have 0 client access

-- Medical Profiles
ALTER TABLE public.medical_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "medical_profiles_employee_own" ON public.medical_profiles;
CREATE POLICY "medical_profiles_employee_own" ON public.medical_profiles
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "medical_profiles_admin_logged_read" ON public.medical_profiles;
CREATE POLICY "medical_profiles_admin_logged_read" ON public.medical_profiles
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Allergies
ALTER TABLE public.allergies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allergies_employee_own" ON public.allergies;
CREATE POLICY "allergies_employee_own" ON public.allergies
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "allergies_admin_logged_read" ON public.allergies;
CREATE POLICY "allergies_admin_logged_read" ON public.allergies
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Conditions
ALTER TABLE public.conditions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "conditions_employee_own" ON public.conditions;
CREATE POLICY "conditions_employee_own" ON public.conditions
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "conditions_admin_logged_read" ON public.conditions;
CREATE POLICY "conditions_admin_logged_read" ON public.conditions
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Medications
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "medications_employee_own" ON public.medications;
CREATE POLICY "medications_employee_own" ON public.medications
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "medications_admin_logged_read" ON public.medications;
CREATE POLICY "medications_admin_logged_read" ON public.medications
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Procedures
ALTER TABLE public.procedures ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "procedures_employee_own" ON public.procedures;
CREATE POLICY "procedures_employee_own" ON public.procedures
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "procedures_admin_logged_read" ON public.procedures;
CREATE POLICY "procedures_admin_logged_read" ON public.procedures
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Vaccinations
ALTER TABLE public.vaccinations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vaccinations_employee_own" ON public.vaccinations;
CREATE POLICY "vaccinations_employee_own" ON public.vaccinations
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "vaccinations_admin_logged_read" ON public.vaccinations;
CREATE POLICY "vaccinations_admin_logged_read" ON public.vaccinations
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Medical Devices
ALTER TABLE public.medical_devices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "medical_devices_employee_own" ON public.medical_devices;
CREATE POLICY "medical_devices_employee_own" ON public.medical_devices
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "medical_devices_admin_logged_read" ON public.medical_devices;
CREATE POLICY "medical_devices_admin_logged_read" ON public.medical_devices
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Emergency Contacts
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "emergency_contacts_employee_own" ON public.emergency_contacts;
CREATE POLICY "emergency_contacts_employee_own" ON public.emergency_contacts
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "emergency_contacts_admin_logged_read" ON public.emergency_contacts;
CREATE POLICY "emergency_contacts_admin_logged_read" ON public.emergency_contacts
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Insurance Policies
ALTER TABLE public.insurance_policies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "insurance_policies_employee_own" ON public.insurance_policies;
CREATE POLICY "insurance_policies_employee_own" ON public.insurance_policies
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()))
  WITH CHECK (owner_user_id = auth.uid() AND public.has_health_consent(auth.uid()));

DROP POLICY IF EXISTS "insurance_policies_admin_logged_read" ON public.insurance_policies;
CREATE POLICY "insurance_policies_admin_logged_read" ON public.insurance_policies
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(owner_user_id)
    AND public.has_health_consent(owner_user_id)
  );

-- Personal Profiles
ALTER TABLE public.personal_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "personal_profiles_employee_own" ON public.personal_profiles;
CREATE POLICY "personal_profiles_employee_own" ON public.personal_profiles
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "personal_profiles_admin_logged_read" ON public.personal_profiles;
CREATE POLICY "personal_profiles_admin_logged_read" ON public.personal_profiles
  FOR SELECT TO authenticated
  USING (
    (public.is_super_admin() OR public.is_org_admin(organization_id))
    AND public.has_logged_admin_health_access(user_id)
    AND public.has_health_consent(user_id)
  );

-- 9.8 Admin Health Access Logs (Immutable)
ALTER TABLE public.admin_health_access_logs ENABLE ROW LEVEL SECURITY;
-- No client INSERT policy! Inserts occur only through log_admin_health_access()
DROP POLICY IF EXISTS "admin_health_access_logs_admin_select" ON public.admin_health_access_logs;
CREATE POLICY "admin_health_access_logs_admin_select" ON public.admin_health_access_logs
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_org_admin(organization_id)
    OR admin_user_id = auth.uid()
  );

-- Explicitly revoke UPDATE and DELETE from all roles
REVOKE UPDATE, DELETE, TRUNCATE ON public.admin_health_access_logs FROM authenticated, anon, PUBLIC;

-- 9.9 QR Tokens & Access Logs
ALTER TABLE public.qr_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "qr_tokens_employee_own" ON public.qr_tokens;
CREATE POLICY "qr_tokens_employee_own" ON public.qr_tokens
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "qr_tokens_admin_manage" ON public.qr_tokens;
CREATE POLICY "qr_tokens_admin_manage" ON public.qr_tokens
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

ALTER TABLE public.qr_access_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "qr_access_logs_employee_own" ON public.qr_access_logs;
CREATE POLICY "qr_access_logs_employee_own" ON public.qr_access_logs
  FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "qr_access_logs_admin" ON public.qr_access_logs;
CREATE POLICY "qr_access_logs_admin" ON public.qr_access_logs
  FOR SELECT TO authenticated
  USING (public.is_org_admin(organization_id));

-- 9.10 QR Rate Limits (Service-Role Only)
ALTER TABLE public.qr_rate_limits ENABLE ROW LEVEL SECURITY;
-- No client access policies. Accessed solely via SECURITY DEFINER functions by service_role.
REVOKE ALL ON public.qr_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.qr_rate_limits TO service_role;
