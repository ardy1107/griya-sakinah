-- ============================================
-- MUSHOLLA AS-SAKINAH: KAS ALL-TIME & 2027+ SETUP (SELF-CONTAINED)
-- Pastikan dijalankan di Supabase Project Musholla: wxfbulscyogddqsnmqhc
-- ============================================

-- 1. Settings table (mush_settings)
CREATE TABLE IF NOT EXISTS mush_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key TEXT UNIQUE NOT NULL,
    value TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure unique constraint on key if table existed without one
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'mush_settings'::regclass AND contype IN ('p', 'u')
          AND pg_get_constraintdef(oid) LIKE '%(key)%'
    ) THEN
        ALTER TABLE mush_settings ADD CONSTRAINT mush_settings_key_unique UNIQUE (key);
    END IF;
END $$;

ALTER TABLE mush_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read mush_settings" ON mush_settings;
CREATE POLICY "Public read mush_settings"
    ON mush_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage mush_settings" ON mush_settings;
CREATE POLICY "Manage mush_settings"
    ON mush_settings FOR ALL USING (true) WITH CHECK (true);

-- 2. Donors table (mush_donors)
CREATE TABLE IF NOT EXISTS mush_donors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nama TEXT NOT NULL,
    blok_rumah TEXT,
    no_telp TEXT,
    warga_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mush_donors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read mush_donors" ON mush_donors;
CREATE POLICY "Public read mush_donors"
    ON mush_donors FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage mush_donors" ON mush_donors;
CREATE POLICY "Manage mush_donors"
    ON mush_donors FOR ALL USING (true) WITH CHECK (true);

-- 3. Donations table (mush_donations)
CREATE TABLE IF NOT EXISTS mush_donations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donor_id UUID REFERENCES mush_donors(id) ON DELETE SET NULL,
    nominal NUMERIC NOT NULL DEFAULT 0,
    tanggal_bayar TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metode_bayar TEXT DEFAULT 'Transfer',
    nomor_referensi TEXT,
    keterangan TEXT,
    tahun INTEGER,
    bulan INTEGER,
    blok_kategori TEXT,
    jenis_pemasukan TEXT DEFAULT 'Iuran Wajib Warga',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS mush_donations
    ADD COLUMN IF NOT EXISTS tahun INTEGER,
    ADD COLUMN IF NOT EXISTS bulan INTEGER,
    ADD COLUMN IF NOT EXISTS blok_kategori TEXT,
    ADD COLUMN IF NOT EXISTS jenis_pemasukan TEXT DEFAULT 'Iuran Wajib Warga';

ALTER TABLE mush_donations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read mush_donations" ON mush_donations;
CREATE POLICY "Public read mush_donations"
    ON mush_donations FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage mush_donations" ON mush_donations;
CREATE POLICY "Manage mush_donations"
    ON mush_donations FOR ALL USING (true) WITH CHECK (true);

-- 4. Construction Costs table (mush_construction_costs)
CREATE TABLE IF NOT EXISTS mush_construction_costs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_kategori TEXT NOT NULL DEFAULT 'material',
    keterangan TEXT,
    nominal NUMERIC NOT NULL DEFAULT 0,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    bukti_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mush_construction_costs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read mush_construction_costs" ON mush_construction_costs;
CREATE POLICY "Public read mush_construction_costs"
    ON mush_construction_costs FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage mush_construction_costs" ON mush_construction_costs;
CREATE POLICY "Manage mush_construction_costs"
    ON mush_construction_costs FOR ALL USING (true) WITH CHECK (true);

