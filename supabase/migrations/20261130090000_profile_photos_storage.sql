-- Migration: 20261130090000_profile_photos_storage.sql
-- Description:
--   1. Creates public 'profile-photos' Supabase Storage bucket (2MB limit, WebP/JPEG/PNG)
--      with RLS policies for public read and authenticated upload/update/delete.
--   2. Adds photo_url column to public.employees and public.family_members.
--   3. Updates upsert_studio_family_dependent and resolve_emergency_token to include photo_url.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-photos',
  'profile-photos',
  true,
  2097152,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png'];

DROP POLICY IF EXISTS "profile_photos_public_read" ON storage.objects;
CREATE POLICY "profile_photos_public_read" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'profile-photos');

DROP POLICY IF EXISTS "profile_photos_auth_insert" ON storage.objects;
CREATE POLICY "profile_photos_auth_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'profile-photos');

DROP POLICY IF EXISTS "profile_photos_auth_update" ON storage.objects;
CREATE POLICY "profile_photos_auth_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'profile-photos')
  WITH CHECK (bucket_id = 'profile-photos');

DROP POLICY IF EXISTS "profile_photos_auth_delete" ON storage.objects;
CREATE POLICY "profile_photos_auth_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'profile-photos');

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS photo_url text;

ALTER TABLE public.family_members
  ADD COLUMN IF NOT EXISTS photo_url text;

DROP FUNCTION IF EXISTS public.upsert_studio_family_dependent(uuid, text, text, text, text, text, text, text, text, text);

CREATE OR REPLACE FUNCTION public.upsert_studio_family_dependent(
  _employee_id uuid,
  _dependent_code text,
  _full_name text,
  _relation text DEFAULT 'other',
  _blood_group text DEFAULT 'O+',
  _date_of_birth text DEFAULT NULL,
  _medical_notes text DEFAULT NULL,
  _phone text DEFAULT NULL,
  _card_number text DEFAULT NULL,
  _valid_until text DEFAULT NULL,
  _photo_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_emp public.employees%ROWTYPE;
  v_is_authorized boolean := false;
  v_clean_relation public.family_relation;
  v_parsed_dob date := NULL;
  v_parsed_valid date := NULL;
  v_existing_id uuid := NULL;
  v_result_id uuid;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_emp
  FROM public.employees
  WHERE id = _employee_id AND deleted_at IS NULL
  LIMIT 1;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Employee not found';
  END IF;

  IF v_emp.user_id IS NOT NULL AND v_emp.user_id = v_caller_id THEN
    v_is_authorized := true;
  ELSIF public.is_org_admin(v_emp.organization_id) THEN
    v_is_authorized := true;
  END IF;

  IF NOT v_is_authorized THEN
    RAISE EXCEPTION 'Not authorized to manage family dependents for this employee';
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
      v_parsed_dob := NULL;
    END;
  END IF;

  IF _valid_until IS NOT NULL AND length(trim(_valid_until)) > 0 THEN
    BEGIN
      v_parsed_valid := trim(_valid_until)::date;
    EXCEPTION WHEN OTHERS THEN
      v_parsed_valid := NULL;
    END;
  END IF;

  SELECT id INTO v_existing_id
  FROM public.family_members
  WHERE employee_id = v_emp.id
    AND dependent_code = trim(_dependent_code)
    AND deleted_at IS NULL
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.family_members
    SET
      full_name = trim(_full_name),
      relation = v_clean_relation,
      blood_group = NULLIF(trim(_blood_group), ''),
      date_of_birth = v_parsed_dob,
      medical_notes = NULLIF(trim(_medical_notes), ''),
      phone = NULLIF(trim(_phone), ''),
      card_number = NULLIF(trim(_card_number), ''),
      valid_until = v_parsed_valid,
      photo_url = CASE WHEN _photo_url IS NOT NULL THEN NULLIF(trim(_photo_url), '') ELSE photo_url END,
      is_dependent = true,
      updated_at = now()
    WHERE id = v_existing_id
    RETURNING id INTO v_result_id;
  ELSE
    INSERT INTO public.family_members (
      employee_id,
      user_id,
      organization_id,
      dependent_code,
      full_name,
      relation,
      blood_group,
      date_of_birth,
      medical_notes,
      phone,
      card_number,
      valid_until,
      photo_url,
      is_dependent
    ) VALUES (
      v_emp.id,
      v_emp.user_id,
      v_emp.organization_id,
      trim(_dependent_code),
      trim(_full_name),
      v_clean_relation,
      NULLIF(trim(_blood_group), ''),
      v_parsed_dob,
      NULLIF(trim(_medical_notes), ''),
      NULLIF(trim(_phone), ''),
      NULLIF(trim(_card_number), ''),
      v_parsed_valid,
      NULLIF(trim(_photo_url), ''),
      true
    )
    RETURNING id INTO v_result_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_result_id,
    'dependent_code', trim(_dependent_code)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_studio_family_dependent(uuid, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_studio_family_dependent(uuid, text, text, text, text, text, text, text, text, text, text) TO authenticated;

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
          'valid_until', fm.valid_until,
          'photo_url', fm.photo_url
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
      'designation', CASE WHEN v_vis_dept THEN v_emp.designation ELSE NULL END,
      'photo_url', v_emp.photo_url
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
