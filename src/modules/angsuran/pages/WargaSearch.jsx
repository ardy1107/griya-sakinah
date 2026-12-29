/**
 * Angsuran Sakinah - Public Resident Lookup
 * Tolerant block normalization (A17 / A-17 / a 17), quick block picker,
 * annual status matrix, payment ledger, and official PDF Kwitansi download.
 */
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
    Search,
    Home,
    Calendar,
    CheckCircle2,
    AlertCircle,
    Clock,
    X,
    ChevronDown,
    ChevronUp,
    FileDown,
    Copy,
    Check,
    MessageCircle,
    Sun,
    Moon,
    ArrowLeft,
    Receipt,
    Wallet,
    Info
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { formatRupiah, formatDate } from '../utils/format';
import {
    MONTHS_ID,
    MONTHS_SHORT,
    compareBlockNumber,
    getUnitBlockGroup,
    buildMonitoringRecords,
    getAvailableYears
} from '../utils/monitoringHelpers';
import { generateKwitansi } from '../utils/pdfGenerator';
import './WargaSearch.css';

const PENGURUS_WA = '6285247515122';

const buildBlockSearchCandidates = (rawInput = '') => {
    const upper = String(rawInput)
        .trim()
        .toUpperCase()
        .replace(/^BLOK\s*/i, '')
        .replace(/[._]/g, '-')
        .replace(/\s+/g, ' ');

    if (!upper) return [];

    const candidates = new Set([upper]);
    const compact = upper.replace(/[\s-]+/g, '');
    if (compact) candidates.add(compact);

    const match = compact.match(/^([A-Z]+)(\d+)$/);
    if (match) {
        const [, letter, numRaw] = match;
        const num = String(parseInt(numRaw, 10));
        const padded2 = num.padStart(2, '0');
        candidates.add(`${letter}-${num}`);
        candidates.add(`${letter}${num}`);
        candidates.add(`${letter}-${padded2}`);
        candidates.add(`${letter}${padded2}`);
    }

    return Array.from(candidates);
};

const formatPreviewBlock = (rawInput = '') => {
    const compact = String(rawInput)
        .trim()
        .toUpperCase()
        .replace(/^BLOK\s*/i, '')
        .replace(/[\s._-]+/g, '');
    const match = compact.match(/^([A-Z]+)(\d+)$/);
    if (!match) return '';
    return `${match[1]}-${parseInt(match[2], 10)}`;
};

const mapUnitRecord = (u) => ({
    id: u.id,
    blockNumber: u.block_number,
    residentName: u.resident_name,
    phone: u.phone,
    dueDay: u.due_day,
    hasAddon: Boolean(u.has_addon),
    totalAddonCost: Number(u.total_addon_cost || 0),
    monthlyPayment: Number(u.monthly_payment || 0),
    startingInstallment: Number(u.starting_installment || 0),
    status: u.status || 'aktif'
});

const mapPaymentRecord = (p) => ({
    id: p.id,
    unitId: p.unit_id,
    category: p.category || 'pokok',
    amount: Number(p.amount || 0),
    installmentNo: p.installment_no,
    paymentDate: p.payment_date || p.created_at,
    paymentMonthKey: p.payment_month_key,
    paymentMonthDisplay: p.payment_month_display,
    status: p.status || 'lunas',
    notes: p.notes || '',
    createdAt: p.created_at
});

const mapMonthlyStatusRecord = (s) => ({
    id: s.id,
    unitId: s.unit_id,
    year: Number(s.year),
    month: Number(s.month),
    status: s.status,
    notes: s.notes || '',
    updatedBy: s.updated_by,
    updatedAt: s.updated_at
});

const getStatusTone = (status = '') => {
    switch (status) {
        case 'Lunas':
            return 'lunas';
        case 'Kurang Bayar':
            return 'kurang';
        case 'Konfirmasi Ibu Devi':
            return 'konfirmasi';
        case 'No Respon':
        case 'Belum Bayar':
            return 'tunggakan';
        case 'Menunggu Pelunasan':
            return 'menunggu';
        default:
            return 'netral';
    }
};

