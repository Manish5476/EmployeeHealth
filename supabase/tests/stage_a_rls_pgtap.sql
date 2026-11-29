-- =====================================================================
-- Stage A pgTAP RLS Tests
-- Run in PostgreSQL: psql -v ON_ERROR_STOP=1 "$DATABASE_URL" -f supabase/tests/stage_a_rls_pgtap.sql
-- =====================================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(7);

-- Test 1: Verify tables exist
SELECT has_table('public', 'organizations', 'organizations table exists');
SELECT has_table('public', 'id_cards', 'id_cards table exists');
SELECT has_table('public', 'qr_rate_limits', 'qr_rate_limits table exists');
SELECT has_table('public', 'admin_health_access_logs', 'admin_health_access_logs table exists');

-- Test 2: Verify RLS is enabled on all sensitive tables
SELECT row_level_security_active('public', 'employees', 'RLS active on employees');
SELECT row_level_security_active('public', 'medical_profiles', 'RLS active on medical_profiles');
SELECT row_level_security_active('public', 'id_cards', 'RLS active on id_cards');

SELECT * FROM finish();
ROLLBACK;
