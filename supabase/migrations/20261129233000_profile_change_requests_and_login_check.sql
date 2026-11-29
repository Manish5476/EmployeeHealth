-- Migration: 20261129233000_profile_change_requests_and_login_check.sql
-- Description: Adds profile_change_requests table, RLS policies, and RPCs for employee profile edits requiring admin approval.

CREATE TABLE IF NOT EXISTS public.profile_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  proposed_changes jsonb NOT NULL,
  previous_values jsonb NOT NULL DEFAULT '{}'::jsonb,
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profile_change_requests_org_status
  ON public.profile_change_requests(organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profile_change_requests_employee
  ON public.profile_change_requests(employee_id, created_at DESC);

ALTER TABLE public.profile_change_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pcr_employee_select_own" ON public.profile_change_requests;
CREATE POLICY "pcr_employee_select_own" ON public.profile_change_requests
  FOR SELECT TO authenticated
  USING (
    requested_by = auth.uid()
    OR employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "pcr_employee_insert_own" ON public.profile_change_requests;
CREATE POLICY "pcr_employee_insert_own" ON public.profile_change_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid() AND is_active = true AND deleted_at IS NULL)
  );

DROP POLICY IF EXISTS "pcr_admin_select_org" ON public.profile_change_requests;
CREATE POLICY "pcr_admin_select_org" ON public.profile_change_requests
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin() OR public.is_org_admin(organization_id)
  );

DROP POLICY IF EXISTS "pcr_admin_update_org" ON public.profile_change_requests;
CREATE POLICY "pcr_admin_update_org" ON public.profile_change_requests
  FOR UPDATE TO authenticated
  USING (public.is_super_admin() OR public.is_org_admin(organization_id))
  WITH CHECK (public.is_super_admin() OR public.is_org_admin(organization_id));

-- RPC: Employee submits a profile change request for admin approval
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

GRANT EXECUTE ON FUNCTION public.submit_profile_change_request TO authenticated;

-- RPC: Admin approves or rejects a profile change request (and applies changes if approved)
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

  SELECT * INTO v_req
  FROM public.profile_change_requests
  WHERE id = _request_id
  LIMIT 1;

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
      department = COALESCE(nullif(trim(v_changes ->> 'department'), ''), department),
      designation = COALESCE(nullif(trim(v_changes ->> 'designation'), ''), designation),
      location = CASE WHEN v_changes ? 'location' THEN nullif(trim(v_changes ->> 'location'), '') ELSE location END,
      updated_at = now()
    WHERE id = v_req.employee_id;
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

GRANT EXECUTE ON FUNCTION public.review_profile_change_request TO authenticated;

NOTIFY pgrst, 'reload schema';
