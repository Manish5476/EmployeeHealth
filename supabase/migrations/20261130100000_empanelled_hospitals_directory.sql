-- Migration: 20261130100000_empanelled_hospitals_directory.sql
-- Description: Creates public.empanelled_hospitals for organization-managed
--   hospital directory with specialties, government scheme support, and 24x7
--   emergency contacts, readable publicly and by employees.

CREATE TABLE IF NOT EXISTS public.empanelled_hospitals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  hospital_name text NOT NULL,
  specialties text[] NOT NULL DEFAULT '{}'::text[],
  government_schemes text[] NOT NULL DEFAULT '{}'::text[],
  phone text NOT NULL,
  emergency_phone text,
  email text,
  address text,
  city text,
  is_24x7 boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_empanelled_hospitals_org
  ON public.empanelled_hospitals (organization_id, is_active)
  WHERE deleted_at IS NULL;

ALTER TABLE public.empanelled_hospitals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "empanelled_hospitals_public_read" ON public.empanelled_hospitals;
CREATE POLICY "empanelled_hospitals_public_read" ON public.empanelled_hospitals
  FOR SELECT TO anon, authenticated
  USING (is_active = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS "empanelled_hospitals_admin_manage" ON public.empanelled_hospitals;
CREATE POLICY "empanelled_hospitals_admin_manage" ON public.empanelled_hospitals
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.is_org_admin(organization_id))
  WITH CHECK (public.is_super_admin() OR public.is_org_admin(organization_id));

GRANT SELECT ON public.empanelled_hospitals TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.empanelled_hospitals TO authenticated;
GRANT ALL ON public.empanelled_hospitals TO service_role;

NOTIFY pgrst, 'reload schema';
