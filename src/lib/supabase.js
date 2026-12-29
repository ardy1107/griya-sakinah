/**
 * Shared Supabase Client for Portal Griya Sakinah
 * Centralized authentication for all modules
 */
import { createClient } from '@supabase/supabase-js';

// Prefer explicit Portal auth Supabase, fallback to active Internet/Musholla Supabase, then Angsuran
const supabaseUrl =
    import.meta.env.VITE_SUPABASE_URL_PORTAL ||
    import.meta.env.VITE_SUPABASE_URL_INTERNET ||
    import.meta.env.VITE_SUPABASE_URL_ANGSURAN;
const supabaseAnonKey =
    import.meta.env.VITE_SUPABASE_ANON_KEY_PORTAL ||
    import.meta.env.VITE_SUPABASE_ANON_KEY_INTERNET ||
    import.meta.env.VITE_SUPABASE_ANON_KEY_ANGSURAN;

if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('Portal Supabase credentials not found. Auth will not work.');
}

// Session persistence: stay logged in for 1 day
export const supabase = supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
            persistSession: true,
            storageKey: 'griya-sakinah-auth',
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    })
    : null;

export const isSupabaseConfigured = () => {
    return !!(supabaseUrl && supabaseAnonKey && supabase);
};

export default supabase;
