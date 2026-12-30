// WargaBukuKas - Premium Read-Only Cash Ledger per Block with Monthly Grouping & Rich Filters
import { useState, useMemo, useEffect } from 'react'
import {
    BookOpen,
    TrendingUp,
    TrendingDown,
    Wallet,
    Search,
    Download,
    Calendar,
    ChevronDown,
    ChevronRight,
    ArrowUpDown,
    Filter,
    ChevronsUpDown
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
    const now = new Date()
    const [scopeMode, setScopeMode] = useState('all') // 'all' | 'year' | 'month'
    const [filterYear, setFilterYear] = useState(selectedPeriod?.tahun || now.getFullYear())
    const [filterMonth, setFilterMonth] = useState(selectedPeriod?.bulan || (now.getMonth() + 1))
    const [typeFilter, setTypeFilter] = useState('all') // 'all' | 'masuk' | 'keluar'
    const [categoryFilter, setCategoryFilter] = useState('all')
    const [sortOrder, setSortOrder] = useState('desc') // 'desc' (newest month first) | 'asc' (oldest first)
    const [searchTerm, setSearchTerm] = useState('')
    const [collapsedMonths, setCollapsedMonths] = useState({})

    useEffect(() => {
        if (selectedPeriod?.tahun) setFilterYear(selectedPeriod.tahun)
        if (selectedPeriod?.bulan) setFilterMonth(selectedPeriod.bulan)
    }, [selectedPeriod?.tahun, selectedPeriod?.bulan])

    const initialBalance = typeof saldoAwal === 'number' && saldoAwal > 0 ? saldoAwal : 0
    const isBlockB = blockId === 'B'

    // Strict block isolation (Blok A and Blok B never mixed)
    const blockPayments = useMemo(() => {
        return allPayments.filter((p) => p.resident?.blok_rumah?.charAt(0)?.toUpperCase() === blockId)
    }, [allPayments, blockId])

    const blockExpenses = useMemo(() => {
        return allExpenses.filter((e) => e.block_id === blockId)
    }, [allExpenses, blockId])

    const blockOtherIncomes = useMemo(() => {
        return allOtherIncomes.filter((o) => o.block_id === blockId)
    }, [allOtherIncomes, blockId])

    // Build complete chronological ledger first so historical running balance per row is exact
    const fullLedger = useMemo(() => {
        const entries = []

        blockPayments.forEach((p) => {
            const nama = p.resident?.nama_warga || p.residents?.nama_warga || 'Warga'
            const blok = p.resident?.blok_rumah || p.residents?.blok_rumah || '-'
            const m = Number(p.bulan)
            const y = Number(p.tahun)
            entries.push({
                id: `pay-${p.id}`,
                type: 'masuk',
                tanggal: p.tanggal_bayar,
                kategori: 'Iuran Warga',
                subLabel: `Iuran ${getMonthName(m)} ${y}`,
                keterangan: `Iuran Internet — ${nama} (${blok})`,
                debit: Number(p.nominal || 0),
                kredit: 0,
                bulan: m,
                tahun: y,
                monthKey: `${y}-${String(m).padStart(2, '0')}`,
                receiptUrl: p.receipt_url_pdf || null
            })
        })

        blockOtherIncomes.forEach((o) => {
            const d = new Date(o.tanggal)
            const m = d.getMonth() + 1
            const y = d.getFullYear()
            entries.push({
                id: `inc-${o.id}`,
                type: 'masuk',
                tanggal: o.tanggal,
                kategori: o.kategori || 'Pemasukan Lain',
                subLabel: o.kategori || 'Pemasukan Lain',
                keterangan: o.keterangan || o.kategori || 'Pemasukan Kas',
                debit: Number(o.nominal || 0),
                kredit: 0,
                bulan: m,
                tahun: y,
                monthKey: `${y}-${String(m).padStart(2, '0')}`,
                receiptUrl: null
            })
        })

        blockExpenses.forEach((e) => {
            const d = new Date(e.tanggal)
            const m = d.getMonth() + 1
            const y = d.getFullYear()
            entries.push({
                id: `exp-${e.id}`,
                type: 'keluar',
                tanggal: e.tanggal,
                kategori: e.kategori || 'Operasional',
                subLabel: e.kategori || 'Operasional',
                keterangan: e.keterangan || e.kategori || 'Pengeluaran Kas',
                debit: 0,
                kredit: Number(e.nominal || 0),
                bulan: m,
                tahun: y,
                monthKey: `${y}-${String(m).padStart(2, '0')}`,
                receiptUrl: null
            })
        })

        // Sort chronologically (oldest -> newest) for accurate running balance
        entries.sort((a, b) => {
            const diff = new Date(a.tanggal) - new Date(b.tanggal)
            if (diff !== 0) return diff
            return a.type === 'masuk' && b.type === 'keluar' ? -1 : 0
        })

        if (initialBalance > 0) {
            entries.unshift({
                id: 'saldo-awal',
                type: 'masuk',
                tanggal: '2026-01-01',
                kategori: 'Saldo Awal',
                subLabel: 'Saldo Awal',
                keterangan: `Saldo Kas Awal — Blok ${blockId}`,
                debit: initialBalance,
                kredit: 0,
                bulan: 1,
                tahun: 2026,
                monthKey: '2026-01',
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

    // Dynamic options for year and category filters
    const availableYears = useMemo(() => {
        const set = new Set(fullLedger.map((e) => e.tahun))
        if (set.size === 0) set.add(now.getFullYear())
        return Array.from(set).sort((a, b) => b - a)
    }, [fullLedger])

    const availableCategories = useMemo(() => {
        const set = new Set(fullLedger.map((e) => e.kategori).filter(Boolean))
        return Array.from(set).sort()
    }, [fullLedger])

    // Scope by selected time range (all / year / month)
    const scopedEntries = useMemo(() => {
        if (scopeMode === 'year') {
            return fullLedger.filter((e) => e.tahun === Number(filterYear))
        }
        if (scopeMode === 'month') {
            return fullLedger.filter(
                (e) => e.tahun === Number(filterYear) && e.bulan === Number(filterMonth)
            )
        }
        return fullLedger
    }, [fullLedger, scopeMode, filterYear, filterMonth])

    const scopeMasuk = useMemo(
        () => scopedEntries.reduce((sum, e) => sum + e.debit, 0),
        [scopedEntries]
    )
    const scopeKeluar = useMemo(
        () => scopedEntries.reduce((sum, e) => sum + e.kredit, 0),
        [scopedEntries]
    )
    const scopeEndingSaldo = useMemo(() => {
        if (scopedEntries.length === 0) return 0
        return scopedEntries[scopedEntries.length - 1].saldo
    }, [scopedEntries])

    // Apply type, category, and search filters
    const filteredEntries = useMemo(() => {
        const term = searchTerm.trim().toLowerCase()
        return scopedEntries.filter((e) => {
            if (typeFilter !== 'all' && e.type !== typeFilter) return false
            if (categoryFilter !== 'all' && e.kategori !== categoryFilter) return false
            if (!term) return true
            return (
                e.keterangan.toLowerCase().includes(term) ||
                e.kategori.toLowerCase().includes(term) ||
                e.subLabel.toLowerCase().includes(term)
            )
        })
    }, [scopedEntries, typeFilter, categoryFilter, searchTerm])

    // Group entries into monthly sections with per-month summary
    const monthGroups = useMemo(() => {
        // Compute true ending saldo per month from fullLedger so month summary always shows real closing balance
        const monthClosingSaldo = new Map()
        fullLedger.forEach((e) => {
            monthClosingSaldo.set(e.monthKey, e.saldo)
        })

        const groupMap = new Map()
        filteredEntries.forEach((entry) => {
            if (!groupMap.has(entry.monthKey)) {
                groupMap.set(entry.monthKey, {
                    key: entry.monthKey,
                    bulan: entry.bulan,
                    tahun: entry.tahun,
                    label: `${getMonthName(entry.bulan)} ${entry.tahun}`,
                    items: [],
                    masuk: 0,
                    keluar: 0,
                    closingSaldo: monthClosingSaldo.get(entry.monthKey) ?? 0
                })
            }
            const g = groupMap.get(entry.monthKey)
            g.items.push(entry)
            g.masuk += entry.debit
            g.keluar += entry.kredit
        })

        const sortedGroups = Array.from(groupMap.values()).sort((a, b) =>
            sortOrder === 'desc' ? b.key.localeCompare(a.key) : a.key.localeCompare(b.key)
        )

        sortedGroups.forEach((g) => {
            if (sortOrder === 'desc') {
                g.items = [...g.items].reverse()
            }
        })

        return sortedGroups
    }, [filteredEntries, fullLedger, sortOrder])

    const masukCount = scopedEntries.filter((e) => e.type === 'masuk').length
    const keluarCount = scopedEntries.filter((e) => e.type === 'keluar').length

    const scopeSubtitle =
        scopeMode === 'all'
            ? `Catatan lengkap uang masuk, keluar & saldo berjalan Blok ${blockId} — Semua Waktu`
            : scopeMode === 'year'
                ? `Catatan transaksi Blok ${blockId} sepanjang tahun ${filterYear}`
                : `Catatan transaksi Blok ${blockId} periode ${getMonthName(Number(filterMonth))} ${filterYear}`

    const toggleMonth = (key) => {
        setCollapsedMonths((prev) => ({ ...prev, [key]: !prev[key] }))
    }

    const allCollapsed =
        monthGroups.length > 0 && monthGroups.every((g) => Boolean(collapsedMonths[g.key]))

    const toggleAllMonths = () => {
        if (allCollapsed) {
            setCollapsedMonths({})
        } else {
            const next = {}
            monthGroups.forEach((g) => { next[g.key] = true })
            setCollapsedMonths(next)
        }
    }

    const hasActiveSubFilter = typeFilter !== 'all' || categoryFilter !== 'all' || searchTerm.trim() !== ''

    return (
        <section
            className={`card mt-4 warga-bukukas-section ${isBlockB ? 'theme-blok-b' : 'theme-blok-a'}`}
            aria-label={`Buku Kas Blok ${blockId}`}
        >
            {/* Header + Time Scope Pills */}
            <div className="warga-bukukas-header">
                <div className="warga-bukukas-title-block">
                    <div className="warga-bukukas-title-row">
                        <span className={`warga-bukukas-icon ${isBlockB ? 'is-blue' : 'is-emerald'}`}>
                            <BookOpen size={18} />
                        </span>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <h3 className="card-title" style={{ margin: 0 }}>
                                    Buku Kas Internet — Blok {blockId}
                                </h3>
                                <span className={`warga-blok-chip ${isBlockB ? 'is-blue' : 'is-emerald'}`}>
                                    Khusus Blok {blockId}
                                </span>
                            </div>
                            <p className="text-muted" style={{ fontSize: '0.84rem', margin: '3px 0 0' }}>
                                {scopeSubtitle}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="bukukas-view-toggle" role="tablist" aria-label="Rentang waktu buku kas">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={scopeMode === 'all'}
                        className={`bukukas-view-btn ${scopeMode === 'all' ? 'active' : ''}`}
                        onClick={() => setScopeMode('all')}
                    >
                        Semua Waktu
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={scopeMode === 'year'}
                        className={`bukukas-view-btn ${scopeMode === 'year' ? 'active' : ''}`}
                        onClick={() => setScopeMode('year')}
                    >
                        Per Tahun
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={scopeMode === 'month'}
                        className={`bukukas-view-btn ${scopeMode === 'month' ? 'active' : ''}`}
                        onClick={() => setScopeMode('month')}
                    >
                        Per Bulan
                    </button>
                </div>
            </div>

            {/* Period Sub-Selectors (when Per Tahun or Per Bulan selected) */}
            {scopeMode !== 'all' && (
                <div className="warga-period-bar">
                    <div className="warga-period-group">
                        <span className="warga-period-label">
                            <Calendar size={14} /> Tahun:
                        </span>
                        <div className="warga-year-pills">
                            {availableYears.map((y) => (
                                <button
                                    key={y}
                                    type="button"
                                    className={`warga-year-pill ${Number(filterYear) === y ? 'active' : ''}`}
                                    onClick={() => setFilterYear(y)}
                                >
                                    {y}
                                </button>
                            ))}
                        </div>
                    </div>

                    {scopeMode === 'month' && (
                        <div className="warga-period-group">
                            <span className="warga-period-label">Bulan:</span>
                            <select
                                className="warga-select"
                                value={filterMonth}
                                onChange={(e) => setFilterMonth(Number(e.target.value))}
                                aria-label="Pilih bulan"
                            >
                                {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                                    <option key={m} value={m}>
                                        {getMonthName(m)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>
            )}

            {/* Summary Cards */}
            <div className="bukukas-summary" style={{ marginTop: 'var(--space-md)' }}>
                <div className="bukukas-summary-card masuk">
                    <TrendingUp size={20} />
                    <div>
                        <span className="bukukas-summary-label">
                            {scopeMode === 'all' ? 'Total Uang Masuk' : 'Uang Masuk (Periode)'}
                        </span>
                        <span className="bukukas-summary-value">{formatCurrency(scopeMasuk)}</span>
                    </div>
                </div>
                <div className="bukukas-summary-card keluar">
                    <TrendingDown size={20} />
                    <div>
                        <span className="bukukas-summary-label">
                            {scopeMode === 'all' ? 'Total Uang Keluar' : 'Uang Keluar (Periode)'}
                        </span>
                        <span className="bukukas-summary-value">{formatCurrency(scopeKeluar)}</span>
                    </div>
                </div>
                <div className="bukukas-summary-card saldo">
                    <Wallet size={20} />
                    <div>
                        <span className="bukukas-summary-label">
                            {scopeMode === 'all'
                                ? `Saldo Kas Blok ${blockId}`
                                : `Saldo Akhir Periode`}
                        </span>
                        <span className="bukukas-summary-value">
                            {formatCurrency(scopeMode === 'all' ? scopeMasuk - scopeKeluar : scopeEndingSaldo)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Rich Filter & Search Toolbar */}
            <div className="warga-bukukas-toolbar">
                <div className="warga-bukukas-filters">
                    <button
                        type="button"
                        className={`warga-filter-chip ${typeFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setTypeFilter('all')}
                    >
                        Semua ({scopedEntries.length})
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

                <div className="warga-bukukas-controls">
                    <div className="warga-select-wrap">
                        <Filter size={14} />
                        <select
                            className="warga-select"
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            aria-label="Filter kategori"
                        >
                            <option value="all">Semua Kategori</option>
                            {availableCategories.map((cat) => (
                                <option key={cat} value={cat}>{cat}</option>
                            ))}
                        </select>
                    </div>

                    <button
                        type="button"
                        className="warga-ctrl-btn"
                        onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                        title="Ubah urutan bulan & transaksi"
                    >
                        <ArrowUpDown size={14} />
                        <span>{sortOrder === 'desc' ? 'Terbaru' : 'Terlama'}</span>
                    </button>

                    {monthGroups.length > 1 && (
                        <button
                            type="button"
                            className="warga-ctrl-btn"
                            onClick={toggleAllMonths}
                            title={allCollapsed ? 'Buka semua bulan' : 'Lipat semua bulan'}
                        >
                            <ChevronsUpDown size={14} />
                            <span>{allCollapsed ? 'Buka Semua' : 'Lipat Semua'}</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Search Input */}
            <div className="bukukas-search" style={{ marginBottom: 'var(--space-md)' }}>
                <Search size={16} />
                <input
                    type="text"
                    placeholder={`Cari transaksi Blok ${blockId} (nama warga, blok, Starlink, dll)...`}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>

            {/* Ledger Content Grouped by Month */}
            {loading ? (
                <div className="bukukas-empty">
                    <p>Memuat buku kas Blok {blockId}...</p>
                </div>
            ) : monthGroups.length === 0 ? (
                <div className="bukukas-empty">
                    <BookOpen size={36} />
                    <p>Belum ada transaksi yang sesuai filter di periode ini.</p>
                </div>
            ) : (
                <div className="warga-month-groups">
                    {monthGroups.map((group) => {
                        const isCollapsed = Boolean(collapsedMonths[group.key])
                        const netMonth = group.masuk - group.keluar

                        return (
                            <div key={group.key} className="warga-month-block">
                                {/* Distinct Monthly Divider Header */}
                                <button
                                    type="button"
                                    className="warga-month-divider"
                                    onClick={() => toggleMonth(group.key)}
                                    aria-expanded={!isCollapsed}
                                >
                                    <div className="warga-month-left">
                                        <span className="warga-month-chevron">
                                            {isCollapsed ? <ChevronRight size={17} /> : <ChevronDown size={17} />}
                                        </span>
                                        <Calendar size={15} className="warga-month-cal" />
                                        <span className="warga-month-name">{group.label}</span>
                                        <span className="warga-month-count">{group.items.length} transaksi</span>
                                    </div>

                                    <div className="warga-month-metrics">
                                        <span className="warga-mm masuk">
                                            Masuk <strong>+{formatCurrency(group.masuk)}</strong>
                                        </span>
                                        <span className="warga-mm keluar">
                                            Keluar <strong>-{formatCurrency(group.keluar)}</strong>
                                        </span>
                                        <span className={`warga-mm net ${netMonth >= 0 ? 'pos' : 'neg'}`}>
                                            Selisih <strong>{netMonth >= 0 ? '+' : ''}{formatCurrency(netMonth)}</strong>
                                        </span>
                                        {!hasActiveSubFilter && (
                                            <span className="warga-mm closing">
                                                Saldo Akhir <strong>{formatCurrency(group.closingSaldo)}</strong>
                                            </span>
                                        )}
                                    </div>
                                </button>

                                {!isCollapsed && (
                                    <>
                                        {/* Desktop Table for this Month */}
                                        <div className="bukukas-table-wrapper warga-month-table-wrap">
                                            <table className="bukukas-table">
                                                <thead>
                                                    <tr>
                                                        <th style={{ width: '44px' }}>No</th>
                                                        <th style={{ width: '115px' }}>Tanggal</th>
                                                        <th style={{ width: '130px' }}>Kategori</th>
                                                        <th>Keterangan</th>
                                                        <th className="text-right" style={{ width: '125px' }}>Masuk</th>
                                                        <th className="text-right" style={{ width: '125px' }}>Keluar</th>
                                                        <th className="text-right" style={{ width: '135px' }}>Saldo</th>
                                                        <th style={{ width: '68px' }}>Bukti</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {group.items.map((entry, idx) => (
                                                        <tr key={entry.id} className={entry.type === 'masuk' ? 'row-masuk' : 'row-keluar'}>
                                                            <td className="text-muted">{idx + 1}</td>
                                                            <td className="bukukas-date">{formatDate(entry.tanggal)}</td>
                                                            <td>
                                                                <span className="warga-kat-pill">{entry.subLabel}</span>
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
                                                                        <Download size={12} /> PDF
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
                                                            Subtotal {group.label} ({group.items.length} transaksi)
                                                        </td>
                                                        <td className="text-right text-success" style={{ fontWeight: 800 }}>
                                                            {formatCurrency(group.masuk)}
                                                        </td>
                                                        <td className="text-right text-danger" style={{ fontWeight: 800 }}>
                                                            {formatCurrency(group.keluar)}
                                                        </td>
                                                        <td
                                                            className="text-right"
                                                            style={{ fontWeight: 800, color: group.closingSaldo >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}
                                                        >
                                                            {hasActiveSubFilter ? '-' : formatCurrency(group.closingSaldo)}
                                                        </td>
                                                        <td></td>
                                                    </tr>
                                                </tfoot>
                                            </table>
                                        </div>

                                        {/* Mobile Card List for this Month */}
                                        <div className="bukukas-mobile-list warga-month-mobile-wrap">
                                            {group.items.map((entry) => (
                                                <div key={`${entry.id}-m`} className={`bukukas-mobile-item ${entry.type}`}>
                                                    <div className="bukukas-mobile-top">
                                                        <span className={`bukukas-badge ${entry.type}`}>
                                                            {entry.type === 'masuk' ? '↑ Masuk' : '↓ Keluar'}
                                                        </span>
                                                        <span className="bukukas-mobile-date">{formatDate(entry.tanggal)}</span>
                                                    </div>
                                                    <div className="warga-mobile-kat">{entry.subLabel}</div>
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
                            </div>
                        )
                    })}
                </div>
            )}
        </section>
    )
}
