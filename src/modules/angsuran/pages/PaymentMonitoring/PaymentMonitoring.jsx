import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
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
    getUnitBlockGroup,
    isSettledStatus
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
    'Lunas (Rapel)': 'lunas-rapel',
    'Selesai / Disesuaikan': 'selesai',
    'Kurang Bayar': 'kurang-bayar',
    'Konfirmasi Ibu Devi': 'konfirmasi',
    'No Respon': 'no-respon',
    'Belum Bayar': 'belum-bayar',
    'Menunggu Pelunasan': 'menunggu',
    'Belum Mulai / Lainnya': 'belum-mulai'
};

const PAGE_SIZE = 50;

const formatCompactRp = (value) => {
    const num = Number(value || 0);
    if (num <= 0) return '-';
    if (num >= 1_000_000) {
        const jt = num / 1_000_000;
        const formatted = jt % 1 === 0 ? String(jt) : jt.toFixed(2).replace(/0$/, '').replace('.', ',');
        return `${formatted}jt`;
    }
    if (num >= 1_000) {
        return `${Math.round(num / 1_000)}rb`;
    }
    return String(num);
};

const formatCleanInstallment = (label = '') => {
    if (!label || label === '-') return '';
    // Hide corrupted year-like installment numbers (e.g. "Ke-2025")
    if (/Ke-\s*(19|20)\d{2}\b/.test(label)) return '';
    return label;
};

