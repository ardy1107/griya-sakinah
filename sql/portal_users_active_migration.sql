-- =============================================
-- Portal Users Migration for Active Supabase
-- Run this in Supabase SQL Editor on active project (wxfbulscyogddqsnmqhc)
-- =============================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Create portal_users table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.portal_users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    email VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'user',
    module_access TEXT[] DEFAULT '{}',
    blok VARCHAR(10),
    nomor VARCHAR(10),
    phone VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES public.portal_users(id) ON DELETE SET NULL
);

-- Ensure columns exist if table was created from an earlier script
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS email VARCHAR(255);
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS module_access TEXT[] DEFAULT '{}';
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS blok VARCHAR(10);
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS nomor VARCHAR(10);
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS phone VARCHAR(50);
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS last_login TIMESTAMPTZ;
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS created_by UUID;

CREATE INDEX IF NOT EXISTS idx_portal_users_username ON public.portal_users(username);
CREATE INDEX IF NOT EXISTS idx_portal_users_role ON public.portal_users(role);
CREATE INDEX IF NOT EXISTS idx_portal_users_active ON public.portal_users(is_active);

-- 2. Enable RLS and configure policies for app-managed auth
ALTER TABLE public.portal_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read for login" ON public.portal_users;
DROP POLICY IF EXISTS "Allow users to update own record" ON public.portal_users;
DROP POLICY IF EXISTS "Allow update own last_login" ON public.portal_users;
DROP POLICY IF EXISTS "Allow insert for admin" ON public.portal_users;
DROP POLICY IF EXISTS "Allow delete for admin" ON public.portal_users;

CREATE POLICY "Allow public read for login" ON public.portal_users
    FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Allow users to update own record" ON public.portal_users
    FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow insert for admin" ON public.portal_users
    FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Allow delete for admin" ON public.portal_users
    FOR DELETE TO anon, authenticated USING (true);

-- 3. Upsert all portal admin & superadmin accounts
INSERT INTO public.portal_users (username, password, full_name, role, is_active, module_access)
VALUES
    (
        'Ardy',
        'Samarinda2026',
        'Super Administrator',
        'super_admin',
        true,
        ARRAY['angsuran', 'internet', 'musholla', 'komunitas', 'arisan', 'takjil', 'peduli', 'direktori', 'settings', 'users']
    ),
    (
        'superadmin',
        'super123',
        'Super Administrator',
        'super_admin',
        true,
        ARRAY['angsuran', 'internet', 'musholla', 'komunitas', 'arisan', 'takjil', 'peduli', 'direktori', 'settings', 'users']
    ),
    (
        'admin.angsuran',
        'angsuran123',
        'Admin Angsuran',
        'admin_angsuran',
        true,
        ARRAY['angsuran']
    ),
    (
        'admin.internet',
        'internet123',
        'Admin Internet',
        'admin_internet',
        true,
        ARRAY['internet']
    ),
    (
        'admin.musholla',
        'musholla123',
        'Admin Musholla',
        'admin_musholla',
        true,
        ARRAY['musholla']
    )
ON CONFLICT (username) DO UPDATE SET
    password = EXCLUDED.password,
    full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    is_active = EXCLUDED.is_active,
    module_access = EXCLUDED.module_access,
    updated_at = NOW();

-- 4. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- 5. Verify seeded accounts
SELECT id, username, full_name, role, is_active, module_access
FROM public.portal_users
ORDER BY role, username;
