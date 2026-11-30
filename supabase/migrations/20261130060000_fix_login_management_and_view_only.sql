-- Migration: 20261130060000_fix_login_management_and_view_only.sql
-- Description:
--   1. Fixes "there is no unique or exclusion constraint matching the ON CONFLICT specification"
--      in admin_manage_employee_login by replacing ON CONFLICT (user_id, organization_id)
--      with an explicit EXISTS/UPDATE/INSERT on public.user_roles.
--   2. Adds can_self_edit (boolean, default true) to public.employees so admins can
--      put an employee in View-Only mode without blocking their login.

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS can_self_edit boolean NOT NULL DEFAULT true;

DROP FUNCTION IF EXISTS public.admin_manage_employee_login(uuid, boolean, text);

CREATE OR REPLACE FUNCTION public.admin_manage_employee_login(
  _employee_id uuid,
  _is_active boolean DEFAULT true,
  _role text DEFAULT 'employee',
  _can_self_edit boolean DEFAULT NULL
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
  v_safe_role public.app_role;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_emp FROM public.employees WHERE id = _employee_id LIMIT 1;
  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Employee not found';
  END IF;

  v_is_admin := public.is_super_admin() OR public.is_org_admin(v_emp.organization_id);
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Only organization administrators or super admins can manage employee logins';
  END IF;

  UPDATE public.employees
  SET is_active = _is_active,
      can_self_edit = COALESCE(_can_self_edit, can_self_edit),
      updated_at = now()
  WHERE id = _employee_id;

  IF v_emp.user_id IS NOT NULL THEN
    BEGIN
      v_safe_role := lower(trim(_role))::public.app_role;
    EXCEPTION WHEN OTHERS THEN
      v_safe_role := 'employee'::public.app_role;
    END;

    IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_emp.user_id) THEN
      UPDATE public.user_roles
      SET role = v_safe_role,
          organization_id = COALESCE(v_emp.organization_id, organization_id),
          deleted_at = NULL
      WHERE user_id = v_emp.user_id;
    ELSE
      INSERT INTO public.user_roles (user_id, role, organization_id)
      VALUES (v_emp.user_id, v_safe_role, v_emp.organization_id);
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'employee_id', _employee_id,
    'is_active', _is_active,
    'can_self_edit', COALESCE(_can_self_edit, v_emp.can_self_edit),
    'role', COALESCE(v_safe_role::text, _role),
    'user_id', v_emp.user_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_manage_employee_login(uuid, boolean, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_employee_login(uuid, boolean, text, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
