-- ============================================================================
-- Security Hardening: Donasi Santri As-Sakinah Read-Only Public Access
-- Target: Angsuran Supabase (gxdelxjdgkwscnojhlhc) — where tables are installed
-- IMPORTANT: Run this ONLY after Admin Donasi Santri writes go through
--            Supabase Auth (authenticated JWT) or a SECURITY DEFINER RPC.
--            Currently the admin UI uses app-level session auth via portal_users.
-- ============================================================================

REVOKE INSERT, UPDATE, DELETE ON public.santri_donasi_settings FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.santri_donasi_transactions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.santri_transport_daily FROM anon;

GRANT SELECT ON public.santri_donasi_settings TO anon;
GRANT SELECT ON public.santri_donasi_transactions TO anon;
GRANT SELECT ON public.santri_transport_daily TO anon;

NOTIFY pgrst, 'reload schema';
