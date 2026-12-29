import { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
    RefreshCw,
    Upload,
    Download,
    Plus,
    Edit2,
    Trash2,
    CheckCircle2,
    AlertTriangle,
    ExternalLink,
    Calendar,
    BarChart3,
    FileSpreadsheet,
    Save,
    Copy,
    Check,
    X,
    SlidersHorizontal,
    Users,
    Receipt,
    QrCode,
    ImagePlus
} from 'lucide-react';
import {
    DEFAULT_SETTINGS,
    DEFAULT_SHEET_URL,
    DEFAULT_WHATSAPP_NUMBER,
    PAYMENT_METHODS,
    QUARTER_LABELS,
    TRANSACTION_TYPES,
    applyGlobalFilters,
    buildExportWorkbook,
    formatDateId,
    formatRupiah,
    getMonthLabelFromDate,
    isExpenseType
} from '../../utils/donasiSantriAnalytics';
import {
    createDonasiTransaction,
    deleteDonasiTransaction,
    importWorkbookBufferToStore,
    loadDonasiSantriYear,
    saveDonasiSantriSettings,
    seedYearDailyCalendar,
    syncFromGoogleSheetUrl,
    updateDonasiTransaction,
    upsertDailyTransport
} from '../../services/donasiSantriService';
import './DonasiSantriAdmin.css';

const SQL_SETUP_SNIPPET = `-- Jalankan di Supabase SQL Editor (Project Internet/Musholla)
-- File lengkap tersedia di: sql/donasi_santri_setup.sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE TABLE IF NOT EXISTS public.santri_donasi_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tahun INTEGER NOT NULL UNIQUE,
    min_donation BIGINT NOT NULL DEFAULT 15000,
    transport_rate BIGINT NOT NULL DEFAULT 15000,
    sheet_url TEXT,
    last_synced_at TIMESTAMPTZ,
    updated_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.santri_donasi_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tahun INTEGER NOT NULL DEFAULT 2027,
    tanggal DATE,
    bulan_label TEXT,
    jenis_transaksi TEXT NOT NULL DEFAULT 'Donasi Masuk',
    nama_donatur_keperluan TEXT NOT NULL DEFAULT '',
    metode_bayar TEXT NOT NULL DEFAULT 'Transfer',
    jml_santri INTEGER NOT NULL DEFAULT 0,
    jml_hari INTEGER NOT NULL DEFAULT 0,
    nominal BIGINT NOT NULL DEFAULT 0,
    keterangan TEXT DEFAULT '',
    external_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.santri_transport_daily (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tahun INTEGER NOT NULL DEFAULT 2027,
    tanggal DATE NOT NULL,
    hari TEXT NOT NULL,
    bulan_label TEXT NOT NULL,
    hadir BOOLEAN NOT NULL DEFAULT false,
    tarif BIGINT NOT NULL DEFAULT 0,
    catatan TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tahun, tanggal)
);
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.santri_donasi_settings, public.santri_donasi_transactions, public.santri_transport_daily TO anon, authenticated;
ALTER TABLE public.santri_donasi_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.santri_donasi_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.santri_transport_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "santri_settings_full_access" ON public.santri_donasi_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "santri_tx_full_access" ON public.santri_donasi_transactions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "santri_daily_full_access" ON public.santri_transport_daily FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
INSERT INTO public.santri_donasi_settings (tahun, min_donation, transport_rate) VALUES (2027, 15000, 15000) ON CONFLICT (tahun) DO NOTHING;`;

const QRIS_MIGRATION_SNIPPET = `ALTER TABLE public.santri_donasi_settings ADD COLUMN IF NOT EXISTS qris_image_url TEXT DEFAULT '';
ALTER TABLE public.santri_donasi_settings ADD COLUMN IF NOT EXISTS whatsapp_number TEXT DEFAULT '6285247515122';`;

const compressQrisImageFile = (file) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca gambar'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Format gambar tidak valid'));
            img.onload = () => {
                const maxSide = 720;
                const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                const w = Math.max(1, Math.round(img.width * scale));
                const h = Math.max(1, Math.round(img.height * scale));
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL('image/png'));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });

