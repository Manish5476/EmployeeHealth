-- Migration: 20261130050000_fix_auth_users_null_tokens.sql
-- Description: Fixes "Database error querying schema" on employee login by
--   1. Backfilling NULL token/change string columns on existing auth.users rows to ''
--   2. Updating admin_provision_employee_account to initialize those columns to ''

UPDATE auth.users
SET
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change = COALESCE(email_change, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  phone_change = COALESCE(phone_change, ''),
  phone_change_token = COALESCE(phone_change_token, ''),
  reauthentication_token = COALESCE(reauthentication_token, ''),
  is_sso_user = COALESCE(is_sso_user, false)
WHERE confirmation_token IS NULL
   OR recovery_token IS NULL
   OR email_change_token_new IS NULL
   OR email_change IS NULL
   OR email_change_token_current IS NULL
   OR phone_change IS NULL
   OR phone_change_token IS NULL
   OR reauthentication_token IS NULL
   OR is_sso_user IS NULL;

CREATE OR REPLACE FUNCTION public.admin_provision_employee_account(
  _employee_id uuid,
  _password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_emp public.employees%ROWTYPE;
  v_new_user_id uuid;
  v_encrypted_pw text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF length(trim(_password)) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters';
  END IF;

  SELECT * INTO v_emp FROM public.employees WHERE id = _employee_id LIMIT 1;
  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Employee not found';
  END IF;

  IF NOT (public.is_super_admin() OR public.is_org_admin(v_emp.organization_id)) THEN
    RAISE EXCEPTION 'Only administrators can provision accounts';
  END IF;

  SELECT id INTO v_new_user_id FROM auth.users WHERE lower(email) = lower(v_emp.email) LIMIT 1;

  v_encrypted_pw := extensions.crypt(trim(_password), extensions.gen_salt('bf'));

  IF v_new_user_id IS NULL THEN
    v_new_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      email_change_token_current,
      phone_change,
      phone_change_token,
      reauthentication_token,
      is_sso_user,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_new_user_id,
      'authenticated',
      'authenticated',
      lower(v_emp.email),
      v_encrypted_pw,
      now(),
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      false,
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_emp.full_name),
      now(),
      now()
    );

    INSERT INTO auth.identities (
      id,
      provider_id,
      user_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      v_new_user_id::text,
      v_new_user_id,
      jsonb_build_object(
        'sub', v_new_user_id::text,
        'email', lower(v_emp.email),
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      now(),
      now(),
      now()
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = v_encrypted_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change = COALESCE(email_change, ''),
        email_change_token_current = COALESCE(email_change_token_current, ''),
        phone_change = COALESCE(phone_change, ''),
        phone_change_token = COALESCE(phone_change_token, ''),
        reauthentication_token = COALESCE(reauthentication_token, ''),
        is_sso_user = COALESCE(is_sso_user, false),
        updated_at = now()
    WHERE id = v_new_user_id;

    IF NOT EXISTS (SELECT 1 FROM auth.identities WHERE user_id = v_new_user_id AND provider = 'email') THEN
      INSERT INTO auth.identities (
        id,
        provider_id,
        user_id,
        identity_data,
        provider,
        last_sign_in_at,
        created_at,
        updated_at
      ) VALUES (
        gen_random_uuid(),
        v_new_user_id::text,
        v_new_user_id,
        jsonb_build_object(
          'sub', v_new_user_id::text,
          'email', lower(v_emp.email),
          'email_verified', true,
          'phone_verified', false
        ),
        'email',
        now(),
        now(),
        now()
      );
    END IF;
  END IF;

  -- Ensure profile exists (public.profiles uses display_name)
  INSERT INTO public.profiles (id, display_name)
  VALUES (v_new_user_id, v_emp.full_name)
  ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name;

  -- Ensure user_roles exists
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_new_user_id) THEN
    INSERT INTO public.user_roles (user_id, organization_id, role)
    VALUES (v_new_user_id, v_emp.organization_id, 'employee');
  END IF;

  -- Link employee record & enable login
  UPDATE public.employees
  SET user_id = v_new_user_id,
      is_active = true,
      updated_at = now()
  WHERE id = _employee_id;

  -- Link any pre-existing family/medical records to this user_id
  UPDATE public.family_members SET user_id = v_new_user_id WHERE employee_id = _employee_id AND user_id IS NULL;
  UPDATE public.medical_profiles SET owner_user_id = v_new_user_id WHERE employee_id = _employee_id AND owner_user_id IS NULL;
  UPDATE public.allergies SET owner_user_id = v_new_user_id WHERE employee_id = _employee_id AND owner_user_id IS NULL;
  UPDATE public.conditions SET owner_user_id = v_new_user_id WHERE employee_id = _employee_id AND owner_user_id IS NULL;
  UPDATE public.medications SET owner_user_id = v_new_user_id WHERE employee_id = _employee_id AND owner_user_id IS NULL;
  UPDATE public.emergency_contacts SET owner_user_id = v_new_user_id WHERE employee_id = _employee_id AND owner_user_id IS NULL;

  RETURN jsonb_build_object(
    'success', true,
    'user_id', v_new_user_id,
    'email', lower(v_emp.email)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_provision_employee_account(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_provision_employee_account(uuid, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
