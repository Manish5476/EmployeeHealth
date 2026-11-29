-- =====================================================================
-- Stage B: Token Engine, Edit Grants, DPDP Operations, & Hospital Approvals
-- Migration applied on top of 20261129150000_stage_a_schema_and_rls.sql
-- =====================================================================

-- 1. Section Type Enum for Granular Edit Grants
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'section_type' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.section_type AS ENUM ('personal', 'family', 'health');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'visibility_tier' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.visibility_tier AS ENUM ('public_emergency', 'hospital_tier', 'admin_only', 'hidden');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'hospital_approval_status' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.hospital_approval_status AS ENUM ('pending', 'approved', 'rejected', 'revoked');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'data_request_type' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.data_request_type AS ENUM ('correction', 'erasure');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'data_request_status' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.data_request_status AS ENUM ('pending', 'in_review', 'completed', 'rejected');
  END IF;
END $$;

-- 2. Edit Grants Table (Granular section editing permissions)
CREATE TABLE IF NOT EXISTS public.edit_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE, -- NULL means org-wide default
  section public.section_type NOT NULL,
  can_edit boolean NOT NULL DEFAULT false,
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_edit_grants_target UNIQUE NULLS NOT DISTINCT (organization_id, employee_id, section)
);
CREATE INDEX IF NOT EXISTS idx_edit_grants_lookup ON public.edit_grants(organization_id, employee_id, section);

-- 3. Field Visibility Matrix & Ceiling Table
CREATE TABLE IF NOT EXISTS public.field_visibility_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE, -- NULL means org ceiling/defaults
  field_name text NOT NULL,
  tier public.visibility_tier NOT NULL DEFAULT 'public_emergency',
  is_locked_by_org boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_field_visibility_target UNIQUE NULLS NOT DISTINCT (organization_id, employee_id, field_name)
);
CREATE INDEX IF NOT EXISTS idx_field_visibility_lookup ON public.field_visibility_settings(organization_id, employee_id, field_name);

-- 4. Hospital Staff Approvals Table
CREATE TABLE IF NOT EXISTS public.hospital_staff_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hospital_name text NOT NULL,
  medical_license_number text NOT NULL,
  status public.hospital_approval_status NOT NULL DEFAULT 'pending',
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_hospital_staff_status ON public.hospital_staff_approvals(user_id, status);

-- 5. Data Requests Table (DPDP Act 2023: Right to Correction & Erasure)
CREATE TABLE IF NOT EXISTS public.data_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_type public.data_request_type NOT NULL,
  field_name text,
  proposed_value text,
  reason text NOT NULL,
  status public.data_request_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_data_requests_user ON public.data_requests(user_id, status);

-- =====================================================================
-- 6. Helper Security Functions for Grants & Approvals
-- =====================================================================

-- Check if an employee has active edit grant for a section
CREATE OR REPLACE FUNCTION public.has_edit_grant(_user_id uuid, _section public.section_type)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_emp_id uuid;
  v_org_id uuid;
  v_can_edit boolean;
BEGIN
  -- Super admin and org admins have administrative authority
  IF public.is_super_admin() THEN
    RETURN true;
  END IF;

  SELECT e.id, e.organization_id INTO v_emp_id, v_org_id
  FROM public.employees AS e
  WHERE e.user_id = _user_id AND e.deleted_at IS NULL;

  IF v_emp_id IS NULL THEN
    RETURN false;
  END IF;

  -- 1. Check specific employee grant
  SELECT eg.can_edit INTO v_can_edit
  FROM public.edit_grants AS eg
  WHERE eg.employee_id = v_emp_id
    AND eg.section = _section;

  IF v_can_edit IS NOT NULL THEN
    RETURN v_can_edit;
  END IF;

  -- 2. Fall back to organization default grant
  SELECT eg.can_edit INTO v_can_edit
  FROM public.edit_grants AS eg
  WHERE eg.organization_id = v_org_id
    AND eg.employee_id IS NULL
    AND eg.section = _section;

  RETURN COALESCE(v_can_edit, false);
END;
$$;

