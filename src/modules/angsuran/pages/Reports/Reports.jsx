import { useState, useEffect, useMemo } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
    getPayments,
    getUnits,
    getExpenses,
    getMonthlyStatuses
} from '../../utils/database';
import { formatRupiah, formatDate } from '../../utils/format';
import {
    MONTHS_ID,
    buildMonitoringRecords,
    compareBlockNumber,
    getAvailableYears,
    getUnitBlockGroup,
    parsePaymentPeriod
} from '../../utils/monitoringHelpers';
import { generateKwitansi, generateInvoice, generateWhatsAppLink, getReminderMessage } from '../../utils/pdfGenerator';
import {
    FileText,
    Calendar,
    TrendingUp,
    TrendingDown,
    Wallet,
    Users,
    FileSpreadsheet,
    Printer,
    Phone
} from 'lucide-react';
import './Reports.css';

const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
};

const cleanInst = (num) => {
    if (!num || Number(num) >= 1900) return '-';
    return `Ke-${num}`;
};

const Reports = () => {
    const now = new Date();
    const [periodMode, setPeriodMode] = useState('monthly'); // 'monthly' | 'yearly'
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
    const [blockFilter, setBlockFilter] = useState('all');
    const [activeTab, setActiveTab] = useState('payments'); // 'payments' | 'unpaid' | 'expenses'

    const [units, setUnits] = useState([]);
    const [payments, setPayments] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [monthlyStatuses, setMonthlyStatuses] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const loadAll = async () => {
            setLoading(true);
            try {
                const [u, p, e, ms] = await Promise.all([
                    getUnits(),
                    getPayments(),
                    getExpenses(),
                    getMonthlyStatuses()
                ]);
                setUnits(Array.isArray(u) ? u : []);
                setPayments(Array.isArray(p) ? p : []);
                setExpenses(Array.isArray(e) ? e : []);
                setMonthlyStatuses(Array.isArray(ms?.rows) ? ms.rows : []);
            } catch (err) {
                console.error('Error loading reports:', err);
            } finally {
                setLoading(false);
            }
        };
        loadAll();
    }, []);

    const availableYears = useMemo(() => getAvailableYears(payments, monthlyStatuses), [payments, monthlyStatuses]);
    const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

    const periodLabel = periodMode === 'yearly'
        ? `Tahun ${selectedYear}`
        : `${MONTHS_ID[selectedMonth]} ${selectedYear}`;

    const scopedPayments = useMemo(() => {
        return payments
            .filter((p) => {
                const period = parsePaymentPeriod(p);
                if (!period || period.year !== selectedYear) return false;
                if (periodMode === 'monthly' && period.monthIndex !== selectedMonth) return false;
                const unit = unitMap.get(p.unitId);
                if (blockFilter !== 'all' && getUnitBlockGroup(unit?.blockNumber) !== blockFilter) return false;
                return true;
            })
            .sort((a, b) => {
                const ua = unitMap.get(a.unitId)?.blockNumber || '';
                const ub = unitMap.get(b.unitId)?.blockNumber || '';
                return compareBlockNumber(ua, ub);
            });
    }, [payments, selectedYear, selectedMonth, periodMode, blockFilter, unitMap]);

    const scopedExpenses = useMemo(() => {
        return expenses
            .filter((e) => {
                const rawDate = e.date || e.expenseDate || e.createdAt;
                if (!rawDate) return false;
                const d = new Date(rawDate);
                if (Number.isNaN(d.getTime())) return false;
                if (d.getFullYear() !== selectedYear) return false;
                if (periodMode === 'monthly' && d.getMonth() !== selectedMonth) return false;
                return true;
            })
            .sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0));
    }, [expenses, selectedYear, selectedMonth, periodMode]);

    // Active paying units (exclude lunas & pending_lunas for accurate unpaid reporting)
    const activeUnitsInBlock = useMemo(() => {
        return units
            .filter((u) => (u.status || 'aktif') === 'aktif')
            .filter((u) => blockFilter === 'all' || getUnitBlockGroup(u.blockNumber) === blockFilter);
    }, [units, blockFilter]);

    const unpaidRows = useMemo(() => {
        if (periodMode !== 'monthly') return [];
        return buildMonitoringRecords({
            units: activeUnitsInBlock,
            payments,
            monthlyStatuses,
            years: [selectedYear],
            monthFilter: selectedMonth
        }).filter((r) => r.paidAmount === 0 && r.status !== 'Menunggu Pelunasan');
    }, [activeUnitsInBlock, payments, monthlyStatuses, selectedYear, selectedMonth, periodMode]);

    const summary = useMemo(() => {
        const totalIncome = scopedPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
        const totalPokok = scopedPayments.filter((p) => p.category === 'pokok').reduce((s, p) => s + Number(p.amount || 0), 0);
        const totalTambahan = scopedPayments.filter((p) => p.category === 'tambahan').reduce((s, p) => s + Number(p.amount || 0), 0);
        const totalExpense = scopedExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
        const paidActiveUnitIds = new Set(
            scopedPayments
                .filter((p) => activeUnitsInBlock.some((u) => u.id === p.unitId))
                .map((p) => p.unitId)
        );
        return {
            totalIncome,
            totalPokok,
            totalTambahan,
            totalExpense,
            netBalance: totalIncome - totalExpense,
            paidActiveCount: paidActiveUnitIds.size,
            activeUnitCount: activeUnitsInBlock.length
        };
    }, [scopedPayments, scopedExpenses, activeUnitsInBlock]);

    const handleExportPDF = () => {
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();

        // Deep Emerald header matching Griya Sakinah identity
        doc.setFillColor(6, 95, 70);
        doc.rect(0, 0, pageWidth, 36, 'F');
        doc.setFillColor(217, 119, 6);
        doc.rect(0, 36, pageWidth, 2, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text('LAPORAN KEUANGAN ANGSURAN SAKINAH', 14, 16);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`Periode: ${periodLabel} · ${blockFilter === 'all' ? 'Semua Blok' : blockFilter}`, 14, 26);

        // Summary box
        autoTable(doc, {
            startY: 44,
            head: [['Ringkasan Keuangan', 'Jumlah']],
            body: [
                ['Total Pemasukan Angsuran Pokok', formatRupiah(summary.totalPokok)],
                ['Total Pemasukan Bangunan Tambahan', formatRupiah(summary.totalTambahan)],
                ['Total Pemasukan Keseluruhan', formatRupiah(summary.totalIncome)],
                ['Total Pengeluaran', formatRupiah(summary.totalExpense)],
                ['Saldo Bersih (Pemasukan - Pengeluaran)', formatRupiah(summary.netBalance)],
                ['Unit Aktif Membayar', `${summary.paidActiveCount} dari ${summary.activeUnitCount} unit aktif`]
            ],
            theme: 'grid',
            headStyles: { fillColor: [6, 95, 70] },
            styles: { fontSize: 9.5 }
        });

        let currentY = doc.lastAutoTable.finalY + 10;
        doc.setTextColor(24, 28, 26);
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text(`Daftar Pembayaran Masuk (${scopedPayments.length} transaksi)`, 14, currentY);

        autoTable(doc, {
            startY: currentY + 4,
            head: [['No', 'Tgl Bayar', 'Blok', 'Nama Warga', 'Kategori', 'Ke-', 'Nominal', 'Keterangan']],
            body: scopedPayments.map((p, i) => {
                const u = unitMap.get(p.unitId);
                return [
                    i + 1,
                    formatDate(p.paymentDate || p.createdAt),
                    u?.blockNumber || '-',
                    u?.residentName || '-',
                    p.category === 'pokok' ? 'Pokok' : 'Tambahan',
                    cleanInst(p.installmentNo),
                    formatRupiah(p.amount),
                    String(p.notes || '').replace(/\s*\[TRX-[^\]]+\]$/, '')
                ];
            }),
            theme: 'striped',
            headStyles: { fillColor: [6, 95, 70] },
            styles: { fontSize: 8 }
        });

        if (scopedExpenses.length > 0) {
            currentY = doc.lastAutoTable.finalY + 10;
            doc.setFontSize(12);
            doc.setFont('helvetica', 'bold');
            doc.text(`Pengeluaran (${scopedExpenses.length} item)`, 14, currentY);

            autoTable(doc, {
                startY: currentY + 4,
                head: [['No', 'Tanggal', 'Kategori', 'Deskripsi', 'Nominal']],
                body: scopedExpenses.map((e, i) => [
                    i + 1,
                    formatDate(e.date || e.expenseDate || e.createdAt),
                    e.category || '-',
                    e.description || e.notes || '-',
                    formatRupiah(e.amount)
                ]),
                theme: 'striped',
                headStyles: { fillColor: [185, 28, 28] },
                styles: { fontSize: 8 }
            });
        }

        if (periodMode === 'monthly' && unpaidRows.length > 0) {
            currentY = doc.lastAutoTable.finalY + 10;
            doc.setFontSize(12);
            doc.setFont('helvetica', 'bold');
            doc.text(`Unit Aktif Belum Bayar (${unpaidRows.length} unit)`, 14, currentY);

            autoTable(doc, {
                startY: currentY + 4,
                head: [['No', 'Blok', 'Nama Warga', 'Tagihan Standar', 'Status', 'Catatan']],
                body: unpaidRows.map((r, i) => [
                    i + 1,
                    r.blockNumber,
                    r.residentName,
                    formatRupiah(r.standardAmount),
                    r.status,
                    r.notes || '-'
                ]),
                theme: 'striped',
                headStyles: { fillColor: [146, 64, 14] },
                styles: { fontSize: 8 }
            });
        }

        doc.save(`Laporan_Angsuran_${periodLabel.replace(/\s+/g, '_')}.pdf`);
    };

    const handleExportCSV = () => {
        const headers = ['No', 'Tgl Bayar', 'Periode', 'Blok', 'Nama Warga', 'Kategori', 'Angsuran Ke', 'Nominal', 'Keterangan'];
        const rows = scopedPayments.map((p, idx) => {
            const u = unitMap.get(p.unitId);
            return [
                idx + 1,
                formatDate(p.paymentDate || p.createdAt),
                p.paymentMonthDisplay || periodLabel,
                u?.blockNumber || '-',
                u?.residentName || '-',
                p.category === 'pokok' ? 'Angsuran Pokok' : 'Bangunan Tambahan',
                cleanInst(p.installmentNo),
                p.amount,
                String(p.notes || '').replace(/\s*\[TRX-[^\]]+\]$/, '')
            ].map(escapeCsv);
        });

        const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Laporan_Angsuran_${periodLabel.replace(/\s+/g, '_')}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="reports-page">
            <div className="page-header">
                <div>
                    <h1>Laporan Keuangan Angsuran</h1>
                    <p>Rekap pemasukan, pengeluaran, saldo bersih, dan daftar unit aktif yang belum membayar (pencatatan mulai 2025)</p>
                </div>
            </div>

            {/* Filter & Export Controls */}
            <div className="report-controls">
                <div className="report-filters">
                    <div className="rep-field">
                        <label htmlFor="rep-mode">Periode</label>
                        <select id="rep-mode" value={periodMode} onChange={(e) => setPeriodMode(e.target.value)}>
                            <option value="monthly">Bulanan</option>
                            <option value="yearly">Tahunan</option>
                        </select>
                    </div>

                    <div className="rep-field">
                        <label htmlFor="rep-year">Tahun</label>
                        <select id="rep-year" value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))}>
                            {availableYears.map((yr) => (
                                <option key={yr} value={yr}>{yr}</option>
                            ))}
                        </select>
                    </div>

                    {periodMode === 'monthly' && (
                        <div className="rep-field">
                            <label htmlFor="rep-month">Bulan</label>
                            <select id="rep-month" value={selectedMonth} onChange={(e) => setSelectedMonth(Number(e.target.value))}>
                                {MONTHS_ID.map((m, idx) => (
                                    <option key={m} value={idx}>{m}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="rep-field">
                        <label htmlFor="rep-block">Blok</label>
                        <select id="rep-block" value={blockFilter} onChange={(e) => setBlockFilter(e.target.value)}>
                            <option value="all">Semua Blok</option>
                            <option value="Blok A">Blok A</option>
                            <option value="Blok B">Blok B</option>
                        </select>
                    </div>
                </div>

                <div className="export-buttons">
                    <button type="button" className="export-button pdf" onClick={handleExportPDF}>
                        <FileText size={18} />
                        <span>Export PDF</span>
                    </button>
                    <button type="button" className="export-button csv" onClick={handleExportCSV}>
                        <FileSpreadsheet size={18} />
                        <span>Export CSV</span>
                    </button>
                </div>
            </div>

            {/* 4 Financial Summary Cards */}
            <div className="summary-grid">
                <div className="summary-card green">
                    <TrendingUp size={24} />
                    <div>
                        <span className="summary-value">{formatRupiah(summary.totalIncome)}</span>
                        <span className="summary-label">Total Pemasukan ({scopedPayments.length} trx)</span>
                    </div>
                </div>

                <div className="summary-card red">
                    <TrendingDown size={24} />
                    <div>
                        <span className="summary-value">{formatRupiah(summary.totalExpense)}</span>
                        <span className="summary-label">Total Pengeluaran ({scopedExpenses.length} item)</span>
                    </div>
                </div>

                <div className="summary-card blue">
                    <Wallet size={24} />
                    <div>
                        <span className="summary-value">{formatRupiah(summary.netBalance)}</span>
                        <span className="summary-label">Saldo Bersih</span>
                    </div>
                </div>

                <div className="summary-card amber">
                    <Users size={24} />
                    <div>
                        <span className="summary-value">{summary.paidActiveCount}/{summary.activeUnitCount}</span>
                        <span className="summary-label">Unit Aktif Membayar</span>
                    </div>
                </div>
            </div>

            {/* Income Breakdown */}
            <div className="breakdown-section">
                <h3>Rincian Pemasukan {periodLabel}</h3>
                <div className="breakdown-bars">
                    <div className="breakdown-item">
                        <div className="breakdown-header">
                            <span>Angsuran Pokok</span>
                            <span>{formatRupiah(summary.totalPokok)}</span>
                        </div>
                        <div className="breakdown-bar">
                            <div
                                className="breakdown-fill pokok"
                                style={{ width: summary.totalIncome > 0 ? `${(summary.totalPokok / summary.totalIncome) * 100}%` : '0%' }}
                            />
                        </div>
                    </div>
                    <div className="breakdown-item">
                        <div className="breakdown-header">
                            <span>Bangunan Tambahan</span>
                            <span>{formatRupiah(summary.totalTambahan)}</span>
                        </div>
                        <div className="breakdown-bar">
                            <div
                                className="breakdown-fill tambahan"
                                style={{ width: summary.totalIncome > 0 ? `${(summary.totalTambahan / summary.totalIncome) * 100}%` : '0%' }}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Report Detail Tabs */}
            <div className="payments-list">
                <div className="rep-tabs-bar">
                    <button
                        type="button"
                        className={`rep-tab-btn ${activeTab === 'payments' ? 'active' : ''}`}
                        onClick={() => setActiveTab('payments')}
                    >
                        <Calendar size={16} />
                        <span>Pemasukan ({scopedPayments.length})</span>
                    </button>
                    {periodMode === 'monthly' && (
                        <button
                            type="button"
                            className={`rep-tab-btn ${activeTab === 'unpaid' ? 'active' : ''}`}
                            onClick={() => setActiveTab('unpaid')}
                        >
                            <Users size={16} />
                            <span>Belum Bayar ({unpaidRows.length})</span>
                        </button>
                    )}
                    <button
                        type="button"
                        className={`rep-tab-btn ${activeTab === 'expenses' ? 'active' : ''}`}
                        onClick={() => setActiveTab('expenses')}
                    >
                        <TrendingDown size={16} />
                        <span>Pengeluaran ({scopedExpenses.length})</span>
                    </button>
                </div>

                {loading ? (
                    <div className="empty-state"><p>Memuat data laporan...</p></div>
                ) : activeTab === 'payments' ? (
                    scopedPayments.length === 0 ? (
                        <div className="empty-state">
                            <FileText size={48} />
                            <p>Tidak ada pembayaran tercatat pada {periodLabel}</p>
                        </div>
                    ) : (
                        <div className="table-container">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>No</th>
                                        <th>Tgl Bayar</th>
                                        <th>Blok</th>
                                        <th>Nama Warga</th>
                                        <th>Kategori</th>
                                        <th>Ke-</th>
                                        <th>Nominal</th>
                                        <th>Keterangan</th>
                                        <th>Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {scopedPayments.map((payment, index) => {
                                        const unit = unitMap.get(payment.unitId);
                                        const cleanNote = String(payment.notes || '').replace(/\s*\[TRX-[^\]]+\]$/, '');
                                        return (
                                            <tr key={payment.id}>
                                                <td>{index + 1}</td>
                                                <td>{formatDate(payment.paymentDate || payment.createdAt)}</td>
                                                <td><span className="block-badge">{unit?.blockNumber || '-'}</span></td>
                                                <td>{unit?.residentName || '-'}</td>
                                                <td>
                                                    <span className={`category-badge ${payment.category}`}>
                                                        {payment.category === 'pokok' ? 'Pokok' : 'Tambahan'}
                                                    </span>
                                                </td>
                                                <td>{cleanInst(payment.installmentNo)}</td>
                                                <td className="amount">{formatRupiah(payment.amount)}</td>
                                                <td className="rep-note-cell">{cleanNote || '-'}</td>
                                                <td>
                                                    {unit && (
                                                        <button
                                                            type="button"
                                                            className="rep-act-btn"
                                                            onClick={() => generateKwitansi(payment, unit, {
                                                                periodLabel: payment.paymentMonthDisplay || periodLabel
                                                            })}
                                                        >
                                                            <Printer size={14} />
                                                            <span>Kwitansi</span>
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )
                ) : activeTab === 'unpaid' ? (
                    unpaidRows.length === 0 ? (
                        <div className="empty-state">
                            <p>Semua unit aktif sudah membayar pada {periodLabel}.</p>
                        </div>
                    ) : (
                        <div className="table-container">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>No</th>
                                        <th>Blok</th>
                                        <th>Nama Warga</th>
                                        <th>Tagihan Standar</th>
                                        <th>Status</th>
                                        <th>Catatan</th>
                                        <th>Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {unpaidRows.map((row, idx) => (
                                        <tr key={row.id}>
                                            <td>{idx + 1}</td>
                                            <td><span className="block-badge">{row.blockNumber}</span></td>
                                            <td>{row.residentName}</td>
                                            <td className="amount">{formatRupiah(row.standardAmount)}</td>
                                            <td>{row.status}</td>
                                            <td className="rep-note-cell">{row.notes || '-'}</td>
                                            <td>
                                                <div className="rep-unpaid-actions">
                                                    <button
                                                        type="button"
                                                        className="rep-act-btn"
                                                        onClick={() => generateInvoice({
                                                            unit: row.unit,
                                                            year: row.year,
                                                            monthIndex: row.monthIndex,
                                                            standardAmount: row.standardAmount,
                                                            paidAmount: row.paidAmount,
                                                            statusLabel: row.status,
                                                            notes: row.notes
                                                        })}
                                                    >
                                                        <FileText size={14} />
                                                        <span>Invoice</span>
                                                    </button>
                                                    {row.phone && (
                                                        <button
                                                            type="button"
                                                            className="rep-act-btn is-wa"
                                                            onClick={() => window.open(
                                                                generateWhatsAppLink(row.phone, getReminderMessage(row.unit, row.standardAmount)),
                                                                '_blank',
                                                                'noopener,noreferrer'
                                                            )}
                                                            aria-label={`WA ${row.residentName}`}
                                                        >
                                                            <Phone size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )
                ) : (
                    scopedExpenses.length === 0 ? (
                        <div className="empty-state">
                            <p>Tidak ada pengeluaran tercatat pada {periodLabel}.</p>
                        </div>
                    ) : (
                        <div className="table-container">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>No</th>
                                        <th>Tanggal</th>
                                        <th>Kategori</th>
                                        <th>Deskripsi</th>
                                        <th>Nominal</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {scopedExpenses.map((exp, idx) => (
                                        <tr key={exp.id || idx}>
                                            <td>{idx + 1}</td>
                                            <td>{formatDate(exp.date || exp.expenseDate || exp.createdAt)}</td>
                                            <td>{exp.category || '-'}</td>
                                            <td>{exp.description || exp.notes || '-'}</td>
                                            <td className="amount">{formatRupiah(exp.amount)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )
                )}
            </div>
        </div>
    );
};

export default Reports;
