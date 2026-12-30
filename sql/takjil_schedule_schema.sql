-- ============================================================================
-- Dokumentasi & Migrasi Multi-Tahun: takjil_schedule (Musholla As-Sakinah)
-- Target: Musholla Supabase instance (VITE_SUPABASE_URL_MUSHOLLA)
-- Idempotent: aman dijalankan berulang kali di Supabase SQL Editor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.takjil_schedule (
    id SERIAL PRIMARY KEY,
    tahun INTEGER NOT NULL DEFAULT 2026,
    no INTEGER NOT NULL,
    tanggal TEXT NOT NULL,
    tanggal_date DATE NOT NULL,
    nasi1_nama TEXT,
    nasi1_blok TEXT,
    nasi1_donatur BOOLEAN DEFAULT FALSE,
    nasi1_done BOOLEAN DEFAULT FALSE,
    nasi2_nama TEXT,
    nasi2_blok TEXT,
    nasi2_donatur BOOLEAN DEFAULT FALSE,
    nasi2_done BOOLEAN DEFAULT FALSE,
    takjil_nama TEXT,
    takjil_blok TEXT,
    takjil_donatur BOOLEAN DEFAULT FALSE,
    takjil_done BOOLEAN DEFAULT FALSE,
    minuman_nama TEXT,
    minuman_blok TEXT,
    minuman_donatur BOOLEAN DEFAULT FALSE,
    minuman_done BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tambahkan kolom tahun untuk mendukung Ramadhan 1448 H (2027) dst.
ALTER TABLE public.takjil_schedule
    ADD COLUMN IF NOT EXISTS tahun INTEGER NOT NULL DEFAULT 2026;

CREATE INDEX IF NOT EXISTS idx_takjil_schedule_tahun_no
    ON public.takjil_schedule (tahun, no);

ALTER TABLE public.takjil_schedule ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'takjil_schedule' AND policyname = 'Public read'
    ) THEN
        CREATE POLICY "Public read" ON public.takjil_schedule FOR SELECT USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'takjil_schedule' AND policyname = 'Public insert'
    ) THEN
        CREATE POLICY "Public insert" ON public.takjil_schedule FOR INSERT WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'takjil_schedule' AND policyname = 'Public write'
    ) THEN
        CREATE POLICY "Public write" ON public.takjil_schedule FOR UPDATE USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'takjil_schedule' AND policyname = 'Public delete'
    ) THEN
        CREATE POLICY "Public delete" ON public.takjil_schedule FOR DELETE USING (true);
    END IF;
END $$;

-- Catatan keamanan:
-- Setelah admin takjil bermigrasi ke Supabase Auth (JWT), cabut kebijakan
-- INSERT/UPDATE/DELETE untuk anon dan ganti dengan policy khusus authenticated.

NOTIFY pgrst, 'reload schema';