-- Check if caller is approved hospital staff for an organization
CREATE OR REPLACE FUNCTION public.is_approved_hospital_viewer(_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.hospital_staff_approvals AS hsa
    WHERE hsa.user_id = auth.uid()
      AND hsa.organization_id = _org_id
      AND hsa.status = 'approved'::public.hospital_approval_status
  );
$$;

-- =====================================================================
-- 7. Privileged Operations (SECURITY DEFINER RPCs)
-- =====================================================================

-- 7.1. Issue or Reissue 128-bit Random QR Token
CREATE OR REPLACE FUNCTION public.issue_qr_token(_employee_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_emp public.employees%ROWTYPE;
  v_raw_token text;
  v_token_hash text;
  v_card_id uuid;
  v_card_number text;
  v_token_id uuid;
BEGIN
  -- Verify caller is org admin for the employee's organization
  SELECT * INTO v_emp FROM public.employees WHERE id = _employee_id AND deleted_at IS NULL;
  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Employee not found';
  END IF;

  IF NOT (public.is_super_admin() OR public.is_org_admin(v_emp.organization_id)) THEN
    RAISE EXCEPTION 'Permission denied: Admin authority required to issue QR tokens';
  END IF;

  -- Generate 128-bit (16-byte) random token and compute SHA-256 hash
  v_raw_token := encode(extensions.gen_random_bytes(16), 'hex');
  v_token_hash := encode(extensions.digest(v_raw_token::bytea, 'sha256'), 'hex');

  -- Ensure active ID card exists or reissue
  SELECT id INTO v_card_id FROM public.id_cards WHERE employee_id = _employee_id AND status = 'active' LIMIT 1;
  IF v_card_id IS NULL THEN
    v_card_number := 'CR80-' || upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 8));
    INSERT INTO public.id_cards (organization_id, employee_id, card_number, status)
    VALUES (v_emp.organization_id, _employee_id, v_card_number, 'active')
    RETURNING id INTO v_card_id;
  ELSE
    UPDATE public.id_cards
    SET reissue_count = reissue_count + 1, updated_at = now()
    WHERE id = v_card_id;
  END IF;

  -- Revoke any existing active qr_tokens for this employee
  UPDATE public.qr_tokens
  SET revoked_at = now(), updated_at = now()
  WHERE (employee_id = _employee_id OR owner_user_id = v_emp.user_id) AND revoked_at IS NULL;

  -- Insert new token record (storing ONLY the SHA-256 hash, NEVER raw token)
  INSERT INTO public.qr_tokens (
    organization_id,
    employee_id,
    owner_user_id,
    id_card_id,
    token_hash,
    mode,
    visibility_profile,
    created_at
  ) VALUES (
    v_emp.organization_id,
    _employee_id,
    v_emp.user_id,
    v_card_id,
    v_token_hash,
    'emergency'::public.qr_link_mode,
    'emergency_only'::public.visibility_preset,
    now()
  ) RETURNING id INTO v_token_id;

  -- Return raw token ONCE only to the issuing admin
  RETURN jsonb_build_object(
    'token_id', v_token_id,
    'raw_token', v_raw_token,
    'token_hash', v_token_hash,
    'card_id', v_card_id
  );
END;
$$;

-- 7.2. Revoke QR Token
CREATE OR REPLACE FUNCTION public.revoke_qr_token(_employee_id uuid, _reason text DEFAULT 'Admin revocation')
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_org_id uuid;
BEGIN
  SELECT organization_id INTO v_org_id FROM public.employees WHERE id = _employee_id;
  IF NOT (public.is_super_admin() OR public.is_org_admin(v_org_id)) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  UPDATE public.qr_tokens
  SET revoked_at = now(), updated_at = now()
  WHERE (employee_id = _employee_id OR owner_user_id = (SELECT user_id FROM public.employees WHERE id = _employee_id))
    AND revoked_at IS NULL;

  UPDATE public.id_cards
  SET status = 'revoked', revoked_at = now(), revoked_reason = _reason
  WHERE employee_id = _employee_id AND status = 'active';

  RETURN true;