-- 5. Progress Gallery table (mush_progress_gallery)
CREATE TABLE IF NOT EXISTS mush_progress_gallery (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    judul TEXT,
    deskripsi TEXT,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    foto_url TEXT NOT NULL,
    thumbnail_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mush_progress_gallery ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read mush_progress_gallery" ON mush_progress_gallery;
CREATE POLICY "Public read mush_progress_gallery"
    ON mush_progress_gallery FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage mush_progress_gallery" ON mush_progress_gallery;
CREATE POLICY "Manage mush_progress_gallery"
    ON mush_progress_gallery FOR ALL USING (true) WITH CHECK (true);

-- 6. Non-Cash Material Donations table (Sumbangan Barang & Bahan)
CREATE TABLE IF NOT EXISTS mush_material_donations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    nama_donatur TEXT NOT NULL,
    blok TEXT,
    jenis_bahan TEXT NOT NULL,
    jumlah NUMERIC NOT NULL DEFAULT 0,
    satuan TEXT NOT NULL DEFAULT 'Sak',
    keterangan TEXT,
    link_bukti TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mush_material_donations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read mush_material_donations" ON mush_material_donations;
CREATE POLICY "Public read mush_material_donations"
    ON mush_material_donations FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage mush_material_donations" ON mush_material_donations;
CREATE POLICY "Manage mush_material_donations"
    ON mush_material_donations FOR ALL USING (true) WITH CHECK (true);

-- 7. Seed default settings (safe upsert)
INSERT INTO mush_settings (key, value)
VALUES
    ('nama_musholla', 'Musholla As-Sakinah'),
    ('alamat', 'Griya Sakinah, Bandung'),
    ('target_donasi', '500000000'),
    ('target_iuran_bulanan', '50000'),
    ('bendahara_name', '[Nama Bendahara DKM]'),
    ('rekening_musholla', '[Bank BSI / Mandiri - No. Rekening]'),
    ('sekretariat', 'Komplek Warga Blok A, Blok B & GG. Sakinah — Laporan Keuangan Transparan')
ON CONFLICT (key) DO NOTHING;

-- 8. Seed 38 verified residents into mush_donors (only if not already present by name)
INSERT INTO mush_donors (nama, blok_rumah)
SELECT v.nama, v.blok
FROM (VALUES
    ('Pak Narto', 'Blok A'),
    ('Pak Alvin', 'Blok A'),
    ('Pak Azzemy', 'Blok A'),
    ('Pak Tarmiji', 'Blok A'),
    ('Pak Indra', 'Blok A'),
    ('Pak Arif', 'Blok A'),
    ('Pak Ustad', 'Blok A'),
    ('Pak Fitra', 'Blok A'),
    ('Ibu Rima', 'Blok A'),
    ('Pak Fadli', 'Blok A'),
    ('Pak Yudi', 'Blok A'),
    ('Pak Andi', 'Blok A'),
    ('Pak Sugianto', 'Blok A'),
    ('Pak Ardy', 'Blok A'),
    ('Pak Mujennih', 'Blok A'),
    ('Pak Sandri', 'Blok A'),
    ('Pak Hasyid', 'Blok B'),
    ('Pak Galih', 'Blok B'),
    ('Pak Alpi', 'Blok B'),
    ('Pak Sani Akbar', 'Blok B'),
    ('Pak Ari / Bu Ellim', 'Blok B'),
    ('Pak Juliansyah', 'Blok B'),
    ('Pak Bagus', 'Blok B'),
    ('Pak Jumberi', 'Blok B'),
    ('Ibu Ita', 'Blok B'),
    ('Pak Arpan', 'Blok B'),
    ('Pak Saipul', 'GG. Sakinah'),
    ('Pakde Loso', 'GG. Sakinah'),
    ('Pak Yono', 'GG. Sakinah'),
    ('Pak Jemi', 'GG. Sakinah'),
    ('Pak Yadin', 'GG. Sakinah'),
    ('Pak Enum', 'GG. Sakinah'),
    ('Pak Joni', 'GG. Sakinah'),
    ('Pak Supriono', 'GG. Sakinah'),
    ('Pak Purwanto/Bu Salwa Dewi', 'GG. Sakinah'),
    ('Pak Dwi Antoro', 'GG. Sakinah'),
    ('Pak Supri (Tukang)', 'GG. Sakinah'),
    ('Pak Rani', 'GG. Sakinah')
) AS v(nama, blok)
WHERE NOT EXISTS (
    SELECT 1 FROM mush_donors d WHERE LOWER(d.nama) = LOWER(v.nama)
);
