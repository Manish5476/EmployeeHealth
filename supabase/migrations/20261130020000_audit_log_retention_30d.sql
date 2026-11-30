-- Migration: 20261130020000_audit_log_retention_30d.sql
-- Description: Adds cleanup_audit_logs RPC with default 30-day retention and optional full clear for Org Admins.

DROP FUNCTION IF EXISTS public.cleanup_audit_logs(integer, boolean);

CREATE OR REPLACE FUNCTION public.cleanup_audit_logs(
  _days integer DEFAULT 30,
  _delete_all boolean DEFAULT false,
  _ids uuid[] DEFAULT NULL,
  _target text DEFAULT 'all'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_org_id uuid;
  v_cutoff timestamptz := now() - make_interval(days => GREATEST(1, COALESCE(_days, 30)));
  v_deleted_qr integer := 0;
  v_deleted_admin integer := 0;
  v_has_ids boolean := (_ids IS NOT NULL AND array_length(_ids, 1) > 0);
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT organization_id INTO v_org_id
  FROM public.user_roles
  WHERE user_id = v_caller_id AND deleted_at IS NULL
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT (public.is_super_admin() OR (v_org_id IS NOT NULL AND public.is_org_admin(v_org_id))) THEN
    RAISE EXCEPTION 'Only administrators can purge audit logs';
  END IF;

  -- 1. Purge QR access logs
  IF _target IN ('all', 'qr') THEN
    IF v_has_ids THEN
      DELETE FROM public.qr_access_logs
      WHERE (v_org_id IS NULL OR organization_id = v_org_id)
        AND id = ANY(_ids);
    ELSIF _delete_all THEN
      DELETE FROM public.qr_access_logs
      WHERE v_org_id IS NULL OR organization_id = v_org_id;
    ELSE
      DELETE FROM public.qr_access_logs
      WHERE (v_org_id IS NULL OR organization_id = v_org_id)
        AND created_at < v_cutoff;
    END IF;
    GET DIAGNOSTICS v_deleted_qr = ROW_COUNT;
  END IF;

  -- 2. Purge Admin health access logs (temporarily bypass immutable trigger for retention policy)
  IF _target IN ('all', 'admin') THEN
    ALTER TABLE public.admin_health_access_logs DISABLE TRIGGER USER;
    BEGIN
      IF v_has_ids THEN
        DELETE FROM public.admin_health_access_logs
        WHERE (v_org_id IS NULL OR organization_id = v_org_id)
          AND id = ANY(_ids);
      ELSIF _delete_all THEN
        DELETE FROM public.admin_health_access_logs
        WHERE v_org_id IS NULL OR organization_id = v_org_id;
      ELSE
        DELETE FROM public.admin_health_access_logs
        WHERE (v_org_id IS NULL OR organization_id = v_org_id)
          AND accessed_at < v_cutoff;
      END IF;
      GET DIAGNOSTICS v_deleted_admin = ROW_COUNT;
    EXCEPTION WHEN OTHERS THEN
      ALTER TABLE public.admin_health_access_logs ENABLE TRIGGER USER;
      RAISE;
    END;
    ALTER TABLE public.admin_health_access_logs ENABLE TRIGGER USER;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'deleted_qr_logs', v_deleted_qr,
    'deleted_admin_logs', v_deleted_admin
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.cleanup_audit_logs TO authenticated;
NOTIFY pgrst, 'reload schema';
