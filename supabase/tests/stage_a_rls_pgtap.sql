-- =====================================================================
-- Stage A pgTAP RLS & Security Function Tests
-- Run in PostgreSQL: npm run test:pgtap
-- =====================================================================

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(30);

-- 1. Verify Core Stage A Tables Exist
SELECT has_table('public', 'organizations', 'organizations table exists');
SELECT has_table('public', 'id_cards', 'id_cards table exists');
SELECT has_table('public', 'qr_rate_limits', 'qr_rate_limits table exists');
SELECT has_table('public', 'admin_health_access_logs', 'admin_health_access_logs table exists');
SELECT has_table('public', 'employees', 'employees table exists');
SELECT has_table('public', 'medical_profiles', 'medical_profiles table exists');
SELECT has_table('public', 'consents', 'consents table exists');

-- 2. Verify RLS is Active on EVERY Table via pg_class.relrowsecurity
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'organizations'), true, 'RLS active on organizations');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'user_roles'), true, 'RLS active on user_roles');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'employees'), true, 'RLS active on employees');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'id_cards'), true, 'RLS active on id_cards');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'consents'), true, 'RLS active on consents');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'family_members'), true, 'RLS active on family_members');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'personal_profiles'), true, 'RLS active on personal_profiles');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'medical_profiles'), true, 'RLS active on medical_profiles');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'allergies'), true, 'RLS active on allergies');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'conditions'), true, 'RLS active on conditions');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'medications'), true, 'RLS active on medications');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'procedures'), true, 'RLS active on procedures');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'vaccinations'), true, 'RLS active on vaccinations');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'medical_devices'), true, 'RLS active on medical_devices');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'emergency_contacts'), true, 'RLS active on emergency_contacts');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'insurance_policies'), true, 'RLS active on insurance_policies');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'admin_health_access_logs'), true, 'RLS active on admin_health_access_logs');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'qr_tokens'), true, 'RLS active on qr_tokens');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'qr_access_logs'), true, 'RLS active on qr_access_logs');
SELECT is((SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'qr_rate_limits'), true, 'RLS active on qr_rate_limits');

-- 3. Verify Security Definer Helper Functions Exist
SELECT has_function('public', 'is_super_admin', 'is_super_admin() exists');
SELECT has_function('public', 'is_org_admin', ARRAY['uuid'], 'is_org_admin(uuid) exists');
SELECT has_function('public', 'log_admin_health_access', ARRAY['uuid', 'text'], 'log_admin_health_access(uuid, text) exists');

SELECT * FROM finish();
ROLLBACK;
