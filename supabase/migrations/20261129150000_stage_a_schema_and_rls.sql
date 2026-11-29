-- =====================================================================
-- Stage A: Core Schema, Organization Scoping, and Granular RLS Policies
-- Single migration source of truth for OfficeHealth Employee Management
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

-- Seed default primary organization if empty
INSERT INTO public.organizations (id, name, slug)
VALUES ('00000000-0000-0000-0000-000000000001', 'Primary Organization', 'primary-org')
ON CONFLICT (slug) DO NOTHING;

-- 3. User Roles Table with organization scoping
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'employee',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (user_id, role, organization_id)
);
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_user_roles_lookup ON public.user_roles(user_id, role) WHERE deleted_at IS NULL;

-- 4. Scope existing tables by organization_id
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

-- Ensure qr_tokens references id_cards and employees
ALTER TABLE public.qr_tokens ADD COLUMN IF NOT EXISTS id_card_id uuid REFERENCES public.id_cards(id) ON DELETE SET NULL;
ALTER TABLE public.qr_tokens ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE;

-- 6. DB-Backed Rate Limits Table (per IP + per token hash)
CREATE TABLE IF NOT EXISTS public.qr_rate_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address text NOT NULL,
  token_hash text,
  attempt_count integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_qr_rate_limits_ip_window ON public.qr_rate_limits(ip_address, window_start);
CREATE INDEX IF NOT EXISTS idx_qr_rate_limits_token_window ON public.qr_rate_limits(token_hash, window_start);

-- 7. Admin Health Access Audit Log (Required for HR / Admins to view health data)
CREATE TABLE IF NOT EXISTS public.admin_health_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  admin_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 5),
  ip_address text,
  user_agent text,
  accessed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_health_access_lookup 
  ON public.admin_health_access_logs(admin_user_id, target_user_id, accessed_at DESC);

-- =====================================================================
-- 8. SECURITY DEFINER Authorization & Helper Functions
-- =====================================================================

-- Super admin check
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles AS ur
    WHERE ur.user_id = _user_id
      AND ur.role = 'super_admin'::public.app_role
      AND ur.deleted_at IS NULL
  );
$$;

