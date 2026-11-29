-- Migration: 20261129231500_preserve_dpdp_rls_for_medical_records.sql
-- Description: Preserves strict DPDP Act 2023 logged-reason & consent gates for provisioned users
-- while allowing logged-reason medical management for unprovisioned employees (owner_user_id IS NULL).

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['medical_profiles', 'allergies', 'conditions', 'medications', 'emergency_contacts']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_org_admin_all" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_unprovisioned_admin_select" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_unprovisioned_admin_insert" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_unprovisioned_admin_update" ON public.%I', tbl, tbl);

    -- Unprovisioned employee records: readable only after logging a clinical access reason
    EXECUTE format(
      'CREATE POLICY "%s_unprovisioned_admin_select" ON public.%I FOR SELECT TO authenticated USING (
        owner_user_id IS NULL
        AND employee_id IS NOT NULL
        AND public.is_org_admin(organization_id)
        AND EXISTS (
          SELECT 1 FROM public.admin_health_access_logs l
          WHERE l.target_employee_id = %I.employee_id
            AND l.admin_user_id = auth.uid()
            AND l.accessed_at > now() - interval ''24 hours''
        )
      )',
      tbl, tbl, tbl
    );

    -- Unprovisioned employee records: insertable by org admin after logging a clinical access reason
    EXECUTE format(
      'CREATE POLICY "%s_unprovisioned_admin_insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (
        owner_user_id IS NULL
        AND employee_id IS NOT NULL
        AND public.is_org_admin(organization_id)
        AND EXISTS (
          SELECT 1 FROM public.admin_health_access_logs l
          WHERE l.target_employee_id = %I.employee_id
            AND l.admin_user_id = auth.uid()
            AND l.accessed_at > now() - interval ''24 hours''
        )
      )',
      tbl, tbl, tbl
    );

    -- Unprovisioned employee records: updatable by org admin after logging a clinical access reason
    EXECUTE format(
      'CREATE POLICY "%s_unprovisioned_admin_update" ON public.%I FOR UPDATE TO authenticated USING (
        owner_user_id IS NULL
        AND employee_id IS NOT NULL
        AND public.is_org_admin(organization_id)
        AND EXISTS (
          SELECT 1 FROM public.admin_health_access_logs l
          WHERE l.target_employee_id = %I.employee_id
            AND l.admin_user_id = auth.uid()
            AND l.accessed_at > now() - interval ''24 hours''
        )
      ) WITH CHECK (
        owner_user_id IS NULL
        AND employee_id IS NOT NULL
        AND public.is_org_admin(organization_id)
      )',
      tbl, tbl, tbl
    );
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
