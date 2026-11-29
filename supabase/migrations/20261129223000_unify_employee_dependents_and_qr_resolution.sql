-- Migration: 20261129223000_unify_employee_dependents_and_qr_resolution.sql
-- Description: Unifies family dependents and QR resolution for both auth-linked and unprovisioned employees.

-- 1. Relax NOT NULL constraints for unprovisioned employees
ALTER TABLE public.qr_access_logs ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE public.qr_access_logs ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE public.family_members ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_family_members_employee_id ON public.family_members(employee_id);

-- Backfill employee_id on existing family_members where user_id matches
UPDATE public.family_members fm
SET employee_id = e.id
FROM public.employees e
WHERE fm.user_id = e.user_id AND fm.employee_id IS NULL;

-- 2. Update RLS policies on family_members
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "family_members_admin_manage" ON public.family_members;
CREATE POLICY "family_members_admin_manage" ON public.family_members
  FOR ALL
  TO authenticated
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

DROP POLICY IF EXISTS "family_members_user_manage" ON public.family_members;
CREATE POLICY "family_members_user_manage" ON public.family_members
  FOR ALL
  TO authenticated
  USING (
    user_id = auth.uid() OR 
    employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid() OR 
    employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
  );

-- 3. Robust Add Family Dependent RPC
CREATE OR REPLACE FUNCTION public.add_family_dependent(
  _employee_id uuid,
  _full_name text,
  _relation text,
  _date_of_birth text DEFAULT NULL,
  _gender text DEFAULT 'Other',
  _blood_group text DEFAULT 'O+',
  _phone text DEFAULT NULL,
  _is_dependent boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_emp public.employees%ROWTYPE;
  v_parsed_dob date := NULL;
  v_clean_relation public.family_relation;
  v_new_id uuid;
  v_is_authorized boolean := false;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_emp FROM public.employees WHERE id = _employee_id LIMIT 1;
  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Employee not found';
  END IF;

  -- Verify caller is either the employee themselves OR an administrator in the organization
  IF v_emp.user_id IS NOT NULL AND v_emp.user_id = v_caller_id THEN
    v_is_authorized := true;
  ELSIF public.is_org_admin(v_emp.organization_id) THEN
    v_is_authorized := true;
  END IF;

  IF NOT v_is_authorized THEN
    RAISE EXCEPTION 'Not authorized to add family dependents for this employee';
  END IF;

  -- Safely parse relation enum (case-insensitive)
  BEGIN
    v_clean_relation := lower(trim(_relation))::public.family_relation;
  EXCEPTION WHEN OTHERS THEN
    v_clean_relation := 'other'::public.family_relation;
  END;

  -- Safely parse date_of_birth (handles YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY)
  IF _date_of_birth IS NOT NULL AND length(trim(_date_of_birth)) > 0 THEN
    BEGIN
      v_parsed_dob := trim(_date_of_birth)::date;
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        v_parsed_dob := to_date(trim(_date_of_birth), 'DD-MM-YYYY');
      EXCEPTION WHEN OTHERS THEN
        BEGIN
          v_parsed_dob := to_date(trim(_date_of_birth), 'YYYY-MM-DD');
        EXCEPTION WHEN OTHERS THEN
          v_parsed_dob := NULL;
        END;
      END;
    END;
  END IF;

  -- Insert into family_members
  INSERT INTO public.family_members (
    employee_id,
    user_id,
    organization_id,
    full_name,
    relation,
    date_of_birth,
    gender,
    blood_group,
    phone,
    is_dependent
  ) VALUES (
    v_emp.id,
    v_emp.user_id,
    v_emp.organization_id,
    trim(_full_name),
    v_clean_relation,
    v_parsed_dob,
    trim(_gender),
    trim(_blood_group),
    nullif(trim(_phone), ''),
    coalesce(_is_dependent, true)
  )
  RETURNING id INTO v_new_id;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_new_id,
    'full_name', trim(_full_name),
    'relation', v_clean_relation,
    'date_of_birth', v_parsed_dob
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.add_family_dependent TO authenticated;

-- 4. Complete and robust resolve_emergency_token function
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
  v_withdrawn_at timestamptz;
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
    v_ua := COALESCE(v_headers ->> 'user-agent', 'Unknown');
  EXCEPTION WHEN OTHERS THEN
    v_ip := '127.0.0.1';
    v_ua := 'Unknown';
  END;

  -- 2. Hash input token with SHA-256 for rate limiting and token lookup
  v_token_hash := encode(extensions.digest(trim(_token)::bytea, 'sha256'), 'hex');

  -- 3. Rate limiting: 10 requests per minute per IP + token hash
  v_allowed := public.check_and_increment_qr_rate_limit(v_ip, v_token_hash, 10, 60, 300);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object(
      'status', 'rate_limited',
      'message', 'Too many requests. Please wait a few minutes before trying again.'
    );
  END IF;

  -- 4. Locate token record in qr_tokens
  SELECT * INTO v_token_record
  FROM public.qr_tokens
  WHERE token_hash = v_token_hash
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_token_record.id IS NOT NULL THEN
    IF v_token_record.revoked_at IS NOT NULL OR (v_token_record.expires_at IS NOT NULL AND v_token_record.expires_at <= now()) THEN
      RETURN v_generic_unavailable;
    END IF;

    SELECT * INTO v_emp
    FROM public.employees
    WHERE id = v_token_record.employee_id
      AND is_active = true
      AND deleted_at IS NULL
    LIMIT 1;
  ELSE
    -- Allow direct lookup by employee_id or UUID
    SELECT * INTO v_emp
    FROM public.employees
    WHERE (employee_id = trim(_token) OR id::text = trim(_token))
      AND is_active = true
      AND deleted_at IS NULL
    LIMIT 1;
  END IF;

  -- Return unavailable if employee does not exist or is inactive
  IF v_emp.id IS NULL OR v_emp.is_active IS NOT TRUE THEN
    RETURN v_generic_unavailable;
  END IF;

  -- 5. Verify employee health consent (DPDP Act)
  IF v_emp.user_id IS NOT NULL THEN
    SELECT c.health_data_consent, c.withdrawn_at
    INTO v_consent, v_withdrawn_at
    FROM public.consents AS c
    WHERE c.user_id = v_emp.user_id
    ORDER BY c.created_at DESC
    LIMIT 1;

    -- If user explicitly withdrew consent, return unavailable
    IF v_consent IS FALSE OR v_withdrawn_at IS NOT NULL THEN
      RETURN v_generic_unavailable;
    END IF;
  END IF;

  -- 6. Log the access scan to qr_access_logs safely (handles null owner_user_id)
  BEGIN
    INSERT INTO public.qr_access_logs (
      qr_token_id,
      owner_user_id,
      employee_id,
      organization_id,
      request_ip,
      device_info,
      access_granted,
      fields_served,
      reason,
      created_at
    ) VALUES (
      v_token_record.id,
      v_emp.user_id,
      v_emp.id,
      COALESCE(v_token_record.organization_id, v_emp.organization_id),
      CASE WHEN v_ip ~ '^[0-9a-fA-F.:]+$' THEN v_ip::inet ELSE '127.0.0.1'::inet END,
      v_ua,
      true,
      ARRAY['full_name', 'department', 'designation', 'blood_group', 'emergency_contacts']::text[],
      'Public QR Emergency Scan',
      now()
    );
  EXCEPTION WHEN OTHERS THEN
    -- Logging failure should never block emergency life-saving resolution
    NULL;
  END;

  -- 7. Fetch medical and emergency profile data
  IF v_emp.user_id IS NOT NULL THEN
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
    FROM (
      SELECT name, relation, phone, priority_order
      FROM public.emergency_contacts
      WHERE owner_user_id = v_emp.user_id AND deleted_at IS NULL
      ORDER BY priority_order ASC
    ) contacts;
  ELSE
    v_allergies := '[]'::jsonb;
    v_conditions := '[]'::jsonb;
    v_medications := '[]'::jsonb;
    v_contacts := '[]'::jsonb;
  END IF;

  -- Fallback corporate emergency helpline if no individual contacts are configured
  IF v_contacts IS NULL OR jsonb_array_length(v_contacts) = 0 THEN
    v_contacts := jsonb_build_array(
      jsonb_build_object(
        'name', 'Corporate Emergency Helpline',
        'relation', 'Helpline',
        'phone', '1800-123-456',
        'priority_order', 1
      )
    );
  END IF;

  -- 8. Return comprehensive payload
  RETURN jsonb_build_object(
    'status', 'active',
    'employee', jsonb_build_object(
      'full_name', v_emp.full_name,
      'employee_id', v_emp.employee_id,
      'department', v_emp.department,
      'designation', v_emp.designation
    ),
    'medical', jsonb_build_object(
      'blood_group', COALESCE(v_med.blood_group, 'O+'),
      'allergies', v_allergies,
      'conditions', v_conditions,
      'current_medications', v_medications,
      'emergency_contacts', v_contacts
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_emergency_token TO anon;
GRANT EXECUTE ON FUNCTION public.resolve_emergency_token TO authenticated;
