-- Migration: 20261130000000_direct_admin_health_write_access.sql
-- Description: Allows direct admin read/write on unprovisioned employee health records without 15-char gate,
-- and provides admin_upsert_health_record RPC for direct writes on any employee in the organization.

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['medical_profiles', 'allergies', 'conditions', 'medications', 'emergency_contacts']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_unprovisioned_admin_select" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_unprovisioned_admin_insert" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_unprovisioned_admin_update" ON public.%I', tbl, tbl);

    EXECUTE format(
      'CREATE POLICY "%s_unprovisioned_admin_select" ON public.%I FOR SELECT TO authenticated USING (owner_user_id IS NULL AND employee_id IS NOT NULL AND public.is_org_admin(organization_id))',
      tbl, tbl
    );

    EXECUTE format(
      'CREATE POLICY "%s_unprovisioned_admin_insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (owner_user_id IS NULL AND employee_id IS NOT NULL AND public.is_org_admin(organization_id))',
      tbl, tbl
    );

    EXECUTE format(
      'CREATE POLICY "%s_unprovisioned_admin_update" ON public.%I FOR UPDATE TO authenticated USING (owner_user_id IS NULL AND employee_id IS NOT NULL AND public.is_org_admin(organization_id)) WITH CHECK (owner_user_id IS NULL AND employee_id IS NOT NULL AND public.is_org_admin(organization_id))',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Direct Health Record Write RPC for Employee (self) or Org Admin (any employee in org)
CREATE OR REPLACE FUNCTION public.save_employee_health_record(
  _employee_id uuid,
  _record_type text,
  _payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_emp public.employees%ROWTYPE;
  v_med_id uuid;
  v_new_id uuid;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_emp FROM public.employees WHERE id = _employee_id AND deleted_at IS NULL LIMIT 1;
  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Employee not found';
  END IF;

  IF NOT (
    (v_emp.user_id IS NOT NULL AND v_emp.user_id = v_caller_id)
    OR public.is_super_admin()
    OR public.is_org_admin(v_emp.organization_id)
  ) THEN
    RAISE EXCEPTION 'Not authorized to update health records for this member';
  END IF;

  -- Ensure medical_profile exists for this employee
  SELECT id INTO v_med_id
  FROM public.medical_profiles
  WHERE (employee_id = v_emp.id OR (v_emp.user_id IS NOT NULL AND owner_user_id = v_emp.user_id))
    AND deleted_at IS NULL
  LIMIT 1;

  IF v_med_id IS NULL THEN
    INSERT INTO public.medical_profiles (employee_id, owner_user_id, organization_id, blood_group)
    VALUES (v_emp.id, v_emp.user_id, v_emp.organization_id, COALESCE(_payload ->> 'blood_group', 'O+'))
    RETURNING id INTO v_med_id;
  END IF;

  IF _record_type = 'blood_group' THEN
    UPDATE public.medical_profiles
    SET blood_group = COALESCE(nullif(trim(_payload ->> 'blood_group'), ''), 'O+'),
        updated_at = now()
    WHERE id = v_med_id;
    RETURN jsonb_build_object('success', true, 'id', v_med_id);

  ELSIF _record_type = 'allergy' THEN
    INSERT INTO public.allergies (
      employee_id, owner_user_id, organization_id, medical_profile_id,
      kind, allergen, severity, reaction
    ) VALUES (
      v_emp.id, v_emp.user_id, v_emp.organization_id, v_med_id,
      COALESCE(_payload ->> 'kind', 'drug'),
      trim(_payload ->> 'allergen'),
      COALESCE(_payload ->> 'severity', 'moderate'),
      nullif(trim(_payload ->> 'reaction'), '')
    ) RETURNING id INTO v_new_id;
    RETURN jsonb_build_object('success', true, 'id', v_new_id);

  ELSIF _record_type = 'condition' THEN
    INSERT INTO public.conditions (
      employee_id, owner_user_id, organization_id, medical_profile_id,
      condition_name, diagnosis_date, notes
    ) VALUES (
      v_emp.id, v_emp.user_id, v_emp.organization_id, v_med_id,
      trim(_payload ->> 'condition_name'),
      NULLIF(trim(_payload ->> 'diagnosis_date'), '')::date,
      nullif(trim(_payload ->> 'notes'), '')
    ) RETURNING id INTO v_new_id;
    RETURN jsonb_build_object('success', true, 'id', v_new_id);

  ELSIF _record_type = 'medication' THEN
    INSERT INTO public.medications (
      employee_id, owner_user_id, organization_id, medical_profile_id,
      name, dose, frequency
    ) VALUES (
      v_emp.id, v_emp.user_id, v_emp.organization_id, v_med_id,
      trim(_payload ->> 'name'),
      nullif(trim(_payload ->> 'dose'), ''),
      nullif(trim(_payload ->> 'frequency'), '')
    ) RETURNING id INTO v_new_id;
    RETURN jsonb_build_object('success', true, 'id', v_new_id);

  ELSIF _record_type = 'contact' THEN
    INSERT INTO public.emergency_contacts (
      employee_id, owner_user_id, organization_id,
      name, relation, phone, priority_order
    ) VALUES (
      v_emp.id, v_emp.user_id, v_emp.organization_id,
      trim(_payload ->> 'name'),
      COALESCE(_payload ->> 'relation', 'Spouse'),
      trim(_payload ->> 'phone'),
      COALESCE((_payload ->> 'priority_order')::int, 1)
    ) RETURNING id INTO v_new_id;
    RETURN jsonb_build_object('success', true, 'id', v_new_id);
  END IF;

  RAISE EXCEPTION 'Unknown health record type: %', _record_type;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_employee_health_record TO authenticated;

NOTIFY pgrst, 'reload schema';
