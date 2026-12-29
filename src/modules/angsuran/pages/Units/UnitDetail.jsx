import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    getUnitById,
    getPaymentsByUnit,
    getMonthlyStatuses
} from '../../utils/database';
import { formatRupiah, formatDateLong as formatDate } from '../../utils/format';
import { generateWhatsAppLink, generateKwitansi } from '../../utils/pdfGenerator';
import {
    MONTHS_ID,
    MONTHS_SHORT,
    buildMonitoringRecords,
    getAvailableYears,
    parsePaymentPeriod
} from '../../utils/monitoringHelpers';
import {
    ArrowLeft,
    User,
    Phone,
    MapPin,
    Calendar,
    CreditCard,
    CheckCircle,
    Clock,
    ExternalLink,
    MessageCircle,
    TrendingUp,
    Printer,
    Wallet,
    AlertTriangle
} from 'lucide-react';
import './UnitDetail.css';
import './UnitDetail_extras.css';

const UnitDetail = () => {
    const { unitId } = useParams();
    const navigate = useNavigate();
    const [unit, setUnit] = useState(null);
    const [payments, setPayments] = useState([]);
    const [monthlyStatuses, setMonthlyStatuses] = useState([]);
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [historyFilter, setHistoryFilter] = useState('all');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const loadData = async () => {
            if (!unitId) return;
            setLoading(true);
            try {
                const [unitData, paymentData, statusRes] = await Promise.all([
                    getUnitById(unitId),
                    getPaymentsByUnit(unitId),
                    getMonthlyStatuses()
                ]);
                const safePayments = (Array.isArray(paymentData) ? paymentData : []).sort((a, b) => {
                    const da = new Date(a.paymentDate || a.createdAt || 0).getTime();
                    const db = new Date(b.paymentDate || b.createdAt || 0).getTime();
                    return db - da;
                });
                const unitStatuses = (Array.isArray(statusRes?.rows) ? statusRes.rows : [])
                    .filter((s) => s.unitId === unitId);

                setUnit(unitData);
                setPayments(safePayments);
                setMonthlyStatuses(unitStatuses);

                const years = getAvailableYears(safePayments, unitStatuses);
                const thisYr = new Date().getFullYear();
                setSelectedYear(years.includes(thisYr) ? thisYr : (years[0] || thisYr));
            } catch (err) {
                console.error('Error loading unit data:', err);
            } finally {
                setLoading(false);
            }
        };
        loadData();
    }, [unitId]);

    const availableYears = useMemo(() => getAvailableYears(payments, monthlyStatuses), [payments, monthlyStatuses]);

    const pokokPayments = useMemo(() => payments.filter((p) => p.category === 'pokok'), [payments]);
    const tambahanPayments = useMemo(() => payments.filter((p) => p.category === 'tambahan'), [payments]);
    const totalPaid = useMemo(() => payments.reduce((sum, p) => sum + Number(p.amount || 0), 0), [payments]);
    const totalTambahanPaid = useMemo(() => tambahanPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0), [tambahanPayments]);

    const latestValidInstallment = useMemo(() => {
        const valid = pokokPayments
            .filter((p) => p.installmentNo && Number(p.installmentNo) < 1900)
            .sort((a, b) => Number(b.installmentNo) - Number(a.installmentNo));
        return valid[0] || null;
    }, [pokokPayments]);

    const yearRows = useMemo(() => {
        if (!unit) return [];
        return buildMonitoringRecords({
            units: [unit],
            payments,
            monthlyStatuses,
            years: [selectedYear],
            monthFilter: 'all'
        });
    }, [unit, payments, monthlyStatuses, selectedYear]);

    const filteredPayments = useMemo(() => {
        if (historyFilter === 'all') return payments;
        return payments.filter((p) => {
            const period = parsePaymentPeriod(p);
            return period?.year === selectedYear;
        });
    }, [payments, historyFilter, selectedYear]);

    const handleWhatsApp = () => {
        if (!unit || !unit.phone) return;
        const message = `Assalamualaikum Bapak/Ibu ${unit.residentName} (Blok ${unit.blockNumber}),\n\nIni adalah pesan dari Pengelola Griya Sakinah.`;
        window.open(generateWhatsAppLink(unit.phone, message), '_blank', 'noopener,noreferrer');
    };

    const handlePrintReceipt = (payment) => {
        if (!unit || !payment) return;
        const blockClean = String(unit.blockNumber || '').replace(/[^A-Za-z0-9]/g, '');
        const period = parsePaymentPeriod(payment);
        const txId = period
            ? `TRX-${period.year}-${String(period.monthIndex + 1).padStart(2, '0')}-${blockClean}`
            : undefined;
        generateKwitansi(payment, unit, { txId });
    };

    const unitStatusBadge = () => {
        if (!unit) return null;
        if (unit.status === 'lunas') return { text: 'Unit Lunas', cls: 'is-lunas' };
        if (unit.status === 'pending_lunas') return { text: 'Menunggu Pelunasan', cls: 'is-pending' };
        return { text: 'Aktif Bayar', cls: 'is-aktif' };
    };

    if (loading) {
        return <div className="loading">Memuat detail unit...</div>;
    }

    if (!unit) {
        return (
            <div className="unit-detail">
                <div className="not-found">
                    <h2>Unit tidak ditemukan</h2>
                    <button onClick={() => navigate('/angsuran/admin/units')} className="secondary-button">
                        <ArrowLeft size={18} />
                        Kembali ke Data Unit
                    </button>
                </div>
            </div>
        );
    }

    const statusMeta = unitStatusBadge();
    const lunasCountYear = yearRows.filter((r) => r.status === 'Lunas').length;

    return (
        <div className="unit-detail">
            <div className="page-header ud-header">
                <button onClick={() => navigate('/angsuran/admin/units')} className="back-button" aria-label="Kembali">
                    <ArrowLeft size={20} />
                </button>
                <div className="ud-header-titles">
                    <div className="ud-title-row">
                        <h1>Detail Unit {unit.blockNumber}</h1>
                        <span className={`ud-status-pill ${statusMeta.cls}`}>{statusMeta.text}</span>
                    </div>
                    <p>Ringkasan unit, status bulanan, dan riwayat pembayaran lengkap (pencatatan sistem mulai 2025)</p>
                </div>
            </div>

            {/* Unit Info Grid */}
            <div className="info-grid">
                <div className="info-card primary">
                    <div className="info-icon"><User size={24} /></div>
                    <div className="info-content">
                        <span className="info-label">Nama Penghuni</span>
                        <span className="info-value">{unit.residentName}</span>
                    </div>
                </div>

                <div className="info-card">
                    <div className="info-icon blue"><MapPin size={24} /></div>
                    <div className="info-content">
                        <span className="info-label">Blok &amp; Jatuh Tempo</span>
                        <span className="info-value">{unit.blockNumber} · Tgl {unit.dueDay || 10}</span>
                    </div>
                </div>

                <div className="info-card">
                    <div className="info-icon green"><Wallet size={24} /></div>
                    <div className="info-content">
                        <span className="info-label">Tagihan Pokok / Bulan</span>
                        <span className="info-value">
                            {unit.monthlyPayment > 0 ? formatRupiah(unit.monthlyPayment) : 'Belum diatur'}
                        </span>
                    </div>
                </div>

                <div className="info-card">
                    <div className="info-icon purple"><Phone size={24} /></div>
                    <div className="info-content">
                        <span className="info-label">No. HP / WhatsApp</span>
                        <span className="info-value">{unit.phone || '-'}</span>
                    </div>
                    {unit.phone && (
                        <button className="wa-button" onClick={handleWhatsApp} title="Hubungi via WhatsApp">
                            <MessageCircle size={16} />
                        </button>
                    )}
                </div>
            </div>

            {/* Stats Cards */}
            <div className="stats-grid">
                <div className="stat-card green">
                    <TrendingUp size={24} />
                    <div>
                        <span className="stat-value">{formatRupiah(totalPaid)}</span>
                        <span className="stat-label">Total Tercatat (Sejak 2025)</span>
                    </div>
                </div>

                <div className="stat-card blue">
                    <CreditCard size={24} />
                    <div>
                        <span className="stat-value">
                            {latestValidInstallment ? `Ke-${latestValidInstallment.installmentNo}` : `${pokokPayments.length} trx`}
                        </span>
                        <span className="stat-label">Angsuran Terakhir</span>
                    </div>
                </div>

                <div className="stat-card amber">
                    <Calendar size={24} />
                    <div>
                        <span className="stat-value">{pokokPayments.length} Pokok</span>
                        <span className="stat-label">Transaksi Tercatat (2025+)</span>
                    </div>
                </div>

                {(unit.hasAddon || totalTambahanPaid > 0) && (
                    <div className="stat-card purple">
                        <CreditCard size={24} />
                        <div>
                            <span className="stat-value">
                                {formatRupiah(totalTambahanPaid)}
                                {unit.totalAddonCost > 0 ? ` / ${formatRupiah(unit.totalAddonCost)}` : ''}
                            </span>
                            <span className="stat-label">Bangunan Tambahan ({tambahanPayments.length}x)</span>
                        </div>
                    </div>
                )}
            </div>

            {/* Yearly 12-Month Status Strip */}
            <div className="ud-year-section">
                <div className="ud-section-head">
                    <div>
                        <h3>Rekap Status {selectedYear}</h3>
                        <p>{lunasCountYear} dari 12 bulan berstatus Lunas</p>
                    </div>
                    <div className="ud-year-tabs">
                        {availableYears.map((yr) => (
                            <button
                                key={yr}
                                type="button"
                                className={`ud-year-btn ${selectedYear === yr ? 'active' : ''}`}
                                onClick={() => setSelectedYear(yr)}
                            >
                                {yr}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="ud-month-grid">
                    {yearRows.map((row) => {
                        const cls =
                            row.status === 'Lunas' ? 'is-lunas'
                                : row.status === 'Kurang Bayar' ? 'is-kurang'
                                    : row.status === 'Konfirmasi Ibu Devi' ? 'is-konf'
                                        : (row.status === 'No Respon' || row.status === 'Belum Bayar') ? 'is-warn'
                                            : 'is-netral';
                        return (
                            <div key={row.id} className={`ud-month-box ${cls}`} title={`${MONTHS_ID[row.monthIndex]} ${selectedYear}: ${row.status} — ${row.notes}`}>
                                <span className="ud-m-name">{MONTHS_SHORT[row.monthIndex]}</span>
                                <strong className="ud-m-val">
                                    {row.paidAmount > 0 ? formatRupiah(row.paidAmount) : row.status === 'Belum Mulai / Lainnya' ? '-' : row.status === 'Konfirmasi Ibu Devi' ? 'Konf.' : row.status}
                                </strong>
                                {row.installmentLabel !== '-' && !/Ke-\s*(19|20)\d{2}\b/.test(row.installmentLabel) && (
                                    <span className="ud-m-ke">{row.installmentLabel}</span>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Payment History */}
            <div className="history-section">
                <div className="ud-section-head">
                    <h3>
                        <Clock size={20} />
                        Riwayat Pembayaran ({filteredPayments.length})
                    </h3>
                    <div className="ud-year-tabs">
                        <button
                            type="button"
                            className={`ud-year-btn ${historyFilter === 'all' ? 'active' : ''}`}
                            onClick={() => setHistoryFilter('all')}
                        >
                            Semua ({payments.length})
                        </button>
                        <button
                            type="button"
                            className={`ud-year-btn ${historyFilter === 'year' ? 'active' : ''}`}
                            onClick={() => setHistoryFilter('year')}
                        >
                            Tahun {selectedYear}
                        </button>
                    </div>
                </div>

                {filteredPayments.length === 0 ? (
                    <div className="empty-state">
                        <CreditCard size={48} />
                        <p>Belum ada riwayat pembayaran pada filter ini</p>
                    </div>
                ) : (
                    <div className="payment-timeline">
                        {filteredPayments.map((payment) => {
                            const showInst = payment.installmentNo && Number(payment.installmentNo) < 1900;
                            const cleanNote = String(payment.notes || '').replace(/\s*\[TRX-[^\]]+\]$/, '').trim();
                            return (
                                <div key={payment.id} className="timeline-item">
                                    <div className="timeline-dot">
                                        {payment.status === 'kurang_bayar'
                                            ? <AlertTriangle size={15} />
                                            : <CheckCircle size={16} />}
                                    </div>
                                    <div className="timeline-content ud-timeline-row">
                                        <div className="ud-timeline-main">
                                            <div className="timeline-header">
                                                <span className={`category-badge ${payment.category}`}>
                                                    {payment.category === 'pokok' ? 'Pokok' : 'Tambahan'}
                                                </span>
                                                {showInst && (
                                                    <span className="installment">Ke-{payment.installmentNo}</span>
                                                )}
                                                {payment.paymentMonthDisplay && (
                                                    <span className="period">{payment.paymentMonthDisplay}</span>
                                                )}
                                            </div>
                                            <div className="timeline-amount">{formatRupiah(payment.amount)}</div>
                                            <div className="timeline-date">
                                                Tgl bayar: {formatDate(payment.paymentDate || payment.createdAt)}
                                                {cleanNote ? ` · ${cleanNote}` : ''}
                                            </div>
                                            {payment.evidenceLink && (
                                                <div className="evidence-wrapper">
                                                    <a
                                                        href={payment.evidenceLink}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="evidence-link"
                                                    >
                                                        <ExternalLink size={12} />
                                                        Lihat Bukti
                                                    </a>
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            className="ud-receipt-btn"
                                            onClick={() => handlePrintReceipt(payment)}
                                        >
                                            <Printer size={15} />
                                            <span>Kwitansi PDF</span>
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default UnitDetail;
