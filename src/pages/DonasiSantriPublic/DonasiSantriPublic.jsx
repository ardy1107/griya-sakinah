import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowLeft,
    ArrowDownLeft,
    ArrowUpRight,
    Moon,
    Sun,
    Download,
    CheckCircle2,
    AlertTriangle,
    Filter,
    BarChart3,
    Receipt,
    Calendar,
    Users,
    ShieldCheck,
    Search,
    X,
    Award,
    QrCode,
    MessageCircle
} from 'lucide-react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid
} from 'recharts';
import {
    MONTH_NAMES_ID,
    PAYMENT_METHODS,
    QUARTER_LABELS,
    TRANSACTION_TYPES,
    applyGlobalFilters,
    buildExportWorkbook,
    formatDateId,
    formatRupiah,
    isExpenseType
} from '../../utils/donasiSantriAnalytics';
import { loadDonasiSantriYear } from '../../services/donasiSantriService';
import DonationQrisFlow from '../../components/DonasiSantri/DonationQrisFlow';
import './DonasiSantriPublic.css';

export default function DonasiSantriPublic() {
    const [theme, setTheme] = useState(() =>
        localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
    );
    const selectedYear = 2027;
    const [activeTab, setActiveTab] = useState('ringkasan'); // ringkasan | transaksi | transportasi | rekap
    const [loading, setLoading] = useState(true);
    const [analytics, setAnalytics] = useState(null);
    const [settings, setSettings] = useState(null);
    const [donateModal, setDonateModal] = useState({ open: false, initialStep: 'donate' });

    const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
    const [desktopFilterOpen, setDesktopFilterOpen] = useState(false);
    const [filters, setFilters] = useState({
        bulan: 'SEMUA',
        triwulan: 'SEMUA',
        jenis: 'SEMUA',
        metode: 'SEMUA',
        kehadiran: 'SEMUA',
        search: ''
    });

    const [txQuickChip, setTxQuickChip] = useState('SEMUA');
    const [donorSearch, setDonorSearch] = useState('');

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        loadDonasiSantriYear(selectedYear).then((res) => {
            if (!mounted) return;
            setSettings(res.settings);
            setAnalytics(res.analytics);
            setLoading(false);
        });
        return () => {
            mounted = false;
        };
    }, [selectedYear]);

    const filtered = useMemo(() => {
        if (!analytics) return { filteredTransactions: [], filteredDaily: [], summary: {} };
        return applyGlobalFilters(analytics.transactions, analytics.dailyRecords, filters);
    }, [analytics, filters]);

    const displayedTransactions = useMemo(() => {
        const list = filtered.filteredTransactions || [];
        if (txQuickChip === 'SEMUA') return list;
        if (txQuickChip === 'AUDIT') return list.filter((t) => !t.isValid);
        if (txQuickChip === 'Pengeluaran') return list.filter((t) => isExpenseType(t.jenis_transaksi));
        return list.filter((t) => t.jenis_transaksi === txQuickChip);
    }, [filtered.filteredTransactions, txQuickChip]);

    const displayedDonors = useMemo(() => {
        const list = analytics?.donors || [];
        const q = donorSearch.trim().toLowerCase();
        if (!q) return list;
        return list.filter((d) => d.nama.toLowerCase().includes(q));
    }, [analytics, donorSearch]);

    const hasActiveFilter =
        filters.bulan !== 'SEMUA' ||
        filters.triwulan !== 'SEMUA' ||
        filters.jenis !== 'SEMUA' ||
        filters.metode !== 'SEMUA' ||
        filters.kehadiran !== 'SEMUA' ||
        filters.search.trim() !== '';

    const resetFilters = () => {
        setFilters({
            bulan: 'SEMUA',
            triwulan: 'SEMUA',
            jenis: 'SEMUA',
            metode: 'SEMUA',
            kehadiran: 'SEMUA',
            search: ''
        });
        setTxQuickChip('SEMUA');
    };

    const handleExport = async () => {
        if (!analytics) return;
        const XLSX = await import('xlsx');
        const wb = buildExportWorkbook(XLSX, analytics);
        XLSX.writeFile(wb, `Transparansi-Donasi-Santri-${analytics.tahun}.xlsx`);
    };

    const kpis = analytics?.kpis || {};
    const dataQuality = analytics?.dataQuality || {};
    const insights = analytics?.insights || [];
    const isDark = theme === 'dark';

    const renderFilterFields = () => (
        <>
            <div className="dsp-field">
                <label>Bulan</label>
                <select
                    className="dsp-select"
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
            <div className="dsp-field">
                <label>Triwulan</label>
                <select
                    className="dsp-select"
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
            <div className="dsp-field">
                <label>Jenis Transaksi</label>
                <select
                    className="dsp-select"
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
            <div className="dsp-field">
                <label>Metode Bayar</label>
                <select
                    className="dsp-select"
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
            <div className="dsp-field">
                <label>Kehadiran Santri</label>
                <select
                    className="dsp-select"
                    value={filters.kehadiran}
                    onChange={(e) => setFilters({ ...filters, kehadiran: e.target.value })}
                >
                    <option value="SEMUA">SEMUA</option>
                    <option value="Hadir">Hadir</option>
                    <option value="Tidak Hadir">Tidak Hadir</option>
                </select>
            </div>
            <div className="dsp-field">
                <label>Cari Donatur / Catatan</label>
                <input
                    type="text"
                    className="dsp-input"
                    placeholder="Ketik nama..."
                    value={filters.search}
                    onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                />
            </div>
        </>
    );

    return (
        <div className="dsp-page">
            {/* Sticky Mobile-First Top Bar */}
            <header className="dsp-header">
                <div className="dsp-container dsp-header-inner">
                    <div className="dsp-brand">
                        <Link to="/" className="dsp-back-btn" aria-label="Kembali ke Beranda Griya Sakinah">
                            <ArrowLeft size={18} />
                        </Link>
                        <div className="dsp-brand-text">
                            <span className="dsp-brand-title">Donasi Santri</span>
                            <span className="dsp-brand-sub">Musholla As-Sakinah</span>
                        </div>
                    </div>

                    <div className="dsp-header-actions">
                        <span
                            className="dsp-year-select"
                            style={{ display: 'inline-flex', alignItems: 'center' }}
                        >
                            2027
                        </span>

                        <button
                            type="button"
                            className="dsp-icon-btn"
                            onClick={handleExport}
                            disabled={!analytics}
                            aria-label="Unduh Laporan Excel"
                        >
                            <Download size={16} />
                            <span className="dsp-btn-label">Excel</span>
                        </button>

                        <button
                            type="button"
                            className="dsp-icon-btn dsp-theme-pill"
                            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                            aria-label={theme === 'light' ? 'Aktifkan mode gelap' : 'Aktifkan mode terang'}
                            aria-pressed={theme === 'dark'}
                        >
                            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
                            <span className="dsp-btn-label">{theme === 'light' ? 'Gelap' : 'Terang'}</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="dsp-container">
                {loading && !analytics ? (
                    <div className="dsp-empty">Memuat laporan transparansi Donasi Santri...</div>
                ) : (
                    <>
                        {/* Hero Balance Card + Secondary KPIs */}
                        <section className="dsp-hero-wrap">
                            <div className="dsp-hero-card">
                                <div className="dsp-hero-top">
                                    <span className="dsp-hero-kicker">
                                        <ShieldCheck size={15} />
                                        <span>Transparansi Kas • Tahun {selectedYear}</span>
                                    </span>

                                    <span
                                        className={`dsp-hero-audit ${
                                            kpis.barisPerluDiperiksa === 0 ? '' : 'warn'
                                        }`}
                                    >
                                        {kpis.barisPerluDiperiksa === 0 ? (
                                            <>
                                                <CheckCircle2 size={14} />
                                                <span>Data Valid 100%</span>
                                            </>
                                        ) : (
                                            <>
                                                <AlertTriangle size={14} />
                                                <span>{kpis.barisPerluDiperiksa} Perlu Audit</span>
                                            </>
                                        )}
                                    </span>
                                </div>

                                <div className="dsp-hero-balance-row">
                                    <div>
                                        <span className="dsp-balance-label">Saldo Akhir Kas Donasi Santri</span>
                                        <span className="dsp-balance-amount">
                                            {formatRupiah(kpis.saldoAkhirKas)}
                                        </span>
                                        <div className="dsp-balance-meta">
                                            <span
                                                className={`dsp-status-chip ${
                                                    kpis.saldoAkhirKas >= 0 ? '' : 'defisit'
                                                }`}
                                            >
                                                {kpis.statusKas}
                                            </span>
                                            <span>
                                                Min. Donasi {formatRupiah(settings?.min_donation ?? 15000)} • Transport{' '}
                                                {formatRupiah(settings?.transport_rate ?? 15000)}/hr
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="dsp-hero-flows">
                                    <div className="dsp-flow-box">
                                        <span className="dsp-flow-label">
                                            <ArrowDownLeft size={14} />
                                            <span>Uang Masuk</span>
                                        </span>
                                        <strong className="dsp-flow-value">
                                            {formatRupiah(kpis.totalUangMasuk)}
                                        </strong>
                                        <span className="dsp-flow-sub">
                                            {analytics?.donors?.length || 0} donatur tercatat
                                        </span>
                                    </div>

                                    <div className="dsp-flow-box">
                                        <span className="dsp-flow-label">
                                            <ArrowUpRight size={14} />
                                            <span>Uang Keluar</span>
                                        </span>
                                        <strong className="dsp-flow-value">
                                            {formatRupiah(kpis.totalUangKeluar)}
                                        </strong>
                                        <span className="dsp-flow-sub">
                                            Transport: {formatRupiah(kpis.totalTransportHarian)}
                                        </span>
                                    </div>
                                </div>

                                <div className="dsp-hero-cta-row">
                                    <button
                                        type="button"
                                        className="dsp-hero-cta-primary"
                                        onClick={() => setDonateModal({ open: true, initialStep: 'donate' })}
                                    >
                                        <QrCode size={18} />
                                        <span>Salurkan Donasi (QRIS / Tunai)</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="dsp-hero-cta-secondary"
                                        onClick={() => setDonateModal({ open: true, initialStep: 'confirm' })}
                                    >
                                        <MessageCircle size={18} />
                                        <span>Konfirmasi ke WA Pak Ardy</span>
                                    </button>
                                </div>
                            </div>

                            <div className="dsp-mini-grid">
                                <div className="dsp-mini-card">
                                    <span className="dsp-mini-label">Kehadiran Santri</span>
                                    <span className="dsp-mini-val sky">{kpis.hariHadirTotal} hari</span>
                                    <span className="dsp-mini-sub">
                                        Dari {kpis.totalHariTercatat} hari ({(kpis.kehadiranPct || 0).toFixed(1)}%)
                                    </span>
                                </div>
                                <div className="dsp-mini-card">
                                    <span className="dsp-mini-label">Hari-Santri Terbayar</span>
                                    <span className="dsp-mini-val emerald">{kpis.totalHariSantriTerbayar}</span>
                                    <span className="dsp-mini-sub">
                                        Acuan: {formatRupiah(kpis.totalPengeluaranSeharusnya)}
                                    </span>
                                </div>
                                <div className="dsp-mini-card">
                                    <span className="dsp-mini-label">Total Transportasi</span>
                                    <span className="dsp-mini-val gold">
                                        {formatRupiah(kpis.totalTransportHarian)}
                                    </span>
                                    <span className="dsp-mini-sub">Checklist harian santri</span>
                                </div>
                                <div className="dsp-mini-card">
                                    <span className="dsp-mini-label">Kualitas Data</span>
                                    <span className="dsp-mini-val emerald">
                                        {(dataQuality.kelengkapanPct ?? 100).toFixed(0)}%
                                    </span>
                                    <span className="dsp-mini-sub">{kpis.jumlahTransaksi} baris transaksi</span>
                                </div>
                            </div>
                        </section>

                        {/* Global Interactive Filter Bar */}
                        <section className="dsp-filter-bar" aria-label="Filter Global">
                            <div className="dsp-filter-row">
                                <button
                                    type="button"
                                    className={`dsp-filter-btn ${hasActiveFilter ? 'has-active' : ''}`}
                                    onClick={() => {
                                        if (window.innerWidth < 768) {
                                            setMobileSheetOpen(true);
                                        } else {
                                            setDesktopFilterOpen((v) => !v);
                                        }
                                    }}
                                >
                                    <Filter size={15} />
                                    <span>Filter Data{hasActiveFilter ? ' • Aktif' : ''}</span>
                                </button>

                                <div className="dsp-filter-summary">
                                    <span>
                                        Masuk: <strong>{formatRupiah(filtered.summary?.donasiMasuk || 0)}</strong>
                                    </span>
                                    <span>
                                        Keluar: <strong>{formatRupiah(filtered.summary?.totalPengeluaran || 0)}</strong>
                                    </span>
                                    <span>
                                        Hadir: <strong>{filtered.summary?.kehadiranCount || 0} hr</strong>
                                    </span>
                                    {hasActiveFilter && (
                                        <button type="button" className="dsp-reset-link" onClick={resetFilters}>
                                            Reset
                                        </button>
                                    )}
                                </div>
                            </div>

                            {desktopFilterOpen && (
                                <div className="dsp-filter-inline">{renderFilterFields()}</div>
                            )}
                        </section>

                        {/* Desktop Pill Navigation */}
                        <nav className="dsp-desktop-tabs" aria-label="Navigasi Bagian">
                            <button
                                type="button"
                                className={`dsp-tab ${activeTab === 'ringkasan' ? 'active' : ''}`}
                                onClick={() => setActiveTab('ringkasan')}
                            >
                                <BarChart3 size={16} />
                                <span>Ringkasan &amp; Insight</span>
                            </button>
                            <button
                                type="button"
                                className={`dsp-tab ${activeTab === 'transaksi' ? 'active' : ''}`}
                                onClick={() => setActiveTab('transaksi')}
                            >
                                <Receipt size={16} />
                                <span>Semua Transaksi</span>
                                <span className="dsp-tab-count">{filtered.filteredTransactions.length}</span>
                            </button>
                            <button
                                type="button"
                                className={`dsp-tab ${activeTab === 'transportasi' ? 'active' : ''}`}
                                onClick={() => setActiveTab('transportasi')}
                            >
                                <Calendar size={16} />
                                <span>Transportasi Harian</span>
                                <span className="dsp-tab-count">{filtered.filteredDaily.length}</span>
                            </button>
                            <button
                                type="button"
                                className={`dsp-tab ${activeTab === 'rekap' ? 'active' : ''}`}
                                onClick={() => setActiveTab('rekap')}
                            >
                                <Users size={16} />
                                <span>Rekap &amp; Donatur</span>
                                <span className="dsp-tab-count">{analytics?.donors?.length || 0}</span>
                            </button>
                        </nav>

                        {/* TAB 1: RINGKASAN & INSIGHT */}
                        {activeTab === 'ringkasan' && (
                            <div className="dsp-section">
                                <article className="dsp-card">
                                    <div className="dsp-card-head">
                                        <h2>
                                            <BarChart3 size={18} />
                                            <span>Grafik Arus Kas Bulanan ({selectedYear})</span>
                                        </h2>
                                    </div>
                                    <div className="dsp-chart-wrap">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart
                                                data={analytics?.monthly || []}
                                                margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                                            >
                                                <CartesianGrid
                                                    strokeDasharray="3 3"
                                                    stroke={isDark ? '#27342d' : '#e2dacb'}
                                                />
                                                <XAxis
                                                    dataKey="shortMonth"
                                                    tick={{ fontSize: 11, fill: isDark ? '#a6b3aa' : '#4b554e' }}
                                                />
                                                <YAxis
                                                    tick={{ fontSize: 11, fill: isDark ? '#a6b3aa' : '#4b554e' }}
                                                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}rb` : v)}
                                                />
                                                <Tooltip
                                                    contentStyle={{
                                                        backgroundColor: isDark ? '#141b18' : '#ffffff',
                                                        borderColor: isDark ? '#27342d' : '#e2dacb',
                                                        borderRadius: 12,
                                                        color: isDark ? '#f3f1ea' : '#141916'
                                                    }}
                                                    formatter={(value) => formatRupiah(value)}
                                                />
                                                <Bar dataKey="uangMasuk" name="Uang Masuk" fill="#10b981" radius={[6, 6, 0, 0]} />
                                                <Bar dataKey="uangKeluar" name="Uang Keluar" fill="#e11d48" radius={[6, 6, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </article>

                                <div className="dsp-grid-2">
                                    <article className="dsp-card">
                                        <div className="dsp-card-head">
                                            <h2>Distribusi Metode Bayar</h2>
                                        </div>
                                        <div className="dsp-kv-list">
                                            {analytics?.paymentMethods?.map((pm, idx) => (
                                                <div key={pm.metode} className="dsp-method-item">
                                                    <div className="dsp-method-top">
                                                        <span>{pm.metode}</span>
                                                        <span>
                                                            {formatRupiah(pm.total)} ({pm.persentase.toFixed(1)}%)
                                                        </span>
                                                    </div>
                                                    <div className="dsp-bar-track">
                                                        <div
                                                            className={`dsp-bar-fill ${idx === 1 ? 'gold' : ''}`}
                                                            style={{ width: `${Math.min(100, pm.persentase)}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </article>

                                    <article className="dsp-card">
                                        <div className="dsp-card-head">
                                            <h2>Insight &amp; Analisis Otomatis</h2>
                                        </div>
                                        <div className="dsp-kv-list">
                                            {insights.map((ins) => (
                                                <div key={ins.topic} className="dsp-kv-row">
                                                    <span>{ins.topic}</span>
                                                    <strong>{ins.text}</strong>
                                                </div>
                                            ))}
                                        </div>
                                    </article>
                                </div>

                                <div className="dsp-grid-2">
                                    <article className="dsp-card">
                                        <div className="dsp-card-head">
                                            <h2>Analisis Antartriwulan (Q1–Q4)</h2>
                                        </div>
                                        <div className="dsp-kv-list">
                                            {analytics?.quarterly?.map((q) => (
                                                <div key={q.triwulan} className="dsp-method-item">
                                                    <div className="dsp-method-top">
                                                        <span>{q.triwulan}</span>
                                                        <span className={`dsp-pill ${q.saldoBersih >= 0 ? 'ok' : 'warn'}`}>
                                                            {q.status}
                                                        </span>
                                                    </div>
                                                    <div
                                                        style={{
                                                            display: 'flex',
                                                            flexWrap: 'wrap',
                                                            gap: '0.75rem',
                                                            fontSize: '0.8rem',
                                                            color: 'var(--dsp-muted)'
                                                        }}
                                                    >
                                                        <span>
                                                            Masuk:{' '}
                                                            <strong style={{ color: 'var(--dsp-emerald-ink)' }}>
                                                                {formatRupiah(q.uangMasuk)}
                                                            </strong>
                                                        </span>
                                                        <span>
                                                            Keluar:{' '}
                                                            <strong style={{ color: 'var(--dsp-crimson)' }}>
                                                                {formatRupiah(q.uangKeluar)}
                                                            </strong>
                                                        </span>
                                                        <span>
                                                            Hadir: <strong>{q.hariHadir} hr</strong>
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </article>

                                    <article className="dsp-card">
                                        <div className="dsp-card-head">
                                            <h2>Pemantauan Kualitas &amp; Aturan Data</h2>
                                        </div>
                                        <div className="dsp-kv-list">
                                            <div className="dsp-kv-row">
                                                <span>Minimal Iuran Donasi</span>
                                                <strong>{formatRupiah(settings?.min_donation ?? 15000)} / transaksi</strong>
                                            </div>
                                            <div className="dsp-kv-row">
                                                <span>Tarif Transportasi Santri</span>
                                                <strong>{formatRupiah(settings?.transport_rate ?? 15000)} / santri / hari</strong>
                                            </div>
                                            <div className="dsp-kv-row">
                                                <span>Transaksi Tanpa Tanggal</span>
                                                <strong>{dataQuality.tanpaTanggal}</strong>
                                            </div>
                                            <div className="dsp-kv-row">
                                                <span>Transaksi Tanpa Nominal</span>
                                                <strong>{dataQuality.tanpaNominal}</strong>
                                            </div>
                                            <div className="dsp-kv-row">
                                                <span>Transaksi Tanpa Nama/Keperluan</span>
                                                <strong>{dataQuality.tanpaNama}</strong>
                                            </div>
                                            <div className="dsp-kv-row">
                                                <span>Kelengkapan Data Transaksi</span>
                                                <strong>{(dataQuality.kelengkapanPct ?? 100).toFixed(1)}%</strong>
                                            </div>
                                        </div>
                                    </article>
                                </div>
                            </div>
                        )}

                        {/* TAB 2: SEMUA TRANSAKSI */}
                        {activeTab === 'transaksi' && (
                            <section className="dsp-section">
                                <article className="dsp-card">
                                    <div className="dsp-card-head">
                                        <h2>
                                            <Receipt size={18} />
                                            <span>Semua Transaksi ({displayedTransactions.length})</span>
                                        </h2>
                                    </div>

                                    <div className="dsp-chips-scroll">
                                        {[
                                            { id: 'SEMUA', label: 'Semua' },
                                            { id: 'Donasi Masuk', label: 'Donasi Masuk' },
                                            { id: 'Pengeluaran', label: 'Pengeluaran' },
                                            { id: 'AUDIT', label: `Perlu Audit (${kpis.barisPerluDiperiksa || 0})` }
                                        ].map((chip) => (
                                            <button
                                                key={chip.id}
                                                type="button"
                                                className={`dsp-chip ${txQuickChip === chip.id ? 'active' : ''}`}
                                                onClick={() => setTxQuickChip(chip.id)}
                                            >
                                                {chip.label}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="dsp-search-wrap">
                                        <Search size={16} className="dsp-search-icon" />
                                        <input
                                            type="text"
                                            className="dsp-search-input"
                                            placeholder="Cari nama donatur, keperluan, atau catatan..."
                                            value={filters.search}
                                            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                                        />
                                    </div>

                                    {displayedTransactions.length === 0 ? (
                                        <div className="dsp-empty">Belum ada transaksi yang sesuai filter.</div>
                                    ) : (
                                        <>
                                            <div className="dsp-desktop-table">
                                                <table className="dsp-table">
                                                    <thead>
                                                        <tr>
                                                            <th>Tanggal</th>
                                                            <th>Jenis</th>
                                                            <th>Nama Donatur / Keperluan</th>
                                                            <th>Metode</th>
                                                            <th className="dsp-num">Santri×Hari</th>
                                                            <th className="dsp-num">Nominal</th>
                                                            <th>Status Cek</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {displayedTransactions.map((tx) => (
                                                            <tr key={tx.id}>
                                                                <td style={{ whiteSpace: 'nowrap' }}>{formatDateId(tx.tanggal)}</td>
                                                                <td>
                                                                    <span
                                                                        className={`dsp-pill ${
                                                                            isExpenseType(tx.jenis_transaksi) ? 'expense' : 'ok'
                                                                        }`}
                                                                    >
                                                                        {tx.jenis_transaksi}
                                                                    </span>
                                                                </td>
                                                                <td>
                                                                    <strong>{tx.nama_donatur_keperluan || '(Belum diisi)'}</strong>
                                                                    {tx.keterangan && (
                                                                        <div style={{ fontSize: '0.76rem', color: 'var(--dsp-muted)' }}>
                                                                            {tx.keterangan}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td>
                                                                    <span
                                                                        className={`dsp-pill ${
                                                                            tx.metode_bayar === 'Transfer' ? 'sky' : 'warn'
                                                                        }`}
                                                                    >
                                                                        {tx.metode_bayar}
                                                                    </span>
                                                                </td>
                                                                <td className="dsp-num">
                                                                    {isExpenseType(tx.jenis_transaksi)
                                                                        ? `${tx.jml_santri} × ${tx.jml_hari}`
                                                                        : '-'}
                                                                </td>
                                                                <td className="dsp-num">
                                                                    <strong>{formatRupiah(tx.nominal)}</strong>
                                                                </td>
                                                                <td>
                                                                    <span className={`dsp-pill ${tx.isValid ? 'ok' : 'warn'}`}>
                                                                        {tx.statusCek}
                                                                    </span>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>

                                            <div className="dsp-mobile-list">
                                                {displayedTransactions.map((tx) => {
                                                    const expense = isExpenseType(tx.jenis_transaksi);
                                                    return (
                                                        <div
                                                            key={tx.id}
                                                            className={`dsp-item-card ${expense ? 'is-expense' : 'is-income'}`}
                                                        >
                                                            <div className="dsp-item-top">
                                                                <div style={{ minWidth: 0 }}>
                                                                    <strong>{tx.nama_donatur_keperluan || '(Belum diisi)'}</strong>
                                                                    <div style={{ fontSize: '0.76rem', color: 'var(--dsp-muted)' }}>
                                                                        {formatDateId(tx.tanggal)} • {tx.metode_bayar}
                                                                        {expense && tx.jml_santri > 0
                                                                            ? ` • ${tx.jml_santri} santri × ${tx.jml_hari} hr`
                                                                            : ''}
                                                                    </div>
                                                                </div>
                                                                <span className={`dsp-pill ${expense ? 'expense' : 'ok'}`}>
                                                                    {tx.jenis_transaksi}
                                                                </span>
                                                            </div>
                                                            {tx.keterangan && (
                                                                <div style={{ fontSize: '0.78rem', color: 'var(--dsp-muted)' }}>
                                                                    {tx.keterangan}
                                                                </div>
                                                            )}
                                                            <div className="dsp-item-bottom">
                                                                <strong
                                                                    style={{
                                                                        fontSize: '1.02rem',
                                                                        color: expense ? 'var(--dsp-crimson)' : 'var(--dsp-emerald-ink)'
                                                                    }}
                                                                >
                                                                    {formatRupiah(tx.nominal)}
                                                                </strong>
                                                                <span className={`dsp-pill ${tx.isValid ? 'ok' : 'warn'}`}>
                                                                    {tx.statusCek}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </>
                                    )}
                                </article>
                            </section>
                        )}

                        {/* TAB 3: TRANSPORTASI HARIAN */}
                        {activeTab === 'transportasi' && (
                            <section className="dsp-section">
                                <article className="dsp-card">
                                    <div className="dsp-card-head">
                                        <h2>
                                            <Calendar size={18} />
                                            <span>Transportasi Harian ({filtered.filteredDaily.length} hari)</span>
                                        </h2>
                                    </div>

                                    <div className="dsp-chips-scroll">
                                        <button
                                            type="button"
                                            className={`dsp-chip ${filters.bulan === 'SEMUA' ? 'active' : ''}`}
                                            onClick={() => setFilters({ ...filters, bulan: 'SEMUA' })}
                                        >
                                            Semua Bulan
                                        </button>
                                        {MONTH_NAMES_ID.map((m) => {
                                            const label = `${m} ${selectedYear}`;
                                            return (
                                                <button
                                                    key={label}
                                                    type="button"
                                                    className={`dsp-chip ${filters.bulan === label ? 'active' : ''}`}
                                                    onClick={() => setFilters({ ...filters, bulan: label })}
                                                >
                                                    {m.slice(0, 3)}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="dsp-chips-scroll">
                                        {['SEMUA', 'Hadir', 'Tidak Hadir'].map((st) => (
                                            <button
                                                key={st}
                                                type="button"
                                                className={`dsp-chip ${filters.kehadiran === st ? 'active' : ''}`}
                                                onClick={() => setFilters({ ...filters, kehadiran: st })}
                                            >
                                                {st === 'SEMUA' ? 'Semua Status' : st}
                                            </button>
                                        ))}
                                    </div>

                                    {filtered.filteredDaily.length === 0 ? (
                                        <div className="dsp-empty">Tidak ada data hari yang sesuai filter.</div>
                                    ) : (
                                        <>
                                            <div className="dsp-desktop-table">
                                                <table className="dsp-table">
                                                    <thead>
                                                        <tr>
                                                            <th>Tanggal</th>
                                                            <th>Hari</th>
                                                            <th>Bulan</th>
                                                            <th>Status Kehadiran</th>
                                                            <th className="dsp-num">Uang Transportasi</th>
                                                            <th>Catatan</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {filtered.filteredDaily.map((d) => (
                                                            <tr key={d.tanggal}>
                                                                <td style={{ whiteSpace: 'nowrap' }}>{formatDateId(d.tanggal)}</td>
                                                                <td>{d.hari}</td>
                                                                <td>{d.bulan_label}</td>
                                                                <td>
                                                                    <span className={`dsp-pill ${d.hadir ? 'ok' : 'warn'}`}>
                                                                        {d.statusKehadiran}
                                                                    </span>
                                                                </td>
                                                                <td className="dsp-num">
                                                                    <strong>{formatRupiah(d.tarif)}</strong>
                                                                </td>
                                                                <td>{d.catatan || '-'}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>

                                            <div className="dsp-mobile-list">
                                                {filtered.filteredDaily.map((d) => (
                                                    <div
                                                        key={d.tanggal}
                                                        className={`dsp-item-card ${d.hadir ? 'is-hadir' : ''}`}
                                                    >
                                                        <div className="dsp-item-top">
                                                            <div>
                                                                <strong>
                                                                    {d.hari}, {formatDateId(d.tanggal)}
                                                                </strong>
                                                                <div style={{ fontSize: '0.76rem', color: 'var(--dsp-muted)' }}>
                                                                    {d.bulan_label}
                                                                </div>
                                                            </div>
                                                            <span className={`dsp-pill ${d.hadir ? 'ok' : 'warn'}`}>
                                                                {d.statusKehadiran}
                                                            </span>
                                                        </div>
                                                        <div className="dsp-item-bottom">
                                                            <span style={{ fontSize: '0.78rem', color: 'var(--dsp-muted)' }}>
                                                                {d.catatan || 'Tanpa catatan'}
                                                            </span>
                                                            <strong>{formatRupiah(d.tarif)}</strong>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </>
                                    )}
                                </article>
                            </section>
                        )}

                        {/* TAB 4: REKAP & SEMUA DONATUR */}
                        {activeTab === 'rekap' && (
                            <section className="dsp-section">
                                <article className="dsp-card">
                                    <div className="dsp-card-head">
                                        <h2>
                                            <Award size={18} />
                                            <span>Daftar Semua Donatur ({analytics?.donors?.length || 0})</span>
                                        </h2>
                                    </div>

                                    {(analytics?.donors || []).length > 0 && (
                                        <>
                                            <div className="dsp-podium-grid">
                                                {analytics.donors.slice(0, 3).map((d, idx) => (
                                                    <div
                                                        key={d.nama}
                                                        className={`dsp-podium-card ${idx === 0 ? 'is-first' : ''}`}
                                                    >
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                                                            <span className="dsp-rank-badge">#{idx + 1}</span>
                                                            <div style={{ minWidth: 0 }}>
                                                                <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                    {d.nama}
                                                                </strong>
                                                                <small style={{ color: 'var(--dsp-muted)' }}>
                                                                    {d.jumlahTransaksi}× donasi
                                                                </small>
                                                            </div>
                                                        </div>
                                                        <strong style={{ color: 'var(--dsp-emerald-ink)', whiteSpace: 'nowrap' }}>
                                                            {formatRupiah(d.totalSumbangan)}
                                                        </strong>
                                                    </div>
                                                ))}
                                            </div>

                                            <div className="dsp-search-wrap">
                                                <Search size={16} className="dsp-search-icon" />
                                                <input
                                                    type="text"
                                                    className="dsp-search-input"
                                                    placeholder="Cari nama donatur..."
                                                    value={donorSearch}
                                                    onChange={(e) => setDonorSearch(e.target.value)}
                                                />
                                            </div>
                                        </>
                                    )}

                                    {displayedDonors.length === 0 ? (
                                        <div className="dsp-empty">
                                            Belum ada donatur tercatat pada tahun {selectedYear}.
                                        </div>
                                    ) : (
                                        <>
                                            <div className="dsp-desktop-table">
                                                <table className="dsp-table">
                                                    <thead>
                                                        <tr>
                                                            <th>No</th>
                                                            <th>Nama Donatur</th>
                                                            <th className="dsp-num">Frekuensi</th>
                                                            <th className="dsp-num">Total Sumbangan</th>
                                                            <th>Donasi Terakhir</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {displayedDonors.map((d, idx) => (
                                                            <tr key={d.nama}>
                                                                <td>{idx + 1}</td>
                                                                <td>
                                                                    <strong>{d.nama}</strong>
                                                                </td>
                                                                <td className="dsp-num">{d.jumlahTransaksi}×</td>
                                                                <td className="dsp-num">
                                                                    <strong style={{ color: 'var(--dsp-emerald-ink)' }}>
                                                                        {formatRupiah(d.totalSumbangan)}
                                                                    </strong>
                                                                </td>
                                                                <td>{formatDateId(d.lastTanggal)}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>

                                            <div className="dsp-mobile-list">
                                                {displayedDonors.map((d, idx) => (
                                                    <div key={d.nama} className="dsp-item-card is-income">
                                                        <div className="dsp-item-top">
                                                            <div>
                                                                <strong>
                                                                    #{idx + 1} {d.nama}
                                                                </strong>
                                                                <div style={{ fontSize: '0.76rem', color: 'var(--dsp-muted)' }}>
                                                                    {d.jumlahTransaksi}× donasi • Terakhir {formatDateId(d.lastTanggal)}
                                                                </div>
                                                            </div>
                                                            <strong style={{ color: 'var(--dsp-emerald-ink)' }}>
                                                                {formatRupiah(d.totalSumbangan)}
                                                            </strong>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </>
                                    )}
                                </article>

                                <article className="dsp-card">
                                    <div className="dsp-card-head">
                                        <h2>Rekapitulasi Bulanan ({selectedYear})</h2>
                                    </div>

                                    <div className="dsp-desktop-table">
                                        <table className="dsp-table">
                                            <thead>
                                                <tr>
                                                    <th>Bulan</th>
                                                    <th className="dsp-num">Uang Masuk</th>
                                                    <th className="dsp-num">Uang Keluar</th>
                                                    <th className="dsp-num">Saldo Bersih</th>
                                                    <th className="dsp-num">Saldo Kumulatif</th>
                                                    <th className="dsp-num">Hadir</th>
                                                    <th className="dsp-num">Transport</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {analytics?.monthly?.map((m) => (
                                                    <tr key={m.bulan}>
                                                        <td>
                                                            <strong>{m.bulan}</strong>
                                                        </td>
                                                        <td className="dsp-num">{formatRupiah(m.uangMasuk)}</td>
                                                        <td className="dsp-num">{formatRupiah(m.uangKeluar)}</td>
                                                        <td className="dsp-num">{formatRupiah(m.saldoBersih)}</td>
                                                        <td className="dsp-num">{formatRupiah(m.saldoKumulatif)}</td>
                                                        <td className="dsp-num">{m.hariHadir}</td>
                                                        <td className="dsp-num">{formatRupiah(m.transportHarian)}</td>
                                                    </tr>
                                                ))}
                                                <tr className="is-total">
                                                    <td>Total {selectedYear}</td>
                                                    <td className="dsp-num">{formatRupiah(kpis.totalUangMasuk)}</td>
                                                    <td className="dsp-num">{formatRupiah(kpis.totalUangKeluar)}</td>
                                                    <td className="dsp-num">{formatRupiah(kpis.saldoAkhirKas)}</td>
                                                    <td className="dsp-num">{formatRupiah(kpis.saldoAkhirKas)}</td>
                                                    <td className="dsp-num">{kpis.hariHadirTotal}</td>
                                                    <td className="dsp-num">{formatRupiah(kpis.totalTransportHarian)}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>

                                    <div className="dsp-mobile-list">
                                        {analytics?.monthly?.map((m) => (
                                            <div key={m.bulan} className="dsp-item-card">
                                                <div className="dsp-item-top">
                                                    <strong>{m.bulan}</strong>
                                                    <span className="dsp-pill ok">{m.hariHadir} hari hadir</span>
                                                </div>
                                                <div
                                                    style={{
                                                        display: 'grid',
                                                        gridTemplateColumns: '1fr 1fr',
                                                        gap: '0.35rem',
                                                        fontSize: '0.8rem'
                                                    }}
                                                >
                                                    <span>
                                                        Masuk:{' '}
                                                        <strong style={{ color: 'var(--dsp-emerald-ink)' }}>
                                                            {formatRupiah(m.uangMasuk)}
                                                        </strong>
                                                    </span>
                                                    <span>
                                                        Keluar:{' '}
                                                        <strong style={{ color: 'var(--dsp-crimson)' }}>
                                                            {formatRupiah(m.uangKeluar)}
                                                        </strong>
                                                    </span>
                                                    <span>
                                                        Bersih: <strong>{formatRupiah(m.saldoBersih)}</strong>
                                                    </span>
                                                    <span>
                                                        Kumulatif: <strong>{formatRupiah(m.saldoKumulatif)}</strong>
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </article>
                            </section>
                        )}
                    </>
                )}
            </main>

            {/* Mobile Fixed Thumb-Zone Bottom Navigation */}
            <nav className="dsp-mobile-bottom-nav" aria-label="Menu Utama Mobile">
                <button
                    type="button"
                    className={`dsp-bottom-item ${activeTab === 'ringkasan' ? 'active' : ''}`}
                    onClick={() => setActiveTab('ringkasan')}
                >
                    <BarChart3 size={20} />
                    <span>Ringkasan</span>
                </button>
                <button
                    type="button"
                    className={`dsp-bottom-item ${activeTab === 'transaksi' ? 'active' : ''}`}
                    onClick={() => setActiveTab('transaksi')}
                >
                    <Receipt size={20} />
                    <span>Transaksi</span>
                    {filtered.filteredTransactions.length > 0 && (
                        <span className="dsp-bottom-badge">{filtered.filteredTransactions.length}</span>
                    )}
                </button>
                <button
                    type="button"
                    className={`dsp-bottom-item ${activeTab === 'transportasi' ? 'active' : ''}`}
                    onClick={() => setActiveTab('transportasi')}
                >
                    <Calendar size={20} />
                    <span>Transport</span>
                </button>
                <button
                    type="button"
                    className={`dsp-bottom-item ${activeTab === 'rekap' ? 'active' : ''}`}
                    onClick={() => setActiveTab('rekap')}
                >
                    <Users size={20} />
                    <span>Donatur</span>
                    {(analytics?.donors?.length || 0) > 0 && (
                        <span className="dsp-bottom-badge">{analytics.donors.length}</span>
                    )}
                </button>
            </nav>

            {/* QRIS & Konfirmasi WA Modal / Bottom Sheet (Hidden until tapped) */}
            {donateModal.open && (
                <div
                    className="dsp-donate-backdrop"
                    onClick={() => setDonateModal((prev) => ({ ...prev, open: false }))}
                >
                    <div className="dsp-donate-sheet" onClick={(e) => e.stopPropagation()}>
                        <div className="dsp-sheet-handle" />
                        <div className="dsp-sheet-head">
                            <div>
                                <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800 }}>
                                    Salurkan Donasi Santri
                                </h2>
                                <span style={{ fontSize: '0.75rem', color: 'var(--dsp-muted)' }}>
                                    Musholla As-Sakinah • Tahun 2027
                                </span>
                            </div>
                            <button
                                type="button"
                                className="dsp-icon-btn"
                                onClick={() => setDonateModal((prev) => ({ ...prev, open: false }))}
                                aria-label="Tutup panel donasi"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <DonationQrisFlow
                            key={donateModal.initialStep}
                            settings={settings}
                            initialStep={donateModal.initialStep}
                        />
                    </div>
                </div>
            )}

            {/* Mobile Filter Bottom Sheet */}
            {mobileSheetOpen && (
                <div className="dsp-sheet-backdrop" onClick={() => setMobileSheetOpen(false)}>
                    <div className="dsp-sheet-panel" onClick={(e) => e.stopPropagation()}>
                        <div className="dsp-sheet-handle" />
                        <div className="dsp-sheet-head">
                            <h2>Filter Data</h2>
                            <button
                                type="button"
                                className="dsp-icon-btn"
                                onClick={() => setMobileSheetOpen(false)}
                                aria-label="Tutup filter"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        {renderFilterFields()}
                        <div className="dsp-sheet-actions">
                            <button
                                type="button"
                                className="dsp-btn-secondary"
                                onClick={() => {
                                    resetFilters();
                                    setMobileSheetOpen(false);
                                }}
                            >
                                Reset
                            </button>
                            <button
                                type="button"
                                className="dsp-btn-primary"
                                onClick={() => setMobileSheetOpen(false)}
                            >
                                Terapkan Filter
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
