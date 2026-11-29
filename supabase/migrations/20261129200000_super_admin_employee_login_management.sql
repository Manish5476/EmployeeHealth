-- Migration: 20261129200000_super_admin_employee_login_management.sql
-- Description: RPCs for Super Admins / Org Admins to manage employee login access, roles, and provision credentials.

CREATE OR REPLACE FUNCTION public.admin_manage_employee_login(
  _employee_id uuid,
  _is_active boolean DEFAULT true,
  _role text DEFAULT 'employee'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_emp public.employees%ROWTYPE;
  v_is_admin boolean;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_emp FROM public.employees WHERE id = _employee_id LIMIT 1;
  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Employee not found';
  END IF;

  -- Verify caller is admin or super_admin in the employee's organization
  v_is_admin := public.is_org_admin(v_emp.organization_id);
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Only organization administrators or super admins can manage employee logins';
  END IF;

  -- 1. Update is_active on employee
  UPDATE public.employees
  SET is_active = _is_active, updated_at = now()
  WHERE id = _employee_id;

  -- 2. If employee has linked user_id, update role in user_roles
  IF v_emp.user_id IS NOT NULL THEN
    -- Validate role is a valid app_role
    BEGIN
      INSERT INTO public.user_roles (user_id, role, organization_id)
      VALUES (v_emp.user_id, _role::public.app_role, v_emp.organization_id)
      ON CONFLICT (user_id, organization_id) 
      DO UPDATE SET role = EXCLUDED.role, deleted_at = NULL;
    EXCEPTION WHEN OTHERS THEN
      -- Fallback to employee if invalid string
      INSERT INTO public.user_roles (user_id, role, organization_id)
      VALUES (v_emp.user_id, 'employee'::public.app_role, v_emp.organization_id)
      ON CONFLICT (user_id, organization_id) 
      DO UPDATE SET role = 'employee'::public.app_role, deleted_at = NULL;
    END;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'employee_id', _employee_id,
    'is_active', _is_active,
    'role', _role,
    'user_id', v_emp.user_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_manage_employee_login(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_employee_login(uuid, boolean, text) TO authenticated, service_role;


-- Provision or reset credentials for an employee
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

  IF NOT public.is_org_admin(v_emp.organization_id) THEN
    RAISE EXCEPTION 'Only administrators can provision accounts';
  END IF;

  -- Check if auth.users already exists with this email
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
      user_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      v_new_user_id::text,
      v_new_user_id,
      jsonb_build_object('sub', v_new_user_id::text, 'email', lower(v_emp.email)),
      'email',
      now(),
      now(),
      now()
    );
  ELSE
    -- If user already exists, update their password so they can log in
    UPDATE auth.users
    SET encrypted_password = v_encrypted_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = v_new_user_id;
  END IF;

  -- Link user_id to employee
  UPDATE public.employees
  SET user_id = v_new_user_id, is_active = true, updated_at = now()
  WHERE id = _employee_id;

  -- Ensure profile, consent, and role exist
  INSERT INTO public.profiles (id, display_name)
  VALUES (v_new_user_id, v_emp.full_name)
  ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name;

  INSERT INTO public.user_roles (user_id, role, organization_id)
  VALUES (v_new_user_id, 'employee', v_emp.organization_id)
  ON CONFLICT (user_id, organization_id) DO NOTHING;

  INSERT INTO public.consents (user_id, organization_id, health_data_consent)
  VALUES (v_new_user_id, v_emp.organization_id, true)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN jsonb_build_object(
    'success', true,
    'user_id', v_new_user_id,
    'email', v_emp.email,
    'message', 'Login credentials provisioned successfully.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_provision_employee_account(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_provision_employee_account(uuid, text) TO authenticated, service_role;