const getStatusShortLabel = (status = '') => {
    switch (status) {
        case 'Konfirmasi Ibu Devi':
            return 'Konfirmasi';
        case 'Belum Mulai / Lainnya':
            return 'Belum Mulai';
        case 'Menunggu Pelunasan':
            return 'Pelunasan';
        default:
            return status;
    }
};

export default function WargaSearch() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const [theme, setTheme] = useState(() => {
        const saved = localStorage.getItem('theme');
        return saved === 'dark' ? 'dark' : 'light';
    });

    const [blokInput, setBlokInput] = useState(() => searchParams.get('q') || searchParams.get('blok') || '');
    const [loading, setLoading] = useState(false);
    const [unitData, setUnitData] = useState(null);
    const [payments, setPayments] = useState([]);
    const [monthlyStatuses, setMonthlyStatuses] = useState([]);
    const [error, setError] = useState('');
    const [availableBlocks, setAvailableBlocks] = useState([]);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerGroup, setPickerGroup] = useState('Blok A');

    const currentDate = useMemo(() => new Date(), []);
    const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());
    const [selectedMonthIdx, setSelectedMonthIdx] = useState(currentDate.getMonth());
    const [historyScope, setHistoryScope] = useState('year');
    const [copiedLink, setCopiedLink] = useState(false);

    const longPressTimer = useRef(null);
    const resultsRef = useRef(null);
    const initialSearchDone = useRef(false);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    useEffect(() => {
        return () => {
            if (longPressTimer.current) {
                clearTimeout(longPressTimer.current);
            }
        };
    }, []);

    // Load non-sensitive block number directory for quick-tap mobile selection
    useEffect(() => {
        if (!supabase) return;
        let cancelled = false;
        supabase
            .from('units')
            .select('block_number')
            .then(({ data, error: dirError }) => {
                if (cancelled || dirError || !Array.isArray(data)) return;
                const sorted = data
                    .map((item) => item.block_number)
                    .filter(Boolean)
                    .sort(compareBlockNumber);
                setAvailableBlocks(sorted);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    // Long press handler for hidden admin access
    const handleLogoMouseDown = () => {
        longPressTimer.current = setTimeout(() => {
            navigate('/angsuran/admin/login');
        }, 5000);
    };

    const handleLogoMouseUp = () => {
        if (longPressTimer.current) {
            clearTimeout(longPressTimer.current);
            longPressTimer.current = null;
        }
    };

    const executeSearch = useCallback(async (rawQuery) => {
        const trimmed = String(rawQuery || '').trim();
        if (!trimmed) return;

        setLoading(true);
        setError('');
        setUnitData(null);
        setPayments([]);
        setMonthlyStatuses([]);

        try {
            if (!supabase) {
                setError('Database belum dikonfigurasi. Silakan hubungi pengurus.');
                setLoading(false);
                return;
            }

            const candidates = buildBlockSearchCandidates(trimmed);
            const { data: matchedUnits, error: unitError } = await supabase
                .from('units')
                .select('*')
                .in('block_number', candidates)
                .limit(1);

            if (unitError) {
                console.error('Unit query error:', unitError);
                setError('Gagal mengambil data angsuran. Coba beberapa saat lagi.');
                setLoading(false);
                return;
            }

            const rawUnit = Array.isArray(matchedUnits) ? matchedUnits[0] : null;
            if (!rawUnit) {
                setError(`Blok "${trimmed.toUpperCase()}" tidak ditemukan. Pastikan nomor blok sesuai atau pilih langsung dari daftar blok.`);
                setPickerOpen(true);
                setLoading(false);
                return;
            }

            const mappedUnit = mapUnitRecord(rawUnit);
            setBlokInput(mappedUnit.blockNumber);
            setSearchParams({ q: mappedUnit.blockNumber }, { replace: true });

            const [paymentsRes, statusesRes] = await Promise.all([
                supabase
                    .from('payments')
                    .select('*')
                    .eq('unit_id', mappedUnit.id)
                    .order('payment_date', { ascending: false })
                    .order('created_at', { ascending: false }),
                supabase
                    .from('monthly_statuses')
                    .select('*')
                    .eq('unit_id', mappedUnit.id)
            ]);

            if (paymentsRes.error) {
                console.error('Payments query error:', paymentsRes.error);
            }

            const mappedPayments = Array.isArray(paymentsRes.data)
                ? paymentsRes.data.map(mapPaymentRecord)
                : [];
            const mappedStatuses = !statusesRes.error && Array.isArray(statusesRes.data)
                ? statusesRes.data.map(mapMonthlyStatusRecord)
                : [];

            setUnitData(mappedUnit);
            setPayments(mappedPayments);
            setMonthlyStatuses(mappedStatuses);

            const years = getAvailableYears(mappedPayments, mappedStatuses);
            const thisYear = new Date().getFullYear();
            setSelectedYear(years.includes(thisYear) ? thisYear : (years[0] || thisYear));
            setSelectedMonthIdx(new Date().getMonth());
            setPickerOpen(false);

            requestAnimationFrame(() => {
                resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        } catch (err) {
            console.error('Search error:', err);
            setError('Koneksi bermasalah. Periksa jaringan internet Anda lalu coba lagi.');
        } finally {
            setLoading(false);
        }
    }, [setSearchParams]);

    // Auto-run search when opened via ?q=... or ?blok=...
    useEffect(() => {
        if (initialSearchDone.current) return;
        const initialQuery = searchParams.get('q') || searchParams.get('blok');
        if (initialQuery && initialQuery.trim()) {
            initialSearchDone.current = true;
            executeSearch(initialQuery);
        }
    }, [searchParams, executeSearch]);

    const handleSubmit = (e) => {
        e.preventDefault();
        executeSearch(blokInput);
    };

    const handleSelectQuickBlock = (blockCode) => {
        setBlokInput(blockCode);
        executeSearch(blockCode);
    };

    const clearSearch = () => {
        setBlokInput('');
        setUnitData(null);
        setPayments([]);
        setMonthlyStatuses([]);
        setError('');
        setSearchParams({}, { replace: true });
    };

    const blockGroups = useMemo(() => {
        const groups = { 'Blok A': [], 'Blok B': [], Lainnya: [] };
        availableBlocks.forEach((b) => {
            const g = getUnitBlockGroup(b);
            if (!groups[g]) groups[g] = [];
            groups[g].push(b);
        });
        return groups;
    }, [availableBlocks]);

    const matchingSuggestions = useMemo(() => {
        const q = blokInput.trim().toUpperCase().replace(/[\s-]+/g, '');
        if (!q || unitData?.blockNumber.replace(/-/g, '') === q) return [];
        return availableBlocks
            .filter((b) => b.toUpperCase().replace(/-/g, '').includes(q))
            .slice(0, 6);
    }, [blokInput, availableBlocks, unitData]);

    const previewCanonical = useMemo(() => {
        const formatted = formatPreviewBlock(blokInput);
        if (!formatted) return '';
        if (formatted === blokInput.trim().toUpperCase()) return '';
        return formatted;
    }, [blokInput]);

    const availableYears = useMemo(() => {
        if (!unitData) return [];
        return getAvailableYears(payments, monthlyStatuses);
    }, [unitData, payments, monthlyStatuses]);

    const selectedYearMonths = useMemo(() => {
        if (!unitData) return [];
        return buildMonitoringRecords({
            units: [unitData],
            payments,
            monthlyStatuses,
            years: [selectedYear],
            monthFilter: 'all'
        });
    }, [unitData, payments, monthlyStatuses, selectedYear]);

    const currentMonthRecord = useMemo(() => {
        if (!unitData) return null;
        const rows = buildMonitoringRecords({
            units: [unitData],
            payments,
            monthlyStatuses,
            years: [currentDate.getFullYear()],
            monthFilter: currentDate.getMonth()
        });
        return rows[0] || null;
    }, [unitData, payments, monthlyStatuses, currentDate]);

    const selectedMonthRecord = selectedYearMonths[selectedMonthIdx] || null;

    const summaryStats = useMemo(() => {
        const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
        const pokokPayments = payments.filter((p) => p.category === 'pokok');
        const addonPayments = payments.filter((p) => p.category === 'tambahan');
        const addonPaid = addonPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
        const latestPokok = pokokPayments[0] || null;
        const lunasCountThisYear = selectedYearMonths.filter((m) => m.status === 'Lunas').length;

        return {
            totalPaid,
            pokokCount: pokokPayments.length,
            addonCount: addonPayments.length,
            addonPaid,
            latestPokok,
            lunasCountThisYear
        };
    }, [payments, selectedYearMonths]);

    const displayedPayments = useMemo(() => {
        if (historyScope === 'all') return payments;
        return payments.filter((p) => {
            if (p.paymentMonthKey) {
                const yr = parseInt(String(p.paymentMonthKey).split('-')[0], 10);
                if (!Number.isNaN(yr)) return yr === selectedYear;
            }
            const d = new Date(p.paymentDate || p.createdAt);
            return !Number.isNaN(d.getTime()) && d.getFullYear() === selectedYear;
        });
    }, [payments, historyScope, selectedYear]);

    const handleDownloadKwitansi = (payment) => {
        if (!unitData || !payment) return;
        const blockClean = String(unitData.blockNumber || '').replace(/[^A-Za-z0-9]/g, '');
        const keyParts = String(payment.paymentMonthKey || '').split('-');
        const txId = keyParts.length >= 2
            ? `TRX-${keyParts[0]}-${keyParts[1]}-${blockClean}`
            : undefined;
        generateKwitansi(payment, unitData, { txId });
    };

    const handleCopyLink = async () => {
        if (!unitData) return;
        const shareUrl = `${window.location.origin}/angsuran?q=${encodeURIComponent(unitData.blockNumber)}`;
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2200);
        } catch {
            setCopiedLink(false);
        }
    };

    const whatsappConfirmUrl = useMemo(() => {
        if (!unitData) return '#';
        const statusText = currentMonthRecord
            ? `${MONTHS_ID[currentMonthRecord.monthIndex]} ${currentMonthRecord.year}: ${currentMonthRecord.status}`
            : 'cek status angsuran';
        const msg = `Assalamu'alaikum Pak Ardy / Ibu Devi,\nSaya warga Blok ${unitData.blockNumber} (${unitData.residentName}) ingin konfirmasi status Angsuran Sakinah (${statusText}).`;
        return `https://wa.me/${PENGURUS_WA}?text=${encodeURIComponent(msg)}`;
    }, [unitData, currentMonthRecord]);

    return (
        <div className="gs-angsuran-page">
            {/* Top Utility Bar */}
            <header className="gs-angsuran-topbar">
                <div className="gs-angsuran-shell gs-angsuran-topbar-inner">
                    <Link to="/" className="gs-back-link">
                        <ArrowLeft size={16} aria-hidden="true" />
                        <span>Portal Griya Sakinah</span>
                    </Link>

                    <button
                        type="button"
                        className="gs-theme-btn"
                        onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                        aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                        title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
                    >
                        {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
                        <span className="gs-theme-label">{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
                    </button>
                </div>
            </header>

            <main className="gs-angsuran-shell gs-angsuran-main">
                {/* Editorial Search Vessel */}
                <section className={`gs-search-vessel ${unitData ? 'is-compact' : ''}`} aria-labelledby="angsuran-heading">
                    <div className="gs-vessel-header">
                        <button
                            type="button"
                            className="gs-emblem-btn"
                            onMouseDown={handleLogoMouseDown}
                            onMouseUp={handleLogoMouseUp}
                            onMouseLeave={handleLogoMouseUp}
                            onTouchStart={handleLogoMouseDown}
                            onTouchEnd={handleLogoMouseUp}
                            aria-label="Angsuran Sakinah"
                            title="Griya Sakinah"
                        >
                            <Home size={26} aria-hidden="true" />
                        </button>

                        <div className="gs-vessel-titles">
                            <span className="gs-section-kicker">Layanan Transparansi Warga</span>
                            <h1 id="angsuran-heading">Angsuran Sakinah</h1>
                            <p>Cek status bulanan, riwayat pembayaran, dan unduh kwitansi resmi unit Anda.</p>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="gs-search-form" noValidate>
                        <div className="gs-field-group">
                            <label htmlFor="blok-input" className="gs-field-label">
                                Nomor Blok Rumah
                            </label>
                            <div className="gs-input-row">
                                <div className="gs-input-box">
                                    <input
                                        id="blok-input"
                                        type="text"
                                        value={blokInput}
                                        onChange={(e) => setBlokInput(e.target.value.toUpperCase())}
                                        placeholder="Ketik nomor blok (mis. A17, A-17, B20)"
                                        maxLength={12}
                                        autoComplete="off"
                                        autoFocus
                                    />
                                    {blokInput && (
                                        <button
                                            type="button"
                                            className="gs-clear-btn"
                                            onClick={clearSearch}
                                            aria-label="Hapus pencarian"
                                        >
                                            <X size={16} aria-hidden="true" />
                                        </button>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    className="gs-submit-btn"
                                    disabled={loading || !blokInput.trim()}
                                >
                                    {loading ? (
                                        <>
                                            <span className="gs-spinner" aria-hidden="true" />
                                            <span>Mencari...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Search size={18} aria-hidden="true" />
                                            <span>Cek Angsuran</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {/* Live input feedback or matching block chips */}
                            {(previewCanonical || matchingSuggestions.length > 0) && (
                                <div className="gs-live-hints" aria-live="polite">
                                    {previewCanonical && (
                                        <span className="gs-format-hint">
                                            Format dicari: <strong>{previewCanonical}</strong>
                                        </span>
                                    )}
                                    {matchingSuggestions.length > 0 && (
                                        <div className="gs-suggestion-list">
                                            {matchingSuggestions.map((b) => (
                                                <button
                                                    key={b}
                                                    type="button"
                                                    className="gs-suggestion-chip"
                                                    onClick={() => handleSelectQuickBlock(b)}
                                                >
                                                    Blok {b}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </form>

                    {/* Quick Block Picker Drawer */}
                    {availableBlocks.length > 0 && (
                        <div className="gs-picker-block">
                            <button
                                type="button"
                                className="gs-picker-toggle"
                                onClick={() => setPickerOpen((prev) => !prev)}
                                aria-expanded={pickerOpen}
                                aria-controls="quick-block-drawer"
                            >
                                <span>
                                    {pickerOpen ? 'Sembunyikan daftar nomor blok' : `Atau pilih langsung dari daftar blok (${availableBlocks.length} unit)`}
                                </span>
                                {pickerOpen ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                            </button>

                            {pickerOpen && (
                                <div id="quick-block-drawer" className="gs-picker-drawer">
                                    <div className="gs-picker-tabs" role="tablist" aria-label="Pilih kelompok blok">
                                        {['Blok A', 'Blok B'].map((grp) => (
                                            <button
                                                key={grp}
                                                type="button"
                                                role="tab"
                                                aria-selected={pickerGroup === grp}
                                                className={`gs-picker-tab ${pickerGroup === grp ? 'is-active' : ''}`}
                                                onClick={() => setPickerGroup(grp)}
                                            >
                                                {grp} ({blockGroups[grp]?.length || 0})
                                            </button>
                                        ))}
                                    </div>

                                    <div className="gs-picker-grid">
                                        {(blockGroups[pickerGroup] || []).map((blockCode) => {
                                            const isSelected = unitData?.blockNumber === blockCode;
                                            return (
                                                <button
                                                    key={blockCode}
                                                    type="button"
                                                    className={`gs-block-chip ${isSelected ? 'is-active' : ''}`}
                                                    onClick={() => handleSelectQuickBlock(blockCode)}
                                                >
                                                    {blockCode}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Error Banner */}
                    {error && (
                        <div className="gs-error-banner" role="alert">
                            <AlertCircle size={18} aria-hidden="true" />
                            <div className="gs-error-text">
                                <p>{error}</p>
                            </div>
                        </div>
                    )}
                </section>

                {/* Loading Skeleton */}
                {loading && (
                    <section className="gs-ledger-skeleton" aria-busy="true" aria-label="Memuat data unit">
                        <div className="gs-skel-rail" />
                        <div className="gs-skel-main" />
                    </section>
                )}

                {/* Result Ledger (Asymmetric 38 / 62 Layout) */}
                {!loading && unitData && (
                    <section ref={resultsRef} className="gs-ledger-layout" aria-label={`Detail angsuran blok ${unitData.blockNumber}`}>
                        {/* Left Rail: Identity, Current Month Status & Summary */}
                        <aside className="gs-rail-column">
                            <div className="gs-unit-card">
                                <div className="gs-unit-top">
                                    <div className="gs-block-stamp">
                                        <span className="gs-stamp-group">{getUnitBlockGroup(unitData.blockNumber)}</span>
                                        <span className="gs-stamp-code">{unitData.blockNumber}</span>
                                    </div>

                                    <div className="gs-unit-identity">
                                        <span className={`gs-unit-pill ${unitData.status === 'lunas' ? 'is-lunas' : 'is-aktif'}`}>
                                            {unitData.status === 'lunas' ? 'Unit Lunas' : 'Unit Aktif'}
                                        </span>
                                        <h2>{unitData.residentName || 'Pemilik Unit'}</h2>
                                        <p className="gs-unit-meta">
                                            {unitData.monthlyPayment > 0
                                                ? `Kewajiban ${formatRupiah(unitData.monthlyPayment)} / bulan • Jatuh tempo tgl ${unitData.dueDay || 10}`
                                                : `Jatuh tempo setiap tanggal ${unitData.dueDay || 10}`}
                                        </p>
                                    </div>
                                </div>

                                {/* Current Month Status Highlight */}
                                {currentMonthRecord && (
                                    <div className={`gs-current-status tone-${getStatusTone(currentMonthRecord.status)}`}>
                                        <div className="gs-current-status-head">
                                            <span className="gs-current-period">
                                                Status {MONTHS_ID[currentMonthRecord.monthIndex]} {currentMonthRecord.year}
                                            </span>
                                            <span className={`gs-status-badge tone-${getStatusTone(currentMonthRecord.status)}`}>
                                                {currentMonthRecord.status}
                                            </span>
                                        </div>
                                        <p className="gs-current-note">
                                            {currentMonthRecord.status === 'Lunas' && currentMonthRecord.paidAmount > 0
                                                ? `Terbayar ${formatRupiah(currentMonthRecord.paidAmount)} (${currentMonthRecord.installmentLabel})`
                                                : currentMonthRecord.status === 'Kurang Bayar'
                                                    ? `Masuk ${formatRupiah(currentMonthRecord.paidAmount)}, kurang ${formatRupiah(currentMonthRecord.shortfallAmount)}`
                                                    : currentMonthRecord.notes || 'Belum ada pembayaran tercatat untuk bulan ini.'}
                                        </p>
                                    </div>
                                )}

                                {/* Financial Real-Data Summary */}
                                <div className="gs-summary-list">
                                    <div className="gs-summary-row is-featured">
                                        <div className="gs-summary-label">
                                            <Wallet size={16} aria-hidden="true" />
                                            <span>Total Sudah Dibayar</span>
                                        </div>
                                        <strong className="gs-summary-value">{formatRupiah(summaryStats.totalPaid)}</strong>
                                    </div>

                                    <div className="gs-summary-row">
                                        <div className="gs-summary-label">
                                            <Receipt size={16} aria-hidden="true" />
                                            <span>Angsuran Terakhir</span>
                                        </div>
                                        <strong className="gs-summary-subvalue">
                                            {summaryStats.latestPokok
                                                ? `${summaryStats.latestPokok.installmentNo ? `Ke-${summaryStats.latestPokok.installmentNo}` : 'Tercatat'} (${summaryStats.latestPokok.paymentMonthDisplay || formatDate(summaryStats.latestPokok.paymentDate)})`
                                                : 'Belum ada'}
                                        </strong>
                                    </div>

                                    <div className="gs-summary-row">
                                        <div className="gs-summary-label">
                                            <Calendar size={16} aria-hidden="true" />
                                            <span>Total Transaksi Tercatat</span>
                                        </div>
                                        <strong className="gs-summary-subvalue">
                                            {summaryStats.pokokCount} Pokok
                                            {summaryStats.addonCount > 0 ? ` • ${summaryStats.addonCount} Tambahan` : ''}
                                        </strong>
                                    </div>

                                    {(unitData.hasAddon || summaryStats.addonPaid > 0) && (
                                        <div className="gs-summary-row">
                                            <div className="gs-summary-label">
                                                <Info size={16} aria-hidden="true" />
                                                <span>Bangunan Tambahan</span>
                                            </div>
                                            <strong className="gs-summary-subvalue">
                                                {formatRupiah(summaryStats.addonPaid)}
                                                {unitData.totalAddonCost > 0 ? ` / ${formatRupiah(unitData.totalAddonCost)}` : ''}
                                            </strong>
                                        </div>
                                    )}
                                </div>

                                {/* Actions */}
                                <div className="gs-rail-actions">
                                    <button type="button" className="gs-action-secondary" onClick={handleCopyLink}>
                                        {copiedLink ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                                        <span>{copiedLink ? 'Link Tersalin' : 'Salin Link Blok'}</span>
                                    </button>

                                    <a
                                        href={whatsappConfirmUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="gs-action-primary"
                                    >
                                        <MessageCircle size={16} aria-hidden="true" />
                                        <span>Konfirmasi Pengurus</span>
                                    </a>
                                </div>
                            </div>
                        </aside>

                        {/* Right Column: Yearly Matrix & Payment History */}
                        <div className="gs-main-column">
                            {/* Annual 12-Month Calendar Card */}
                            <div className="gs-panel-card">
                                <div className="gs-panel-head">
                                    <div>
                                        <h3>Kalender Status {selectedYear}</h3>
                                        <p>
                                            {summaryStats.lunasCountThisYear} dari 12 bulan berstatus Lunas di tahun {selectedYear}. Ketuk bulan untuk lihat detail.
                                        </p>
                                    </div>

                                    <div className="gs-year-tabs" role="tablist" aria-label="Pilih tahun angsuran">
                                        {availableYears.map((yr) => (
                                            <button
                                                key={yr}
                                                type="button"
                                                role="tab"
                                                aria-selected={selectedYear === yr}
                                                className={`gs-year-tab ${selectedYear === yr ? 'is-active' : ''}`}
                                                onClick={() => setSelectedYear(yr)}
                                            >
                                                {yr}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="gs-month-grid">
                                    {selectedYearMonths.map((row) => {
                                        const tone = getStatusTone(row.status);
                                        const isSelected = selectedMonthIdx === row.monthIndex;
                                        return (
                                            <button
                                                key={row.id}
                                                type="button"
                                                className={`gs-month-cell tone-${tone} ${isSelected ? 'is-selected' : ''}`}
                                                onClick={() => setSelectedMonthIdx(row.monthIndex)}
                                                aria-pressed={isSelected}
                                            >
                                                <div className="gs-month-cell-top">
                                                    <span className="gs-month-name">{MONTHS_SHORT[row.monthIndex]}</span>
                                                    {row.installmentLabel !== '-' && (
                                                        <span className="gs-month-inst">{row.installmentLabel}</span>
                                                    )}
                                                </div>
                                                <span className="gs-month-state">{getStatusShortLabel(row.status)}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Selected Month Detail Strip */}
                                {selectedMonthRecord && (
                                    <div className={`gs-month-detail tone-${getStatusTone(selectedMonthRecord.status)}`}>
                                        <div className="gs-month-detail-info">
                                            <div className="gs-month-detail-title">
                                                <strong>{selectedMonthRecord.monthName} {selectedMonthRecord.year}</strong>
                                                <span className={`gs-status-badge tone-${getStatusTone(selectedMonthRecord.status)}`}>
                                                    {selectedMonthRecord.status}
                                                </span>
                                            </div>
                                            <p className="gs-month-detail-desc">
                                                {selectedMonthRecord.paidAmount > 0
                                                    ? `Dibayar ${formatRupiah(selectedMonthRecord.paidAmount)} pada ${formatDate(selectedMonthRecord.paymentDate)}${selectedMonthRecord.notes ? ` • ${selectedMonthRecord.notes}` : ''}`
                                                    : selectedMonthRecord.notes}
                                            </p>
                                        </div>

                                        {selectedMonthRecord.primaryPayment && (
                                            <button
                                                type="button"
                                                className="gs-kwitansi-btn"
                                                onClick={() => handleDownloadKwitansi(selectedMonthRecord.primaryPayment)}
                                            >
                                                <FileDown size={15} aria-hidden="true" />
                                                <span>Kwitansi PDF</span>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Payment Ledger List */}
                            <div className="gs-panel-card">
                                <div className="gs-panel-head">
                                    <div>
                                        <h3>Riwayat Pembayaran</h3>
                                        <p>
                                            {displayedPayments.length > 0
                                                ? `Menampilkan ${displayedPayments.length} catatan pembayaran resmi.`
                                                : `Belum ada catatan pembayaran untuk periode ini.`}
                                        </p>
                                    </div>

                                    <div className="gs-scope-switch" role="group" aria-label="Filter riwayat pembayaran">
                                        <button
                                            type="button"
                                            className={`gs-scope-btn ${historyScope === 'year' ? 'is-active' : ''}`}
                                            onClick={() => setHistoryScope('year')}
                                        >
                                            Tahun {selectedYear}
                                        </button>
                                        <button
                                            type="button"
                                            className={`gs-scope-btn ${historyScope === 'all' ? 'is-active' : ''}`}
                                            onClick={() => setHistoryScope('all')}
                                        >
                                            Semua ({payments.length})
                                        </button>
                                    </div>
                                </div>

                                {displayedPayments.length > 0 ? (
                                    <ul className="gs-ledger-list">
                                        {displayedPayments.map((payment) => {
                                            const cleanNote = String(payment.notes || '')
                                                .replace(/\s*\[TRX-[^\]]+\]$/, '')
                                                .trim();
                                            return (
                                                <li key={payment.id} className="gs-ledger-item">
                                                    <div className="gs-ledger-icon" aria-hidden="true">
                                                        {payment.status === 'kurang_bayar'
                                                            ? <Clock size={18} />
                                                            : <CheckCircle2 size={18} />}
                                                    </div>

                                                    <div className="gs-ledger-body">
                                                        <div className="gs-ledger-title-row">
                                                            <span className="gs-ledger-period">
                                                                {payment.paymentMonthDisplay || formatDate(payment.paymentDate)}
                                                            </span>
                                                            <span className="gs-ledger-cat">
                                                                {payment.category === 'tambahan' ? 'Tambahan' : 'Pokok'}
                                                            </span>
                                                            {payment.installmentNo && (
                                                                <span className="gs-ledger-ke">Ke-{payment.installmentNo}</span>
                                                            )}
                                                        </div>
                                                        <p className="gs-ledger-sub">
                                                            Tgl bayar: {formatDate(payment.paymentDate)}
                                                            {cleanNote ? ` • ${cleanNote}` : ''}
                                                        </p>
                                                    </div>

                                                    <div className="gs-ledger-right">
                                                        <span className="gs-ledger-amount">{formatRupiah(payment.amount)}</span>
                                                        <button
                                                            type="button"
                                                            className="gs-kwitansi-btn is-subtle"
                                                            onClick={() => handleDownloadKwitansi(payment)}
                                                            aria-label={`Unduh kwitansi ${payment.paymentMonthDisplay || formatDate(payment.paymentDate)}`}
                                                        >
                                                            <FileDown size={14} aria-hidden="true" />
                                                            <span>Kwitansi</span>
                                                        </button>
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : (
                                    <div className="gs-empty-ledger">
                                        <Calendar size={26} aria-hidden="true" />
                                        <p>
                                            {historyScope === 'year' && payments.length > 0
                                                ? `Belum ada pembayaran tercatat di tahun ${selectedYear}. Coba pilih tab "Semua (${payments.length})".`
                                                : 'Belum ada riwayat pembayaran yang tercatat untuk blok ini.'}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                )}
            </main>

            <footer className="gs-angsuran-footer">
                <div className="gs-angsuran-shell gs-footer-inner">
                    <p>Portal Resmi Warga Griya Sakinah Samarinda</p>
                    <Link to="/" className="gs-footer-link">Kembali ke Beranda</Link>
                </div>
            </footer>
        </div>
    );
}