const PaymentMonitoring = () => {
    const { user } = useAuth();
    const isDeveloperOnly = user?.role === 'developer';
    const now = new Date();

    const [units, setUnits] = useState([]);
    const [payments, setPayments] = useState([]);
    const [monthlyStatuses, setMonthlyStatuses] = useState([]);
    const [statusTableReady, setStatusTableReady] = useState(true);
    const [loading, setLoading] = useState(true);

    // View mode: Ibu Devi starts on 'matriks' (12-Month Review Table) to avoid duplicate dashboard/infographics
    const [activeView, setActiveView] = useState(() =>
        user?.role === 'developer' ? 'matriks' : 'ringkasan'
    );
    const [showChartsMobile, setShowChartsMobile] = useState(false);
    const [showPelunasanInMatrix, setShowPelunasanInMatrix] = useState(false);
    const [listScope, setListScope] = useState(() =>
        user?.role === 'developer' ? 'active_only' : 'all'
    );

    // 4 Interactive Cross-Year Filters + Search
    const [yearFilter, setYearFilter] = useState(() =>
        user?.role === 'developer' ? 'all' : String(now.getFullYear())
    );
    const [monthFilter, setMonthFilter] = useState(() =>
        user?.role === 'developer' ? 'all' : String(now.getMonth())
    );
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
    }, [yearFilter, monthFilter, blockFilter, statusFilter, searchTerm, listScope]);

    useEffect(() => {
        if (!selectedRow) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setSelectedRow(null);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [selectedRow]);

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

    // Matrix data for Tab 2 (12 months for selected year, excluding Lunas / Menunggu Pelunasan by default)
    const matrixYear = yearFilter === 'all' ? now.getFullYear() : Number(yearFilter);

    const excludedUnitIds = useMemo(() => {
        const set = new Set();
        units.forEach((u) => {
            if (u.status === 'pending_lunas' || u.status === 'lunas') {
                set.add(u.id);
                return;
            }
            const hasPelunasanUpToYear = monthlyStatuses.some(
                (ms) => ms.unitId === u.id && Number(ms.year) <= matrixYear && ms.status === 'Menunggu Pelunasan'
            );
            const hasPaymentInYear = payments.some((p) => {
                if (p.unitId !== u.id) return false;
                const yrStr = String(p.paymentMonthKey || p.paymentDate || '').slice(0, 4);
                return Number(yrStr) === matrixYear;
            });
            if (hasPelunasanUpToYear && !hasPaymentInYear) {
                set.add(u.id);
            }
        });
        return set;
    }, [units, monthlyStatuses, payments, matrixYear]);

    const { matrixUnits, hiddenPelunasanCount } = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();
        const base = [...units]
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

        const hiddenCount = base.filter((u) => excludedUnitIds.has(u.id)).length;
        const visible = showPelunasanInMatrix
            ? base
            : base.filter((u) => !excludedUnitIds.has(u.id));

        return { matrixUnits: visible, hiddenPelunasanCount: hiddenCount };
    }, [units, blockFilter, searchTerm, excludedUnitIds, showPelunasanInMatrix]);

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

    const matrixSummary = useMemo(() => {
        const byMonth = MONTHS_SHORT.map(() => ({ paidCount: 0, totalAmount: 0 }));
        const byUnit = new Map();
        let grandTotal = 0;
        let grandPaidCells = 0;

        matrixUnits.forEach((unit) => {
            let unitPaidMonths = 0;
            let unitTotal = 0;
            MONTHS_SHORT.forEach((_, mIdx) => {
                const row = matrixLookup.get(`${unit.id}|${mIdx}`);
                if (!row) return;
                if (row.paidAmount > 0) {
                    unitTotal += row.paidAmount;
                    byMonth[mIdx].totalAmount += row.paidAmount;
                    grandTotal += row.paidAmount;
                }
                if (isSettledStatus(row.status)) {
                    unitPaidMonths += 1;
                    byMonth[mIdx].paidCount += 1;
                    grandPaidCells += 1;
                }
            });
            byUnit.set(unit.id, { paidMonths: unitPaidMonths, totalAmount: unitTotal });
        });

        return { byMonth, byUnit, grandTotal, grandPaidCells };
    }, [matrixUnits, matrixLookup]);

    const handleResetFilters = () => {
        setYearFilter(isDeveloperOnly ? 'all' : String(now.getFullYear()));
        setMonthFilter(isDeveloperOnly ? 'all' : String(now.getMonth()));
        setBlockFilter('all');
        setStatusFilter('all');
        setSearchTerm('');
        setListScope(isDeveloperOnly ? 'active_only' : 'all');
    };

    const isNonEditableStatusRow = (row) =>
        !row ||
        row.status === 'Menunggu Pelunasan' ||
        isSettledStatus(row.status) ||
        row.unit?.status === 'pending_lunas' ||
        row.unit?.status === 'lunas';

    const canEditRowStatus = (row) =>
        !isDeveloperOnly && row?.paidAmount === 0 && !isNonEditableStatusRow(row);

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

    const scopedFilteredRows = useMemo(() => {
        if (statusFilter !== 'all' || listScope === 'all') {
            return filteredRows;
        }
        if (listScope === 'paid') {
            return filteredRows.filter((r) => r.paidAmount > 0);
        }
        // 'active_only': hide Menunggu Pelunasan / Lunas units without payment in that period
        return filteredRows.filter(
            (r) => r.paidAmount > 0 || (r.status !== 'Menunggu Pelunasan' && r.unit?.status !== 'pending_lunas' && r.unit?.status !== 'lunas')
        );
    }, [filteredRows, statusFilter, listScope]);

    const displayedRows = scopedFilteredRows.slice(0, visibleCount);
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
                <div className="monitoring-title-group">
                    <span className="monitoring-eyebrow">
                        {isDeveloperOnly ? 'Sinkronisasi Catatan' : 'Monitoring Angsuran'}
                    </span>
                    <h1>{isDeveloperOnly ? 'Cek & Review Pembayaran' : 'Monitoring Pembayaran Warga'}</h1>
                    <p>
                        {isDeveloperOnly
                            ? 'Review seluruh setoran per rumah tiap bulan (Matriks 12 Bulan & Daftar Transaksi) untuk sinkronisasi dengan catatan Anda.'
                            : 'Pantau cicilan lintas tahun, status tindak lanjut, serta cetak kwitansi dan invoice resmi.'}
                    </p>
                </div>

                <div className="monitoring-header-actions">
                    <div className="view-switcher" role="tablist" aria-label="Pilih tampilan pembayaran">
                        {isDeveloperOnly ? (
                            <>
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
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeView === 'ringkasan'}
                                    className={`view-tab ${activeView === 'ringkasan' ? 'active' : ''}`}
                                    onClick={() => setActiveView('ringkasan')}
                                >
                                    <ListFilter size={16} aria-hidden="true" />
                                    <span>Daftar Per Bulan</span>
                                </button>
                            </>
                        ) : (
                            <>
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
                            </>
                        )}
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
                <div className={`mon-filter-grid ${activeView === 'matriks' ? 'is-matrix-filter' : ''}`}>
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
                    {/* Avoid duplicate KPI cards & 4 infographics for Ibu Devi (charts stay strictly on Dashboard) */}
                    {!isDeveloperOnly && (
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
                            <strong className="mon-kpi-value">{kpis.noResponOrUnpaidUnits || 0} Unit</strong>
                            <span className="mon-kpi-hint">
                                {kpis.noResponOrUnpaidCount} bulan belum tertutup rapel
                            </span>
                        </button>

                        <button
                            type="button"
                            className={`mon-kpi-card is-amber ${statusFilter === 'Kurang Bayar' || statusFilter === 'Konfirmasi Ibu Devi' ? 'is-selected' : ''}`}
                            onClick={() => setStatusFilter(statusFilter === 'Konfirmasi Ibu Devi' ? 'all' : 'Konfirmasi Ibu Devi')}
                        >
                            <span className="mon-kpi-label">Konfirmasi &amp; Kurang Bayar</span>
                            <strong className="mon-kpi-value">{kpis.confirmOrShortfallUnits || 0} Unit</strong>
                            <span className="mon-kpi-hint">
                                {kpis.confirmCount} konfirmasi · {kpis.shortfallCount} kurang bayar
                            </span>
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
                        </>
                    )}

                    {/* Detail Table (Desktop) & Cards (Mobile) */}
                    <section className="mon-detail-section" aria-label="Detail Transaksi dan Status Warga">
                        <div className="mon-detail-head">
                            <div>
                                <h2>Detail Transaksi &amp; Status Warga</h2>
                                <p>{activePeriodSummary} ({scopedFilteredRows.length} data)</p>
                            </div>
                            {statusFilter === 'all' && (
                                <div className="mon-scope-pills" role="group" aria-label="Filter cepat daftar transaksi">
                                    <button
                                        type="button"
                                        className={`mon-scope-pill ${listScope === 'active_only' ? 'is-active' : ''}`}
                                        onClick={() => setListScope('active_only')}
                                    >
                                        Unit Aktif
                                    </button>
                                    <button
                                        type="button"
                                        className={`mon-scope-pill ${listScope === 'paid' ? 'is-active' : ''}`}
                                        onClick={() => setListScope('paid')}
                                    >
                                        Setoran Masuk
                                    </button>
                                    <button
                                        type="button"
                                        className={`mon-scope-pill ${listScope === 'all' ? 'is-active' : ''}`}
                                        onClick={() => setListScope('all')}
                                    >
                                        Semua Unit
                                    </button>
                                </div>
                            )}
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
                                                const canEditFollowUp = canEditRowStatus(row);
                                                return (
                                                    <tr
                                                        key={row.id}
                                                        className="mon-clickable-row"
                                                        onClick={() => openRowModal(row)}
                                                        tabIndex={0}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter' || e.key === ' ') {
                                                                e.preventDefault();
                                                                openRowModal(row);
                                                            }
                                                        }}
                                                        title="Klik untuk lihat detail pembayaran"
                                                    >
                                                        <td className="mon-mono">{row.txId}</td>
                                                        <td className="mon-nowrap">{row.monthShort} {row.year}</td>
                                                        <td className="mon-nowrap">
                                                            <span className="mon-block-pill">{row.blockNumber}</span>
                                                            <span className="mon-block-sub">{row.blockGroup}</span>
                                                        </td>
                                                        <td className="mon-resident-cell">{row.residentName}</td>
                                                        <td className="mon-nowrap">{row.paymentDate ? formatDate(row.paymentDate) : '-'}</td>
                                                        <td className="mon-amount-cell">
                                                            <strong>{formatRupiah(row.paidAmount)}</strong>
                                                            {row.shortfallAmount > 0 && row.standardAmount > 0 && (
                                                                <span className="mon-shortfall">
                                                                    Kurang {formatRupiah(row.shortfallAmount)}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="mon-nowrap" onClick={(e) => e.stopPropagation()}>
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
                                                        <td className="mon-nowrap">{formatCleanInstallment(row.installmentLabel) || '-'}</td>
                                                        <td className="mon-notes-cell" title={row.notes}>
                                                            {row.notes}
                                                        </td>
                                                        <td onClick={(e) => e.stopPropagation()}>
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
                                                                {!isDeveloperOnly && (row.paidAmount === 0 || row.status === 'Kurang Bayar') && (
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
                                                                {!isDeveloperOnly && row.phone && row.status !== 'Lunas' && (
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
                                        const canEditFollowUp = canEditRowStatus(row);
                                        return (
                                            <article
                                                key={row.id}
                                                className="mon-mobile-card mon-clickable-card"
                                                onClick={() => openRowModal(row)}
                                            >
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

                                                <div className="mon-mc-actions" onClick={(e) => e.stopPropagation()}>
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
                                                    {!isDeveloperOnly && (row.paidAmount === 0 || row.status === 'Kurang Bayar') && (
                                                        <button
                                                            type="button"
                                                            className="mon-act-btn is-invoice"
                                                            onClick={() => handlePrintInvoice(row)}
                                                        >
                                                            <FileText size={15} aria-hidden="true" />
                                                            <span>Invoice</span>
                                                        </button>
                                                    )}
                                                    {!isDeveloperOnly && row.phone && row.status !== 'Lunas' && (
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

                                {visibleCount < scopedFilteredRows.length && (
                                    <div className="mon-load-more-wrap">
                                        <button
                                            type="button"
                                            className="mon-load-more-btn"
                                            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                                        >
                                            Tampilkan Lebih Banyak ({scopedFilteredRows.length - visibleCount} lagi)
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                </>
            ) : (
                /* Tab 2: Matriks 12 Bulan Detail (Khusus Unit Aktif Bayar) */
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

                        <div className="mon-matrix-meta-bar">
                            <span className="mon-matrix-count">
                                Menampilkan <strong>{matrixUnits.length} unit aktif bayar</strong>
                                {!showPelunasanInMatrix && hiddenPelunasanCount > 0 && (
                                    <> · {hiddenPelunasanCount} unit Lunas / Menunggu Pelunasan disembunyikan</>
                                )}
                            </span>
                            {hiddenPelunasanCount > 0 && (
                                <button
                                    type="button"
                                    className="mon-pelunasan-toggle"
                                    onClick={() => setShowPelunasanInMatrix((prev) => !prev)}
                                >
                                    {showPelunasanInMatrix ? 'Sembunyikan Pelunasan' : 'Tampilkan Pelunasan'}
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="status-legend">
                        <div className="legend-item">
                            <span className="legend-chip is-lunas">2,45jt</span>
                            <span>Lunas / Tertutup Rapel</span>
                        </div>
                        <div className="legend-item">
                            <span className="legend-chip is-kurang">Kurang</span>
                            <span>Kurang Bayar</span>
                        </div>
                        <div className="legend-item">
                            <span className="legend-chip is-konfirmasi">Konf.</span>
                            <span>Konfirmasi Ibu Devi</span>
                        </div>
                        <div className="legend-item">
                            <span className="legend-chip is-no-respon">No Resp</span>
                            <span>No Respon / Belum Bayar</span>
                        </div>
                        <div className="legend-item">
                            <span className="legend-chip is-belum-mulai">-</span>
                            <span>Belum Mulai</span>
                        </div>
                    </div>

                    <div className="monitoring-matrix-container">
                        <table className="monitoring-table mon-matrix-detailed">
                            <thead>
                                <tr>
                                    <th className="sticky-col">Unit &amp; Warga</th>
                                    {MONTHS_SHORT.map((m) => (
                                        <th key={m}>{m}</th>
                                    ))}
                                    <th className="sticky-col-right">Rekap {matrixYear}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {matrixUnits.length > 0 ? (
                                    matrixUnits.map((unit) => {
                                        const uSummary = matrixSummary.byUnit.get(unit.id) || { paidMonths: 0, totalAmount: 0 };
                                        return (
                                            <tr key={unit.id}>
                                                <td className="sticky-col unit-info-cell">
                                                    <div className="unit-block">{unit.blockNumber}</div>
                                                    <div className="unit-name">{unit.residentName}</div>
                                                    {unit.monthlyPayment > 0 && (
                                                        <div className="unit-std">
                                                            Std: {formatCompactRp(unit.monthlyPayment)}/bln
                                                        </div>
                                                    )}
                                                </td>
                                                {MONTHS_SHORT.map((_, mIdx) => {
                                                    const cellRow = matrixLookup.get(`${unit.id}|${mIdx}`);
                                                    const st = cellRow?.status || 'Belum Mulai / Lainnya';
                                                    const slug = STATUS_SLUG[st] || 'belum-mulai';
                                                    const cleanKe = formatCleanInstallment(cellRow?.installmentLabel);
                                                    const primaryText =
                                                        st === 'Lunas' || st === 'Kurang Bayar' || (st === 'Selesai / Disesuaikan' && cellRow?.paidAmount > 0)
                                                            ? formatCompactRp(cellRow?.paidAmount)
                                                            : st === 'Lunas (Rapel)'
                                                                ? 'Rapel'
                                                                : st === 'Selesai / Disesuaikan'
                                                                    ? 'Sesuai'
                                                                    : st === 'Konfirmasi Ibu Devi'
                                                                        ? 'Konf.'
                                                                        : st === 'No Respon'
                                                                            ? 'No Resp'
                                                                            : st === 'Belum Bayar'
                                                                                ? 'Belum'
                                                                                : st === 'Menunggu Pelunasan'
                                                                                    ? 'Pelunasan'
                                                                                    : '-';
                                                    const subText =
                                                        st === 'Lunas'
                                                            ? (cleanKe || 'Lunas')
                                                            : st === 'Lunas (Rapel)'
                                                                ? 'Tertutup'
                                                                : st === 'Selesai / Disesuaikan'
                                                                    ? 'Selesai'
                                                                    : st === 'Kurang Bayar'
                                                                        ? 'Kurang'
                                                                        : st === 'Konfirmasi Ibu Devi'
                                                                            ? 'Ibu Devi'
                                                                            : '';
                                                    return (
                                                        <td key={mIdx} className="status-cell">
                                                            <button
                                                                type="button"
                                                                className={`matrix-cell-btn is-${slug}`}
                                                                onClick={() => cellRow && openRowModal(cellRow)}
                                                                title={`${unit.blockNumber} ${MONTHS_ID[mIdx]} ${matrixYear} • ${st}${cellRow?.paidAmount ? ` (${formatRupiah(cellRow.paidAmount)})` : ''}`}
                                                            >
                                                                <span className="mcb-main">{primaryText}</span>
                                                                {subText && <span className="mcb-sub">{subText}</span>}
                                                            </button>
                                                        </td>
                                                    );
                                                })}
                                                <td className="sticky-col-right unit-summary-cell" title={`Total ${matrixYear}: ${formatRupiah(uSummary.totalAmount)}`}>
                                                    <div className="us-count">{uSummary.paidMonths}/12 bln</div>
                                                    <div className="us-total">
                                                        {uSummary.totalAmount > 0 ? `Rp ${formatCompactRp(uSummary.totalAmount)}` : 'Rp 0'}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={14} className="empty-state">
                                            Data unit aktif tidak ditemukan pada filter ini.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                            {matrixUnits.length > 0 && (
                                <tfoot>
                                    <tr className="matrix-total-row">
                                        <td className="sticky-col">
                                            <div className="unit-block">TOTAL BULAN</div>
                                            <div className="unit-name">{matrixUnits.length} unit aktif</div>
                                        </td>
                                        {matrixSummary.byMonth.map((m, idx) => (
                                            <td key={idx} className="matrix-foot-cell" title={`${MONTHS_ID[idx]} ${matrixYear}: ${formatRupiah(m.totalAmount)}`}>
                                                <div className="mfc-count">{m.paidCount} lunas</div>
                                                <div className="mfc-total">
                                                    {m.totalAmount > 0 ? formatCompactRp(m.totalAmount) : '-'}
                                                </div>
                                            </td>
                                        ))}
                                        <td className="sticky-col-right matrix-grand-cell" title={`Grand Total ${matrixYear}: ${formatRupiah(matrixSummary.grandTotal)}`}>
                                            <div className="us-count">{matrixSummary.grandPaidCells} lunas</div>
                                            <div className="us-total">
                                                Rp {formatCompactRp(matrixSummary.grandTotal)}
                                            </div>
                                        </td>
                                    </tr>
                                </tfoot>
                            )}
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
                                <span className="label">Tanggal Bayar</span>
                                <span className="value">
                                    {selectedRow.paymentDate ? formatDate(selectedRow.paymentDate) : '-'}
                                </span>
                            </div>
                            <div className="detail-row">
                                <span className="label">Angsuran Ke-</span>
                                <span className="value">
                                    {formatCleanInstallment(selectedRow.installmentLabel) || '-'}
                                </span>
                            </div>
                            <div className="detail-row">
                                <span className="label">Tagihan Standar</span>
                                <span className="value">{formatRupiah(selectedRow.standardAmount)}</span>
                            </div>
                            <div className="detail-row">
                                <span className="label">Sudah Dibayar</span>
                                <span className="value text-success">{formatRupiah(selectedRow.paidAmount)}</span>
                            </div>
                            {selectedRow.addonTotal > 0 && (
                                <div className="detail-row">
                                    <span className="label">Bangunan Tambahan</span>
                                    <span className="value">{formatRupiah(selectedRow.addonTotal)}</span>
                                </div>
                            )}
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
                            {selectedRow.notes && (
                                <div className="detail-note-box">
                                    <span className="label">Keterangan</span>
                                    <p>{selectedRow.notes}</p>
                                </div>
                            )}

                            {selectedRow.allPayments && selectedRow.allPayments.length > 1 && (
                                <div className="detail-tx-list">
                                    <h4>Rincian Transaksi Bulan Ini ({selectedRow.allPayments.length})</h4>
                                    {selectedRow.allPayments.map((tx, idx) => (
                                        <div key={tx.id || idx} className="detail-tx-item">
                                            <div>
                                                <strong>{formatRupiah(tx.amount)}</strong>
                                                <span>
                                                    {tx.paymentDate ? formatDate(tx.paymentDate) : '-'}
                                                    {tx.installmentNo && Number(tx.installmentNo) < 1900 ? ` · Ke-${tx.installmentNo}` : ''}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                className="mon-act-btn is-kwitansi"
                                                onClick={() => generateKwitansi(tx, selectedRow.unit, {
                                                    txId: selectedRow.txId,
                                                    periodLabel: `${selectedRow.monthName} ${selectedRow.year}`
                                                })}
                                            >
                                                <Printer size={13} aria-hidden="true" />
                                                <span>Kwitansi</span>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}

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
                                        {!isDeveloperOnly && selectedRow.status === 'Kurang Bayar' && (
                                            <>
                                                <button
                                                    type="button"
                                                    className="mon-act-btn is-invoice"
                                                    onClick={() => handlePrintInvoice(selectedRow)}
                                                >
                                                    <FileText size={16} aria-hidden="true" />
                                                    <span>Cetak Invoice Kekurangan</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    className="mon-save-status-btn"
                                                    onClick={() => {
                                                        handleQuickStatusChange(selectedRow, 'Selesai / Disesuaikan');
                                                        setSelectedRow(null);
                                                    }}
                                                >
                                                    Tandai Selesai / Disesuaikan
                                                </button>
                                            </>
                                        )}
                                        <Link
                                            to={`/angsuran/admin/units/${selectedRow.unitId}`}
                                            className="mon-act-btn is-edit"
                                        >
                                            <ExternalLink size={15} aria-hidden="true" />
                                            <span>Profil Unit</span>
                                        </Link>
                                    </div>
                                </>
                            ) : canEditRowStatus(selectedRow) ? (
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
                            ) : (
                                <div className="mon-modal-doc-actions">
                                    <Link
                                        to={`/angsuran/admin/units/${selectedRow.unitId}`}
                                        className="mon-act-btn is-edit"
                                    >
                                        <ExternalLink size={15} aria-hidden="true" />
                                        <span>Lihat Profil Unit</span>
                                    </Link>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PaymentMonitoring;
