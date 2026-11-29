-- Migration: 20261129230000_medical_records_by_employee_and_edit_family.sql
-- Description: Allows medical records & clinical audit logs for all employees (even without auth user_id),
-- adds update_family_dependent RPC, adds log_admin_employee_health_access RPC, and updates QR resolution.

-- 1. Extend medical tables to support employee_id and nullable owner_user_id
ALTER TABLE public.medical_profiles ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE public.medical_profiles ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_medical_profiles_employee_id ON public.medical_profiles(employee_id);

ALTER TABLE public.allergies ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE public.allergies ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_allergies_employee_id ON public.allergies(employee_id);

ALTER TABLE public.conditions ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE public.conditions ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_conditions_employee_id ON public.conditions(employee_id);

ALTER TABLE public.medications ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE public.medications ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_medications_employee_id ON public.medications(employee_id);

ALTER TABLE public.emergency_contacts ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE public.emergency_contacts ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_emergency_contacts_employee_id ON public.emergency_contacts(employee_id);

ALTER TABLE public.admin_health_access_logs ALTER COLUMN target_user_id DROP NOT NULL;
ALTER TABLE public.admin_health_access_logs ADD COLUMN IF NOT EXISTS target_employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL;

-- 2. Backfill employee_id on existing records
UPDATE public.medical_profiles m SET employee_id = e.id FROM public.employees e WHERE m.owner_user_id = e.user_id AND m.employee_id IS NULL;
UPDATE public.allergies a SET employee_id = e.id FROM public.employees e WHERE a.owner_user_id = e.user_id AND a.employee_id IS NULL;
UPDATE public.conditions c SET employee_id = e.id FROM public.employees e WHERE c.owner_user_id = e.user_id AND c.employee_id IS NULL;
UPDATE public.medications m SET employee_id = e.id FROM public.employees e WHERE m.owner_user_id = e.user_id AND m.employee_id IS NULL;
UPDATE public.emergency_contacts ec SET employee_id = e.id FROM public.employees e WHERE ec.owner_user_id = e.user_id AND ec.employee_id IS NULL;

-- 3. Add admin & owner RLS policies for unprovisioned & provisioned employees
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['medical_profiles', 'allergies', 'conditions', 'medications', 'emergency_contacts']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_org_admin_all" ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%s_org_admin_all" ON public.%I FOR ALL TO authenticated USING (public.is_org_admin(organization_id) OR employee_id IN (SELECT id FROM public.employees WHERE public.is_org_admin(organization_id))) WITH CHECK (public.is_org_admin(organization_id) OR employee_id IN (SELECT id FROM public.employees WHERE public.is_org_admin(organization_id)))',
      tbl, tbl
    );
  END LOOP;
END $$;

