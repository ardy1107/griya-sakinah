// WargaBukuKas - Read-Only Complete Cash Ledger per Block for Residents
import { useState, useMemo } from 'react'
import {
    BookOpen,
    TrendingUp,
    TrendingDown,
    Wallet,
    Search,
    Download
} from 'lucide-react'
import { formatCurrency, formatDate, getMonthName } from '../utils/helpers'

export default function WargaBukuKas({
    blockId = 'A',
    selectedPeriod,
    allPayments = [],
    allExpenses = [],
    allOtherIncomes = [],
    saldoAwal = 0,
    loading = false
}) {
    const [viewMode, setViewMode] = useState('alltime') // 'alltime' | 'monthly'
    const [typeFilter, setTypeFilter] = useState('all') // 'all' | 'masuk' | 'keluar'
    const [searchTerm, setSearchTerm] = useState('')

    const targetBulan = selectedPeriod?.bulan || (new Date().getMonth() + 1)
    const targetTahun = selectedPeriod?.tahun || new Date().getFullYear()
    const monthLabel = `${getMonthName(targetBulan)} ${targetTahun}`
    const initialBalance = typeof saldoAwal === 'number' && saldoAwal > 0 ? saldoAwal : 0

    // Strict block isolation (Blok A and Blok B never mixed)
    const blockPayments = useMemo(() => {
        return allPayments.filter((p) => {
            const b = p.resident?.blok_rumah?.charAt(0)?.toUpperCase()
            return b === blockId
        })
    }, [allPayments, blockId])

    const blockExpenses = useMemo(() => {
        return allExpenses.filter((e) => e.block_id === blockId)
    }, [allExpenses, blockId])

    const blockOtherIncomes = useMemo(() => {
        return allOtherIncomes.filter((o) => o.block_id === blockId)
    }, [allOtherIncomes, blockId])

    // Build complete chronological ledger first so running saldo per row is always exact
    const fullLedger = useMemo(() => {
        const entries = []

        blockPayments.forEach((p) => {
            const nama = p.resident?.nama_warga || p.residents?.nama_warga || 'Warga'
            const blok = p.resident?.blok_rumah || p.residents?.blok_rumah || '-'
            entries.push({
                id: `pay-${p.id}`,
                type: 'masuk',
                tanggal: p.tanggal_bayar,
                kategori: `Iuran ${getMonthName(p.bulan)} ${p.tahun}`,
                keterangan: `Iuran Internet — ${nama} (${blok})`,
                debit: Number(p.nominal || 0),
                kredit: 0,
                bulan: p.bulan,
                tahun: p.tahun,
                receiptUrl: p.receipt_url_pdf || null
            })
        })

        blockOtherIncomes.forEach((o) => {
            const d = new Date(o.tanggal)
            entries.push({
                id: `inc-${o.id}`,
                type: 'masuk',
                tanggal: o.tanggal,
                kategori: o.kategori || 'Pemasukan Lain',
                keterangan: o.keterangan || o.kategori || 'Pemasukan Kas',
                debit: Number(o.nominal || 0),
                kredit: 0,
                bulan: d.getMonth() + 1,
                tahun: d.getFullYear(),
                receiptUrl: null
            })
        })

        blockExpenses.forEach((e) => {
            const d = new Date(e.tanggal)
            entries.push({
                id: `exp-${e.id}`,
                type: 'keluar',
                tanggal: e.tanggal,
                kategori: e.kategori || 'Operasional',
                keterangan: e.keterangan || e.kategori || 'Pengeluaran Kas',
                debit: 0,
                kredit: Number(e.nominal || 0),
                bulan: d.getMonth() + 1,
                tahun: d.getFullYear(),
                receiptUrl: null
            })
        })

        entries.sort((a, b) => new Date(a.tanggal) - new Date(b.tanggal))

        if (initialBalance > 0) {
            entries.unshift({
                id: 'saldo-awal',
                type: 'masuk',
                tanggal: '2026-01-01',
                kategori: 'Saldo Awal',
                keterangan: `Saldo Kas Awal — Blok ${blockId}`,
                debit: initialBalance,
                kredit: 0,
                bulan: 1,
                tahun: 2026,
                receiptUrl: null
            })
        }

        let running = 0
        entries.forEach((entry) => {
            running += entry.debit - entry.kredit
            entry.saldo = running
        })

        return entries
    }, [blockPayments, blockOtherIncomes, blockExpenses, initialBalance, blockId])

    // Scope by selected viewMode ('alltime' vs 'monthly')
    const periodEntries = useMemo(() => {
        if (viewMode === 'alltime') return fullLedger
        return fullLedger.filter((e) => e.bulan === targetBulan && e.tahun === targetTahun)
    }, [fullLedger, viewMode, targetBulan, targetTahun])

    const periodMasuk = useMemo(
        () => periodEntries.reduce((sum, e) => sum + e.debit, 0),
        [periodEntries]
    )
    const periodKeluar = useMemo(
        () => periodEntries.reduce((sum, e) => sum + e.kredit, 0),
        [periodEntries]
    )
    const periodSaldo = useMemo(() => {
        if (viewMode === 'alltime') return periodMasuk - periodKeluar
        // In monthly mode, show ending running balance of that period if rows exist
        return periodEntries.length > 0
            ? periodEntries[periodEntries.length - 1].saldo
            : 0
    }, [viewMode, periodMasuk, periodKeluar, periodEntries])

    // Apply type filter & search (newest-first optional? Keep chronological for Buku Kas readability!)
    const visibleEntries = useMemo(() => {
        const term = searchTerm.trim().toLowerCase()
        return periodEntries.filter((e) => {
            if (typeFilter !== 'all' && e.type !== typeFilter) return false
            if (!term) return true
            return (
                e.keterangan.toLowerCase().includes(term) ||
                e.kategori.toLowerCase().includes(term)
            )
        })
    }, [periodEntries, typeFilter, searchTerm])

    const masukCount = periodEntries.filter((e) => e.type === 'masuk').length
    const keluarCount = periodEntries.filter((e) => e.type === 'keluar').length

    return (
        <section className="card mt-4 warga-bukukas-section" aria-label={`Buku Kas Blok ${blockId}`}>
            {/* Header */}
            <div className="warga-bukukas-header">
                <div>
                    <h3 className="card-title" style={{ marginBottom: '4px' }}>
                        <BookOpen size={20} />
                        Buku Kas Internet — Blok {blockId}
                    </h3>
                    <p className="text-muted" style={{ fontSize: '0.85rem', margin: 0 }}>
                        {viewMode === 'alltime'
                            ? `Catatan lengkap uang masuk, pengeluaran & saldo berjalan Blok ${blockId} (Semua Waktu)`
                            : `Catatan transaksi uang masuk & keluar Blok ${blockId} periode ${monthLabel}`}
                    </p>
                </div>

                <div className="bukukas-view-toggle">
                    <button
                        type="button"
                        className={`bukukas-view-btn ${viewMode === 'alltime' ? 'active' : ''}`}
                        onClick={() => setViewMode('alltime')}
                    >
                        Semua Waktu
                    </button>
                    <button
                        type="button"
                        className={`bukukas-view-btn ${viewMode === 'monthly' ? 'active' : ''}`}
                        onClick={() => setViewMode('monthly')}
                    >
                        {monthLabel}
                    </button>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="bukukas-summary" style={{ marginTop: 'var(--space-md)' }}>
                <div className="bukukas-summary-card masuk">
                    <TrendingUp size={20} />
                    <div>
                        <span className="bukukas-summary-label">
                            {viewMode === 'alltime' ? 'Total Masuk' : `Masuk (${monthLabel})`}
                        </span>
                        <span className="bukukas-summary-value">{formatCurrency(periodMasuk)}</span>
                    </div>
                </div>
                <div className="bukukas-summary-card keluar">
                    <TrendingDown size={20} />
                    <div>
                        <span className="bukukas-summary-label">
                            {viewMode === 'alltime' ? 'Total Keluar' : `Keluar (${monthLabel})`}
                        </span>
                        <span className="bukukas-summary-value">{formatCurrency(periodKeluar)}</span>
                    </div>
                </div>
                <div className="bukukas-summary-card saldo">
                    <Wallet size={20} />
                    <div>
                        <span className="bukukas-summary-label">
                            {viewMode === 'alltime'
                                ? `Saldo Kas Blok ${blockId}`
                                : `Saldo s/d ${monthLabel}`}
                        </span>
                        <span className="bukukas-summary-value">
                            {viewMode === 'monthly' && periodEntries.length === 0
                                ? formatCurrency(periodMasuk - periodKeluar)
                                : formatCurrency(periodSaldo)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="warga-bukukas-toolbar">
                <div className="warga-bukukas-filters">
                    <button
                        type="button"
                        className={`warga-filter-chip ${typeFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setTypeFilter('all')}
                    >
                        Semua ({periodEntries.length})
                    </button>
                    <button
                        type="button"
                        className={`warga-filter-chip masuk ${typeFilter === 'masuk' ? 'active' : ''}`}
                        onClick={() => setTypeFilter('masuk')}
                    >
                        ↑ Masuk ({masukCount})
                    </button>
                    <button
                        type="button"
                        className={`warga-filter-chip keluar ${typeFilter === 'keluar' ? 'active' : ''}`}
                        onClick={() => setTypeFilter('keluar')}
                    >
                        ↓ Keluar ({keluarCount})
                    </button>
                </div>

                <div className="bukukas-search" style={{ marginBottom: 0, flex: '1 1 220px', maxWidth: '320px' }}>
                    <Search size={16} />
                    <input
                        type="text"
                        placeholder="Cari nama, blok, atau transaksi..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            {/* Ledger Content */}
            {loading ? (
                <div className="bukukas-empty">
                    <p>Memuat buku kas Blok {blockId}...</p>
                </div>
            ) : visibleEntries.length === 0 ? (
                <div className="bukukas-empty">
                    <BookOpen size={36} />
                    <p>Belum ada transaksi yang sesuai filter di periode ini.</p>
                </div>
            ) : (
                <>
                    {/* Desktop Table */}
                    <div className="bukukas-table-wrapper">
                        <table className="bukukas-table">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Tanggal</th>
                                    <th>Kategori</th>
                                    <th>Keterangan</th>
                                    <th className="text-right">Masuk (Debit)</th>
                                    <th className="text-right">Keluar (Kredit)</th>
                                    <th className="text-right">Saldo</th>
                                    <th>Bukti</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleEntries.map((entry, idx) => (
                                    <tr key={entry.id} className={entry.type === 'masuk' ? 'row-masuk' : 'row-keluar'}>
                                        <td className="text-muted">{idx + 1}</td>
                                        <td className="bukukas-date">{formatDate(entry.tanggal)}</td>
                                        <td>
                                            <span className="warga-kat-pill">{entry.kategori}</span>
                                        </td>
                                        <td>
                                            <div className="bukukas-ket">
                                                <span className={`bukukas-badge ${entry.type}`}>
                                                    {entry.type === 'masuk' ? '↑' : '↓'}
                                                </span>
                                                <span>{entry.keterangan}</span>
                                            </div>
                                        </td>
                                        <td className="text-right text-success" style={{ fontWeight: entry.debit ? 700 : 400 }}>
                                            {entry.debit ? formatCurrency(entry.debit) : '-'}
                                        </td>
                                        <td className="text-right text-danger" style={{ fontWeight: entry.kredit ? 700 : 400 }}>
                                            {entry.kredit ? formatCurrency(entry.kredit) : '-'}
                                        </td>
                                        <td
                                            className="text-right"
                                            style={{ fontWeight: 700, color: entry.saldo >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}
                                        >
                                            {formatCurrency(entry.saldo)}
                                        </td>
                                        <td>
                                            {entry.receiptUrl ? (
                                                <a
                                                    href={entry.receiptUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="warga-pdf-link"
                                                    title="Unduh Kwitansi PDF"
                                                >
                                                    <Download size={13} />
                                                    PDF
                                                </a>
                                            ) : (
                                                <span className="text-muted" style={{ fontSize: '0.75rem' }}>-</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <td colSpan={4} style={{ fontWeight: 700 }}>
                                        TOTAL ({visibleEntries.length} transaksi)
                                    </td>
                                    <td className="text-right text-success" style={{ fontWeight: 800 }}>
                                        {formatCurrency(visibleEntries.reduce((s, e) => s + e.debit, 0))}
                                    </td>
                                    <td className="text-right text-danger" style={{ fontWeight: 800 }}>
                                        {formatCurrency(visibleEntries.reduce((s, e) => s + e.kredit, 0))}
                                    </td>
                                    <td
                                        className="text-right"
                                        style={{ fontWeight: 800, color: periodSaldo >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}
                                    >
                                        {formatCurrency(visibleEntries[visibleEntries.length - 1]?.saldo ?? 0)}
                                    </td>
                                    <td></td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="bukukas-mobile-list">
                        {visibleEntries.map((entry) => (
                            <div key={`${entry.id}-m`} className={`bukukas-mobile-item ${entry.type}`}>
                                <div className="bukukas-mobile-top">
                                    <span className={`bukukas-badge ${entry.type}`}>
                                        {entry.type === 'masuk' ? '↑ Masuk' : '↓ Keluar'}
                                    </span>
                                    <span className="bukukas-mobile-date">{formatDate(entry.tanggal)}</span>
                                </div>
                                <div className="warga-mobile-kat">{entry.kategori}</div>
                                <p className="bukukas-mobile-ket">{entry.keterangan}</p>
                                <div className="bukukas-mobile-bottom">
                                    <span className={`bukukas-mobile-amount ${entry.type}`}>
                                        {entry.type === 'masuk' ? '+' : '-'}
                                        {formatCurrency(entry.type === 'masuk' ? entry.debit : entry.kredit)}
                                    </span>
                                    <div className="warga-mobile-right">
                                        <span className="warga-mobile-saldo">
                                            Saldo: <strong>{formatCurrency(entry.saldo)}</strong>
                                        </span>
                                        {entry.receiptUrl && (
                                            <a
                                                href={entry.receiptUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="warga-pdf-link"
                                            >
                                                <Download size={12} /> PDF
                                            </a>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </section>
    )
}