END;
$$;

-- 7.3. Resolve Emergency Token (Anonymous Public Scan Endpoint with Rate Limiting & Audit Logging)
CREATE OR REPLACE FUNCTION public.resolve_emergency_token(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_token_hash text;
  v_headers json;
  v_ip text;
  v_ua text;
  v_allowed boolean;
  v_token_record public.qr_tokens%ROWTYPE;
  v_emp public.employees%ROWTYPE;
  v_consent boolean;
  v_med public.medical_profiles%ROWTYPE;
  v_allergies jsonb;
  v_conditions jsonb;
  v_medications jsonb;
  v_contacts jsonb;
  v_generic_unavailable jsonb := jsonb_build_object(
    'status', 'unavailable',
    'message', 'Emergency profile is unavailable or inactive.'
  );
BEGIN
  -- 1. Extract client IP and User Agent server-side from PostgREST headers
  BEGIN
    v_headers := current_setting('request.headers', true)::json;
    v_ip := COALESCE(
      v_headers ->> 'cf-connecting-ip',
      split_part(v_headers ->> 'x-forwarded-for', ',', 1),
      v_headers ->> 'x-real-ip',
      '127.0.0.1'
    );
    v_ua := v_headers ->> 'user-agent';
  EXCEPTION WHEN OTHERS THEN
    v_ip := '127.0.0.1';
    v_ua := 'Unknown';
  END;

  -- 2. Hash input token with SHA-256
  v_token_hash := encode(extensions.digest(trim(_token)::bytea, 'sha256'), 'hex');

  -- 3. Rate limiting: 10 requests per minute per IP + token hash
  v_allowed := public.check_and_increment_qr_rate_limit(v_ip, v_token_hash, 10, 60, 300);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object(
      'status', 'rate_limited',
      'message', 'Too many requests. Please wait a few minutes before trying again.'
    );
  END IF;

  -- 4. Locate active token record
  SELECT * INTO v_token_record
  FROM public.qr_tokens
  WHERE token_hash = v_token_hash
    AND revoked_at IS NULL
    AND (expires_at IS NULL OR expires_at > now())
  LIMIT 1;

  -- Non-existent or revoked token returns identical generic payload
  IF v_token_record.id IS NULL THEN
    RETURN v_generic_unavailable;
  END IF;

  -- 5. Locate employee record
  SELECT * INTO v_emp
  FROM public.employees
  WHERE id = v_token_record.employee_id
    AND is_active = true
    AND deleted_at IS NULL
  LIMIT 1;

  IF v_emp.id IS NULL THEN
    RETURN v_generic_unavailable;
  END IF;

  -- 6. Verify employee health consent (DPDP Act)
  SELECT c.health_data_consent INTO v_consent
  FROM public.consents AS c
  WHERE c.user_id = v_emp.user_id
    AND c.withdrawn_at IS NULL
  LIMIT 1;

  IF v_consent IS NOT TRUE THEN
    RETURN v_generic_unavailable;
  END IF;

  -- 7. Log the access scan to qr_access_logs
  INSERT INTO public.qr_access_logs (
    qr_token_id,
    owner_user_id,
    organization_id,
    request_ip,
    device_info,
    access_granted,
    reason,
    created_at
  ) VALUES (
    v_token_record.id,
    v_emp.user_id,
    v_token_record.organization_id,
    CASE WHEN v_ip ~ '^[0-9a-fA-F.:]+$' THEN v_ip::inet ELSE '127.0.0.1'::inet END,
    v_ua,
    true,
    'Public QR Emergency Scan',
    now()
  );

  -- 8. Fetch whitelisted emergency data
  SELECT * INTO v_med FROM public.medical_profiles WHERE owner_user_id = v_emp.user_id LIMIT 1;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('allergen', allergen, 'severity', severity)), '[]'::jsonb)
  INTO v_allergies
  FROM public.allergies WHERE owner_user_id = v_emp.user_id AND deleted_at IS NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('condition_name', condition_name, 'diagnosis_date', diagnosis_date, 'notes', notes)), '[]'::jsonb)
  INTO v_conditions
  FROM public.conditions WHERE owner_user_id = v_emp.user_id AND deleted_at IS NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', name, 'dose', dose, 'frequency', frequency)), '[]'::jsonb)
  INTO v_medications
  FROM public.medications WHERE owner_user_id = v_emp.user_id AND deleted_at IS NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', name, 'relation', relation, 'phone', phone, 'priority_order', priority_order)), '[]'::jsonb)
  INTO v_contacts
  FROM public.emergency_contacts WHERE owner_user_id = v_emp.user_id AND deleted_at IS NULL;

  -- Return minimal, whitelisted emergency payload
  RETURN jsonb_build_object(
    'status', 'active',
    'employee', jsonb_build_object(
      'full_name', v_emp.full_name,
      'employee_id', v_emp.employee_id,
      'department', v_emp.department,
      'designation', v_emp.designation
    ),
    'medical', jsonb_build_object(
      'blood_group', v_med.blood_group,
      'allergies', v_allergies,
      'conditions', v_conditions,
      'current_medications', v_medications,
      'emergency_contacts', v_contacts
    )
  );
