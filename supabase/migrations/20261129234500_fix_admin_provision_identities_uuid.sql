-- Migration: 20261129234500_fix_admin_provision_identities_uuid.sql
-- Description: Fixes auth.identities id (uuid) and provider_id (text) in admin_provision_employee_account,
-- and links any existing employee medical/family records to the newly provisioned user_id.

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
        updated_at = now()
    WHERE id = v_new_user_id;

    -- Ensure an email identity exists for this user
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

  -- Ensure profile exists
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (v_new_user_id, lower(v_emp.email), v_emp.full_name)
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;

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
