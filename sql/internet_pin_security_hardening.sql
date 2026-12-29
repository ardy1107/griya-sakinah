-- ============================================================================
-- Security Hardening: Internet Blok A / Blok B PIN Verification
-- Target: Internet Supabase (wxfbulscyogddqsnmqhc)
-- Fix: Use extensions.digest() because Supabase installs pgcrypto in `extensions`
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

-- 1. Ensure hashed PIN keys exist from existing plaintext pin_blok_* rows
INSERT INTO public.internet_settings (key, value, updated_at)
SELECT
    'pin_hash_' || REPLACE(key, 'pin_', ''),
    encode(extensions.digest(convert_to(TRIM(value), 'UTF8'), 'sha256'::text), 'hex'),
    NOW()
FROM public.internet_settings
WHERE key IN ('pin_blok_a', 'pin_blok_b')
ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_at = NOW();

-- 2. Server-side PIN verification RPC (never exposes plaintext PIN to anon)
CREATE OR REPLACE FUNCTION public.verify_internet_pin(input_block TEXT, input_pin TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    target_key TEXT;
    stored_hash TEXT;
    input_hash TEXT;
BEGIN
    target_key := 'pin_hash_blok_' || LOWER(TRIM(COALESCE(input_block, '')));
    input_hash := encode(extensions.digest(convert_to(TRIM(COALESCE(input_pin, '')), 'UTF8'), 'sha256'::text), 'hex');

    SELECT value INTO stored_hash
    FROM public.internet_settings
    WHERE key = target_key
    LIMIT 1;

    IF stored_hash IS NULL THEN
        RETURN json_build_object('valid', false, 'reason', 'not_configured');
    END IF;

    RETURN json_build_object('valid', stored_hash = input_hash);
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_internet_pin(TEXT, TEXT) TO anon, authenticated;

-- 3. Restrict anon from reading any pin_* or pin_hash_* rows directly
DROP POLICY IF EXISTS "Allow read settings" ON public.internet_settings;
DROP POLICY IF EXISTS "Allow public read non_pin internet_settings" ON public.internet_settings;
DROP POLICY IF EXISTS "Allow authenticated read internet_settings" ON public.internet_settings;

CREATE POLICY "Allow public read non_pin internet_settings" ON public.internet_settings
    FOR SELECT TO anon
    USING (key NOT LIKE 'pin_%');

CREATE POLICY "Allow authenticated read internet_settings" ON public.internet_settings
    FOR SELECT TO authenticated
    USING (true);

NOTIFY pgrst, 'reload schema';
