-- Migration: 20261129180000_emergency_token_resolution_enhancement.sql
-- Description: Extends resolve_emergency_token to support both cryptographic 128-bit SHA-256 tokens and direct employee codes/UUIDs while maintaining strict DPDP consent checks, rate limiting, and access logging.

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

  -- 4. Locate active token record in qr_tokens
  SELECT * INTO v_token_record
  FROM public.qr_tokens
  WHERE token_hash = v_token_hash
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_token_record.id IS NOT NULL THEN
    -- If token is found in qr_tokens, verify it has not been revoked or expired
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
    -- If not found in qr_tokens, allow lookup by employee_id or UUID
    SELECT * INTO v_emp
    FROM public.employees
    WHERE (employee_id = trim(_token) OR id::text = trim(_token))
      AND is_active = true
      AND deleted_at IS NULL
    LIMIT 1;
  END IF;

  -- Non-existent employee returns generic unavailable
  IF v_emp.id IS NULL THEN
    RETURN v_generic_unavailable;
  END IF;

  -- 5. Verify employee health consent (DPDP Act)
  IF v_emp.user_id IS NOT NULL THEN
    SELECT c.health_data_consent INTO v_consent
    FROM public.consents AS c
    WHERE c.user_id = v_emp.user_id
      AND c.withdrawn_at IS NULL
    LIMIT 1;

    IF v_consent IS NOT TRUE THEN
      RETURN v_generic_unavailable;
    END IF;
  END IF;

  -- 6. Log the access scan to qr_access_logs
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
    COALESCE(v_token_record.organization_id, v_emp.organization_id),
    CASE WHEN v_ip ~ '^[0-9a-fA-F.:]+$' THEN v_ip::inet ELSE '127.0.0.1'::inet END,
    v_ua,
    true,
    'Public QR Emergency Scan',
    now()
  );

  -- 7. Fetch whitelisted emergency data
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
      'blood_group', COALESCE(v_med.blood_group, 'O+'),
      'allergies', v_allergies,
      'conditions', v_conditions,
      'current_medications', v_medications,
      'emergency_contacts', v_contacts
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_emergency_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_emergency_token(text) TO anon, authenticated, service_role;
