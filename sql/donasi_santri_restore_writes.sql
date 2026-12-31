-- ============================================================================
-- FIX: Pulihkan Hak Tulis Admin Donasi Santri As-Sakinah
-- Target: Supabase SQL Editor — Project Angsuran (gxdelxjdgkwscnojhlhc)
--
-- Penyebab error "permission denied for table santri_donasi_settings":
-- File `sql/donasi_santri_rls_hardening.sql` mencabut INSERT/UPDATE/DELETE dari
-- role `anon`, padahal Admin Donasi Santri login lewat `portal_users` (app-level)
-- sehingga request ke project Angsuran masih memakai role `anon`.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.santri_donasi_settings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.santri_donasi_transactions TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.santri_transport_daily TO anon, authenticated;

ALTER TABLE public.santri_donasi_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.santri_donasi_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.santri_transport_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "santri_settings_full_access" ON public.santri_donasi_settings;
CREATE POLICY "santri_settings_full_access"
    ON public.santri_donasi_settings
    FOR ALL TO anon, authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "santri_tx_full_access" ON public.santri_donasi_transactions;
CREATE POLICY "santri_tx_full_access"
    ON public.santri_donasi_transactions
    FOR ALL TO anon, authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "santri_daily_full_access" ON public.santri_transport_daily;
CREATE POLICY "santri_daily_full_access"
    ON public.santri_transport_daily
    FOR ALL TO anon, authenticated
    USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
