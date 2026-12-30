-- ============================================================================
-- Komunitas Griya Sakinah — Database Setup (4 Fitur Komunitas)
-- Tables: Pengumuman, Kerja Bakti (+ RSVP), Arisan, Griya Sakinah Peduli
-- Target: Portal Supabase instance (VITE_SUPABASE_URL_PORTAL / INTERNET / ANGSURAN)
-- Idempotent: aman dijalankan berulang kali di Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PENGUMUMAN WARGA
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.community_announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'penting', 'umum')),
    pinned BOOLEAN NOT NULL DEFAULT false,
    author TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_announcements_pinned_created
    ON public.community_announcements (pinned DESC, created_at DESC);

-- ============================================================================
-- 2. KERJA BAKTI & RSVP
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.community_kerja_bakti (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    event_date DATE NOT NULL,
    event_time TEXT NOT NULL DEFAULT '07:00 WIB',
    location TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_kerja_bakti_status_date
    ON public.community_kerja_bakti (status, event_date ASC);

CREATE TABLE IF NOT EXISTS public.community_kerja_bakti_rsvps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kerja_bakti_id UUID NOT NULL REFERENCES public.community_kerja_bakti(id) ON DELETE CASCADE,
    nama TEXT NOT NULL,
    blok TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (kerja_bakti_id, nama, blok)
);

CREATE INDEX IF NOT EXISTS idx_community_kb_rsvps_event
    ON public.community_kerja_bakti_rsvps (kerja_bakti_id);

-- ============================================================================
-- 3. ARISAN WARGA
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.community_arisan_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    name TEXT NOT NULL DEFAULT 'Arisan Warga Griya Sakinah',
    amount INTEGER NOT NULL DEFAULT 100000 CHECK (amount >= 0),
    period TEXT NOT NULL DEFAULT 'monthly' CHECK (period IN ('monthly', 'weekly')),
    next_draw DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.community_arisan_settings (id, name, amount, period)
VALUES ('default', 'Arisan Warga Griya Sakinah', 100000, 'monthly')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.community_arisan_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    blok TEXT NOT NULL,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    has_won BOOLEAN NOT NULL DEFAULT false,
    won_date DATE,
    payments JSONB NOT NULL DEFAULT '[]'::jsonb,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_arisan_members_active_won
    ON public.community_arisan_members (status, has_won);

CREATE TABLE IF NOT EXISTS public.community_arisan_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID REFERENCES public.community_arisan_members(id) ON DELETE SET NULL,
    winner_name TEXT NOT NULL,
    blok TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),
    drawn_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_arisan_history_drawn
    ON public.community_arisan_history (drawn_at DESC);

-- ============================================================================
-- 4. GRIYA SAKINAH PEDULI
-- Alur aman: pengajuan & donasi dari warga berstatus 'pending',
-- baru masuk publik/total terkumpul setelah diverifikasi admin.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.community_peduli_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    beneficiary TEXT NOT NULL,
    blok TEXT,
    description TEXT,
    target_amount BIGINT NOT NULL CHECK (target_amount > 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'closed', 'rejected')),
    created_by TEXT DEFAULT 'Warga',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_peduli_cases_status_created
    ON public.community_peduli_cases (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.community_peduli_donations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL REFERENCES public.community_peduli_cases(id) ON DELETE CASCADE,
    donor_name TEXT NOT NULL,
    is_anonymous BOOLEAN NOT NULL DEFAULT false,
    amount BIGINT NOT NULL CHECK (amount > 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
    notes TEXT,
    donated_at DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_peduli_donations_case_status
    ON public.community_peduli_donations (case_id, status);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Catatan keamanan:
-- Saat ini admin portal menggunakan session app-level (`portal_users`).
-- Setelah migrasi admin ke Supabase Auth (JWT), jalankan hardening tambahan
-- dengan mencabut hak INSERT/UPDATE/DELETE admin dari role `anon` (seperti
-- pola `sql/donasi_santri_rls_hardening.sql`).
-- ============================================================================
ALTER TABLE public.community_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_kerja_bakti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_kerja_bakti_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_arisan_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_arisan_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_arisan_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_peduli_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_peduli_donations ENABLE ROW LEVEL SECURITY;

-- Public read policies
DO $$
DECLARE
    tbl TEXT;
    tables TEXT[] := ARRAY[
        'community_announcements',
        'community_kerja_bakti',
        'community_kerja_bakti_rsvps',
        'community_arisan_settings',
        'community_arisan_members',
        'community_arisan_history',
        'community_peduli_cases',
        'community_peduli_donations'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('DROP POLICY IF EXISTS "Public read %I" ON public.%I', tbl, tbl);
        EXECUTE format('CREATE POLICY "Public read %I" ON public.%I FOR SELECT USING (true)', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS "App insert %I" ON public.%I', tbl, tbl);
        EXECUTE format('CREATE POLICY "App insert %I" ON public.%I FOR INSERT WITH CHECK (true)', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS "App update %I" ON public.%I', tbl, tbl);
        EXECUTE format('CREATE POLICY "App update %I" ON public.%I FOR UPDATE USING (true) WITH CHECK (true)', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS "App delete %I" ON public.%I', tbl, tbl);
        EXECUTE format('CREATE POLICY "App delete %I" ON public.%I FOR DELETE USING (true)', tbl, tbl);
    END LOOP;
END $$;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- Verify tables
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name LIKE 'community_%'
ORDER BY table_name;
