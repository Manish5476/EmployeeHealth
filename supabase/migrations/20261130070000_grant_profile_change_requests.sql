-- Migration: 20261130070000_grant_profile_change_requests.sql
-- Description: Grants authenticated SELECT/INSERT/UPDATE on public.profile_change_requests
--   so RLS policies (pcr_employee_select_own, pcr_admin_select_org, etc.) work via PostgREST.

GRANT SELECT, INSERT, UPDATE ON public.profile_change_requests TO authenticated;
GRANT ALL ON public.profile_change_requests TO service_role;

NOTIFY pgrst, 'reload schema';
