import { useState, useEffect, useMemo } from 'react';
import {
    getUnits,
    getPayments,
    getMonthlyStatuses,
    upsertMonthlyStatus
} from '../../utils/database';
import { formatRupiah, formatDate } from '../../utils/format';
import {
    generateKwitansi,
    generateInvoice,
    generateWhatsAppLink,
    getReminderMessage
} from '../../utils/pdfGenerator';
import {
    MONTHS_ID,
    MONTHS_SHORT,
    ALL_STATUS_FILTERS,
    EDITABLE_FOLLOWUP_STATUSES,
    STATUS_COLORS,
    computeMonitoringAnalytics,
    buildMonitoringRecords,
    compareBlockNumber,
    getUnitBlockGroup
} from '../../utils/monitoringHelpers';
import { useAuth } from '../../contexts/AuthContext';
import {
    BarChart,
    Bar,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer
} from 'recharts';
import {
    CheckCircle,
    AlertTriangle,
    Clock,
    Search,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    FileText,
    Printer,
    Phone,
    RefreshCw,
    RotateCcw,
    BarChart3,
    Grid3X3,
    ListFilter,
    X,
    Info
} from 'lucide-react';
import './PaymentMonitoring.css';

const STATUS_SLUG = {
    Lunas: 'lunas',
    'Kurang Bayar': 'kurang-bayar',
    'Konfirmasi Ibu Devi': 'konfirmasi',
    'No Respon': 'no-respon',
    'Belum Bayar': 'belum-bayar',
    'Menunggu Pelunasan': 'menunggu',
    'Belum Mulai / Lainnya': 'belum-mulai'
};

const PAGE_SIZE = 50;

