-- Migration: 20261130030000_employee_extended_fields.sql
-- Description: Adds date_of_birth, address, emergency_phone, blood_group, office_phone to public.employees,
-- updates profile change approval RPC, and uses employee emergency_phone/blood_group in QR resolution.

ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS date_of_birth date;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS emergency_phone text;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS blood_group text;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS office_phone text;

-- Update submit_profile_change_request to snapshot extended fields
CREATE OR REPLACE FUNCTION public.submit_profile_change_request(
  _employee_id uuid,
  _proposed_changes jsonb,
  _reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_emp public.employees%ROWTYPE;
  v_prev jsonb;
  v_req_id uuid;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_emp
  FROM public.employees
  WHERE id = _employee_id AND deleted_at IS NULL
  LIMIT 1;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Employee record not found';
  END IF;

  IF v_emp.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Your login access is currently disabled by an administrator';
  END IF;

  IF v_emp.user_id IS DISTINCT FROM v_caller_id AND NOT (public.is_super_admin() OR public.is_org_admin(v_emp.organization_id)) THEN
    RAISE EXCEPTION 'Not authorized to submit profile changes for this employee';
  END IF;

  v_prev := jsonb_build_object(
    'full_name', v_emp.full_name,
    'phone', v_emp.phone,
    'office_phone', v_emp.office_phone,
    'emergency_phone', v_emp.emergency_phone,
    'blood_group', v_emp.blood_group,
    'date_of_birth', v_emp.date_of_birth,
    'address', v_emp.address,
    'department', v_emp.department,
    'designation', v_emp.designation,
    'location', v_emp.location
  );

  INSERT INTO public.profile_change_requests (
    employee_id,
    organization_id,
    requested_by,
    proposed_changes,
    previous_values,
    reason,
    status
  ) VALUES (
    v_emp.id,
    v_emp.organization_id,
    v_caller_id,
    _proposed_changes,
    v_prev,
    nullif(trim(_reason), ''),
    'pending'
  )
  RETURNING id INTO v_req_id;

  RETURN jsonb_build_object('success', true, 'id', v_req_id, 'status', 'pending');
END;
$$;

-- Update review_profile_change_request to apply extended fields on approval
CREATE OR REPLACE FUNCTION public.review_profile_change_request(
  _request_id uuid,
  _decision text,
  _review_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_req public.profile_change_requests%ROWTYPE;
  v_changes jsonb;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF _decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;

  SELECT * INTO v_req FROM public.profile_change_requests WHERE id = _request_id LIMIT 1;
  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Profile change request not found';
  END IF;

  IF NOT (public.is_super_admin() OR public.is_org_admin(v_req.organization_id)) THEN
    RAISE EXCEPTION 'Only organization administrators can approve or reject profile changes';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been %', v_req.status;
  END IF;

  IF _decision = 'approved' THEN
    v_changes := v_req.proposed_changes;
    UPDATE public.employees
    SET
      full_name = COALESCE(nullif(trim(v_changes ->> 'full_name'), ''), full_name),
      phone = CASE WHEN v_changes ? 'phone' THEN nullif(trim(v_changes ->> 'phone'), '') ELSE phone END,
      office_phone = CASE WHEN v_changes ? 'office_phone' THEN nullif(trim(v_changes ->> 'office_phone'), '') ELSE office_phone END,
      emergency_phone = CASE WHEN v_changes ? 'emergency_phone' THEN nullif(trim(v_changes ->> 'emergency_phone'), '') ELSE emergency_phone END,
      blood_group = CASE WHEN v_changes ? 'blood_group' THEN nullif(trim(v_changes ->> 'blood_group'), '') ELSE blood_group END,
      date_of_birth = CASE WHEN v_changes ? 'date_of_birth' THEN NULLIF(trim(v_changes ->> 'date_of_birth'), '')::date ELSE date_of_birth END,
      address = CASE WHEN v_changes ? 'address' THEN nullif(trim(v_changes ->> 'address'), '') ELSE address END,
      department = COALESCE(nullif(trim(v_changes ->> 'department'), ''), department),
      designation = COALESCE(nullif(trim(v_changes ->> 'designation'), ''), designation),
      location = CASE WHEN v_changes ? 'location' THEN nullif(trim(v_changes ->> 'location'), '') ELSE location END,
      updated_at = now()
    WHERE id = v_req.employee_id;

    IF v_changes ? 'blood_group' AND nullif(trim(v_changes ->> 'blood_group'), '') IS NOT NULL THEN
      UPDATE public.medical_profiles
      SET blood_group = trim(v_changes ->> 'blood_group'),
          updated_at = now()
      WHERE employee_id = v_req.employee_id;
    END IF;
  END IF;

  UPDATE public.profile_change_requests
  SET
    status = _decision,
    reviewed_by = v_caller_id,
    reviewed_at = now(),
    review_notes = nullif(trim(_review_notes), ''),
    updated_at = now()
  WHERE id = _request_id;

  RETURN jsonb_build_object('success', true, 'id', _request_id, 'status', _decision);
END;
$$;

-- Update resolve_emergency_token to fall back to employee.blood_group and employee.emergency_phone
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
    WHERE id = v_token_record.employee_id AND is_active = true AND deleted_at IS NULL
    LIMIT 1;
  ELSE
    SELECT * INTO v_emp
    FROM public.employees
    WHERE (employee_id = trim(_token) OR id::text = trim(_token))
      AND is_active = true AND deleted_at IS NULL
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
      qr_token_id, owner_user_id, employee_id, organization_id,
      request_ip, device_info, access_granted, fields_served, reason, created_at
    ) VALUES (
      v_token_record.id, v_emp.user_id, v_emp.id,
      COALESCE(v_token_record.organization_id, v_emp.organization_id),
      CASE WHEN v_ip ~ '^[0-9a-fA-F.:]+$' THEN v_ip::inet ELSE '127.0.0.1'::inet END,
      v_ua, true,
      ARRAY['full_name', 'department', 'designation', 'blood_group', 'emergency_contacts']::text[],
      'Public QR Emergency Scan', now()
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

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

  IF (v_contacts IS NULL OR jsonb_array_length(v_contacts) = 0) AND v_emp.emergency_phone IS NOT NULL THEN
    v_contacts := jsonb_build_array(
      jsonb_build_object(
        'name', 'Primary Emergency Contact',
        'relation', 'Emergency',
        'phone', v_emp.emergency_phone,
        'priority_order', 1
      )
    );
  ELSIF v_contacts IS NULL OR jsonb_array_length(v_contacts) = 0 THEN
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
      'blood_group', COALESCE(v_med.blood_group, v_emp.blood_group, 'O+'),
      'allergies', v_allergies,
      'conditions', v_conditions,
      'current_medications', v_medications,
      'emergency_contacts', v_contacts
    )
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
