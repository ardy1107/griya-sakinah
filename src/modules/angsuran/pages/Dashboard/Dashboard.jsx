import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
    getAgingReceivable,
    getUnits,
    getPayments,
    getExpenses,
    getMonthlyStatuses,
    upsertMonthlyStatus
} from '../../utils/database';
import { formatRupiah, formatDate } from '../../utils/format';
import {
    MONTHS_ID,
    computeMonitoringAnalytics,
    isSettledStatus
} from '../../utils/monitoringHelpers';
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
    generateWhatsAppLink,
    getReminderMessage,
    generateInvoice
} from '../../utils/pdfGenerator';
import {
    TrendingUp,
    Building2,
    AlertTriangle,
    Calendar,
    Phone,
    ExternalLink,
    RefreshCw,
    Clock,
    FileText,
    CreditCard,
    Bell,
    Wallet,
    CheckCircle,
    X,
    User,
    MapPin,
    Activity,
    Sparkles,
    ArrowRight,
    RotateCcw,
    Layers,
    ShieldCheck
} from 'lucide-react';
import './Dashboard.css';

const ChartTooltip = ({ active, payload, label, isCurrency = true }) => {
    if (!active || !payload || payload.length === 0) return null;

    return (
        <div className="dash-recharts-tooltip">
            {label && <div className="dash-tooltip-label">{label}</div>}
            <div className="dash-tooltip-items">
                {payload.map((entry, idx) => (
                    <div key={`${entry.name}-${idx}`} className="dash-tooltip-row">
                        <span
                            className="dash-tooltip-dot"
                            style={{ backgroundColor: entry.color || entry.payload?.color || '#10b981' }}
                        />
                        <span className="dash-tooltip-name">{entry.name}</span>
                        <strong className="dash-tooltip-val">
                            {isCurrency ? formatRupiah(entry.value) : `${entry.value} slot`}
                        </strong>
                    </div>
                ))}
            </div>
        </div>
    );
};

