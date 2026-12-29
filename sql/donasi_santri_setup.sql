-- ============================================================================
-- Donasi Santri Musholla As-Sakinah — Database Setup
-- Actual Deployed Project: Angsuran Supabase (gxdelxjdgkwscnojhlhc)
-- Note: donasiSantriService.js checks Portal/Musholla first, then Angsuran.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Settings & Audit Rules per Tahun Anggaran
CREATE TABLE IF NOT EXISTS public.santri_donasi_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tahun INTEGER NOT NULL UNIQUE CHECK (tahun BETWEEN 2020 AND 2100),
    min_donation BIGINT NOT NULL DEFAULT 15000 CHECK (min_donation >= 0),
    transport_rate BIGINT NOT NULL DEFAULT 15000 CHECK (transport_rate >= 0),
    sheet_url TEXT DEFAULT 'https://docs.google.com/spreadsheets/d/1bqJxDsSlHvlxoNkUNAMX5lv-DthNVso96OSt7MHNJP8/edit?usp=sharing',
    qris_image_url TEXT DEFAULT '',
    whatsapp_number TEXT DEFAULT '6285247515122',
    last_synced_at TIMESTAMPTZ,
    updated_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Transactions (mirrors sheet: Transaksi 2027)
CREATE TABLE IF NOT EXISTS public.santri_donasi_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tahun INTEGER NOT NULL DEFAULT 2027 CHECK (tahun BETWEEN 2020 AND 2100),
    tanggal DATE,
    bulan_label TEXT,
    jenis_transaksi TEXT NOT NULL DEFAULT 'Donasi Masuk'
        CHECK (jenis_transaksi IN ('Donasi Masuk', 'Pengeluaran', 'Pengeluaran Transport', 'Pengeluaran Lainnya')),
    nama_donatur_keperluan TEXT NOT NULL DEFAULT '',
    metode_bayar TEXT NOT NULL DEFAULT 'Transfer'
        CHECK (metode_bayar IN ('Transfer', 'Cash')),
    jml_santri INTEGER NOT NULL DEFAULT 0 CHECK (jml_santri >= 0),
    jml_hari INTEGER NOT NULL DEFAULT 0 CHECK (jml_hari >= 0),
    nominal BIGINT NOT NULL DEFAULT 0 CHECK (nominal >= 0),
    keterangan TEXT DEFAULT '',
    external_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_santri_tx_tahun_tanggal
    ON public.santri_donasi_transactions (tahun, tanggal DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_santri_tx_tahun_jenis
    ON public.santri_donasi_transactions (tahun, jenis_transaksi);

-- 3. Daily Transport Attendance (mirrors sheet: Transportasi Harian 2027)
CREATE TABLE IF NOT EXISTS public.santri_transport_daily (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tahun INTEGER NOT NULL DEFAULT 2027 CHECK (tahun BETWEEN 2020 AND 2100),
    tanggal DATE NOT NULL,
    hari TEXT NOT NULL,
    bulan_label TEXT NOT NULL,
    hadir BOOLEAN NOT NULL DEFAULT false,
    tarif BIGINT NOT NULL DEFAULT 0 CHECK (tarif >= 0),
    catatan TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tahun, tanggal)
);

CREATE INDEX IF NOT EXISTS idx_santri_daily_tahun_tanggal
    ON public.santri_transport_daily (tahun, tanggal ASC);

CREATE INDEX IF NOT EXISTS idx_santri_daily_tahun_hadir
    ON public.santri_transport_daily (tahun, hadir);

-- 4. Updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_santri_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_santri_settings_updated_at ON public.santri_donasi_settings;
CREATE TRIGGER trg_santri_settings_updated_at
    BEFORE UPDATE ON public.santri_donasi_settings
    FOR EACH ROW EXECUTE FUNCTION public.set_santri_updated_at();

DROP TRIGGER IF EXISTS trg_santri_tx_updated_at ON public.santri_donasi_transactions;
CREATE TRIGGER trg_santri_tx_updated_at
    BEFORE UPDATE ON public.santri_donasi_transactions
    FOR EACH ROW EXECUTE FUNCTION public.set_santri_updated_at();

DROP TRIGGER IF EXISTS trg_santri_daily_updated_at ON public.santri_transport_daily;
CREATE TRIGGER trg_santri_daily_updated_at
    BEFORE UPDATE ON public.santri_transport_daily
    FOR EACH ROW EXECUTE FUNCTION public.set_santri_updated_at();

-- 5. Expose to PostgREST & configure RLS (app authenticates admins via portal_users)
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

-- 6. Seed default 2027 settings (Min Donation = Rp 15.000, Transport = Rp 15.000)
INSERT INTO public.santri_donasi_settings (tahun, min_donation, transport_rate)
VALUES (2027, 15000, 15000)
ON CONFLICT (tahun) DO NOTHING;
