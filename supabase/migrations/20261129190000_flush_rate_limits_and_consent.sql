-- 20261129190000: Clear QR rate limits (dev flush) and ensure manish@gmail.com consent is active

-- Flush all rate-limit blocks (they window_start resets every minute so this just unblocks any test-accumulated entries)
DELETE FROM public.qr_rate_limits;

-- Ensure health consent for real users is active
INSERT INTO public.consents (user_id, organization_id, health_data_consent)
  SELECT id, '00000000-0000-0000-0000-000000000001', true
  FROM auth.users WHERE email IN ('manish@gmail.com', 'dummy.mail.me@proton.me')
  ON CONFLICT (user_id) DO UPDATE SET health_data_consent = true, withdrawn_at = NULL;
