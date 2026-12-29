-- ============================================================================
-- Migration: Tambah kolom QRIS & WhatsApp Konfirmasi pada santri_donasi_settings
-- Jalankan di Supabase SQL Editor (Project Angsuran / tempat tabel Donasi Santri)
-- ============================================================================

ALTER TABLE public.santri_donasi_settings
    ADD COLUMN IF NOT EXISTS qris_image_url TEXT DEFAULT '';

ALTER TABLE public.santri_donasi_settings
    ADD COLUMN IF NOT EXISTS whatsapp_number TEXT DEFAULT '6285247515122';

UPDATE public.santri_donasi_settings
SET whatsapp_number = COALESCE(NULLIF(whatsapp_number, ''), '6285247515122')
WHERE tahun = 2027;
