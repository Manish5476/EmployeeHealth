-- Migration: 20261130080000_public_screen_visibility_controls.sql
-- Description:
--   1. Grants authenticated CRUD on public.field_visibility_settings (governed by RLS).
--   2. Updates public.resolve_emergency_token to enforce field_visibility_settings
--      (both org-level defaults/ceilings and employee-level overrides) and return
--      a `visibility` map in the emergency payload.

GRANT SELECT, INSERT, UPDATE, DELETE ON public.field_visibility_settings TO authenticated;
GRANT ALL ON public.field_visibility_settings TO service_role;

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
  v_family_members jsonb;
  v_vis_blood boolean := true;
  v_vis_allergies boolean := true;
  v_vis_conditions boolean := true;
  v_vis_medications boolean := true;
  v_vis_contacts boolean := true;
  v_vis_dept boolean := true;
  v_vis_family boolean := true;
  v_visibility jsonb;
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

  -- Resolve field visibility (org ceiling takes precedence if is_locked_by_org = true or tier != 'public_emergency')
  SELECT
    COALESCE(BOOL_AND(CASE WHEN field_name = 'blood_group' THEN (tier = 'public_emergency' AND NOT is_locked_by_org) ELSE true END), true),
    COALESCE(BOOL_AND(CASE WHEN field_name = 'allergies' THEN (tier = 'public_emergency' AND NOT is_locked_by_org) ELSE true END), true),
    COALESCE(BOOL_AND(CASE WHEN field_name = 'conditions' THEN (tier = 'public_emergency' AND NOT is_locked_by_org) ELSE true END), true),
    COALESCE(BOOL_AND(CASE WHEN field_name = 'medications' THEN (tier = 'public_emergency' AND NOT is_locked_by_org) ELSE true END), true),
    COALESCE(BOOL_AND(CASE WHEN field_name = 'emergency_contacts' THEN (tier = 'public_emergency' AND NOT is_locked_by_org) ELSE true END), true),
    COALESCE(BOOL_AND(CASE WHEN field_name = 'department_designation' THEN (tier = 'public_emergency' AND NOT is_locked_by_org) ELSE true END), true),
    COALESCE(BOOL_AND(CASE WHEN field_name = 'family_members' THEN (tier = 'public_emergency' AND NOT is_locked_by_org) ELSE true END), true)
  INTO
    v_vis_blood,
    v_vis_allergies,
    v_vis_conditions,
    v_vis_medications,
    v_vis_contacts,
    v_vis_dept,
    v_vis_family
  FROM public.field_visibility_settings
  WHERE organization_id = v_emp.organization_id
    AND (employee_id IS NULL OR employee_id = v_emp.id);

  v_visibility := jsonb_build_object(
    'blood_group', v_vis_blood,
    'allergies', v_vis_allergies,
    'conditions', v_vis_conditions,
    'medications', v_vis_medications,
    'emergency_contacts', v_vis_contacts,
    'department_designation', v_vis_dept,
    'family_members', v_vis_family
  );

  BEGIN
    INSERT INTO public.qr_access_logs (
      qr_token_id, owner_user_id, employee_id, organization_id,
      request_ip, device_info, access_granted, fields_served, reason, created_at
    ) VALUES (
      v_token_record.id, v_emp.user_id, v_emp.id,
      COALESCE(v_token_record.organization_id, v_emp.organization_id),
      CASE WHEN v_ip ~ '^[0-9a-fA-F.:]+$' THEN v_ip::inet ELSE '127.0.0.1'::inet END,
      v_ua, true,
      ARRAY['full_name', 'department', 'designation', 'blood_group', 'emergency_contacts', 'family_members']::text[],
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

  IF v_vis_allergies THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object('allergen', allergen, 'severity', severity)), '[]'::jsonb)
    INTO v_allergies
    FROM public.allergies
    WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
      AND deleted_at IS NULL;
  ELSE
    v_allergies := '[]'::jsonb;
  END IF;

  IF v_vis_conditions THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object('condition_name', condition_name, 'diagnosis_date', diagnosis_date, 'notes', notes)), '[]'::jsonb)
    INTO v_conditions
    FROM public.conditions
    WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
      AND deleted_at IS NULL;
  ELSE
    v_conditions := '[]'::jsonb;
  END IF;

  IF v_vis_medications THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object('name', name, 'dose', dose, 'frequency', frequency)), '[]'::jsonb)
    INTO v_medications
    FROM public.medications
    WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
      AND deleted_at IS NULL;
  ELSE
    v_medications := '[]'::jsonb;
  END IF;

  IF v_vis_contacts THEN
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
  ELSE
    v_contacts := '[]'::jsonb;
  END IF;

  IF v_vis_family THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', fm.id,
          'full_name', fm.full_name,
          'relation', fm.relation::text,
          'blood_group', CASE WHEN v_vis_blood THEN fm.blood_group ELSE NULL END,
          'date_of_birth', fm.date_of_birth,
          'phone', CASE WHEN v_vis_contacts THEN fm.phone ELSE NULL END,
          'dependent_code', fm.dependent_code,
          'medical_notes', CASE WHEN v_vis_allergies THEN fm.medical_notes ELSE NULL END,
          'card_number', fm.card_number,
          'valid_until', fm.valid_until
        )
        ORDER BY fm.created_at ASC
      ),
      '[]'::jsonb
    )
    INTO v_family_members
    FROM public.family_members fm
    WHERE (fm.employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND fm.user_id = v_emp.user_id))
      AND fm.deleted_at IS NULL;
  ELSE
    v_family_members := '[]'::jsonb;
  END IF;

  RETURN jsonb_build_object(
    'status', 'active',
    'visibility', v_visibility,
    'employee', jsonb_build_object(
      'full_name', v_emp.full_name,
      'employee_id', v_emp.employee_id,
      'department', CASE WHEN v_vis_dept THEN v_emp.department ELSE NULL END,
      'designation', CASE WHEN v_vis_dept THEN v_emp.designation ELSE NULL END
    ),
    'medical', jsonb_build_object(
      'blood_group', CASE WHEN v_vis_blood THEN COALESCE(v_med.blood_group, v_emp.blood_group, 'O+') ELSE NULL END,
      'allergies', v_allergies,
      'conditions', v_conditions,
      'current_medications', v_medications,
      'emergency_contacts', v_contacts
    ),
    'family_members', v_family_members
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_emergency_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_emergency_token(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
