import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
    getAgingReceivable,
    getUnits,
    getPayments,
    getExpenses,
    getMonthlyStatuses
} from '../../utils/database';
import { formatRupiah, formatDate } from '../../utils/format';
import {
    MONTHS_ID,
    computeMonitoringAnalytics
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
    Activity
} from 'lucide-react';
import './Dashboard.css';

const Dashboard = () => {
    const { user, isAdmin } = useAuth();
    const navigate = useNavigate();
    const now = new Date();

    const [units, setUnits] = useState([]);
    const [payments, setPayments] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [monthlyStatuses, setMonthlyStatuses] = useState([]);
    const [agingData, setAgingData] = useState([]);
    const [loading, setLoading] = useState(true);

    // Cross-Year Dashboard Filters
    const [yearFilter, setYearFilter] = useState(String(now.getFullYear()));
    const [monthFilter, setMonthFilter] = useState(String(now.getMonth()));
    const [blockFilter, setBlockFilter] = useState('all');

    const [showWelcome, setShowWelcome] = useState(false);
    const [showUnpaidModal, setShowUnpaidModal] = useState(false);

    // Show welcome popup for developer (Ibu Devi) on fresh login
    useEffect(() => {
        if (user?.role === 'developer') {
            const welcomeShown = sessionStorage.getItem('welcomeShownThisLogin');
            if (!welcomeShown) {
                setShowWelcome(true);
                sessionStorage.setItem('welcomeShownThisLogin', 'true');
                setTimeout(() => setShowWelcome(false), 3800);
            }
        }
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

    // Unpaid or attention-needed rows for modal
    const unpaidRows = useMemo(() => {
        return filteredRows.filter((r) =>
            ['Belum Bayar', 'No Respon', 'Konfirmasi Ibu Devi', 'Kurang Bayar'].includes(r.status)
        );
    }, [filteredRows]);

    // Units due within 5 days (only relevant when viewing current month/year)
    const dueSoonUnits = useMemo(() => {
        const currentDay = now.getDate();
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
    }, [units, now]);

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

    const periodTitle = `${yearFilter === 'all' ? 'Semua Tahun' : yearFilter} · ${monthFilter === 'all' ? 'Semua Bulan' : MONTHS_ID[Number(monthFilter)]}${blockFilter === 'all' ? '' : ` · ${blockFilter}`}`;

    const statCards = [
        {
            label: 'Total Pemasukan',
            value: formatRupiah(kpis.totalIncome),
            icon: TrendingUp,
            color: 'green',
            change: periodTitle,
            onClick: () => navigate('/angsuran/admin/monitoring'),
            tooltip: 'Total pembayaran angsuran sesuai filter aktif'
        },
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
            change: 'Klik untuk detail monitoring',
            onClick: () => navigate('/angsuran/admin/monitoring'),
            tooltip: 'Jumlah pembayaran lunas pada filter aktif'
        },
        {
            label: 'Konfirmasi & Kurang Bayar',
            value: `${kpis.confirmOrShortfallCount}`,
            icon: Clock,
            color: 'orange',
            change: kpis.confirmOrShortfallCount > 0 ? 'Perlu cek Ibu Devi' : 'Semua terkonfirmasi',
            onClick: () => setShowUnpaidModal(true),
            tooltip: 'Unit status Konfirmasi Ibu Devi atau Kurang Bayar'
        },
        {
            label: 'Belum Bayar / No Respon',
            value: `${kpis.noResponOrUnpaidCount}`,
            icon: AlertTriangle,
            color: kpis.noResponOrUnpaidCount > 0 ? 'red' : 'green',
            change: kpis.noResponOrUnpaidCount > 0 ? 'Klik untuk kirim pengingat' : 'Semua lancar',
            onClick: () => setShowUnpaidModal(true),
            tooltip: 'Klik untuk melihat daftar unit yang belum bayar atau no respon'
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
            {/* Welcome Popup for Ibu Devi */}
            {showWelcome && (
                <div className="welcome-overlay" onClick={() => setShowWelcome(false)}>
                    <div className="welcome-popup">
                        <h2>Selamat Datang</h2>
                        <p className="welcome-name">{user?.name || 'Ibu Devi'}</p>
                        <p className="welcome-subtitle">Dashboard Monitoring Angsuran Griya Sakinah</p>
                        <div className="welcome-progress">
                            <div className="progress-bar" />
                        </div>
                    </div>
                </div>
            )}

            <div className="page-header dash-top-header">
                <div>
                    <h1>Dashboard Angsuran</h1>
                    <p>Selamat datang, {user?.name || 'Pengurus'}. Ringkasan pembayaran lintas tahun 2025 sampai 2027+.</p>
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

            {/* Cross-Year Interactive Filter Bar */}
            <div className="dash-filter-bar" role="region" aria-label="Filter Dashboard">
                <div className="dash-filter-group">
                    <label htmlFor="dash-year">Tahun</label>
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
                    <label htmlFor="dash-month">Bulan</label>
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
                    <label htmlFor="dash-block">Blok</label>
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

            {/* Stat Cards */}
            <div className="stat-cards">
                {statCards.map((stat, index) => (
                    <div
                        key={index}
                        className={`stat-card ${stat.color} clickable`}
                        onClick={stat.onClick}
                        title={stat.tooltip}
                    >
                        <div className="stat-icon">
                            <stat.icon size={24} aria-hidden="true" />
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
                                <action.icon size={20} aria-hidden="true" />
                                <span>{action.label}</span>
                            </button>
                        ))}
                </div>
            </div>

            {/* Cross-Year Charts Grid */}
            <div className="dashboard-grid">
                <div className="dashboard-card chart-card">
                    <div className="card-header">
                        <h3>Tren Pemasukan: {compareYears[0]} vs {compareYears[1]}</h3>
                    </div>
                    <div className="chart-container" style={{ height: '300px', width: '100%' }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={charts.monthlyTrend}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.15)" />
                                <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                                <YAxis
                                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                                    tickFormatter={(v) => `${Math.round(v / 1000000)}jt`}
                                />
                                <Tooltip formatter={(val) => formatRupiah(val)} />
                                <Legend />
                                <Bar dataKey={String(compareYears[0])} fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                <Bar dataKey={String(compareYears[1])} fill="#10b981" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="dashboard-card">
                    <div className="card-header">
                        <h3>Perbandingan Blok &amp; Status</h3>
                    </div>

                    <div className="dash-block-compare">
                        {charts.blockComparison.map((blk) => (
                            <div key={blk.name} className="dash-block-row">
                                <span>{blk.name}</span>
                                <strong>{formatRupiah(blk.total)}</strong>
                            </div>
                        ))}
                    </div>

                    <div style={{ height: '210px', width: '100%' }}>
                        {charts.statusComposition.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={charts.statusComposition}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={42}
                                        outerRadius={68}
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
                        ) : (
                            <div className="empty-state">Belum ada data pada filter ini.</div>
                        )}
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

            {/* Unpaid / Confirmation Units Modal */}
            {showUnpaidModal && (
                <div className="modal-overlay" onClick={() => setShowUnpaidModal(false)}>
                    <div className="unpaid-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <div className="modal-title">
                                <AlertTriangle size={24} className="warning-icon" aria-hidden="true" />
                                <div>
                                    <h3>Perlu Tindak Lanjut ({periodTitle})</h3>
                                    <p>{unpaidRows.length} data perlu penagihan atau konfirmasi</p>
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

                        <div className="modal-content">
                            {unpaidRows.length === 0 ? (
                                <div className="empty-state">
                                    <p>Semua unit pada filter ini sudah lunas.</p>
                                </div>
                            ) : (
                                <div className="unpaid-list">
                                    {unpaidRows.slice(0, 30).map((row) => (
                                        <div
                                            key={row.id}
                                            className="unpaid-item"
                                            onClick={() => {
                                                setShowUnpaidModal(false);
                                                navigate(`/angsuran/admin/units/${row.unitId}`);
                                            }}
                                        >
                                            <div className="unit-info">
                                                <div className="unit-blok">
                                                    <MapPin size={16} aria-hidden="true" />
                                                    <span>{row.blockNumber}</span>
                                                </div>
                                                <div className="unit-resident">
                                                    <User size={16} aria-hidden="true" />
                                                    <span>{row.residentName}</span>
                                                </div>
                                            </div>
                                            <div className="unit-details">
                                                <div className="unit-phone">
                                                    <span>Status: {row.status}</span>
                                                </div>
                                                <div className="unit-due">
                                                    <Calendar size={14} aria-hidden="true" />
                                                    <span>{row.monthName} {row.year}</span>
                                                </div>
                                            </div>
                                            <div className="dash-unpaid-actions" onClick={(e) => e.stopPropagation()}>
                                                <div className="unit-amount">
                                                    {formatRupiah(row.shortfallAmount || row.standardAmount)}
                                                </div>
                                                <button
                                                    type="button"
                                                    className="dash-inv-mini"
                                                    onClick={() =>
                                                        generateInvoice({
                                                            unit: row.unit,
                                                            year: row.year,
                                                            monthIndex: row.monthIndex,
                                                            standardAmount: row.standardAmount,
                                                            paidAmount: row.paidAmount,
                                                            statusLabel: row.status,
                                                            notes: row.notes
                                                        })
                                                    }
                                                >
                                                    Invoice PDF
                                                </button>
                                            </div>
                                        </div>
                                    ))}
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