END;
$$;

-- 7.4. Claim Employee Profile (Links verified email to existing employee record)
CREATE OR REPLACE FUNCTION public.claim_employee_profile()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_email text;
  v_emp public.employees%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Extract verified email from JWT claims
  v_email := (auth.jwt() ->> 'email');
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Verified email claim not found in authentication token';
  END IF;

  -- Check if caller already has an employee record
  SELECT * INTO v_emp FROM public.employees WHERE user_id = v_caller_id LIMIT 1;
  IF v_emp.id IS NOT NULL THEN
    RETURN jsonb_build_object('claimed', false, 'message', 'Profile already claimed', 'employee_id', v_emp.id);
  END IF;

  -- Locate unmatched employee record with matching email
  SELECT * INTO v_emp
  FROM public.employees
  WHERE lower(email) = lower(v_email)
    AND user_id IS NULL
  LIMIT 1;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'No unclaimed employee profile matches your verified email address (%s)', v_email;
  END IF;

  -- Claim the employee record
  UPDATE public.employees
  SET user_id = v_caller_id, updated_at = now()
  WHERE id = v_emp.id;

  RETURN jsonb_build_object('claimed', true, 'employee_id', v_emp.id, 'full_name', v_emp.full_name);
END;
$$;

-- 7.5. DPDP Act: Export My Data
CREATE OR REPLACE FUNCTION public.export_my_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_profile jsonb;
  v_emp jsonb;
  v_medical jsonb;
  v_allergies jsonb;
  v_conditions jsonb;
  v_medications jsonb;
  v_contacts jsonb;
  v_cards jsonb;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT to_jsonb(p) INTO v_profile FROM public.personal_profiles p WHERE p.user_id = v_caller_id;
  SELECT to_jsonb(e) INTO v_emp FROM public.employees e WHERE e.user_id = v_caller_id;
  SELECT to_jsonb(m) INTO v_medical FROM public.medical_profiles m WHERE m.owner_user_id = v_caller_id;
  SELECT COALESCE(jsonb_agg(to_jsonb(a)), '[]'::jsonb) INTO v_allergies FROM public.allergies a WHERE a.owner_user_id = v_caller_id;
  SELECT COALESCE(jsonb_agg(to_jsonb(c)), '[]'::jsonb) INTO v_conditions FROM public.conditions c WHERE c.owner_user_id = v_caller_id;
  SELECT COALESCE(jsonb_agg(to_jsonb(m)), '[]'::jsonb) INTO v_medications FROM public.medications m WHERE m.owner_user_id = v_caller_id;
  SELECT COALESCE(jsonb_agg(to_jsonb(ec)), '[]'::jsonb) INTO v_contacts FROM public.emergency_contacts ec WHERE ec.owner_user_id = v_caller_id;
  SELECT COALESCE(jsonb_agg(to_jsonb(ic)), '[]'::jsonb) INTO v_cards FROM public.id_cards ic WHERE ic.employee_id = (SELECT id FROM public.employees WHERE user_id = v_caller_id LIMIT 1);

  RETURN jsonb_build_object(
    'exported_at', now(),
    'user_id', v_caller_id,
    'employee', v_emp,
    'personal_profile', v_profile,
    'medical_profile', v_medical,
    'allergies', v_allergies,
    'conditions', v_conditions,
    'medications', v_medications,
    'emergency_contacts', v_contacts,
    'id_cards', v_cards
  );