export default function DonasiSantriAdmin({ adminName = 'Ardy' }) {
    const selectedYear = 2027;
    const [subTab, setSubTab] = useState('overview'); // overview | transaksi | transportasi | rekap
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [storageMode, setStorageMode] = useState('supabase');
    const [needsSqlSetup, setNeedsSqlSetup] = useState(false);
    const [needsQrisMigration, setNeedsQrisMigration] = useState(false);
    const [copiedSql, setCopiedSql] = useState(false);
    const [copiedQrisSql, setCopiedQrisSql] = useState(false);

    const [settings, setSettings] = useState({ ...DEFAULT_SETTINGS });
    const [settingsDraft, setSettingsDraft] = useState({
        min_donation: 15000,
        transport_rate: 15000,
        sheet_url: DEFAULT_SHEET_URL,
        qris_image_url: '',
        whatsapp_number: DEFAULT_WHATSAPP_NUMBER
    });
    const [analytics, setAnalytics] = useState(null);
    const [toast, setToast] = useState(null);

    // Filters
    const [filters, setFilters] = useState({
        bulan: 'SEMUA',
        triwulan: 'SEMUA',
        jenis: 'SEMUA',
        metode: 'SEMUA',
        kehadiran: 'SEMUA',
        audit: 'SEMUA',
        search: ''
    });

    // Transport daily month filter & inline note draft
    const [dailyMonthFilter, setDailyMonthFilter] = useState('SEMUA');
    const [dailyStatusFilter, setDailyStatusFilter] = useState('SEMUA');
    const [dailySearch, setDailySearch] = useState('');
    const [noteDrafts, setNoteDrafts] = useState({});

    // Modals
    const [txModalOpen, setTxModalOpen] = useState(false);
    const [editingTx, setEditingTx] = useState(null);
    const [syncModalOpen, setSyncModalOpen] = useState(false);
    const [syncOptions, setSyncOptions] = useState({
        sheetUrl: DEFAULT_SHEET_URL,
        replaceExisting: false,
        syncRulesFromSheet: false
    });

    const fileInputRef = useRef(null);
    const qrisFileInputRef = useRef(null);

    const showToast = (type, message) => {
        setToast({ type, message });
    };

    const fetchYearData = async (year = selectedYear) => {
        setLoading(true);
        const res = await loadDonasiSantriYear(year);
        setStorageMode(res.storageMode);
        setNeedsSqlSetup(Boolean(res.needsSqlSetup));
        setNeedsQrisMigration(Boolean(res.needsQrisMigration));
        setSettings(res.settings);
        setSettingsDraft({
            min_donation: Number(res.settings?.min_donation ?? 15000),
            transport_rate: Number(res.settings?.transport_rate ?? 15000),
            sheet_url: res.settings?.sheet_url || DEFAULT_SHEET_URL,
            qris_image_url: res.settings?.qris_image_url || '',
            whatsapp_number: res.settings?.whatsapp_number || DEFAULT_WHATSAPP_NUMBER
        });
        setSyncOptions((prev) => ({
            ...prev,
            sheetUrl: res.settings?.sheet_url || DEFAULT_SHEET_URL
        }));
        setAnalytics(res.analytics);
        setLoading(false);
    };

    useEffect(() => {
        fetchYearData(selectedYear);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedYear]);

    const filteredResult = useMemo(() => {
        if (!analytics) return { filteredTransactions: [], filteredDaily: [], summary: {} };
        const base = applyGlobalFilters(analytics.transactions, analytics.dailyRecords, filters);
        const auditFiltered =
            filters.audit === 'SEMUA'
                ? base.filteredTransactions
                : base.filteredTransactions.filter((t) =>
                      filters.audit === 'VALID' ? t.isValid : !t.isValid
                  );
        return {
            ...base,
            filteredTransactions: auditFiltered
        };
    }, [analytics, filters]);

    const filteredDailyRows = useMemo(() => {
        if (!analytics) return [];
        const q = dailySearch.trim().toLowerCase();
        return analytics.dailyRecords.filter((d) => {
            if (dailyMonthFilter !== 'SEMUA' && d.bulan_label !== dailyMonthFilter) return false;
            if (dailyStatusFilter !== 'SEMUA' && d.statusKehadiran !== dailyStatusFilter) return false;
            if (q && !`${d.tanggal} ${d.hari} ${d.bulan_label} ${d.catatan}`.toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });
    }, [analytics, dailyMonthFilter, dailyStatusFilter, dailySearch]);

    const dailyFilteredSummary = useMemo(() => {
        const hadir = filteredDailyRows.filter((d) => d.hadir).length;
        const totalRp = filteredDailyRows.reduce((s, d) => s + (d.hadir ? d.tarif : 0), 0);
        return { totalHari: filteredDailyRows.length, hadir, totalRp };
    }, [filteredDailyRows]);

    const handleCopySql = async () => {
        try {
            await navigator.clipboard.writeText(SQL_SETUP_SNIPPET);
            setCopiedSql(true);
            setTimeout(() => setCopiedSql(false), 2500);
        } catch {
            showToast('error', 'Gagal menyalin SQL. Buka file sql/donasi_santri_setup.sql secara manual.');
        }
    };

    const handleSaveSettings = async (e) => {
        e.preventDefault();
        setBusy(true);
        const res = await saveDonasiSantriSettings(
            selectedYear,
            {
                min_donation: Number(settingsDraft.min_donation) || 15000,
                transport_rate: Number(settingsDraft.transport_rate) || 15000,
                sheet_url: settingsDraft.sheet_url,
                qris_image_url: settingsDraft.qris_image_url,
                whatsapp_number: settingsDraft.whatsapp_number,
                updated_by: adminName
            },
            storageMode
        );
        setBusy(false);
        if (res.success) {
            if (res.needsQrisMigration) {
                setNeedsQrisMigration(true);
                showToast('success', 'Aturan disimpan. Jalankan SQL kolom QRIS agar gambar QRIS tersimpan ke semua perangkat warga.');
            } else {
                setNeedsQrisMigration(false);
                showToast('success', 'Pengaturan aturan, QRIS & WhatsApp berhasil disimpan.');
            }
            fetchYearData(selectedYear);
        } else {
            showToast('error', res.error || 'Gagal menyimpan pengaturan.');
        }
    };

    const handleQrisUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const dataUrl = await compressQrisImageFile(file);
            setSettingsDraft((prev) => ({ ...prev, qris_image_url: dataUrl }));
            showToast('success', 'Gambar QRIS siap. Klik "Simpan Pengaturan" untuk menerapkan ke publik.');
        } catch (err) {
            showToast('error', err.message || 'Gagal memproses gambar QRIS.');
        } finally {
            e.target.value = '';
        }
    };

    const handleCopyQrisSql = async () => {
        try {
            await navigator.clipboard.writeText(QRIS_MIGRATION_SNIPPET);
            setCopiedQrisSql(true);
            setTimeout(() => setCopiedQrisSql(false), 2500);
        } catch {
            showToast('error', 'Gagal menyalin SQL. Buka file sql/donasi_santri_qris_migration.sql.');
        }
    };

    const handleSyncGoogleSheet = async (e) => {
        e.preventDefault();
        setBusy(true);
        const res = await syncFromGoogleSheetUrl(syncOptions.sheetUrl, {
            targetYear: selectedYear,
            replaceExisting: syncOptions.replaceExisting,
            syncRulesFromSheet: syncOptions.syncRulesFromSheet,
            storageMode,
            updatedBy: adminName
        });
        setBusy(false);
        if (res.success) {
            setSyncModalOpen(false);
            showToast(
                'success',
                `Sinkronisasi berhasil: ${res.transactionsImported} baris transaksi & ${res.dailyImported} hari transportasi (${res.tahun}).`
            );
            if (res.tahun && res.tahun !== selectedYear) {
                showToast('success', `Sinkronisasi selesai (${res.transactionsImported} baris).`);
            }
            fetchYearData(selectedYear);
        } else {
            showToast('error', res.error || 'Gagal sinkronisasi Google Sheet.');
        }
    };

    const handleUploadExcel = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setBusy(true);
        try {
            const buffer = await file.arrayBuffer();
            const res = await importWorkbookBufferToStore(buffer, {
                targetYear: selectedYear,
                replaceExisting: false,
                syncRulesFromSheet: false,
                sheetUrl: settingsDraft.sheet_url,
                storageMode,
                updatedBy: adminName
            });
            if (res.success) {
                showToast(
                    'success',
                    `Import "${file.name}" sukses: ${res.transactionsImported} transaksi & ${res.dailyImported} hari transportasi.`
                );
                fetchYearData(res.tahun || selectedYear);
            } else {
                showToast('error', res.error || 'Gagal mengimpor file Excel.');
            }
        } catch (err) {
            showToast('error', `Gagal membaca file: ${err.message}`);
        } finally {
            setBusy(false);
            e.target.value = '';
        }
    };

    const handleExportExcel = async () => {
        if (!analytics) return;
        const XLSX = await import('xlsx');
        const wb = buildExportWorkbook(XLSX, analytics);
        XLSX.writeFile(wb, `Donasi-Santri-Musholla-As-Sakinah-${analytics.tahun}.xlsx`);
        showToast('success', 'File Excel berhasil diunduh.');
    };

    const handleDeleteTx = async (tx) => {
        if (!window.confirm(`Hapus transaksi "${tx.nama_donatur_keperluan || tx.jenis_transaksi}"?`)) return;
        setBusy(true);
        const res = await deleteDonasiTransaction(tx.id, storageMode);
        setBusy(false);
        if (res.success) {
            showToast('success', 'Transaksi dihapus.');
            fetchYearData(selectedYear);
        } else {
            showToast('error', res.error || 'Gagal menghapus transaksi.');
        }
    };

    const handleToggleDaily = async (day) => {
        const nextHadir = !day.hadir;
        const transportRate = Number(settings?.transport_rate ?? 15000);
        const catatan = noteDrafts[day.tanggal] !== undefined ? noteDrafts[day.tanggal] : day.catatan;
        const res = await upsertDailyTransport(day, { hadir: nextHadir, catatan }, transportRate, storageMode);
        if (res.success) {
            setAnalytics((prev) => {
                if (!prev) return prev;
                const updatedDaily = prev.dailyRecords.map((d) =>
                    d.tanggal === day.tanggal
                        ? {
                              ...d,
                              hadir: nextHadir,
                              statusKehadiran: nextHadir ? 'Hadir' : 'Tidak Hadir',
                              tarif: nextHadir ? transportRate : 0,
                              catatan
                          }
                        : d
                );
                // Recompute quickly by reloading from updated arrays
                return {
                    ...prev,
                    dailyRecords: updatedDaily
                };
            });
            fetchYearData(selectedYear);
        } else {
            showToast('error', res.error || 'Gagal memperbarui kehadiran.');
        }
    };

    const handleSaveDailyNote = async (day) => {
        const catatan = noteDrafts[day.tanggal] !== undefined ? noteDrafts[day.tanggal] : day.catatan;
        const transportRate = Number(settings?.transport_rate ?? 15000);
        const res = await upsertDailyTransport(day, { hadir: day.hadir, catatan }, transportRate, storageMode);
        if (res.success) {
            showToast('success', `Catatan ${formatDateId(day.tanggal)} disimpan.`);
            fetchYearData(selectedYear);
        } else {
            showToast('error', res.error || 'Gagal menyimpan catatan.');
        }
    };

    const handleSeedCalendar = async () => {
        setBusy(true);
        const res = await seedYearDailyCalendar(selectedYear, storageMode);
        setBusy(false);
        if (res.success) {
            showToast('success', `Kalender ${res.count} hari untuk tahun ${selectedYear} siap.`);
            fetchYearData(selectedYear);
        } else {
            showToast('error', res.error || 'Gagal membuat kalender.');
        }
    };

    if (loading && !analytics) {
        return (
            <div className="dsa-loading">
                <RefreshCw size={24} className="spin" />
                <span>Memuat data Donasi Santri Musholla As-Sakinah...</span>
            </div>
        );
    }

    const kpis = analytics?.kpis || {};
    const dataQuality = analytics?.dataQuality || {};
    const insights = analytics?.insights || [];

    return (
        <div className="dsa-root">
            {needsSqlSetup && (
                <div className="dsa-setup-banner">
                    <div className="dsa-setup-text">
                        <strong>Tabel Supabase Belum Dibuat (Mode Penyimpanan Lokal Sementara)</strong>
                        <p>
                            Jalankan <code>sql/donasi_santri_setup.sql</code> di Supabase SQL Editor agar data
                            tersimpan permanen ke cloud dan otomatis tampil ke publik.
                        </p>
                    </div>
                    <button type="button" className="dsa-btn dsa-btn-amber" onClick={handleCopySql}>
                        {copiedSql ? <Check size={16} /> : <Copy size={16} />}
                        <span>{copiedSql ? 'SQL Disalin!' : 'Salin SQL Setup'}</span>
                    </button>
                </div>
            )}

            {needsQrisMigration && !needsSqlSetup && (
                <div className="dsa-setup-banner">
                    <div className="dsa-setup-text">
                        <strong>Tambahkan Kolom QRIS &amp; WhatsApp di Supabase</strong>
                        <p>
                            Agar gambar QRIS yang diunggah tampil di seluruh HP warga, jalankan SQL singkat di{' '}
                            <code>sql/donasi_santri_qris_migration.sql</code> pada Supabase SQL Editor.
                        </p>
                    </div>
                    <button type="button" className="dsa-btn dsa-btn-amber" onClick={handleCopyQrisSql}>
                        {copiedQrisSql ? <Check size={16} /> : <Copy size={16} />}
                        <span>{copiedQrisSql ? 'SQL Disalin!' : 'Salin SQL QRIS'}</span>
                    </button>
                </div>
            )}

            {toast && (
                <div className={`dsa-toast ${toast.type}`} role="status">
                    <span>{toast.message}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}
                        aria-label="Tutup notifikasi"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Top Action Toolbar */}
            <div className="dsa-toolbar">
                <div className="dsa-title-group">
                    <h2>Donasi Santri Musholla As-Sakinah</h2>
                    <p>
                        Tahun {selectedYear} • Min. Donasi {formatRupiah(settings?.min_donation ?? 15000)} • Tarif
                        Transport {formatRupiah(settings?.transport_rate ?? 15000)}/santri/hari
                        {settings?.last_synced_at && ` • Sync terakhir ${formatDateId(settings.last_synced_at)}`}
                    </p>
                </div>

                <div className="dsa-toolbar-actions">
                    <span
                        className="dsa-year-select"
                        style={{ display: 'inline-flex', alignItems: 'center' }}
                    >
                        Tahun 2027
                    </span>

                    <button
                        type="button"
                        className="dsa-btn dsa-btn-emerald"
                        onClick={() => setSyncModalOpen(true)}
                        disabled={busy}
                    >
                        <RefreshCw size={16} />
                        <span>Sync Google Sheet</span>
                    </button>

                    <button
                        type="button"
                        className="dsa-btn dsa-btn-slate"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={busy}
                    >
                        <Upload size={16} />
                        <span>Import Excel</span>
                    </button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={handleUploadExcel}
                        style={{ display: 'none' }}
                    />

                    <button
                        type="button"
                        className="dsa-btn dsa-btn-slate"
                        onClick={handleExportExcel}
                        disabled={!analytics}
                    >
                        <Download size={16} />
                        <span>Export Excel</span>
                    </button>

                    <Link to="/donasi-santri" target="_blank" rel="noopener noreferrer" className="dsa-btn dsa-btn-slate">
                        <ExternalLink size={16} />
                        <span>Halaman Publik</span>
                    </Link>
                </div>
            </div>

            {/* Sub-Navigation */}
            <div className="dsa-subtabs" role="tablist">
                <button
                    type="button"
                    role="tab"
                    aria-selected={subTab === 'overview'}
                    className={`dsa-subtab ${subTab === 'overview' ? 'active' : ''}`}
                    onClick={() => setSubTab('overview')}
                >
                    <BarChart3 size={17} />
                    <span>Ringkasan &amp; Audit</span>
                    {kpis.barisPerluDiperiksa > 0 && (
                        <span className="dsa-badge-count warn">{kpis.barisPerluDiperiksa}</span>
                    )}
                </button>

                <button
                    type="button"
                    role="tab"
                    aria-selected={subTab === 'transaksi'}
                    className={`dsa-subtab ${subTab === 'transaksi' ? 'active' : ''}`}
                    onClick={() => setSubTab('transaksi')}
                >
                    <Receipt size={17} />
                    <span>Kelola Transaksi</span>
                    <span className="dsa-badge-count">{kpis.jumlahTransaksi || 0}</span>
                </button>

                <button
                    type="button"
                    role="tab"
                    aria-selected={subTab === 'transportasi'}
                    className={`dsa-subtab ${subTab === 'transportasi' ? 'active' : ''}`}
                    onClick={() => setSubTab('transportasi')}
                >
                    <Calendar size={17} />
                    <span>Transportasi Harian</span>
                    <span className="dsa-badge-count">{kpis.hariHadirTotal || 0} hadir</span>
                </button>

                <button
                    type="button"
                    role="tab"
                    aria-selected={subTab === 'rekap'}
                    className={`dsa-subtab ${subTab === 'rekap' ? 'active' : ''}`}
                    onClick={() => setSubTab('rekap')}
                >
                    <Users size={17} />
                    <span>Rekap, Triwulan &amp; Donatur</span>
                    <span className="dsa-badge-count">{analytics?.donors?.length || 0}</span>
                </button>
            </div>

            {/* TAB 1: RINGKASAN & AUDIT */}
            {subTab === 'overview' && (
                <>
                    <div className="dsa-kpi-grid">
                        <div className="dsa-kpi-card">
                            <span className="dsa-kpi-label">Total Uang Masuk</span>
                            <span className="dsa-kpi-val emerald">{formatRupiah(kpis.totalUangMasuk)}</span>
                            <span className="dsa-kpi-sub">Donasi Transfer &amp; Cash</span>
                        </div>
                        <div className="dsa-kpi-card">
                            <span className="dsa-kpi-label">Total Uang Keluar</span>
                            <span className="dsa-kpi-val rose">{formatRupiah(kpis.totalUangKeluar)}</span>
                            <span className="dsa-kpi-sub">
                                Transaksi + Transport ({formatRupiah(kpis.totalTransportHarian)})
                            </span>
                        </div>
                        <div className="dsa-kpi-card">
                            <span className="dsa-kpi-label">Saldo Akhir Kas</span>
                            <span className={`dsa-kpi-val ${kpis.saldoAkhirKas >= 0 ? 'emerald' : 'rose'}`}>
                                {formatRupiah(kpis.saldoAkhirKas)}
                            </span>
                            <span className="dsa-kpi-sub">Status: {kpis.statusKas}</span>
                        </div>
                        <div className="dsa-kpi-card">
                            <span className="dsa-kpi-label">Jumlah Transaksi</span>
                            <span className="dsa-kpi-val sky">{kpis.jumlahTransaksi}</span>
                            <span className="dsa-kpi-sub">Baris tercatat di Transaksi {selectedYear}</span>
                        </div>

                        <div className="dsa-kpi-card">
                            <span className="dsa-kpi-label">Hari-Santri Terbayar</span>
                            <span className="dsa-kpi-val">{kpis.totalHariSantriTerbayar}</span>
                            <span className="dsa-kpi-sub">
                                Seharusnya: {formatRupiah(kpis.totalPengeluaranSeharusnya)}
                            </span>
                        </div>
                        <div className="dsa-kpi-card">
                            <span className="dsa-kpi-label">Kehadiran Santri</span>
                            <span className="dsa-kpi-val emerald">{kpis.hariHadirTotal} hari</span>
                            <span className="dsa-kpi-sub">
                                Dari {kpis.totalHariTercatat} hari ({(kpis.kehadiranPct || 0).toFixed(1)}%)
                            </span>
                        </div>
                        <div className="dsa-kpi-card">
                            <span className="dsa-kpi-label">Total Transportasi Harian</span>
                            <span className="dsa-kpi-val">{formatRupiah(kpis.totalTransportHarian)}</span>
                            <span className="dsa-kpi-sub">
                                Tarif {formatRupiah(settings?.transport_rate ?? 15000)}/santri/hari
                            </span>
                        </div>
                        <div className={`dsa-kpi-card ${kpis.barisPerluDiperiksa > 0 ? 'is-warn' : ''}`}>
                            <span className="dsa-kpi-label">Baris Perlu Diperiksa</span>
                            <span className={`dsa-kpi-val ${kpis.barisPerluDiperiksa > 0 ? 'amber' : 'emerald'}`}>
                                {kpis.barisPerluDiperiksa}
                            </span>
                            <span className="dsa-kpi-sub">
                                {kpis.barisPerluDiperiksa === 0
                                    ? 'Semua data valid 100%'
                                    : 'Cek tab Kelola Transaksi'}
                            </span>
                        </div>
                    </div>

                    <div className="dsa-two-col">
                        <section className="dsa-panel">
                            <div className="dsa-panel-head">
                                <h3>
                                    <AlertTriangle size={18} />
                                    <span>Pemantauan Kualitas Data (Audit)</span>
                                </h3>
                                <span className={`dsa-pill ${dataQuality.barisPerluDiperiksa === 0 ? 'ok' : 'warn'}`}>
                                    {dataQuality.barisPerluDiperiksa === 0 ? 'VALID 100%' : 'PERLU PERHATIAN'}
                                </span>
                            </div>
                            <div className="dsa-kv-list">
                                <div className="dsa-kv-row">
                                    <span>Total Baris Transaksi</span>
                                    <strong>{dataQuality.totalBarisTransaksi}</strong>
                                </div>
                                <div className="dsa-kv-row">
                                    <span>Transaksi Tanpa Tanggal</span>
                                    <strong>{dataQuality.tanpaTanggal}</strong>
                                </div>
                                <div className="dsa-kv-row">
                                    <span>Transaksi Tanpa Nominal</span>
                                    <strong>{dataQuality.tanpaNominal}</strong>
                                </div>
                                <div className="dsa-kv-row">
                                    <span>Transaksi Tanpa Nama/Keperluan</span>
                                    <strong>{dataQuality.tanpaNama}</strong>
                                </div>
                                <div className="dsa-kv-row">
                                    <span>Kelengkapan Data Transaksi</span>
                                    <strong>{(dataQuality.kelengkapanPct ?? 100).toFixed(1)}%</strong>
                                </div>
                                <div className="dsa-kv-row">
                                    <span>Total Hari Tercatat (Transport)</span>
                                    <strong>{dataQuality.totalHariTercatat} hari</strong>
                                </div>
                            </div>
                        </section>

                        <section className="dsa-panel">
                            <div className="dsa-panel-head">
                                <h3>
                                    <BarChart3 size={18} />
                                    <span>Insight &amp; Analisis Otomatis</span>
                                </h3>
                            </div>
                            <div className="dsa-kv-list">
                                {insights.map((item) => (
                                    <div key={item.topic} className="dsa-kv-row">
                                        <span>{item.topic}</span>
                                        <strong>{item.text}</strong>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>

                    {/* Settings Form */}
                    <section className="dsa-panel">
                        <div className="dsa-panel-head">
                            <h3>
                                <SlidersHorizontal size={18} />
                                <span>Parameter Aturan, QRIS, WhatsApp &amp; Google Sheet ({selectedYear})</span>
                            </h3>
                        </div>
                        <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div className="dsa-form-row">
                                <div className="dsa-field">
                                    <label>Minimal Iuran Donasi Masuk (Rp)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="1000"
                                        className="dsa-input"
                                        value={settingsDraft.min_donation}
                                        onChange={(e) =>
                                            setSettingsDraft({ ...settingsDraft, min_donation: e.target.value })
                                        }
                                        required
                                    />
                                </div>
                                <div className="dsa-field">
                                    <label>Tarif Transportasi Santri per Hari (Rp)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="1000"
                                        className="dsa-input"
                                        value={settingsDraft.transport_rate}
                                        onChange={(e) =>
                                            setSettingsDraft({ ...settingsDraft, transport_rate: e.target.value })
                                        }
                                        required
                                    />
                                </div>
                            </div>

                            <div className="dsa-form-row">
                                <div className="dsa-field">
                                    <label>Nomor WhatsApp Konfirmasi (Pak Ardy)</label>
                                    <input
                                        type="text"
                                        className="dsa-input"
                                        placeholder="085247515122 atau 6285247515122"
                                        value={settingsDraft.whatsapp_number}
                                        onChange={(e) =>
                                            setSettingsDraft({ ...settingsDraft, whatsapp_number: e.target.value })
                                        }
                                        required
                                    />
                                </div>
                                <div className="dsa-field">
                                    <label>URL Google Sheet Sumber (Akses Publik)</label>
                                    <input
                                        type="url"
                                        className="dsa-input"
                                        value={settingsDraft.sheet_url}
                                        onChange={(e) =>
                                            setSettingsDraft({ ...settingsDraft, sheet_url: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div className="dsa-field">
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <QrCode size={15} />
                                    <span>Gambar QRIS Donasi Santri (Tampil di Halaman Publik saat diklik warga)</span>
                                </label>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                                    <button
                                        type="button"
                                        className="dsa-btn dsa-btn-slate"
                                        onClick={() => qrisFileInputRef.current?.click()}
                                    >
                                        <ImagePlus size={16} />
                                        <span>Upload Gambar QRIS</span>
                                    </button>
                                    <input
                                        ref={qrisFileInputRef}
                                        type="file"
                                        accept="image/*"
                                        onChange={handleQrisUpload}
                                        style={{ display: 'none' }}
                                    />
                                    {settingsDraft.qris_image_url && (
                                        <button
                                            type="button"
                                            className="dsa-btn dsa-btn-danger"
                                            onClick={() => setSettingsDraft({ ...settingsDraft, qris_image_url: '' })}
                                        >
                                            <Trash2 size={15} />
                                            <span>Hapus QRIS</span>
                                        </button>
                                    )}
                                </div>
                                <input
                                    type="text"
                                    className="dsa-input"
                                    style={{ marginTop: '0.4rem' }}
                                    placeholder="Atau tempel URL gambar QRIS (opsional)"
                                    value={settingsDraft.qris_image_url}
                                    onChange={(e) =>
                                        setSettingsDraft({ ...settingsDraft, qris_image_url: e.target.value })
                                    }
                                />
                                {settingsDraft.qris_image_url && (
                                    <div
                                        style={{
                                            marginTop: '0.65rem',
                                            background: '#ffffff',
                                            padding: '0.75rem',
                                            borderRadius: '0.75rem',
                                            width: 'fit-content',
                                            maxWidth: '220px'
                                        }}
                                    >
                                        <img
                                            src={settingsDraft.qris_image_url}
                                            alt="Pratinjau QRIS"
                                            style={{ display: 'block', width: '100%', height: 'auto', borderRadius: '0.4rem' }}
                                        />
                                    </div>
                                )}
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                <button type="submit" className="dsa-btn dsa-btn-emerald" disabled={busy}>
                                    <Save size={16} />
                                    <span>Simpan Pengaturan</span>
                                </button>
                            </div>
                        </form>
                    </section>
                </>
            )}

            {/* TAB 2: KELOLA TRANSAKSI */}
            {subTab === 'transaksi' && (
                <section className="dsa-panel">
                    <div className="dsa-panel-head">
                        <h3>
                            <Receipt size={18} />
                            <span>Daftar Transaksi {selectedYear}</span>
                        </h3>
                        <button
                            type="button"
                            className="dsa-btn dsa-btn-emerald"
                            onClick={() => {
                                setEditingTx(null);
                                setTxModalOpen(true);
                            }}
                        >
                            <Plus size={16} />
                            <span>Tambah Transaksi</span>
                        </button>
                    </div>

                    {/* Global Interactive Filter */}
                    <div className="dsa-filter-grid">
                        <div className="dsa-field">
                            <label>Bulan</label>
                            <select
                                className="dsa-select"
                                value={filters.bulan}
                                onChange={(e) => setFilters({ ...filters, bulan: e.target.value })}
                            >
                                {(analytics?.monthOptions || ['SEMUA']).map((m) => (
                                    <option key={m} value={m}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="dsa-field">
                            <label>Triwulan</label>
                            <select
                                className="dsa-select"
                                value={filters.triwulan}
                                onChange={(e) => setFilters({ ...filters, triwulan: e.target.value })}
                            >
                                <option value="SEMUA">SEMUA</option>
                                {QUARTER_LABELS.map((q) => (
                                    <option key={q} value={q}>
                                        {q}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="dsa-field">
                            <label>Jenis</label>
                            <select
                                className="dsa-select"
                                value={filters.jenis}
                                onChange={(e) => setFilters({ ...filters, jenis: e.target.value })}
                            >
                                <option value="SEMUA">SEMUA</option>
                                {TRANSACTION_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="dsa-field">
                            <label>Metode</label>
                            <select
                                className="dsa-select"
                                value={filters.metode}
                                onChange={(e) => setFilters({ ...filters, metode: e.target.value })}
                            >
                                <option value="SEMUA">SEMUA</option>
                                {PAYMENT_METHODS.map((m) => (
                                    <option key={m} value={m}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="dsa-field">
                            <label>Audit</label>
                            <select
                                className="dsa-select"
                                value={filters.audit}
                                onChange={(e) => setFilters({ ...filters, audit: e.target.value })}
                            >
                                <option value="SEMUA">SEMUA</option>
                                <option value="VALID">OK (Sesuai)</option>
                                <option value="INVALID">Perlu Diperiksa</option>
                            </select>
                        </div>
                        <div className="dsa-field">
                            <label>Cari Donatur / Ket.</label>
                            <input
                                type="text"
                                className="dsa-input"
                                placeholder="Cari nama..."
                                value={filters.search}
                                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="dsa-filter-summary">
                        <span>
                            Baris tampil: <strong>{filteredResult.filteredTransactions.length}</strong>
                        </span>
                        <span>
                            Donasi Masuk Terfilter:{' '}
                            <strong style={{ color: '#34d399' }}>
                                {formatRupiah(filteredResult.summary?.donasiMasuk || 0)}
                            </strong>
                        </span>
                        <span>
                            Pengeluaran Transaksi:{' '}
                            <strong style={{ color: '#fb7185' }}>
                                {formatRupiah(filteredResult.summary?.pengeluaranTx || 0)}
                            </strong>
                        </span>
                    </div>

                    {/* Desktop Table */}
                    <div className="dsa-table-wrap dsa-desktop-only" style={{ marginTop: '1rem' }}>
                        <table className="dsa-table">
                            <thead>
                                <tr>
                                    <th>Tanggal</th>
                                    <th>Jenis</th>
                                    <th>Nama Donatur / Keperluan</th>
                                    <th>Metode</th>
                                    <th className="dsa-num">Santri×Hari</th>
                                    <th className="dsa-num">Nominal</th>
                                    <th>Status Cek</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredResult.filteredTransactions.length === 0 ? (
                                    <tr>
                                        <td colSpan="8" style={{ textAlign: 'center', color: '#94a3b8', padding: '2rem' }}>
                                            Belum ada transaksi yang sesuai filter.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredResult.filteredTransactions.map((tx) => (
                                        <tr key={tx.id}>
                                            <td style={{ whiteSpace: 'nowrap' }}>
                                                <div>{formatDateId(tx.tanggal)}</div>
                                                <small style={{ color: '#94a3b8' }}>{tx.bulan_label || '-'}</small>
                                            </td>
                                            <td>
                                                <span
                                                    className={`dsa-pill ${
                                                        isExpenseType(tx.jenis_transaksi) ? 'expense' : 'income'
                                                    }`}
                                                >
                                                    {tx.jenis_transaksi}
                                                </span>
                                            </td>
                                            <td>
                                                <strong>{tx.nama_donatur_keperluan || '(Belum diisi)'}</strong>
                                                {tx.keterangan && (
                                                    <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                                                        {tx.keterangan}
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                <span
                                                    className={`dsa-pill ${
                                                        tx.metode_bayar === 'Transfer' ? 'transfer' : 'cash'
                                                    }`}
                                                >
                                                    {tx.metode_bayar}
                                                </span>
                                            </td>
                                            <td className="dsa-num">
                                                {isExpenseType(tx.jenis_transaksi)
                                                    ? `${tx.jml_santri} × ${tx.jml_hari}`
                                                    : '-'}
                                            </td>
                                            <td className="dsa-num">
                                                <strong>{formatRupiah(tx.nominal)}</strong>
                                            </td>
                                            <td>
                                                <span className={`dsa-pill ${tx.isValid ? 'ok' : 'warn'}`}>
                                                    {tx.isValid ? (
                                                        <CheckCircle2 size={13} />
                                                    ) : (
                                                        <AlertTriangle size={13} />
                                                    )}
                                                    {tx.statusCek}
                                                </span>
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                                    <button
                                                        type="button"
                                                        className="btn-icon edit"
                                                        onClick={() => {
                                                            setEditingTx(tx);
                                                            setTxModalOpen(true);
                                                        }}
                                                        title="Edit transaksi"
                                                    >
                                                        <Edit2 size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn-icon delete"
                                                        onClick={() => handleDeleteTx(tx)}
                                                        title="Hapus transaksi"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="dsa-mobile-cards" style={{ marginTop: '1rem' }}>
                        {filteredResult.filteredTransactions.map((tx) => (
                            <div key={tx.id} className="dsa-mobile-card">
                                <div className="dsa-mobile-card-top">
                                    <div>
                                        <strong>{tx.nama_donatur_keperluan || '(Tanpa Nama)'}</strong>
                                        <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                                            {formatDateId(tx.tanggal)} • {tx.metode_bayar}
                                        </div>
                                    </div>
                                    <span
                                        className={`dsa-pill ${
                                            isExpenseType(tx.jenis_transaksi) ? 'expense' : 'income'
                                        }`}
                                    >
                                        {tx.jenis_transaksi}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <strong style={{ fontSize: '1.05rem', color: '#ffffff' }}>
                                        {formatRupiah(tx.nominal)}
                                    </strong>
                                    <span className={`dsa-pill ${tx.isValid ? 'ok' : 'warn'}`}>{tx.statusCek}</span>
                                </div>
                                {tx.keterangan && (
                                    <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>{tx.keterangan}</p>
                                )}
                                <div className="dsa-mobile-card-actions">
                                    <button
                                        type="button"
                                        className="dsa-btn dsa-btn-slate"
                                        onClick={() => {
                                            setEditingTx(tx);
                                            setTxModalOpen(true);
                                        }}
                                    >
                                        <Edit2 size={14} />
                                        <span>Edit</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="dsa-btn dsa-btn-danger"
                                        onClick={() => handleDeleteTx(tx)}
                                    >
                                        <Trash2 size={14} />
                                        <span>Hapus</span>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* TAB 3: TRANSPORTASI HARIAN */}
            {subTab === 'transportasi' && (
                <section className="dsa-panel">
                    <div className="dsa-panel-head">
                        <h3>
                            <Calendar size={18} />
                            <span>Checklist Transportasi Harian Santri ({selectedYear})</span>
                        </h3>
                        <button
                            type="button"
                            className="dsa-btn dsa-btn-slate"
                            onClick={handleSeedCalendar}
                            disabled={busy}
                        >
                            <FileSpreadsheet size={16} />
                            <span>Simpan Kalender 365 Hari ke DB</span>
                        </button>
                    </div>

                    <div className="dsa-filter-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                        <div className="dsa-field">
                            <label>Filter Bulan</label>
                            <select
                                className="dsa-select"
                                value={dailyMonthFilter}
                                onChange={(e) => setDailyMonthFilter(e.target.value)}
                            >
                                {(analytics?.monthOptions || ['SEMUA']).map((m) => (
                                    <option key={m} value={m}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="dsa-field">
                            <label>Status Kehadiran</label>
                            <select
                                className="dsa-select"
                                value={dailyStatusFilter}
                                onChange={(e) => setDailyStatusFilter(e.target.value)}
                            >
                                <option value="SEMUA">SEMUA</option>
                                <option value="Hadir">Hadir</option>
                                <option value="Tidak Hadir">Tidak Hadir</option>
                            </select>
                        </div>
                        <div className="dsa-field">
                            <label>Cari Tanggal / Hari / Catatan</label>
                            <input
                                type="text"
                                className="dsa-input"
                                placeholder="Contoh: Jumat atau catatan..."
                                value={dailySearch}
                                onChange={(e) => setDailySearch(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="dsa-filter-summary">
                        <span>
                            Hari tampil: <strong>{dailyFilteredSummary.totalHari}</strong>
                        </span>
                        <span>
                            Santri Hadir: <strong style={{ color: '#34d399' }}>{dailyFilteredSummary.hadir} hari</strong>
                        </span>
                        <span>
                            Total Uang Transport:{' '}
                            <strong style={{ color: '#fbbf24' }}>{formatRupiah(dailyFilteredSummary.totalRp)}</strong>
                        </span>
                    </div>

                    <div className="dsa-table-wrap" style={{ marginTop: '1rem', maxHeight: '560px', overflowY: 'auto' }}>
                        <table className="dsa-table">
                            <thead>
                                <tr>
                                    <th>Tanggal</th>
                                    <th>Hari</th>
                                    <th>Kehadiran (Klik Toggle)</th>
                                    <th className="dsa-num">Uang Transport</th>
                                    <th>Catatan</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredDailyRows.map((day) => {
                                    const draftNote =
                                        noteDrafts[day.tanggal] !== undefined ? noteDrafts[day.tanggal] : day.catatan || '';
                                    return (
                                        <tr key={day.tanggal}>
                                            <td style={{ whiteSpace: 'nowrap' }}>{formatDateId(day.tanggal)}</td>
                                            <td>{day.hari}</td>
                                            <td>
                                                <button
                                                    type="button"
                                                    className={`dsa-toggle-btn ${day.hadir ? 'is-hadir' : ''}`}
                                                    onClick={() => handleToggleDaily(day)}
                                                >
                                                    {day.hadir ? <CheckCircle2 size={15} /> : <X size={15} />}
                                                    <span>{day.statusKehadiran}</span>
                                                </button>
                                            </td>
                                            <td className="dsa-num">
                                                <strong>{formatRupiah(day.tarif)}</strong>
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: '0.4rem', minWidth: '180px' }}>
                                                    <input
                                                        type="text"
                                                        className="dsa-input"
                                                        style={{ minHeight: '34px', padding: '0.35rem 0.6rem' }}
                                                        placeholder="Tambah catatan..."
                                                        value={draftNote}
                                                        onChange={(e) =>
                                                            setNoteDrafts((prev) => ({
                                                                ...prev,
                                                                [day.tanggal]: e.target.value
                                                            }))
                                                        }
                                                    />
                                                    {noteDrafts[day.tanggal] !== undefined &&
                                                        noteDrafts[day.tanggal] !== (day.catatan || '') && (
                                                            <button
                                                                type="button"
                                                                className="dsa-btn dsa-btn-emerald"
                                                                style={{ minHeight: '34px', padding: '0.35rem 0.65rem' }}
                                                                onClick={() => handleSaveDailyNote(day)}
                                                            >
                                                                <Save size={14} />
                                                            </button>
                                                        )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* TAB 4: REKAP, TRIWULAN & DONATUR */}
            {subTab === 'rekap' && (
                <>
                    <div className="dsa-two-col">
                        {/* Quarterly */}
                        <section className="dsa-panel">
                            <div className="dsa-panel-head">
                                <h3>Analisis Antartriwulan (Q1–Q4 {selectedYear})</h3>
                            </div>
                            <div className="dsa-table-wrap">
                                <table className="dsa-table">
                                    <thead>
                                        <tr>
                                            <th>Triwulan</th>
                                            <th className="dsa-num">Masuk</th>
                                            <th className="dsa-num">Keluar</th>
                                            <th className="dsa-num">Saldo</th>
                                            <th className="dsa-num">Hadir</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {analytics?.quarterly?.map((q) => (
                                            <tr key={q.triwulan}>
                                                <td><strong>{q.triwulan}</strong></td>
                                                <td className="dsa-num">{formatRupiah(q.uangMasuk)}</td>
                                                <td className="dsa-num">{formatRupiah(q.uangKeluar)}</td>
                                                <td className="dsa-num">{formatRupiah(q.saldoBersih)}</td>
                                                <td className="dsa-num">{q.hariHadir}</td>
                                                <td>
                                                    <span className={`dsa-pill ${q.saldoBersih >= 0 ? 'ok' : 'warn'}`}>
                                                        {q.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        {/* Payment Method */}
                        <section className="dsa-panel">
                            <div className="dsa-panel-head">
                                <h3>Distribusi Metode Bayar</h3>
                            </div>
                            <div className="dsa-table-wrap">
                                <table className="dsa-table">
                                    <thead>
                                        <tr>
                                            <th>Metode</th>
                                            <th className="dsa-num">Total Donasi</th>
                                            <th className="dsa-num">Persentase</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {analytics?.paymentMethods?.map((pm) => (
                                            <tr key={pm.metode}>
                                                <td><strong>{pm.metode}</strong></td>
                                                <td className="dsa-num">{formatRupiah(pm.total)}</td>
                                                <td className="dsa-num">{pm.persentase.toFixed(1)}%</td>
                                                <td>{pm.keterangan}</td>
                                            </tr>
                                        ))}
                                        <tr className="is-total">
                                            <td>Total</td>
                                            <td className="dsa-num">{formatRupiah(kpis.totalUangMasuk)}</td>
                                            <td className="dsa-num">{kpis.totalUangMasuk > 0 ? '100.0%' : '0.0%'}</td>
                                            <td>Tahun {selectedYear}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </div>

                    {/* Monthly Rekap */}
                    <section className="dsa-panel">
                        <div className="dsa-panel-head">
                            <h3>Rekapitulasi Bulanan ({selectedYear})</h3>
                        </div>
                        <div className="dsa-table-wrap">
                            <table className="dsa-table">
                                <thead>
                                    <tr>
                                        <th>Bulan</th>
                                        <th className="dsa-num">Uang Masuk</th>
                                        <th className="dsa-num">Uang Keluar</th>
                                        <th className="dsa-num">Transport Harian</th>
                                        <th className="dsa-num">Saldo Bersih</th>
                                        <th className="dsa-num">Saldo Kumulatif</th>
                                        <th className="dsa-num">Hari Hadir</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {analytics?.monthly?.map((m) => (
                                        <tr key={m.bulan}>
                                            <td><strong>{m.bulan}</strong></td>
                                            <td className="dsa-num">{formatRupiah(m.uangMasuk)}</td>
                                            <td className="dsa-num">{formatRupiah(m.uangKeluar)}</td>
                                            <td className="dsa-num">{formatRupiah(m.transportHarian)}</td>
                                            <td className="dsa-num">{formatRupiah(m.saldoBersih)}</td>
                                            <td className="dsa-num">{formatRupiah(m.saldoKumulatif)}</td>
                                            <td className="dsa-num">{m.hariHadir}</td>
                                        </tr>
                                    ))}
                                    <tr className="is-total">
                                        <td>Total {selectedYear}</td>
                                        <td className="dsa-num">{formatRupiah(kpis.totalUangMasuk)}</td>
                                        <td className="dsa-num">{formatRupiah(kpis.totalUangKeluar)}</td>
                                        <td className="dsa-num">{formatRupiah(kpis.totalTransportHarian)}</td>
                                        <td className="dsa-num">{formatRupiah(kpis.saldoAkhirKas)}</td>
                                        <td className="dsa-num">{formatRupiah(kpis.saldoAkhirKas)}</td>
                                        <td className="dsa-num">{kpis.hariHadirTotal}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* Full Donor List */}
                    <section className="dsa-panel">
                        <div className="dsa-panel-head">
                            <h3>Daftar Lengkap Donatur ({analytics?.donors?.length || 0} Donatur)</h3>
                        </div>
                        <div className="dsa-table-wrap">
                            <table className="dsa-table">
                                <thead>
                                    <tr>
                                        <th>#</th>
                                        <th>Nama Donatur</th>
                                        <th className="dsa-num">Jumlah Donasi</th>
                                        <th className="dsa-num">Total Sumbangan</th>
                                        <th>Terakhir Donasi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(analytics?.donors || []).length === 0 ? (
                                        <tr>
                                            <td colSpan="5" style={{ textAlign: 'center', color: '#94a3b8', padding: '1.5rem' }}>
                                                Belum ada data donatur tercatat.
                                            </td>
                                        </tr>
                                    ) : (
                                        analytics.donors.map((d, idx) => (
                                            <tr key={d.nama}>
                                                <td>{idx + 1}</td>
                                                <td><strong>{d.nama}</strong></td>
                                                <td className="dsa-num">{d.jumlahTransaksi}×</td>
                                                <td className="dsa-num"><strong>{formatRupiah(d.totalSumbangan)}</strong></td>
                                                <td>{formatDateId(d.lastTanggal)}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </>
            )}

            {/* Modal: Add / Edit Transaction */}
            {txModalOpen && (
                <TransactionModal
                    initialData={editingTx}
                    selectedYear={selectedYear}
                    transportRate={Number(settings?.transport_rate ?? 15000)}
                    onClose={() => {
                        setTxModalOpen(false);
                        setEditingTx(null);
                    }}
                    onSave={async (payload) => {
                        setBusy(true);
                        const res = editingTx
                            ? await updateDonasiTransaction(editingTx.id, payload, storageMode)
                            : await createDonasiTransaction(payload, storageMode);
                        setBusy(false);
                        if (res.success) {
                            setTxModalOpen(false);
                            setEditingTx(null);
                            showToast('success', editingTx ? 'Transaksi diperbarui.' : 'Transaksi ditambahkan.');
                            fetchYearData(selectedYear);
                        } else {
                            showToast('error', res.error || 'Gagal menyimpan transaksi.');
                        }
                    }}
                />
            )}

            {/* Modal: Sync Google Sheet */}
            {syncModalOpen && (
                <div className="dsa-modal-overlay" onClick={() => setSyncModalOpen(false)}>
                    <div className="dsa-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="dsa-modal-head">
                            <h3>Sync Langsung dari Google Sheet</h3>
                            <button
                                type="button"
                                className="modal-close"
                                onClick={() => setSyncModalOpen(false)}
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <form className="dsa-modal-body" onSubmit={handleSyncGoogleSheet}>
                            <div className="dsa-field">
                                <label>URL Google Sheet</label>
                                <input
                                    type="url"
                                    className="dsa-input"
                                    value={syncOptions.sheetUrl}
                                    onChange={(e) =>
                                        setSyncOptions({ ...syncOptions, sheetUrl: e.target.value })
                                    }
                                    required
                                />
                            </div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: '#cbd5e1' }}>
                                <input
                                    type="checkbox"
                                    checked={syncOptions.replaceExisting}
                                    onChange={(e) =>
                                        setSyncOptions({ ...syncOptions, replaceExisting: e.target.checked })
                                    }
                                />
                                <span>Hapus transaksi lama tahun {selectedYear} sebelum impor ulang</span>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: '#cbd5e1' }}>
                                <input
                                    type="checkbox"
                                    checked={syncOptions.syncRulesFromSheet}
                                    onChange={(e) =>
                                        setSyncOptions({ ...syncOptions, syncRulesFromSheet: e.target.checked })
                                    }
                                />
                                <span>Ikuti nominal aturan dari sheet (biarkan nonaktif agar tetap Rp 15.000)</span>
                            </label>
                            <div className="dsa-modal-foot">
                                <button
                                    type="button"
                                    className="dsa-btn dsa-btn-slate"
                                    onClick={() => setSyncModalOpen(false)}
                                >
                                    Batal
                                </button>
                                <button type="submit" className="dsa-btn dsa-btn-emerald" disabled={busy}>
                                    <RefreshCw size={16} />
                                    <span>{busy ? 'Menyinkronkan...' : 'Mulai Sync'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

function TransactionModal({ initialData, selectedYear, transportRate, onClose, onSave }) {
    const defaultDate = `${selectedYear}-01-01`;
    const [form, setForm] = useState({
        tanggal: initialData?.tanggal || defaultDate,
        jenis_transaksi: initialData?.jenis_transaksi || 'Donasi Masuk',
        nama_donatur_keperluan: initialData?.nama_donatur_keperluan || '',
        metode_bayar: initialData?.metode_bayar || 'Transfer',
        jml_santri: initialData?.jml_santri || 0,
        jml_hari: initialData?.jml_hari || 0,
        nominal: initialData?.nominal || '',
        keterangan: initialData?.keterangan || ''
    });

    const isExpense = isExpenseType(form.jenis_transaksi);
    const autoTransportNominal =
        (Number(form.jml_santri) || 0) * (Number(form.jml_hari) || 0) * transportRate;

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave({
            ...form,
            tahun: form.tanggal ? Number(form.tanggal.slice(0, 4)) : selectedYear,
            bulan_label: getMonthLabelFromDate(form.tanggal),
            jml_santri: isExpense ? Number(form.jml_santri) || 0 : 0,
            jml_hari: isExpense ? Number(form.jml_hari) || 0 : 0,
            nominal: Number(form.nominal) || 0
        });
    };

    return (
        <div className="dsa-modal-overlay" onClick={onClose}>
            <div className="dsa-modal" onClick={(e) => e.stopPropagation()}>
                <div className="dsa-modal-head">
                    <h3>{initialData ? 'Edit Transaksi' : 'Tambah Transaksi Baru'}</h3>
                    <button type="button" className="modal-close" onClick={onClose}>
                        <X size={18} />
                    </button>
                </div>
                <form className="dsa-modal-body" onSubmit={handleSubmit}>
                    <div className="dsa-form-row">
                        <div className="dsa-field">
                            <label>Tanggal</label>
                            <input
                                type="date"
                                className="dsa-input"
                                value={form.tanggal || ''}
                                onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                            />
                        </div>
                        <div className="dsa-field">
                            <label>Jenis Transaksi</label>
                            <select
                                className="dsa-select"
                                value={form.jenis_transaksi}
                                onChange={(e) => setForm({ ...form, jenis_transaksi: e.target.value })}
                            >
                                {TRANSACTION_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="dsa-field">
                        <label>{isExpense ? 'Keperluan Pengeluaran' : 'Nama Donatur'}</label>
                        <input
                            type="text"
                            className="dsa-input"
                            placeholder={isExpense ? 'Contoh: Transportasi Santri Pekan 1' : 'Contoh: Bapak Ahmad (Blok A1)'}
                            value={form.nama_donatur_keperluan}
                            onChange={(e) => setForm({ ...form, nama_donatur_keperluan: e.target.value })}
                        />
                    </div>

                    <div className="dsa-form-row">
                        <div className="dsa-field">
                            <label>Metode Bayar</label>
                            <select
                                className="dsa-select"
                                value={form.metode_bayar}
                                onChange={(e) => setForm({ ...form, metode_bayar: e.target.value })}
                            >
                                {PAYMENT_METHODS.map((m) => (
                                    <option key={m} value={m}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="dsa-field">
                            <label>Nominal (Rp)</label>
                            <input
                                type="number"
                                min="0"
                                step="500"
                                className="dsa-input"
                                placeholder="Minimal 15000 untuk donasi"
                                value={form.nominal}
                                onChange={(e) => setForm({ ...form, nominal: e.target.value })}
                            />
                        </div>
                    </div>

                    {isExpense && (
                        <div className="dsa-form-row">
                            <div className="dsa-field">
                                <label>Jumlah Santri</label>
                                <input
                                    type="number"
                                    min="0"
                                    className="dsa-input"
                                    value={form.jml_santri}
                                    onChange={(e) => setForm({ ...form, jml_santri: e.target.value })}
                                />
                            </div>
                            <div className="dsa-field">
                                <label>Jumlah Hari</label>
                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                    <input
                                        type="number"
                                        min="0"
                                        className="dsa-input"
                                        value={form.jml_hari}
                                        onChange={(e) => setForm({ ...form, jml_hari: e.target.value })}
                                    />
                                    {autoTransportNominal > 0 && (
                                        <button
                                            type="button"
                                            className="dsa-btn dsa-btn-amber"
                                            onClick={() => setForm({ ...form, nominal: autoTransportNominal })}
                                            title={`Set nominal ${formatRupiah(autoTransportNominal)}`}
                                        >
                                            Isi {formatRupiah(autoTransportNominal)}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="dsa-field">
                        <label>Keterangan (Opsional)</label>
                        <input
                            type="text"
                            className="dsa-input"
                            placeholder="Catatan tambahan..."
                            value={form.keterangan}
                            onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                        />
                    </div>

                    <div className="dsa-modal-foot">
                        <button type="button" className="dsa-btn dsa-btn-slate" onClick={onClose}>
                            Batal
                        </button>
                        <button type="submit" className="dsa-btn dsa-btn-emerald">
                            <Save size={16} />
                            <span>Simpan Transaksi</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