const Dashboard = () => {
    const { user, isAdmin } = useAuth();
    const navigate = useNavigate();

    const [units, setUnits] = useState([]);
    const [payments, setPayments] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [monthlyStatuses, setMonthlyStatuses] = useState([]);
    const [agingData, setAgingData] = useState([]);
    const [loading, setLoading] = useState(true);

    // Default Cross-Year Filters: Semua Tahun · Semua Bulan · Semua Blok
    const [yearFilter, setYearFilter] = useState('all');
    const [monthFilter, setMonthFilter] = useState('all');
    const [blockFilter, setBlockFilter] = useState('all');

    const [showWelcome, setShowWelcome] = useState(false);
    const [showUnpaidModal, setShowUnpaidModal] = useState(false);
    const [modalFilterTab, setModalFilterTab] = useState('all'); // 'all' | 'unpaid' | 'confirm'
    const [resolvingUnitId, setResolvingUnitId] = useState(null);

    const isIbuDevi = user?.role === 'developer' || /devi/i.test(user?.name || '');
    const welcomeDisplayName = isIbuDevi ? 'Devi Indah Suhartatik' : (user?.name || 'Ibu Devi');
    const hasActiveFilter = yearFilter !== 'all' || monthFilter !== 'all' || blockFilter !== 'all';

    // Show luxury welcome popup for Ibu Devi on fresh login
    useEffect(() => {
        if (user?.role === 'developer') {
            const welcomeShown = sessionStorage.getItem('welcomeShownThisLogin');
            if (!welcomeShown) {
                setShowWelcome(true);
                sessionStorage.setItem('welcomeShownThisLogin', 'true');
                const timer = setTimeout(() => setShowWelcome(false), 4800);
                return () => clearTimeout(timer);
            }
        }
        return undefined;
    }, [user]);

    const loadData = async () => {
        setLoading(true);
        try {
            const [unitsData, paymentsData, expensesData, statusRes, aging] = await Promise.all([
                getUnits(),
                getPayments(),
                getExpenses(),
                getMonthlyStatuses(),
                getAgingReceivable()
            ]);

            setUnits(Array.isArray(unitsData) ? unitsData : []);
            setPayments(Array.isArray(paymentsData) ? paymentsData : []);
            setExpenses(Array.isArray(expensesData) ? expensesData : []);
            setMonthlyStatuses(Array.isArray(statusRes?.rows) ? statusRes.rows : []);
            setAgingData(Array.isArray(aging) ? aging : []);
        } catch (err) {
            console.error('Error loading dashboard data:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    // Unified Cross-Year Analytics
    const analytics = useMemo(() => {
        return computeMonitoringAnalytics({
            units,
            payments,
            monthlyStatuses,
            yearFilter,
            monthFilter,
            blockFilter,
            statusFilter: 'all',
            searchTerm: ''
        });
    }, [units, payments, monthlyStatuses, yearFilter, monthFilter, blockFilter]);

    const { availableYears, compareYears, filteredRows, kpis, charts } = analytics;

    // Expenses matching selected year & month
    const filteredExpensesTotal = useMemo(() => {
        return expenses
            .filter((exp) => {
                if (!exp.date) return false;
                const d = new Date(exp.date);
                if (Number.isNaN(d.getTime())) return false;
                if (yearFilter !== 'all' && d.getFullYear() !== Number(yearFilter)) return false;
                if (monthFilter !== 'all' && d.getMonth() !== Number(monthFilter)) return false;
                return true;
            })
            .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    }, [expenses, yearFilter, monthFilter]);

    const netBalance = kpis.totalIncome - filteredExpensesTotal;

    // Enhanced Block & Status Analytics for Executive Card
    const blockStatusInsights = useMemo(() => {
        const blokARows = filteredRows.filter((r) => r.blockGroup === 'Blok A');
        const blokBRows = filteredRows.filter((r) => r.blockGroup === 'Blok B');

        const blokATotal = blokARows.reduce((sum, r) => sum + r.paidAmount, 0);
        const blokBTotal = blokBRows.reduce((sum, r) => sum + r.paidAmount, 0);
        const combinedTotal = blokATotal + blokBTotal;

        const blokAPct = combinedTotal > 0 ? Math.round((blokATotal / combinedTotal) * 1000) / 10 : 0;
        const blokBPct = combinedTotal > 0 ? Math.round((100 - blokAPct) * 10) / 10 : 0;

        const blokALunas = blokARows.filter((r) => isSettledStatus(r.status)).length;
        const blokBLunas = blokBRows.filter((r) => isSettledStatus(r.status)).length;

        const totalStatusCount = charts.statusComposition.reduce((s, item) => s + item.value, 0);
        const statusItems = charts.statusComposition.map((item) => ({
            ...item,
            pct: totalStatusCount > 0 ? Math.round((item.value / totalStatusCount) * 1000) / 10 : 0
        }));

        const lunasTotal = charts.statusComposition
            .filter((s) => isSettledStatus(s.name))
            .reduce((sum, s) => sum + s.value, 0);
        const lunasRatePct = totalStatusCount > 0 ? Math.round((lunasTotal / totalStatusCount) * 100) : 0;

        return {
            blocks: [
                {
                    key: 'Blok A',
                    name: 'Blok A',
                    variant: 'emerald',
                    total: blokATotal,
                    pct: blokAPct,
                    lunasCount: blokALunas,
                    totalRows: blokARows.length
                },
                {
                    key: 'Blok B',
                    name: 'Blok B',
                    variant: 'blue',
                    total: blokBTotal,
                    pct: blokBPct,
                    lunasCount: blokBLunas,
                    totalRows: blokBRows.length
                }
            ],
            combinedTotal,
            blokAPct,
            blokBPct,
            totalStatusCount,
            lunasRatePct,
            statusItems
        };
    }, [filteredRows, charts.statusComposition]);

    // Unpaid or attention-needed rows for modal + per-unit grouping
    const unpaidRows = useMemo(() => {
        return filteredRows.filter((r) =>
            ['Belum Bayar', 'No Respon', 'Konfirmasi Ibu Devi', 'Kurang Bayar'].includes(r.status)
        );
    }, [filteredRows]);

    const groupedAttentionUnits = useMemo(() => {
        const map = new Map();
        unpaidRows.forEach((row) => {
            if (modalFilterTab === 'unpaid' && !['Belum Bayar', 'No Respon'].includes(row.status)) {
                return;
            }
            if (modalFilterTab === 'confirm' && !['Konfirmasi Ibu Devi', 'Kurang Bayar'].includes(row.status)) {
                return;
            }

            const existing = map.get(row.unitId) || {
                unitId: row.unitId,
                unit: row.unit,
                blockNumber: row.blockNumber,
                residentName: row.residentName,
                phone: row.phone,
                rows: [],
                totalShortfall: 0,
                unpaidCount: 0,
                confirmCount: 0,
                shortfallCount: 0
            };

            existing.rows.push(row);
            existing.totalShortfall += Number(row.shortfallAmount || row.standardAmount || 0);
            if (['Belum Bayar', 'No Respon'].includes(row.status)) existing.unpaidCount += 1;
            if (row.status === 'Konfirmasi Ibu Devi') existing.confirmCount += 1;
            if (row.status === 'Kurang Bayar') existing.shortfallCount += 1;

            map.set(row.unitId, existing);
        });

        return Array.from(map.values());
    }, [unpaidRows, modalFilterTab]);

    const openAttentionModal = (tab = 'all') => {
        setModalFilterTab(tab);
        setShowUnpaidModal(true);
    };

    const handleResolveUnitConfirmRows = async (group) => {
        const targetRows = group.rows.filter((r) =>
            ['Konfirmasi Ibu Devi', 'Kurang Bayar'].includes(r.status)
        );
        if (targetRows.length === 0) return;

        setResolvingUnitId(group.unitId);
        try {
            await Promise.all(
                targetRows.map((row) =>
                    upsertMonthlyStatus({
                        unitId: row.unitId,
                        year: row.year,
                        month: row.monthIndex + 1,
                        status: 'Selesai / Disesuaikan',
                        notes: 'Diselesaikan oleh Ibu Devi',
                        updatedBy: user?.name || 'Devi Indah Suhartatik'
                    })
                )
            );
            const statusRes = await getMonthlyStatuses();
            setMonthlyStatuses(Array.isArray(statusRes?.rows) ? statusRes.rows : []);
        } catch (err) {
            console.error('Failed resolving unit statuses:', err);
        } finally {
            setResolvingUnitId(null);
        }
    };

    // Cross-Year Trend Summary to balance left chart card height & add executive insight
    const trendSummary = useMemo(() => {
        const prevKey = String(compareYears[0]);
        const currKey = String(compareYears[1]);
        const prevTotal = charts.monthlyTrend.reduce((s, row) => s + Number(row[prevKey] || 0), 0);
        const currTotal = charts.monthlyTrend.reduce((s, row) => s + Number(row[currKey] || 0), 0);
        const diff = currTotal - prevTotal;
        const growthPct = prevTotal > 0 ? Math.round((diff / prevTotal) * 1000) / 10 : null;

        const peak = charts.monthlyTrend.reduce(
            (best, row) => {
                const val = Number(row[currKey] || 0) || Number(row[prevKey] || 0);
                return val > best.val ? { month: row.month, val } : best;
            },
            { month: '-', val: 0 }
        );

        const yearlyTotals = (charts.yearlyByBlock || [])
            .map((y) => ({
                ...y,
                total: Number(y.blokA || 0) + Number(y.blokB || 0)
            }))
            .filter((y) => y.total > 0 || ['2025', '2026', '2027'].includes(y.year));

        return { prevKey, currKey, prevTotal, currTotal, diff, growthPct, peak, yearlyTotals };
    }, [charts.monthlyTrend, charts.yearlyByBlock, compareYears]);

    // Units due within 5 days
    const dueSoonUnits = useMemo(() => {
        const currentDay = new Date().getDate();
        return units
            .filter((unit) => {
                if (unit.status !== 'aktif' || Number(unit.monthlyPayment || 0) === 0) return false;
                const daysUntilDue = Number(unit.dueDay || 10) - currentDay;
                return daysUntilDue >= -2 && daysUntilDue <= 5;
            })
            .map((unit) => ({
                ...unit,
                daysUntilDue: Number(unit.dueDay || 10) - currentDay
            }));
    }, [units]);

    const handleSendReminder = (unit, amount) => {
        const message = getReminderMessage(unit, amount || unit.monthlyPayment);
        const link = generateWhatsAppLink(unit.phone, message);
        window.open(link, '_blank', 'noopener,noreferrer');
    };

    const getDueBadgeClass = (days) => {
        if (days < 0) return 'overdue';
        if (days <= 2) return 'urgent';
        return 'soon';
    };

    const getDueBadgeText = (days) => {
        if (days < 0) return `Lewat ${Math.abs(days)} hari`;
        if (days === 0) return 'Hari ini';
        return `${days} hari lagi`;
    };

    const resetFilters = () => {
        setYearFilter('all');
        setMonthFilter('all');
        setBlockFilter('all');
    };

    const periodTitle = `${yearFilter === 'all' ? 'Semua Tahun' : yearFilter} · ${monthFilter === 'all' ? 'Semua Bulan' : MONTHS_ID[Number(monthFilter)]}${blockFilter === 'all' ? ' · Semua Blok' : ` · ${blockFilter}`}`;

    const heroStatCard = {
        label: 'Total Pemasukan',
        value: formatRupiah(kpis.totalIncome),
        icon: TrendingUp,
        color: 'green',
        change: periodTitle,
        meta: `${kpis.lunasCount} transaksi lunas tercatat`,
        onClick: () => navigate('/angsuran/admin/monitoring'),
        tooltip: 'Total pembayaran angsuran sesuai filter aktif'
    };

    const secondaryStatCards = [
        {
            label: 'Saldo Bersih',
            value: formatRupiah(netBalance),
            icon: CreditCard,
            color: netBalance >= 0 ? 'blue' : 'red',
            change: `Pengeluaran: ${formatRupiah(filteredExpensesTotal)}`,
            onClick: () => navigate('/angsuran/admin/expenses'),
            tooltip: 'Pemasukan dikurangi pengeluaran periode terpilih'
        },
        {
            label: 'Transaksi Lunas',
            value: `${kpis.lunasCount}`,
            icon: CheckCircle,
            color: 'green',
            change: kpis.rapelCount > 0
                ? `${blockStatusInsights.lunasRatePct}% pelunasan (${kpis.rapelCount} rapel)`
                : `${blockStatusInsights.lunasRatePct}% tingkat pelunasan`,
            onClick: () => navigate('/angsuran/admin/monitoring'),
            tooltip: 'Jumlah pembayaran lunas termasuk tertutup rapel & selesai disesuaikan'
        },
        {
            label: 'Konfirmasi & Kurang Bayar',
            value: `${kpis.confirmOrShortfallUnits || 0} Unit`,
            icon: Clock,
            color: 'orange',
            change: kpis.confirmOrShortfallCount > 0
                ? `${kpis.confirmCount} konf · ${kpis.shortfallCount} kurang (${kpis.confirmOrShortfallCount} bln)`
                : 'Semua terkonfirmasi',
            onClick: () => openAttentionModal('confirm'),
            tooltip: 'Jumlah unit & bulan status Konfirmasi Ibu Devi atau Kurang Bayar'
        },
        {
            label: 'Belum Bayar / No Respon',
            value: `${kpis.noResponOrUnpaidUnits || 0} Unit`,
            icon: AlertTriangle,
            color: (kpis.noResponOrUnpaidUnits || 0) > 0 ? 'red' : 'green',
            change: kpis.noResponOrUnpaidCount > 0
                ? `${kpis.noResponOrUnpaidCount} bln belum tertutup rapel`
                : 'Semua lancar / tertutup rapel',
            onClick: () => openAttentionModal('unpaid'),
            tooltip: 'Jumlah unit dengan bulan yang belum tertutup rapel atau perlu pengingat'
        }
    ];

    const quickActions = [
        {
            label: 'Monitoring & Invoice',
            icon: Activity,
            color: 'green',
            onClick: () => navigate('/angsuran/admin/monitoring'),
            tooltip: 'Buka monitoring lintas tahun, cetak kwitansi dan invoice'
        },
        {
            label: 'Input Pembayaran',
            icon: CreditCard,
            color: 'blue',
            onClick: () => navigate('/angsuran/admin/payments'),
            tooltip: 'Catat pembayaran baru dari penghuni'
        },
        {
            label: 'Input Pengeluaran',
            icon: Wallet,
            color: 'orange',
            onClick: () => navigate('/angsuran/admin/expenses'),
            tooltip: 'Catat pengeluaran operasional baru'
        },
        {
            label: 'Laporan & Export',
            icon: FileText,
            color: 'green',
            onClick: () => navigate('/angsuran/admin/reports'),
            tooltip: 'Unduh laporan PDF atau CSV bulanan'
        }
    ];

    return (
        <div className="dashboard">
            {/* Luxury Executive Welcome Popup for Devi Indah Suhartatik */}
            {showWelcome && (
                <div
                    className="welcome-overlay"
                    onClick={() => setShowWelcome(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Sambutan Selamat Datang"
                >
                    <div className="welcome-popup" onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            className="welcome-close-btn"
                            onClick={() => setShowWelcome(false)}
                            aria-label="Tutup sambutan"
                        >
                            <X size={18} />
                        </button>

                        <div className="welcome-crest">
                            <span className="welcome-monogram">DS</span>
                        </div>

                        <div className="welcome-kicker">
                            <Sparkles size={13} aria-hidden="true" />
                            <span>EXECUTIVE DEVELOPER · GRIYA SAKINAH</span>
                        </div>

                        <h2>Selamat Datang Kembali</h2>
                        <p className="welcome-name">{welcomeDisplayName}</p>
                        <p className="welcome-subtitle">
                            Dashboard Monitoring Angsuran Lintas Tahun 2025 – 2027+
                        </p>

                        <div className="welcome-divider" aria-hidden="true">
                            <span />
                            <i />
                            <span />
                        </div>

                        <div className="welcome-snapshot-grid">
                            <div className="welcome-snapshot-item">
                                <span>Total Pemasukan</span>
                                <strong>{loading ? 'Memuat...' : formatRupiah(kpis.totalIncome)}</strong>
                            </div>
                            <div className="welcome-snapshot-item">
                                <span>Transaksi Lunas</span>
                                <strong>{loading ? '...' : `${kpis.lunasCount} Unit/Bln`}</strong>
                            </div>
                            <div className="welcome-snapshot-item">
                                <span>Cakupan Data</span>
                                <strong>Semua Tahun &amp; Blok</strong>
                            </div>
                        </div>

                        <button
                            type="button"
                            className="welcome-enter-btn"
                            onClick={() => setShowWelcome(false)}
                        >
                            <span>Masuk ke Dashboard</span>
                            <ArrowRight size={17} aria-hidden="true" />
                        </button>

                        <div className="welcome-progress" aria-hidden="true">
                            <div className="progress-bar" />
                        </div>
                    </div>
                </div>
            )}

            {/* Executive Page Hero Header */}
            <div className="page-header dash-top-header">
                <div className="dash-title-wrap">
                    <div className="dash-eyebrow">
                        <ShieldCheck size={14} aria-hidden="true" />
                        <span>PORTAL EKSEKUTIF ANGSURAN · {periodTitle}</span>
                    </div>
                    <h1>Dashboard Angsuran</h1>
                    <p>
                        Selamat datang, <strong>{user?.name || 'Pengurus'}</strong>. Ringkasan pembayaran lintas tahun 2025 sampai 2027+.
                    </p>
                </div>

                <div className="dash-header-controls">
                    <button
                        type="button"
                        className="dash-monitoring-link"
                        onClick={() => navigate('/angsuran/admin/monitoring')}
                    >
                        <Activity size={17} aria-hidden="true" />
                        <span>Monitoring Lengkap</span>
                    </button>
                    <button
                        type="button"
                        className="refresh-button"
                        onClick={loadData}
                        disabled={loading}
                    >
                        <RefreshCw size={18} className={loading ? 'spinning' : ''} aria-hidden="true" />
                        <span>Muat Ulang</span>
                    </button>
                </div>
            </div>

            {/* Cross-Year Interactive Filter Ribbon */}
            <div className="dash-filter-card" role="region" aria-label="Filter Dashboard">
                <div className="dash-filter-head">
                    <div className="dash-filter-title">
                        <Layers size={16} aria-hidden="true" />
                        <span>Filter Periode &amp; Blok</span>
                    </div>
                    {hasActiveFilter && (
                        <button
                            type="button"
                            className="dash-reset-btn"
                            onClick={resetFilters}
                        >
                            <RotateCcw size={13} aria-hidden="true" />
                            <span>Reset ke Semua</span>
                        </button>
                    )}
                </div>

                <div className="dash-filter-bar">
                    <div className="dash-filter-group">
                        <label htmlFor="dash-year">
                            <Calendar size={13} aria-hidden="true" />
                            <span>Tahun</span>
                        </label>
                        <select
                            id="dash-year"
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

                    <div className="dash-filter-group">
                        <label htmlFor="dash-month">
                            <Clock size={13} aria-hidden="true" />
                            <span>Bulan</span>
                        </label>
                        <select
                            id="dash-month"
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

                    <div className="dash-filter-group">
                        <label htmlFor="dash-block">
                            <Building2 size={13} aria-hidden="true" />
                            <span>Blok</span>
                        </label>
                        <select
                            id="dash-block"
                            value={blockFilter}
                            onChange={(e) => setBlockFilter(e.target.value)}
                        >
                            <option value="all">Semua Blok</option>
                            <option value="Blok A">Blok A</option>
                            <option value="Blok B">Blok B</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Due Soon Alert - Admin */}
            {isAdmin() && dueSoonUnits.length > 0 && (
                <div className="due-soon-alert">
                    <div className="alert-header">
                        <Bell size={20} aria-hidden="true" />
                        <h4>Jatuh Tempo Dekat ({dueSoonUnits.length} unit)</h4>
                    </div>
                    <div className="due-soon-list">
                        {dueSoonUnits.slice(0, 5).map((unit) => (
                            <div
                                key={unit.id}
                                className="due-soon-item clickable"
                                onClick={() => navigate(`/angsuran/admin/units/${unit.id}`)}
                            >
                                <span className="block-badge">{unit.blockNumber}</span>
                                <span className="resident-name">{unit.residentName}</span>
                                <span className={`due-badge ${getDueBadgeClass(unit.daysUntilDue)}`}>
                                    <Clock size={12} aria-hidden="true" />
                                    {getDueBadgeText(unit.daysUntilDue)}
                                </span>
                                <button
                                    type="button"
                                    className="reminder-btn"
                                    aria-label={`Kirim pengingat ke ${unit.residentName}`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleSendReminder(unit);
                                    }}
                                >
                                    <Phone size={14} aria-hidden="true" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Executive KPI Section (Focal Anchor + 4 Support Cards) */}
            <div className="kpi-executive-layout">
                <div
                    className="stat-card green kpi-hero-card clickable"
                    onClick={heroStatCard.onClick}
                    title={heroStatCard.tooltip}
                >
                    <div className="kpi-hero-top">
                        <div className="stat-icon">
                            <heroStatCard.icon size={26} aria-hidden="true" />
                        </div>
                        <span className="kpi-hero-chip">{heroStatCard.meta}</span>
                    </div>
                    <div className="stat-content">
                        <span className="stat-label">{heroStatCard.label}</span>
                        <span className="stat-value">{heroStatCard.value}</span>
                        <div className="kpi-hero-footer">
                            <span className={`stat-change ${heroStatCard.color}`}>{heroStatCard.change}</span>
                            <span className="kpi-hero-cta">
                                Detail <ArrowRight size={14} aria-hidden="true" />
                            </span>
                        </div>
                    </div>
                </div>

                <div className="stat-cards-secondary">
                    {secondaryStatCards.map((stat, index) => (
                        <div
                            key={index}
                            className={`stat-card ${stat.color} clickable`}
                            onClick={stat.onClick}
                            title={stat.tooltip}
                        >
                            <div className="stat-icon">
                                <stat.icon size={22} aria-hidden="true" />
                            </div>
                            <div className="stat-content">
                                <span className="stat-label">{stat.label}</span>
                                <span className="stat-value">{stat.value}</span>
                                {stat.change && (
                                    <span className={`stat-change ${stat.color}`}>{stat.change}</span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Quick Actions */}
            <div className="quick-actions">
                <h3>Aksi Cepat</h3>
                <div className="quick-actions-grid">
                    {quickActions
                        .filter((act) => isAdmin() || act.label !== 'Input Pembayaran')
                        .map((action, index) => (
                            <button
                                key={index}
                                type="button"
                                className={`quick-action-btn ${action.color}`}
                                onClick={action.onClick}
                                title={action.tooltip}
                            >
                                <action.icon size={19} aria-hidden="true" />
                                <span>{action.label}</span>
                            </button>
                        ))}
                </div>
            </div>

            {/* Cross-Year Charts & Upgraded Perbandingan Blok & Status */}
            <div className="dashboard-grid">
                <div className="dashboard-card chart-card">
                    <div className="card-header dash-card-head-between">
                        <div>
                            <h3>Tren Pemasukan: {compareYears[0]} vs {compareYears[1]}</h3>
                            <span className="dash-card-sub">Perbandingan penerimaan bulanan (Jan – Des)</span>
                        </div>
                        <span className="dash-card-pill">
                            {blockFilter === 'all' ? 'Blok A & B' : blockFilter}
                        </span>
                    </div>
                    <div className="chart-container dash-bar-wrap">
                        <ResponsiveContainer width="100%" height={295}>
                            <BarChart data={charts.monthlyTrend} barGap={6}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.18)" />
                                <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                                <YAxis
                                    tick={{ fill: '#64748b', fontSize: 11 }}
                                    axisLine={false}
                                    tickLine={false}
                                    tickFormatter={(v) => `${Math.round(v / 1000000)}jt`}
                                />
                                <Tooltip content={<ChartTooltip isCurrency />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
                                <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }} />
                                <Bar dataKey={String(compareYears[0])} fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={24} />
                                <Bar dataKey={String(compareYears[1])} fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={24} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="chart-summary-footer">
                        <div className="chart-kpi-strip">
                            <div className="chart-kpi-item prev">
                                <span>Total {trendSummary.prevKey}</span>
                                <strong>{formatRupiah(trendSummary.prevTotal)}</strong>
                            </div>
                            <div className="chart-kpi-item curr">
                                <span>Total {trendSummary.currKey}</span>
                                <strong>{formatRupiah(trendSummary.currTotal)}</strong>
                            </div>
                            <div className="chart-kpi-item peak">
                                <span>Puncak Bulanan ({trendSummary.peak.month})</span>
                                <strong>
                                    {trendSummary.peak.val > 0 ? formatRupiah(trendSummary.peak.val) : '-'}
                                </strong>
                            </div>
                        </div>

                        {trendSummary.yearlyTotals.length > 0 && (
                            <div className="chart-yearly-section">
                                <div className="chart-yearly-head">
                                    <span>Akumulasi Lintas Tahun (klik tahun untuk filter)</span>
                                    {trendSummary.growthPct !== null && (
                                        <span className={`chart-growth-badge ${trendSummary.diff >= 0 ? 'up' : 'down'}`}>
                                            {trendSummary.diff >= 0 ? '+' : ''}
                                            {trendSummary.growthPct}% vs {trendSummary.prevKey}
                                        </span>
                                    )}
                                </div>
                                <div className="chart-yearly-grid">
                                    {trendSummary.yearlyTotals.map((yr) => {
                                        const isActiveYr = yearFilter === yr.year;
                                        return (
                                            <button
                                                key={yr.year}
                                                type="button"
                                                className={`chart-yearly-pill ${isActiveYr ? 'active' : ''}`}
                                                onClick={() => setYearFilter(isActiveYr ? 'all' : yr.year)}
                                            >
                                                <div className="chart-yr-top">
                                                    <span className="chart-yr-label">{yr.year}</span>
                                                    <span className="chart-yr-status">
                                                        {yr.total > 0 ? 'Aktif' : 'Belum'}
                                                    </span>
                                                </div>
                                                <strong className="chart-yr-total">{formatRupiah(yr.total)}</strong>
                                                <small className="chart-yr-blocks">
                                                    A: {formatRupiah(yr.blokA)} · B: {formatRupiah(yr.blokB)}
                                                </small>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Upgraded Executive Perbandingan Blok & Status Card */}
                <div className="dashboard-card block-status-card">
                    <div className="card-header dash-card-head-between">
                        <div>
                            <h3>Perbandingan Blok &amp; Status</h3>
                            <span className="dash-card-sub">Kontribusi blok &amp; komposisi pelunasan</span>
                        </div>
                        <span className="dash-card-pill gold">
                            {blockStatusInsights.totalStatusCount} Slot
                        </span>
                    </div>

                    <div className="bs-body">
                        {/* Block Cards + Proportional Split Meter */}
                        <div className="bs-blocks-grid">
                            {blockStatusInsights.blocks.map((blk) => {
                                const isSelected = blockFilter === blk.key;
                                return (
                                    <button
                                        key={blk.key}
                                        type="button"
                                        className={`bs-block-tile ${blk.variant} ${isSelected ? 'selected' : ''}`}
                                        onClick={() => setBlockFilter(isSelected ? 'all' : blk.key)}
                                        title={`Klik untuk filter ${blk.name}`}
                                    >
                                        <div className="bs-block-top">
                                            <span className="bs-block-name">
                                                <i className="bs-dot" />
                                                {blk.name}
                                            </span>
                                            <span className="bs-block-pct">{blk.pct}%</span>
                                        </div>
                                        <strong className="bs-block-amount">{formatRupiah(blk.total)}</strong>
                                        <span className="bs-block-meta">
                                            {blk.lunasCount} lunas dari {blk.totalRows} catatan
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="bs-split-meter" aria-label="Proporsi pemasukan Blok A dibanding Blok B">
                            <div className="bs-split-track">
                                <div
                                    className="bs-split-fill emerald"
                                    style={{
                                        width: `${blockStatusInsights.combinedTotal > 0 ? blockStatusInsights.blokAPct : 50}%`
                                    }}
                                />
                                <div
                                    className="bs-split-fill blue"
                                    style={{
                                        width: `${blockStatusInsights.combinedTotal > 0 ? blockStatusInsights.blokBPct : 50}%`
                                    }}
                                />
                            </div>
                            <div className="bs-split-labels">
                                <span>Blok A · {blockStatusInsights.blokAPct}%</span>
                                <span>Blok B · {blockStatusInsights.blokBPct}%</span>
                            </div>
                        </div>

                        {/* Status Composition: Donut + Structured Legend */}
                        <div className="bs-status-section">
                            <div className="bs-status-head">
                                <span>Komposisi Status</span>
                                <small>{blockStatusInsights.lunasRatePct}% Lunas</small>
                            </div>

                            {blockStatusInsights.statusItems.length > 0 ? (
                                <div className="bs-status-layout">
                                    <div className="bs-donut-wrap">
                                        <ResponsiveContainer width="100%" height={170}>
                                            <PieChart>
                                                <Pie
                                                    data={blockStatusInsights.statusItems}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={48}
                                                    outerRadius={70}
                                                    paddingAngle={3}
                                                    stroke="none"
                                                >
                                                    {blockStatusInsights.statusItems.map((entry) => (
                                                        <Cell key={entry.name} fill={entry.color} />
                                                    ))}
                                                </Pie>
                                                <Tooltip content={<ChartTooltip isCurrency={false} />} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                        <div className="bs-donut-center">
                                            <strong>{blockStatusInsights.lunasRatePct}%</strong>
                                            <span>Lunas</span>
                                        </div>
                                    </div>

                                    <div className="bs-status-list">
                                        {blockStatusInsights.statusItems.map((item) => {
                                            const isAttention = ['Belum Bayar', 'No Respon', 'Konfirmasi Ibu Devi', 'Kurang Bayar'].includes(item.name);
                                            return (
                                                <button
                                                    key={item.name}
                                                    type="button"
                                                    className={`bs-status-row ${isAttention ? 'attention' : ''}`}
                                                    onClick={() => {
                                                        if (['Belum Bayar', 'No Respon'].includes(item.name)) {
                                                            openAttentionModal('unpaid');
                                                        } else if (['Konfirmasi Ibu Devi', 'Kurang Bayar'].includes(item.name)) {
                                                            openAttentionModal('confirm');
                                                        } else {
                                                            navigate('/angsuran/admin/monitoring');
                                                        }
                                                    }}
                                                >
                                                    <div className="bs-status-row-top">
                                                        <span className="bs-status-label">
                                                            <i style={{ backgroundColor: item.color }} />
                                                            {item.name}
                                                        </span>
                                                        <span className="bs-status-count">
                                                            <strong>{item.value}</strong> ({item.pct}%)
                                                        </span>
                                                    </div>
                                                    <div className="bs-status-bar">
                                                        <div
                                                            style={{
                                                                width: `${Math.max(4, item.pct)}%`,
                                                                backgroundColor: item.color
                                                            }}
                                                        />
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="empty-state compact">Belum ada data pada filter ini.</div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Aging Receivable Table */}
            <div className="dashboard-card">
                <div className="card-header">
                    <h3>
                        <AlertTriangle size={20} className="header-icon" aria-hidden="true" />
                        Unit Perlu Perhatian / Tunggakan (&gt; 30 Hari Terakhir)
                    </h3>
                </div>

                {agingData.length === 0 ? (
                    <div className="empty-state">
                        <Building2 size={48} aria-hidden="true" />
                        <p>Tidak ada tunggakan saat ini</p>
                        <span>Semua penghuni aktif membayar tepat waktu.</span>
                    </div>
                ) : (
                    <div className="table-container">
                        <table className="data-table hover-rows">
                            <thead>
                                <tr>
                                    <th>Blok</th>
                                    <th>Nama Penghuni</th>
                                    <th>Terakhir Bayar</th>
                                    <th>Durasi</th>
                                    <th>Total Dibayar</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {agingData.slice(0, 12).map((unit) => (
                                    <tr
                                        key={unit.id}
                                        onClick={() => navigate(`/angsuran/admin/units/${unit.id}`)}
                                        className="clickable-row"
                                    >
                                        <td>
                                            <span className="block-badge">{unit.blockNumber}</span>
                                        </td>
                                        <td>{unit.residentName}</td>
                                        <td>
                                            <div className="date-cell">
                                                <Calendar size={14} aria-hidden="true" />
                                                {unit.lastPaymentDate ? formatDate(unit.lastPaymentDate) : 'Belum ada'}
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`duration-badge ${unit.daysSincePayment > 60 ? 'critical' : 'warning'}`}>
                                                {unit.daysSincePayment >= 999 ? 'Belum setor' : `${unit.daysSincePayment} hari`}
                                            </span>
                                        </td>
                                        <td>{formatRupiah(unit.totalPaid)}</td>
                                        <td>
                                            <button
                                                type="button"
                                                className="action-button whatsapp"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleSendReminder(unit);
                                                }}
                                            >
                                                <Phone size={14} aria-hidden="true" />
                                                <span>Ingatkan</span>
                                                <ExternalLink size={12} aria-hidden="true" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Unpaid / Confirmation Units Modal (Grouped per Unit) */}
            {showUnpaidModal && (
                <div className="modal-overlay" onClick={() => setShowUnpaidModal(false)}>
                    <div className="unpaid-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <div className="modal-title">
                                <AlertTriangle size={24} className="warning-icon" aria-hidden="true" />
                                <div>
                                    <h3>Perlu Tindak Lanjut ({periodTitle})</h3>
                                    <p>
                                        {groupedAttentionUnits.length} unit · dikelompokkan per rumah agar mudah dicek (rapel otomatis terhitung lunas)
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="modal-close"
                                onClick={() => setShowUnpaidModal(false)}
                                aria-label="Tutup modal"
                            >
                                <X size={20} aria-hidden="true" />
                            </button>
                        </div>

                        <div className="dash-modal-tabs" role="tablist">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={modalFilterTab === 'all'}
                                className={`dash-modal-tab ${modalFilterTab === 'all' ? 'active' : ''}`}
                                onClick={() => setModalFilterTab('all')}
                            >
                                Semua ({unpaidRows.length} bln)
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={modalFilterTab === 'unpaid'}
                                className={`dash-modal-tab ${modalFilterTab === 'unpaid' ? 'active' : ''}`}
                                onClick={() => setModalFilterTab('unpaid')}
                            >
                                Belum Bayar / No Respon ({kpis.noResponOrUnpaidUnits || 0} unit)
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={modalFilterTab === 'confirm'}
                                className={`dash-modal-tab ${modalFilterTab === 'confirm' ? 'active' : ''}`}
                                onClick={() => setModalFilterTab('confirm')}
                            >
                                Konfirmasi &amp; Kurang ({kpis.confirmOrShortfallUnits || 0} unit)
                            </button>
                        </div>

                        <div className="modal-content">
                            {groupedAttentionUnits.length === 0 ? (
                                <div className="empty-state">
                                    <div className="success-icon">✓</div>
                                    <p>Tidak ada tunggakan atau konfirmasi pada tab ini.</p>
                                    <span>Semua periode sudah lunas atau tertutup rapel.</span>
                                </div>
                            ) : (
                                <div className="unpaid-list">
                                    {groupedAttentionUnits.map((group) => {
                                        const visibleMonths = group.rows.slice(0, 6);
                                        const extraCount = group.rows.length - visibleMonths.length;
                                        const hasConfirmOrShortfall = group.confirmCount + group.shortfallCount > 0;
                                        const isResolving = resolvingUnitId === group.unitId;

                                        return (
                                            <div
                                                key={group.unitId}
                                                className="unpaid-item grouped-unit-item"
                                                onClick={() => {
                                                    setShowUnpaidModal(false);
                                                    navigate(`/angsuran/admin/units/${group.unitId}`);
                                                }}
                                            >
                                                <div className="grouped-unit-top">
                                                    <div className="unit-info">
                                                        <div className="unit-blok">
                                                            <MapPin size={15} aria-hidden="true" />
                                                            <span>{group.blockNumber}</span>
                                                            <small className="grouped-count-chip">
                                                                {group.rows.length} bulan
                                                            </small>
                                                        </div>
                                                        <div className="unit-resident">
                                                            <User size={14} aria-hidden="true" />
                                                            <span>{group.residentName}</span>
                                                        </div>
                                                    </div>

                                                    <div className="unit-amount">
                                                        {formatRupiah(group.totalShortfall)}
                                                    </div>
                                                </div>

                                                <div className="grouped-month-pills">
                                                    {visibleMonths.map((r) => (
                                                        <span
                                                            key={r.id}
                                                            className={`grouped-month-pill ${['Belum Bayar', 'No Respon'].includes(r.status) ? 'red' : 'amber'}`}
                                                            title={`${r.monthName} ${r.year}: ${r.status}`}
                                                        >
                                                            {r.monthShort} {String(r.year).slice(-2)} · {r.status === 'Konfirmasi Ibu Devi' ? 'Konf.' : r.status}
                                                        </span>
                                                    ))}
                                                    {extraCount > 0 && (
                                                        <span className="grouped-month-pill more">
                                                            +{extraCount} bulan lain
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="grouped-unit-actions" onClick={(e) => e.stopPropagation()}>
                                                    {group.phone && (
                                                        <button
                                                            type="button"
                                                            className="grouped-btn wa"
                                                            onClick={() => handleSendReminder(group.unit, group.totalShortfall)}
                                                        >
                                                            <Phone size={13} aria-hidden="true" />
                                                            <span>WA Ingatkan</span>
                                                        </button>
                                                    )}
                                                    {hasConfirmOrShortfall && (
                                                        <button
                                                            type="button"
                                                            className="grouped-btn resolve"
                                                            disabled={isResolving}
                                                            onClick={() => handleResolveUnitConfirmRows(group)}
                                                        >
                                                            <CheckCircle size={13} aria-hidden="true" />
                                                            <span>{isResolving ? 'Menyimpan...' : 'Tandai Selesai'}</span>
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="grouped-btn detail"
                                                        onClick={() => {
                                                            setShowUnpaidModal(false);
                                                            navigate(`/angsuran/admin/units/${group.unitId}`);
                                                        }}
                                                    >
                                                        <span>Detail Unit</span>
                                                        <ExternalLink size={12} aria-hidden="true" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="modal-footer">
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setShowUnpaidModal(false)}
                            >
                                Tutup
                            </button>
                            <button
                                type="button"
                                className="btn-primary"
                                onClick={() => {
                                    setShowUnpaidModal(false);
                                    navigate('/angsuran/admin/monitoring');
                                }}
                            >
                                Buka Monitoring Lengkap
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