const PaymentMonitoring = () => {
    const { user } = useAuth();
    const now = new Date();

    const [units, setUnits] = useState([]);
    const [payments, setPayments] = useState([]);
    const [monthlyStatuses, setMonthlyStatuses] = useState([]);
    const [statusTableReady, setStatusTableReady] = useState(true);
    const [loading, setLoading] = useState(true);

    // View mode: 'ringkasan' (Google Sheet Dashboard + Detail) | 'matriks' (12-Month Grid)
    const [activeView, setActiveView] = useState('ringkasan');
    const [showChartsMobile, setShowChartsMobile] = useState(false);

    // 4 Interactive Cross-Year Filters + Search
    const [yearFilter, setYearFilter] = useState(String(now.getFullYear()));
    const [monthFilter, setMonthFilter] = useState(String(now.getMonth()));
    const [blockFilter, setBlockFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [searchTerm, setSearchTerm] = useState('');
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

    // Modals
    const [selectedRow, setSelectedRow] = useState(null);
    const [editStatusValue, setEditStatusValue] = useState('Konfirmasi Ibu Devi');
    const [editNotesValue, setEditNotesValue] = useState('');
    const [savingStatus, setSavingStatus] = useState(false);
    const [feedbackMsg, setFeedbackMsg] = useState('');

    const loadAllData = async () => {
        setLoading(true);
        try {
            const [unitsData, paymentsData, statusRes] = await Promise.all([
                getUnits(),
                getPayments(),
                getMonthlyStatuses()
            ]);
            setUnits(Array.isArray(unitsData) ? unitsData : []);
            setPayments(Array.isArray(paymentsData) ? paymentsData : []);
            setMonthlyStatuses(Array.isArray(statusRes?.rows) ? statusRes.rows : []);
            setStatusTableReady(statusRes?.tableReady !== false);
        } catch (err) {
            console.error('Error loading monitoring data:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAllData();
    }, []);

    useEffect(() => {
        setVisibleCount(PAGE_SIZE);
    }, [yearFilter, monthFilter, blockFilter, statusFilter, searchTerm]);

    const analytics = useMemo(() => {
        return computeMonitoringAnalytics({
            units,
            payments,
            monthlyStatuses,
            yearFilter,
            monthFilter,
            blockFilter,
            statusFilter,
            searchTerm
        });
    }, [units, payments, monthlyStatuses, yearFilter, monthFilter, blockFilter, statusFilter, searchTerm]);

    const { availableYears, compareYears, filteredRows, kpis, charts } = analytics;

    // Matrix data for Tab 2 (12 months for selected year)
    const matrixYear = yearFilter === 'all' ? now.getFullYear() : Number(yearFilter);
    const matrixUnits = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();
        return [...units]
            .sort((a, b) => compareBlockNumber(a.blockNumber, b.blockNumber))
            .filter((u) => {
                if (blockFilter !== 'all' && getUnitBlockGroup(u.blockNumber) !== blockFilter) {
                    return false;
                }
                if (query) {
                    const hay = `${u.blockNumber} ${u.residentName}`.toLowerCase();
                    if (!hay.includes(query)) return false;
                }
                return true;
            });
    }, [units, blockFilter, searchTerm]);

    const matrixLookup = useMemo(() => {
        const rows = buildMonitoringRecords({
            units: matrixUnits,
            payments,
            monthlyStatuses,
            years: [matrixYear],
            monthFilter: 'all'
        });
        const map = new Map();
        rows.forEach((r) => {
            map.set(`${r.unitId}|${r.monthIndex}`, r);
        });
        return map;
    }, [matrixUnits, payments, monthlyStatuses, matrixYear]);

    const handleResetFilters = () => {
        setYearFilter(String(now.getFullYear()));
        setMonthFilter(String(now.getMonth()));
        setBlockFilter('all');
        setStatusFilter('all');
        setSearchTerm('');
    };

    const openRowModal = (row) => {
        setSelectedRow(row);
        setEditStatusValue(
            EDITABLE_FOLLOWUP_STATUSES.includes(row.status)
                ? row.status
                : 'Konfirmasi Ibu Devi'
        );
        setEditNotesValue(row.notes === row.status ? '' : (row.notes || ''));
    };

    const handleSaveFollowUpStatus = async (e) => {
        e.preventDefault();
        if (!selectedRow) return;
        setSavingStatus(true);
        try {
            const res = await upsertMonthlyStatus({
                unitId: selectedRow.unitId,
                year: selectedRow.year,
                month: selectedRow.monthIndex + 1,
                status: editStatusValue,
                notes: editNotesValue.trim() || editStatusValue,
                updatedBy: user?.name || user?.username || 'Pengurus'
            });
            setStatusTableReady(res.tableReady);
            const statusRes = await getMonthlyStatuses();
            setMonthlyStatuses(Array.isArray(statusRes?.rows) ? statusRes.rows : []);
            setFeedbackMsg(`Status ${selectedRow.blockNumber} (${selectedRow.monthName} ${selectedRow.year}) disimpan: ${editStatusValue}.`);
            setSelectedRow(null);
        } catch (err) {
            console.error('Failed saving status:', err);
            setFeedbackMsg('Gagal menyimpan perubahan status.');
        } finally {
            setSavingStatus(false);
        }
    };

    const handleQuickStatusChange = async (row, nextStatus) => {
        try {
            const res = await upsertMonthlyStatus({
                unitId: row.unitId,
                year: row.year,
                month: row.monthIndex + 1,
                status: nextStatus,
                notes: nextStatus,
                updatedBy: user?.name || user?.username || 'Pengurus'
            });
            setStatusTableReady(res.tableReady);
            const statusRes = await getMonthlyStatuses();
            setMonthlyStatuses(Array.isArray(statusRes?.rows) ? statusRes.rows : []);
            setFeedbackMsg(`Status ${row.blockNumber} diubah menjadi ${nextStatus}.`);
        } catch (err) {
            console.error('Quick status change failed:', err);
        }
    };

    const handlePrintKwitansi = (row) => {
        if (!row.primaryPayment) return;
        generateKwitansi(row.primaryPayment, row.unit, {
            txId: row.txId,
            periodLabel: `${row.monthName} ${row.year}`
        });
    };

    const handlePrintInvoice = (row) => {
        generateInvoice({
            unit: row.unit,
            year: row.year,
            monthIndex: row.monthIndex,
            standardAmount: row.standardAmount,
            paidAmount: row.paidAmount,
            statusLabel: row.status,
            notes: row.notes
        });
    };

    const handleSendWhatsApp = (row) => {
        const msg = getReminderMessage(row.unit, row.shortfallAmount || row.standardAmount);
        window.open(generateWhatsAppLink(row.phone, msg), '_blank', 'noopener,noreferrer');
    };

    const getThumbnailUrl = (url) => {
        try {
            const match = url?.match(/\/d\/(.+?)\/view/);
            const id = match ? match[1] : null;
            return id ? `https://lh3.googleusercontent.com/d/${id}=s400` : null;
        } catch {
            return null;
        }
    };

    const displayedRows = filteredRows.slice(0, visibleCount);
    const activePeriodSummary = [
        yearFilter === 'all' ? 'Semua Tahun' : yearFilter,
        monthFilter === 'all' ? 'Semua Bulan' : MONTHS_ID[Number(monthFilter)],
        blockFilter === 'all' ? 'Semua Blok' : blockFilter,
        statusFilter === 'all' ? 'Semua Status' : statusFilter
    ].join(' · ');

    const chartTooltipFormatter = (value) => formatRupiah(value);

    return (
        <div className="monitoring-page">
            {/* Header */}
            <div className="monitoring-header">
                <div>
                    <h1>Monitoring Pembayaran Warga</h1>
                    <p>Pantau cicilan lintas tahun, status tindak lanjut, serta cetak kwitansi dan invoice resmi.</p>
                </div>

                <div className="monitoring-header-actions">
                    <div className="view-switcher" role="tablist" aria-label="Pilih tampilan monitoring">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeView === 'ringkasan'}
                            className={`view-tab ${activeView === 'ringkasan' ? 'active' : ''}`}
                            onClick={() => setActiveView('ringkasan')}
                        >
                            <ListFilter size={16} aria-hidden="true" />
                            <span>Detail &amp; Grafik</span>
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeView === 'matriks'}
                            className={`view-tab ${activeView === 'matriks' ? 'active' : ''}`}
                            onClick={() => setActiveView('matriks')}
                        >
                            <Grid3X3 size={16} aria-hidden="true" />
                            <span>Matriks 12 Bulan</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        className="mon-refresh-btn"
                        onClick={loadAllData}
                        disabled={loading}
                    >
                        <RefreshCw size={16} className={loading ? 'spinning' : ''} aria-hidden="true" />
                        <span>Muat Ulang</span>
                    </button>
                </div>
            </div>

            {!statusTableReady && (
                <div className="mon-notice-banner" role="status">
                    <Info size={18} aria-hidden="true" />
                    <span>
                        Mode lokal aktif untuk status manual (`No Respon` / `Konfirmasi Ibu Devi`). Jalankan file SQL migrasi <code>sql/angsuran_monthly_statuses_migration.sql</code> di Supabase agar perubahan status sinkron di semua perangkat.
                    </span>
                </div>
            )}

            {feedbackMsg && (
                <div className="mon-feedback-banner" role="status">
                    <span>{feedbackMsg}</span>
                    <button
                        type="button"
                        onClick={() => setFeedbackMsg('')}
                        aria-label="Tutup notifikasi"
                    >
                        <X size={16} aria-hidden="true" />
                    </button>
                </div>
            )}

            {/* 4 Interactive Cross-Year Filters + Search */}
            <section className="mon-filter-card" aria-label="Filter Interaktif Lintas Tahun">
                <div className="mon-filter-grid">
                    <div className="mon-filter-field">
                        <label htmlFor="mon-year">Tahun</label>
                        <select
                            id="mon-year"
                            value={yearFilter}
                            onChange={(e) => setYearFilter(e.target.value)}
                        >
                            <option value="all">Semua Tahun</option>
                            {availableYears.map((yr) => (
                                <option key={yr} value={String(yr)}>
                                    {yr}
                                </option>
                            ))}
                        </select>
                    </div>

                    {activeView === 'ringkasan' && (
                        <div className="mon-filter-field">
                            <label htmlFor="mon-month">Bulan</label>
                            <select
                                id="mon-month"
                                value={monthFilter}
                                onChange={(e) => setMonthFilter(e.target.value)}
                            >
                                <option value="all">Semua Bulan</option>
                                {MONTHS_ID.map((m, idx) => (
                                    <option key={m} value={String(idx)}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="mon-filter-field">
                        <label htmlFor="mon-block">Blok</label>
                        <select
                            id="mon-block"
                            value={blockFilter}
                            onChange={(e) => setBlockFilter(e.target.value)}
                        >
                            <option value="all">Semua Blok</option>
                            <option value="Blok A">Blok A</option>
                            <option value="Blok B">Blok B</option>
                        </select>
                    </div>

                    {activeView === 'ringkasan' && (
                        <div className="mon-filter-field">
                            <label htmlFor="mon-status">Status</label>
                            <select
                                id="mon-status"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                            >
                                <option value="all">Semua Status</option>
                                {ALL_STATUS_FILTERS.map((st) => (
                                    <option key={st} value={st}>
                                        {st}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="mon-filter-field mon-search-field">
                        <label htmlFor="mon-search">Cari Warga / Rumah</label>
                        <div className="mon-search-input-wrap">
                            <Search size={17} aria-hidden="true" />
                            <input
                                id="mon-search"
                                type="text"
                                placeholder="Nama warga, A-13, atau catatan..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="mon-filter-reset-wrap">
                        <button
                            type="button"
                            className="mon-reset-btn"
                            onClick={handleResetFilters}
                        >
                            <RotateCcw size={15} aria-hidden="true" />
                            <span>Reset</span>
                        </button>
                    </div>
                </div>
            </section>

            {activeView === 'ringkasan' ? (
                <>
                    {/* 4 Interactive KPI Cards (Click to Quick-Filter) */}
                    <section className="mon-kpi-grid" aria-label="Ringkasan status sesuai filter">
                        <button
                            type="button"
                            className={`mon-kpi-card is-emerald ${statusFilter === 'all' ? 'is-selected' : ''}`}
                            onClick={() => setStatusFilter('all')}
                        >
                            <span className="mon-kpi-label">Total Pemasukan</span>
                            <strong className="mon-kpi-value">{formatRupiah(kpis.totalIncome)}</strong>
                            <span className="mon-kpi-hint">Sesuai filter aktif (klik untuk semua)</span>
                        </button>

                        <button
                            type="button"
                            className={`mon-kpi-card is-green ${statusFilter === 'Lunas' ? 'is-selected' : ''}`}
                            onClick={() => setStatusFilter(statusFilter === 'Lunas' ? 'all' : 'Lunas')}
                        >
                            <span className="mon-kpi-label">Transaksi Lunas</span>
                            <strong className="mon-kpi-value">{kpis.lunasCount}</strong>
                            <span className="mon-kpi-hint">Klik untuk lihat yang sudah lunas</span>
                        </button>

                        <button
                            type="button"
                            className={`mon-kpi-card is-red ${statusFilter === 'No Respon' || statusFilter === 'Belum Bayar' ? 'is-selected' : ''}`}
                            onClick={() => setStatusFilter(statusFilter === 'No Respon' ? 'all' : 'No Respon')}
                        >
                            <span className="mon-kpi-label">Belum Bayar / No Respon</span>
                            <strong className="mon-kpi-value">{kpis.noResponOrUnpaidCount}</strong>
                            <span className="mon-kpi-hint">Perlu penagihan atau kirim invoice</span>
                        </button>

                        <button
                            type="button"
                            className={`mon-kpi-card is-amber ${statusFilter === 'Kurang Bayar' || statusFilter === 'Konfirmasi Ibu Devi' ? 'is-selected' : ''}`}
                            onClick={() => setStatusFilter(statusFilter === 'Konfirmasi Ibu Devi' ? 'all' : 'Konfirmasi Ibu Devi')}
                        >
                            <span className="mon-kpi-label">Konfirmasi &amp; Kurang Bayar</span>
                            <strong className="mon-kpi-value">{kpis.confirmOrShortfallCount}</strong>
                            <span className="mon-kpi-hint">Perlu verifikasi Ibu Devi</span>
                        </button>
                    </section>

                    {/* Mobile Toggle for Charts */}
                    <div className="mon-mobile-chart-toggle">
                        <button
                            type="button"
                            className="mon-toggle-charts-btn"
                            onClick={() => setShowChartsMobile((prev) => !prev)}
                            aria-expanded={showChartsMobile}
                        >
                            <BarChart3 size={18} aria-hidden="true" />
                            <span>
                                {showChartsMobile ? 'Sembunyikan Grafik Ringkasan' : 'Lihat 4 Grafik Ringkasan'}
                            </span>
                        </button>
                    </div>

                    {/* 4 Charts Grid */}
                    <section
                        className={`mon-charts-grid ${showChartsMobile ? 'is-open-mobile' : ''}`}
                        aria-label="Grafik analisis angsuran"
                    >
                        <div className="mon-chart-card">
                            <h3>
                                Tren Pemasukan Bulanan: {compareYears[0]} vs {compareYears[1]}
                            </h3>
                            <div className="mon-chart-box">
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart data={charts.monthlyTrend}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--mon-grid-line)" />
                                        <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'var(--mon-axis)' }} />
                                        <YAxis
                                            tick={{ fontSize: 11, fill: 'var(--mon-axis)' }}
                                            tickFormatter={(v) => `${Math.round(v / 1000000)}jt`}
                                        />
                                        <Tooltip formatter={chartTooltipFormatter} />
                                        <Legend />
                                        <Bar dataKey={String(compareYears[0])} fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey={String(compareYears[1])} fill="#10b981" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="mon-chart-card">
                            <h3>Perbandingan Pemasukan Blok A vs Blok B</h3>
                            <div className="mon-chart-box">
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart data={charts.blockComparison} layout="vertical">
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--mon-grid-line)" />
                                        <XAxis
                                            type="number"
                                            tick={{ fontSize: 11, fill: 'var(--mon-axis)' }}
                                            tickFormatter={(v) => `${Math.round(v / 1000000)}jt`}
                                        />
                                        <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: 'var(--mon-axis)' }} width={64} />
                                        <Tooltip formatter={chartTooltipFormatter} />
                                        <Bar dataKey="total" name="Total Pemasukan" fill="#0d9488" radius={[0, 6, 6, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="mon-chart-card">
                            <h3>Komposisi Status Pembayaran</h3>
                            <div className="mon-chart-box">
                                {charts.statusComposition.length === 0 ? (
                                    <div className="mon-chart-empty">Belum ada data pada filter ini.</div>
                                ) : (
                                    <ResponsiveContainer width="100%" height={250}>
                                        <PieChart>
                                            <Pie
                                                data={charts.statusComposition}
                                                dataKey="value"
                                                nameKey="name"
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={52}
                                                outerRadius={82}
                                                paddingAngle={2}
                                            >
                                                {charts.statusComposition.map((entry) => (
                                                    <Cell key={entry.name} fill={entry.color} />
                                                ))}
                                            </Pie>
                                            <Tooltip />
                                            <Legend />
                                        </PieChart>
                                    </ResponsiveContainer>
                                )}
                            </div>
                        </div>

                        <div className="mon-chart-card">
                            <h3>Ringkasan Pemasukan per Tahun &amp; Blok</h3>
                            <div className="mon-chart-box">
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart data={charts.yearlyByBlock}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--mon-grid-line)" />
                                        <XAxis dataKey="year" tick={{ fontSize: 12, fill: 'var(--mon-axis)' }} />
                                        <YAxis
                                            tick={{ fontSize: 11, fill: 'var(--mon-axis)' }}
                                            tickFormatter={(v) => `${Math.round(v / 1000000)}jt`}
                                        />
                                        <Tooltip formatter={chartTooltipFormatter} />
                                        <Legend />
                                        <Bar dataKey="blokA" name="Blok A" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="blokB" name="Blok B" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </section>

                    {/* Detail Table (Desktop) & Cards (Mobile) */}
                    <section className="mon-detail-section" aria-label="Detail Transaksi dan Status Warga">
                        <div className="mon-detail-head">
                            <div>
                                <h2>Detail Transaksi &amp; Status Warga</h2>
                                <p>{activePeriodSummary} ({filteredRows.length} data)</p>
                            </div>
                        </div>

                        {loading ? (
                            <div className="mon-state-box">Memuat data monitoring angsuran...</div>
                        ) : displayedRows.length === 0 ? (
                            <div className="mon-state-box">
                                Tidak ada data yang cocok dengan filter saat ini. Coba tekan tombol Reset.
                            </div>
                        ) : (
                            <>
                                {/* Desktop Table */}
                                <div className="mon-desktop-table-wrap">
                                    <table className="mon-detail-table">
                                        <thead>
                                            <tr>
                                                <th>ID Transaksi</th>
                                                <th>Periode</th>
                                                <th>Blok / Rumah</th>
                                                <th>Nama Warga</th>
                                                <th>Tgl Bayar</th>
                                                <th>Nominal</th>
                                                <th>Status</th>
                                                <th>Ke</th>
                                                <th>Keterangan</th>
                                                <th>Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {displayedRows.map((row) => {
                                                const slug = STATUS_SLUG[row.status] || 'belum-mulai';
                                                const canEditFollowUp = row.paidAmount === 0;
                                                return (
                                                    <tr key={row.id}>
                                                        <td className="mon-mono">{row.txId}</td>
                                                        <td>{row.monthShort} {row.year}</td>
                                                        <td>
                                                            <span className="mon-block-pill">{row.blockNumber}</span>
                                                            <span className="mon-block-sub">{row.blockGroup}</span>
                                                        </td>
                                                        <td className="mon-resident-cell">{row.residentName}</td>
                                                        <td>{row.paymentDate ? formatDate(row.paymentDate) : '-'}</td>
                                                        <td className="mon-amount-cell">
                                                            <strong>{formatRupiah(row.paidAmount)}</strong>
                                                            {row.shortfallAmount > 0 && row.standardAmount > 0 && (
                                                                <span className="mon-shortfall">
                                                                    Kurang {formatRupiah(row.shortfallAmount)}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td>
                                                            {canEditFollowUp ? (
                                                                <select
                                                                    aria-label={`Ubah status ${row.blockNumber}`}
                                                                    className={`mon-inline-status is-${slug}`}
                                                                    value={
                                                                        EDITABLE_FOLLOWUP_STATUSES.includes(row.status)
                                                                            ? row.status
                                                                            : 'Belum Bayar'
                                                                    }
                                                                    onChange={(e) => handleQuickStatusChange(row, e.target.value)}
                                                                >
                                                                    {EDITABLE_FOLLOWUP_STATUSES.map((opt) => (
                                                                        <option key={opt} value={opt}>
                                                                            {opt}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            ) : (
                                                                <span className={`mon-status-badge is-${slug}`}>
                                                                    {row.status}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td>{row.installmentLabel}</td>
                                                        <td className="mon-notes-cell" title={row.notes}>
                                                            {row.notes}
                                                        </td>
                                                        <td>
                                                            <div className="mon-row-actions">
                                                                {row.paidAmount > 0 && (
                                                                    <button
                                                                        type="button"
                                                                        className="mon-act-btn is-kwitansi"
                                                                        onClick={() => handlePrintKwitansi(row)}
                                                                        title="Cetak Kwitansi Resmi PDF"
                                                                    >
                                                                        <Printer size={14} aria-hidden="true" />
                                                                        <span>Kwitansi</span>
                                                                    </button>
                                                                )}
                                                                {(row.paidAmount === 0 || row.status === 'Kurang Bayar') && (
                                                                    <button
                                                                        type="button"
                                                                        className="mon-act-btn is-invoice"
                                                                        onClick={() => handlePrintInvoice(row)}
                                                                        title="Cetak Invoice Tagihan PDF"
                                                                    >
                                                                        <FileText size={14} aria-hidden="true" />
                                                                        <span>Invoice</span>
                                                                    </button>
                                                                )}
                                                                {row.phone && row.status !== 'Lunas' && (
                                                                    <button
                                                                        type="button"
                                                                        className="mon-act-btn is-wa"
                                                                        onClick={() => handleSendWhatsApp(row)}
                                                                        aria-label={`Kirim WhatsApp ke ${row.residentName}`}
                                                                        title="Kirim pengingat WhatsApp"
                                                                    >
                                                                        <Phone size={14} aria-hidden="true" />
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

                                {/* Mobile Card List (Ibu Devi Friendly on HP) */}
                                <div className="mon-mobile-list">
                                    {displayedRows.map((row) => {
                                        const slug = STATUS_SLUG[row.status] || 'belum-mulai';
                                        const canEditFollowUp = row.paidAmount === 0;
                                        return (
                                            <article key={row.id} className="mon-mobile-card">
                                                <div className="mon-mc-top">
                                                    <div>
                                                        <span className="mon-block-pill">{row.blockNumber}</span>
                                                        <strong className="mon-mc-name">{row.residentName}</strong>
                                                    </div>
                                                    <span className={`mon-status-badge is-${slug}`}>
                                                        {row.status}
                                                    </span>
                                                </div>

                                                <div className="mon-mc-meta">
                                                    <div>
                                                        <span>Periode</span>
                                                        <strong>{row.monthName} {row.year}</strong>
                                                    </div>
                                                    <div>
                                                        <span>Nominal Bayar</span>
                                                        <strong>{formatRupiah(row.paidAmount)}</strong>
                                                    </div>
                                                    <div>
                                                        <span>Angsuran</span>
                                                        <strong>{row.installmentLabel}</strong>
                                                    </div>
                                                    <div>
                                                        <span>Tgl Bayar</span>
                                                        <strong>{row.paymentDate ? formatDate(row.paymentDate) : '-'}</strong>
                                                    </div>
                                                </div>

                                                {row.shortfallAmount > 0 && row.standardAmount > 0 && (
                                                    <div className="mon-mc-shortfall">
                                                        Tagihan Standar {formatRupiah(row.standardAmount)} · Kurang {formatRupiah(row.shortfallAmount)}
                                                    </div>
                                                )}

                                                <p className="mon-mc-notes">{row.notes}</p>

                                                <div className="mon-mc-actions">
                                                    {canEditFollowUp && (
                                                        <button
                                                            type="button"
                                                            className="mon-act-btn is-edit"
                                                            onClick={() => openRowModal(row)}
                                                        >
                                                            <span>Ubah Status</span>
                                                        </button>
                                                    )}
                                                    {row.paidAmount > 0 && (
                                                        <button
                                                            type="button"
                                                            className="mon-act-btn is-kwitansi"
                                                            onClick={() => handlePrintKwitansi(row)}
                                                        >
                                                            <Printer size={15} aria-hidden="true" />
                                                            <span>Kwitansi</span>
                                                        </button>
                                                    )}
                                                    {(row.paidAmount === 0 || row.status === 'Kurang Bayar') && (
                                                        <button
                                                            type="button"
                                                            className="mon-act-btn is-invoice"
                                                            onClick={() => handlePrintInvoice(row)}
                                                        >
                                                            <FileText size={15} aria-hidden="true" />
                                                            <span>Invoice</span>
                                                        </button>
                                                    )}
                                                    {row.phone && row.status !== 'Lunas' && (
                                                        <button
                                                            type="button"
                                                            className="mon-act-btn is-wa"
                                                            onClick={() => handleSendWhatsApp(row)}
                                                        >
                                                            <Phone size={15} aria-hidden="true" />
                                                            <span>WA</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>

                                {visibleCount < filteredRows.length && (
                                    <div className="mon-load-more-wrap">
                                        <button
                                            type="button"
                                            className="mon-load-more-btn"
                                            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                                        >
                                            Tampilkan Lebih Banyak ({filteredRows.length - visibleCount} lagi)
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                </>
            ) : (
                /* Tab 2: Matriks 12 Bulan */
                <section className="mon-matrix-section" aria-label="Matriks pembayaran 12 bulan">
                    <div className="mon-matrix-bar">
                        <div className="year-selector">
                            <button
                                type="button"
                                onClick={() => setYearFilter(String(matrixYear - 1))}
                                aria-label="Tahun sebelumnya"
                            >
                                <ChevronLeft size={20} aria-hidden="true" />
                            </button>
                            <span className="current-year">{matrixYear}</span>
                            <button
                                type="button"
                                onClick={() => setYearFilter(String(matrixYear + 1))}
                                aria-label="Tahun berikutnya"
                            >
                                <ChevronRight size={20} aria-hidden="true" />
                            </button>
                        </div>

                        <div className="status-legend">
                            <div className="legend-item">
                                <CheckCircle size={15} className="text-success" aria-hidden="true" />
                                <span>Lunas</span>
                            </div>
                            <div className="legend-item">
                                <AlertTriangle size={15} className="text-warning" aria-hidden="true" />
                                <span>Kurang Bayar</span>
                            </div>
                            <div className="legend-item">
                                <Clock size={15} className="text-info" aria-hidden="true" />
                                <span>Konfirmasi</span>
                            </div>
                            <div className="legend-item">
                                <span className="legend-dot-red" aria-hidden="true" />
                                <span>No Respon / Belum</span>
                            </div>
                        </div>
                    </div>

                    <div className="monitoring-matrix-container">
                        <table className="monitoring-table">
                            <thead>
                                <tr>
                                    <th className="sticky-col">Unit &amp; Warga</th>
                                    {MONTHS_SHORT.map((m) => (
                                        <th key={m}>{m}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {matrixUnits.length > 0 ? (
                                    matrixUnits.map((unit) => (
                                        <tr key={unit.id}>
                                            <td className="sticky-col unit-info-cell">
                                                <div className="unit-block">{unit.blockNumber}</div>
                                                <div className="unit-name">{unit.residentName}</div>
                                            </td>
                                            {MONTHS_SHORT.map((_, mIdx) => {
                                                const cellRow = matrixLookup.get(`${unit.id}|${mIdx}`);
                                                const st = cellRow?.status || 'Belum Bayar';
                                                const slug = STATUS_SLUG[st] || 'belum-mulai';
                                                return (
                                                    <td
                                                        key={mIdx}
                                                        className="status-cell"
                                                        onClick={() => cellRow && openRowModal(cellRow)}
                                                        title={`${unit.blockNumber} ${MONTHS_ID[mIdx]} ${matrixYear}: ${st}`}
                                                    >
                                                        {st === 'Lunas' ? (
                                                            <div className="status-indicator lunas">
                                                                <CheckCircle size={18} aria-hidden="true" />
                                                            </div>
                                                        ) : st === 'Kurang Bayar' ? (
                                                            <div className="status-indicator kurang">
                                                                <AlertTriangle size={18} aria-hidden="true" />
                                                            </div>
                                                        ) : st === 'Konfirmasi Ibu Devi' ? (
                                                            <div className="status-indicator konfirmasi">
                                                                <Clock size={18} aria-hidden="true" />
                                                            </div>
                                                        ) : (
                                                            <div className={`status-empty is-${slug}`}>
                                                                <div className="dot" />
                                                            </div>
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={13} className="empty-state">
                                            Data unit tidak ditemukan.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* Detail / Edit Follow-Up Modal */}
            {selectedRow && (
                <div className="modal-overlay" onClick={() => setSelectedRow(null)}>
                    <div
                        className="modal detail-modal"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="modal-header">
                            <div>
                                <h3>
                                    {selectedRow.blockNumber} - {selectedRow.residentName}
                                </h3>
                                <p className="modal-sub">
                                    {selectedRow.monthName} {selectedRow.year} ({selectedRow.txId})
                                </p>
                            </div>
                            <button
                                type="button"
                                className="close-btn"
                                onClick={() => setSelectedRow(null)}
                                aria-label="Tutup modal"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>

                        <div className="modal-content">
                            <div className="detail-row">
                                <span className="label">Tagihan Standar</span>
                                <span className="value">{formatRupiah(selectedRow.standardAmount)}</span>
                            </div>
                            <div className="detail-row">
                                <span className="label">Sudah Dibayar</span>
                                <span className="value">{formatRupiah(selectedRow.paidAmount)}</span>
                            </div>
                            {selectedRow.shortfallAmount > 0 && selectedRow.standardAmount > 0 && (
                                <div className="detail-row">
                                    <span className="label">Sisa / Kurang Bayar</span>
                                    <span className="value text-danger">
                                        {formatRupiah(selectedRow.shortfallAmount)}
                                    </span>
                                </div>
                            )}
                            <div className="detail-row">
                                <span className="label">Status Saat Ini</span>
                                <span className={`mon-status-badge is-${STATUS_SLUG[selectedRow.status] || 'belum-mulai'}`}>
                                    {selectedRow.status}
                                </span>
                            </div>

                            {selectedRow.paidAmount > 0 ? (
                                <>
                                    {selectedRow.primaryPayment?.evidenceLink && (
                                        <div className="evidence-section">
                                            <h4>Bukti Pembayaran</h4>
                                            <div className="evidence-preview">
                                                {getThumbnailUrl(selectedRow.primaryPayment.evidenceLink) ? (
                                                    <a
                                                        href={selectedRow.primaryPayment.evidenceLink}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                    >
                                                        <img
                                                            src={getThumbnailUrl(selectedRow.primaryPayment.evidenceLink)}
                                                            alt="Bukti pembayaran"
                                                            className="evidence-img"
                                                        />
                                                    </a>
                                                ) : (
                                                    <a
                                                        href={selectedRow.primaryPayment.evidenceLink}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="link-only"
                                                    >
                                                        <ExternalLink size={18} aria-hidden="true" />
                                                        <span>Buka Link Bukti</span>
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className="mon-modal-doc-actions">
                                        <button
                                            type="button"
                                            className="mon-act-btn is-kwitansi"
                                            onClick={() => handlePrintKwitansi(selectedRow)}
                                        >
                                            <Printer size={16} aria-hidden="true" />
                                            <span>Cetak Kwitansi PDF</span>
                                        </button>
                                        {selectedRow.status === 'Kurang Bayar' && (
                                            <button
                                                type="button"
                                                className="mon-act-btn is-invoice"
                                                onClick={() => handlePrintInvoice(selectedRow)}
                                            >
                                                <FileText size={16} aria-hidden="true" />
                                                <span>Cetak Invoice Kekurangan</span>
                                            </button>
                                        )}
                                    </div>
                                </>
                            ) : (
                                <form onSubmit={handleSaveFollowUpStatus} className="mon-followup-form">
                                    <div className="mon-filter-field">
                                        <label htmlFor="edit-followup-status">Ubah Status Tindak Lanjut</label>
                                        <select
                                            id="edit-followup-status"
                                            value={editStatusValue}
                                            onChange={(e) => setEditStatusValue(e.target.value)}
                                        >
                                            {EDITABLE_FOLLOWUP_STATUSES.map((opt) => (
                                                <option key={opt} value={opt}>
                                                    {opt}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="mon-filter-field">
                                        <label htmlFor="edit-followup-notes">Catatan</label>
                                        <input
                                            id="edit-followup-notes"
                                            type="text"
                                            value={editNotesValue}
                                            onChange={(e) => setEditNotesValue(e.target.value)}
                                            placeholder="Contoh: Sudah dihubungi via WA..."
                                        />
                                    </div>

                                    <div className="mon-modal-doc-actions">
                                        <button
                                            type="submit"
                                            className="mon-save-status-btn"
                                            disabled={savingStatus}
                                        >
                                            {savingStatus ? 'Menyimpan...' : 'Simpan Status'}
                                        </button>
                                        <button
                                            type="button"
                                            className="mon-act-btn is-invoice"
                                            onClick={() => handlePrintInvoice(selectedRow)}
                                        >
                                            <FileText size={16} aria-hidden="true" />
                                            <span>Cetak Invoice</span>
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PaymentMonitoring;