-- Org admin / HR check (scoped by organization or global super admin)
CREATE OR REPLACE FUNCTION public.is_org_admin(_user_id uuid, _org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (
    public.is_super_admin(_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.user_roles AS ur
      WHERE ur.user_id = _user_id
        AND ur.role = 'admin'::public.app_role
        AND (ur.organization_id = _org_id OR ur.organization_id IS NULL)
        AND ur.deleted_at IS NULL
    )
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
    SELECT 1 FROM public.consents
    WHERE user_id = _user_id
      AND health_data_consent = true
      AND withdrawn_at IS NULL
  );
$$;

-- Health access reason check: Admin can only access health data if reason was logged within the last 15 minutes
CREATE OR REPLACE FUNCTION public.has_logged_admin_health_access(
  _admin_user_id uuid,
  _target_user_id uuid,
  _max_age interval DEFAULT '15 minutes'::interval
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (
    public.is_super_admin(_admin_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.admin_health_access_logs AS ahal
      WHERE ahal.admin_user_id = _admin_user_id
        AND ahal.target_user_id = _target_user_id
        AND ahal.accessed_at >= (now() - _max_age)
    )
  );
$$;

-- Function for Admin to log access reason
CREATE OR REPLACE FUNCTION public.log_admin_health_access(
  _target_user_id uuid,
  _reason text,
  _org_id uuid DEFAULT NULL,
  _ip text DEFAULT NULL,
  _ua text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_log_id uuid;
  v_final_org_id uuid := _org_id;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to log access reason';
  END IF;

  IF char_length(trim(_reason)) < 5 THEN
    RAISE EXCEPTION 'A specific clinical or administrative reason of at least 5 characters is required';
  END IF;

  -- Determine organization if not provided
  IF v_final_org_id IS NULL THEN
    SELECT e.organization_id INTO v_final_org_id
    FROM public.employees e
    WHERE e.user_id = _target_user_id
    LIMIT 1;
  END IF;

  -- Verify caller has admin rights
  IF NOT (public.is_org_admin(v_caller_id, v_final_org_id)) THEN
    RAISE EXCEPTION 'Permission denied: Caller is not an authorized administrator';
  END IF;

  INSERT INTO public.admin_health_access_logs (
    organization_id,
    admin_user_id,
    target_user_id,
    reason,
    ip_address,
    user_agent,
    accessed_at
  ) VALUES (
    v_final_org_id,
    v_caller_id,
    _target_user_id,
    trim(_reason),
    _ip,
    _ua,
    now()
  ) RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- DB-Backed rate limiter helper (used by token engine)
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
  v_window_start timestamptz := v_now - (_window_seconds || ' seconds')::interval;
  v_record RECORD;
BEGIN
  -- Check if currently blocked
  SELECT * INTO v_record
  FROM public.qr_rate_limits
  WHERE ip_address = _ip
    AND blocked_until IS NOT NULL
    AND blocked_until > v_now
  LIMIT 1;

  IF FOUND THEN
    RETURN false; -- Still blocked
  END IF;

  -- Count recent attempts within the window
  SELECT * INTO v_record
  FROM public.qr_rate_limits
  WHERE ip_address = _ip
    AND window_start >= v_window_start
  ORDER BY window_start DESC
  LIMIT 1;

  IF FOUND THEN
    IF v_record.attempt_count >= _max_attempts THEN
      -- Block the IP
      UPDATE public.qr_rate_limits
      SET blocked_until = v_now + (_block_seconds || ' seconds')::interval,
          updated_at = v_now
      WHERE id = v_record.id;
      RETURN false;
    ELSE
      -- Increment attempts
      UPDATE public.qr_rate_limits
      SET attempt_count = attempt_count + 1,
          token_hash = COALESCE(_token_hash, token_hash),
          updated_at = v_now
      WHERE id = v_record.id;
      RETURN true;
    END IF;
  ELSE
    -- New window entry
    INSERT INTO public.qr_rate_limits (ip_address, token_hash, attempt_count, window_start, updated_at)
    VALUES (_ip, _token_hash, 1, v_now, v_now);
    RETURN true;
  END IF;
END;
$$;

-- Grant execution to authenticated and service_role
REVOKE EXECUTE ON FUNCTION public.is_super_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_org_admin(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_admin(uuid, uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.has_health_consent(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_health_consent(uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.has_logged_admin_health_access(uuid, uuid, interval) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_logged_admin_health_access(uuid, uuid, interval) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.log_admin_health_access(uuid, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_admin_health_access(uuid, text, uuid, text, text) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.check_and_increment_qr_rate_limit(text, text, integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_and_increment_qr_rate_limit(text, text, integer, integer, integer) TO authenticated, anon, service_role;

-- =====================================================================
-- 9. Row Level Security Policies
-- =====================================================================

-- 9.1 Organizations
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "organizations_select" ON public.organizations;
CREATE POLICY "organizations_select" ON public.organizations
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND (ur.organization_id = organizations.id OR ur.organization_id IS NULL)
        AND ur.deleted_at IS NULL
    )
  );

-- 9.2 User Roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_roles_own" ON public.user_roles;
CREATE POLICY "user_roles_own" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin(auth.uid()));

DROP POLICY IF EXISTS "user_roles_admin_manage" ON public.user_roles;
CREATE POLICY "user_roles_admin_manage" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

-- 9.3 Employees (Directory)
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "employees_employee_read_own" ON public.employees;
CREATE POLICY "employees_employee_read_own" ON public.employees
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "employees_admin_manage" ON public.employees;
CREATE POLICY "employees_admin_manage" ON public.employees
  FOR ALL TO authenticated
  USING (public.is_org_admin(auth.uid(), organization_id))
  WITH CHECK (public.is_org_admin(auth.uid(), organization_id));

-- 9.4 ID Cards
ALTER TABLE public.id_cards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "id_cards_employee_read_own" ON public.id_cards;
CREATE POLICY "id_cards_employee_read_own" ON public.id_cards
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.id = id_cards.employee_id
        AND e.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "id_cards_admin_manage" ON public.id_cards;
CREATE POLICY "id_cards_admin_manage" ON public.id_cards
  FOR ALL TO authenticated
  USING (public.is_org_admin(auth.uid(), organization_id))
  WITH CHECK (public.is_org_admin(auth.uid(), organization_id));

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
  USING (public.is_org_admin(auth.uid(), organization_id));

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
  USING (public.is_org_admin(auth.uid(), organization_id))
  WITH CHECK (public.is_org_admin(auth.uid(), organization_id));

-- 9.7 Health Records Macro helper definition
-- Every health table enforces:
-- 1. Employee sees their own records (if consented)
-- 2. Employee A CANNOT see Employee B
-- 3. Admin can ONLY view if admin access was actively logged (within 15m) with reason
-- 4. Anon has 0 access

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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), owner_user_id)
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
    public.is_org_admin(auth.uid(), organization_id)
    AND public.has_logged_admin_health_access(auth.uid(), user_id)
  );

-- 9.8 Admin Health Access Logs
ALTER TABLE public.admin_health_access_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_health_access_logs_admin" ON public.admin_health_access_logs;
CREATE POLICY "admin_health_access_logs_admin" ON public.admin_health_access_logs
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR public.is_org_admin(auth.uid(), organization_id)
    OR admin_user_id = auth.uid()
  );

DROP POLICY IF EXISTS "admin_health_access_logs_insert" ON public.admin_health_access_logs;
CREATE POLICY "admin_health_access_logs_insert" ON public.admin_health_access_logs
  FOR INSERT TO authenticated
  WITH CHECK (admin_user_id = auth.uid());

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
  USING (public.is_org_admin(auth.uid(), organization_id))
  WITH CHECK (public.is_org_admin(auth.uid(), organization_id));

ALTER TABLE public.qr_access_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "qr_access_logs_employee_own" ON public.qr_access_logs;
CREATE POLICY "qr_access_logs_employee_own" ON public.qr_access_logs
  FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "qr_access_logs_admin" ON public.qr_access_logs;
CREATE POLICY "qr_access_logs_admin" ON public.qr_access_logs
  FOR SELECT TO authenticated
  USING (public.is_org_admin(auth.uid(), organization_id));

-- 9.10 QR Rate Limits (Service-level access only, no direct anon/user modifications)
ALTER TABLE public.qr_rate_limits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "qr_rate_limits_service_all" ON public.qr_rate_limits;
CREATE POLICY "qr_rate_limits_service_all" ON public.qr_rate_limits
  FOR ALL TO authenticated, anon
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));