-- 4. RPC: log_admin_employee_health_access (accepts _target_employee_id and _reason)
CREATE OR REPLACE FUNCTION public.log_admin_employee_health_access(
  _target_employee_id uuid,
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
  v_emp public.employees%ROWTYPE;
  v_headers json;
  v_ip text;
  v_ua text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to log access reason';
  END IF;

  IF char_length(trim(_reason)) < 15 THEN
    RAISE EXCEPTION 'A specific clinical or administrative reason of at least 15 characters is required';
  END IF;

  SELECT * INTO v_emp
  FROM public.employees
  WHERE id = _target_employee_id AND deleted_at IS NULL
  LIMIT 1;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Target employee not found';
  END IF;

  IF NOT (public.is_super_admin() OR public.is_org_admin(v_emp.organization_id)) THEN
    RAISE EXCEPTION 'Permission denied: Caller is not an authorized administrator for this organization';
  END IF;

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
    target_employee_id,
    reason,
    ip_address,
    user_agent,
    accessed_at
  ) VALUES (
    v_emp.organization_id,
    v_caller_id,
    v_emp.user_id,
    v_emp.id,
    trim(_reason),
    v_ip,
    v_ua,
    now()
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

REVOKE ALL ON FUNCTION public.log_admin_employee_health_access(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_admin_employee_health_access(uuid, text) TO authenticated, service_role;

-- 5. RPC: update_family_dependent
CREATE OR REPLACE FUNCTION public.update_family_dependent(
  _dependent_id uuid,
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
  v_fam public.family_members%ROWTYPE;
  v_emp public.employees%ROWTYPE;
  v_parsed_dob date := NULL;
  v_clean_relation public.family_relation;
  v_is_authorized boolean := false;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_fam FROM public.family_members WHERE id = _dependent_id AND deleted_at IS NULL LIMIT 1;
  IF v_fam.id IS NULL THEN
    RAISE EXCEPTION 'Family dependent not found';
  END IF;

  IF v_fam.employee_id IS NOT NULL THEN
    SELECT * INTO v_emp FROM public.employees WHERE id = v_fam.employee_id LIMIT 1;
  ELSIF v_fam.user_id IS NOT NULL THEN
    SELECT * INTO v_emp FROM public.employees WHERE user_id = v_fam.user_id LIMIT 1;
  END IF;

  IF (v_fam.user_id IS NOT NULL AND v_fam.user_id = v_caller_id) OR
     (v_emp.user_id IS NOT NULL AND v_emp.user_id = v_caller_id) THEN
    v_is_authorized := true;
  ELSIF public.is_org_admin(COALESCE(v_fam.organization_id, v_emp.organization_id)) THEN
    v_is_authorized := true;
  END IF;

  IF NOT v_is_authorized THEN
    RAISE EXCEPTION 'Not authorized to update this family dependent';
  END IF;

  BEGIN
    v_clean_relation := lower(trim(_relation))::public.family_relation;
  EXCEPTION WHEN OTHERS THEN
    v_clean_relation := 'other'::public.family_relation;
  END;

  IF _date_of_birth IS NOT NULL AND length(trim(_date_of_birth)) > 0 THEN
    BEGIN
      v_parsed_dob := trim(_date_of_birth)::date;
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        v_parsed_dob := to_date(trim(_date_of_birth), 'DD-MM-YYYY');
      EXCEPTION WHEN OTHERS THEN
        v_parsed_dob := NULL;
      END;
    END;
  END IF;

  UPDATE public.family_members
  SET
    full_name = trim(_full_name),
    relation = v_clean_relation,
    date_of_birth = v_parsed_dob,
    gender = trim(_gender),
    blood_group = trim(_blood_group),
    phone = nullif(trim(_phone), ''),
    is_dependent = coalesce(_is_dependent, true),
    updated_at = now()
  WHERE id = _dependent_id;

  RETURN jsonb_build_object(
    'success', true,
    'id', _dependent_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_family_dependent TO authenticated;

-- 6. Update resolve_emergency_token to look up medical records by employee_id OR owner_user_id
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

  v_token_hash := encode(extensions.digest(trim(_token)::bytea, 'sha256'), 'hex');
  v_allowed := public.check_and_increment_qr_rate_limit(v_ip, v_token_hash, 10, 60, 300);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object(
      'status', 'rate_limited',
      'message', 'Too many requests. Please wait a few minutes before trying again.'
    );
  END IF;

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
    SELECT * INTO v_emp
    FROM public.employees
    WHERE (employee_id = trim(_token) OR id::text = trim(_token))
      AND is_active = true
      AND deleted_at IS NULL
    LIMIT 1;
  END IF;

  IF v_emp.id IS NULL OR v_emp.is_active IS NOT TRUE THEN
    RETURN v_generic_unavailable;
  END IF;

  IF v_emp.user_id IS NOT NULL THEN
    SELECT c.health_data_consent, c.withdrawn_at
    INTO v_consent, v_withdrawn_at
    FROM public.consents AS c
    WHERE c.user_id = v_emp.user_id
    ORDER BY c.created_at DESC
    LIMIT 1;

    IF v_consent IS FALSE OR v_withdrawn_at IS NOT NULL THEN
      RETURN v_generic_unavailable;
    END IF;
  END IF;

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
    NULL;
  END;

  -- Fetch medical & emergency data by employee_id OR owner_user_id
  SELECT * INTO v_med
  FROM public.medical_profiles
  WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
    AND deleted_at IS NULL
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('allergen', allergen, 'severity', severity)), '[]'::jsonb)
  INTO v_allergies
  FROM public.allergies
  WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
    AND deleted_at IS NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('condition_name', condition_name, 'diagnosis_date', diagnosis_date, 'notes', notes)), '[]'::jsonb)
  INTO v_conditions
  FROM public.conditions
  WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
    AND deleted_at IS NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', name, 'dose', dose, 'frequency', frequency)), '[]'::jsonb)
  INTO v_medications
  FROM public.medications
  WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
    AND deleted_at IS NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', name, 'relation', relation, 'phone', phone, 'priority_order', priority_order)), '[]'::jsonb)
  INTO v_contacts
  FROM (
    SELECT name, relation, phone, priority_order
    FROM public.emergency_contacts
    WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
      AND deleted_at IS NULL
    ORDER BY priority_order ASC
  ) contacts;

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

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