END;
$$;

-- 7.6. DPDP Act: Request Correction or Erasure
CREATE OR REPLACE FUNCTION public.request_data_rectification(
  _type public.data_request_type,
  _field text,
  _proposed_value text,
  _reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_org_id uuid;
  v_request_id uuid;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT organization_id INTO v_org_id FROM public.employees WHERE user_id = v_caller_id LIMIT 1;
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Caller does not belong to an active organization';
  END IF;

  INSERT INTO public.data_requests (
    organization_id, user_id, request_type, field_name, proposed_value, reason
  ) VALUES (
    v_org_id, v_caller_id, _type, _field, _proposed_value, trim(_reason)
  ) RETURNING id INTO v_request_id;

  RETURN v_request_id;
END;
$$;

-- =====================================================================
-- 8. Explicit Permissions & RLS Policies for Stage B Tables
-- =====================================================================

-- Function Grants
REVOKE ALL ON FUNCTION public.issue_qr_token(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_qr_token(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.revoke_qr_token(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_qr_token(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.resolve_emergency_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_emergency_token(text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.claim_employee_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_employee_profile() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.export_my_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_my_data() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.request_data_rectification(public.data_request_type, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_data_rectification(public.data_request_type, text, text, text) TO authenticated, service_role;

-- 8.1 Edit Grants RLS
ALTER TABLE public.edit_grants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "edit_grants_read" ON public.edit_grants;
CREATE POLICY "edit_grants_read" ON public.edit_grants
  FOR SELECT TO authenticated
  USING (
    public.is_org_admin(organization_id)
    OR employee_id = (SELECT id FROM public.employees WHERE user_id = auth.uid() LIMIT 1)
    OR employee_id IS NULL
  );

DROP POLICY IF EXISTS "edit_grants_admin_manage" ON public.edit_grants;
CREATE POLICY "edit_grants_admin_manage" ON public.edit_grants
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- 8.2 Field Visibility Settings RLS
ALTER TABLE public.field_visibility_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "field_visibility_read" ON public.field_visibility_settings;
CREATE POLICY "field_visibility_read" ON public.field_visibility_settings
  FOR SELECT TO authenticated
  USING (
    public.is_org_admin(organization_id)
    OR employee_id = (SELECT id FROM public.employees WHERE user_id = auth.uid() LIMIT 1)
    OR employee_id IS NULL
  );

DROP POLICY IF EXISTS "field_visibility_admin_manage" ON public.field_visibility_settings;
CREATE POLICY "field_visibility_admin_manage" ON public.field_visibility_settings
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- 8.3 Hospital Staff Approvals RLS
ALTER TABLE public.hospital_staff_approvals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hospital_staff_read_own" ON public.hospital_staff_approvals;
CREATE POLICY "hospital_staff_read_own" ON public.hospital_staff_approvals
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_org_admin(organization_id));

DROP POLICY IF EXISTS "hospital_staff_apply" ON public.hospital_staff_approvals;
CREATE POLICY "hospital_staff_apply" ON public.hospital_staff_approvals
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "hospital_staff_admin_manage" ON public.hospital_staff_approvals;
CREATE POLICY "hospital_staff_admin_manage" ON public.hospital_staff_approvals
  FOR UPDATE TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

-- 8.4 Data Requests RLS
ALTER TABLE public.data_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "data_requests_user" ON public.data_requests;
CREATE POLICY "data_requests_user" ON public.data_requests
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "data_requests_admin" ON public.data_requests;
CREATE POLICY "data_requests_admin" ON public.data_requests
  FOR ALL TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));
