/**
 * Housing Map - Interactive Visual Site Plan for Griya Sakinah
 * Connected to cross-year monitoring records, Smart Rapel, and monthly follow-ups.
 */

import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
    getUnits,
    getPayments,
    getMonthlyStatuses
} from '../../utils/database';
import { formatRupiah, formatDate } from '../../utils/format';
import {
    MONTHS_ID,
    MONTHS_SHORT,
    buildMonitoringRecords,
    getAvailableYears
} from '../../utils/monitoringHelpers';
import {
    generateKwitansi,
    generateInvoice,
    generateWhatsAppLink,
    getReminderMessage
} from '../../utils/pdfGenerator';
import {
    Map as MapIcon,
    Home,
    ChevronLeft,
    ChevronRight,
    Info,
    CheckCircle,
    XCircle,
    Trophy,
    Clock,
    Phone,
    User,
    Search,
    X,
    ExternalLink,
    Printer,
    FileText,
    Activity,
    Sparkles,
    RefreshCw
} from 'lucide-react';
import './HousingMap.css';

const formatCompactRp = (value) => {
    const num = Number(value || 0);
    if (num <= 0) return '-';
    if (num >= 1_000_000) {
        const jt = num / 1_000_000;
        const formatted = jt % 1 === 0 ? String(jt) : jt.toFixed(1).replace(/\.0$/, '').replace('.', ',');
        return `${formatted}jt`;
    }
    if (num >= 1_000) return `${Math.round(num / 1_000)}rb`;
    return String(num);
};

const getShortResidentName = (name = '') => {
    const cleaned = String(name).trim();
    if (!cleaned) return '-';
    const parts = cleaned.split(/\s+/);
    if (parts.length === 1) return parts[0];
    if (/^(pak|bu|ibu|bpk|ust|hj|h\.?)$/i.test(parts[0]) && parts[1]) {
        return `${parts[0]} ${parts[1]}`;
    }
    return parts[0];
};

const STATUS_META = {
    paid: { label: 'Lunas', short: 'Lunas', badgeText: 'Lunas' },
    rapel: { label: 'Lunas (Rapel)', short: 'Rapel', badgeText: 'Rapel' },
    unpaid: { label: 'Belum Bayar / No Respon', short: 'Belum', badgeText: 'Belum Bayar' },
    attention: { label: 'Konfirmasi / Kurang Bayar', short: 'Cek', badgeText: 'Konf. / Kurang' },
    pending_lunas: { label: 'Menunggu Pelunasan', short: 'Pelunasan', badgeText: 'Pelunasan' },
    lunas_total: { label: 'Lunas Total', short: 'Lunas Total', badgeText: 'Lunas Total' },
    upcoming: { label: 'Belum Mulai', short: '-', badgeText: 'Belum Mulai' }
};

const HousingMap = () => {
    const { user } = useAuth();
    const isDeveloperOnly = user?.role === 'developer';
    const navigate = useNavigate();
    const now = new Date();

    const [units, setUnits] = useState([]);
    const [payments, setPayments] = useState([]);
    const [monthlyStatuses, setMonthlyStatuses] = useState([]);
    const [loading, setLoading] = useState(true);

    const [selectedPeriod, setSelectedPeriod] = useState({
        month: now.getMonth(),
        year: now.getFullYear()
    });
    const [blockFilter, setBlockFilter] = useState('all'); // 'all' | 'A' | 'B'
    const [statusHighlight, setStatusHighlight] = useState('all');
    const [searchTerm, setSearchTerm] = useState('');

    const [hoveredHouse, setHoveredHouse] = useState(null);
    const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
    const [selectedHouse, setSelectedHouse] = useState(null);

    const loadData = async () => {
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
        } catch (error) {
            console.error('Error loading housing map data:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    useEffect(() => {
        if (!selectedHouse) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setSelectedHouse(null);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [selectedHouse]);

    const availableYears = useMemo(
        () => getAvailableYears(payments, monthlyStatuses),
        [payments, monthlyStatuses]
    );

    // Build accurate cross-year monitoring records including Smart Rapel
    const periodRowMap = useMemo(() => {
        const rows = buildMonitoringRecords({
            units,
            payments,
            monthlyStatuses,
            years: [selectedPeriod.year],
            monthFilter: String(selectedPeriod.month)
        });
        return new Map(rows.map((r) => [r.unitId, r]));
    }, [units, payments, monthlyStatuses, selectedPeriod]);

    const getHouseData = (unit) => {
        if (!unit) return null;
        const row = periodRowMap.get(unit.id);

        let visualStatus = 'unpaid';
        if (unit.status === 'lunas') {
            visualStatus = 'lunas_total';
        } else if (unit.status === 'pending_lunas') {
            visualStatus = 'pending_lunas';
        } else if (row) {
            if (row.status === 'Lunas' || row.status === 'Selesai / Disesuaikan') {
                visualStatus = 'paid';
            } else if (row.status === 'Lunas (Rapel)') {
                visualStatus = 'rapel';
            } else if (row.status === 'Kurang Bayar' || row.status === 'Konfirmasi Ibu Devi') {
                visualStatus = 'attention';
            } else if (row.status === 'Belum Mulai / Lainnya') {
                visualStatus = 'upcoming';
            } else {
                visualStatus = 'unpaid';
            }
        }

        return { unit, row, visualStatus };
    };

    const parseBlockNumber = (blockNumber = '') => {
        const match = String(blockNumber).trim().match(/^([A-Za-z]+)-?(\d+)$/);
        if (match) {
            return { block: match[1].toUpperCase(), number: parseInt(match[2], 10) };
        }
        return { block: String(blockNumber).charAt(0).toUpperCase(), number: 1 };
    };

    const unitsByBlock = useMemo(() => {
        const grouped = { A: [], B: [] };
        units.forEach((unit) => {
            const parsed = parseBlockNumber(unit.blockNumber);
            if (parsed.block === 'A') {
                grouped.A.push({ ...unit, unitNumber: parsed.number });
            } else if (parsed.block === 'B') {
                grouped.B.push({ ...unit, unitNumber: parsed.number });
            }
        });
        grouped.A.sort((a, b) => a.unitNumber - b.unitNumber);
        grouped.B.sort((a, b) => a.unitNumber - b.unitNumber);
        return grouped;
    }, [units]);

    const stats = useMemo(() => {
        let paid = 0;
        let rapel = 0;
        let unpaid = 0;
        let attention = 0;
        let pending = 0;
        let lunas = 0;
        let totalMonthIncome = 0;

        units.forEach((unit) => {
            if (blockFilter !== 'all') {
                const blk = parseBlockNumber(unit.blockNumber).block;
                if (blk !== blockFilter) return;
            }
            const info = getHouseData(unit);
            if (!info) return;
            totalMonthIncome += Number(info.row?.paidAmount || 0);

            if (info.visualStatus === 'paid') paid += 1;
            else if (info.visualStatus === 'rapel') rapel += 1;
            else if (info.visualStatus === 'unpaid') unpaid += 1;
            else if (info.visualStatus === 'attention') attention += 1;
            else if (info.visualStatus === 'pending_lunas') pending += 1;
            else if (info.visualStatus === 'lunas_total') lunas += 1;
        });

        return {
            paid,
            rapel,
            settled: paid + rapel,
            unpaid,
            attention,
            pending,
            lunas,
            totalMonthIncome
        };
    }, [units, periodRowMap, blockFilter]);

    const navigateMonth = (direction) => {
        setSelectedPeriod((prev) => {
            let newMonth = prev.month + direction;
            let newYear = prev.year;
            if (newMonth > 11) {
                newMonth = 0;
                newYear += 1;
            } else if (newMonth < 0) {
                newMonth = 11;
                newYear -= 1;
            }
            return { month: newMonth, year: newYear };
        });
    };

    const jumpToCurrentMonth = () => {
        const cur = new Date();
        setSelectedPeriod({ month: cur.getMonth(), year: cur.getFullYear() });
    };

    const handleMouseMove = (e, houseInfo) => {
        const maxX = window.innerWidth - 260;
        const maxY = window.innerHeight - 150;
        setTooltipPos({
            x: Math.min(e.clientX + 16, Math.max(16, maxX)),
            y: Math.min(e.clientY - 12, Math.max(16, maxY))
        });
        setHoveredHouse(houseInfo);
    };

    const query = searchTerm.trim().toLowerCase();
    const isFilteringHighlight = statusHighlight !== 'all' || query.length > 0;

    const matchesHouseFilter = (houseInfo) => {
        if (!houseInfo) return true;
        const { unit, row, visualStatus } = houseInfo;

        if (statusHighlight !== 'all') {
            if (statusHighlight === 'paid') {
                if (visualStatus !== 'paid' && visualStatus !== 'rapel') return false;
            } else if (visualStatus !== statusHighlight) {
                return false;
            }
        }

        if (query) {
            const hay = `${unit.blockNumber} ${unit.residentName} ${row?.status || ''}`.toLowerCase();
            if (!hay.includes(query)) return false;
        }

        return true;
    };

    const renderHouseCell = (blockNum, unit) => {
        if (!unit) {
            return (
                <div key={`empty-${blockNum}`} className="house-cell empty">
                    <span className="house-number">{blockNum}</span>
                    <span className="house-sub">Kosong</span>
                </div>
            );
        }

        const houseInfo = getHouseData(unit);
        const { visualStatus, row } = houseInfo;
        const matched = matchesHouseFilter(houseInfo);
        const meta = STATUS_META[visualStatus] || STATUS_META.unpaid;

        const paidAmt = Number(row?.paidAmount || 0);
        const chipText =
            visualStatus === 'paid' && paidAmt > 0
                ? formatCompactRp(paidAmt)
                : meta.short;

        return (
            <button
                type="button"
                key={unit.id}
                className={`house-cell ${visualStatus} ${isFilteringHighlight ? (matched ? 'is-matched' : 'is-dimmed') : ''}`}
                onClick={() => {
                    setHoveredHouse(null);
                    setSelectedHouse(houseInfo);
                }}
                onMouseMove={(e) => handleMouseMove(e, houseInfo)}
                onMouseLeave={() => setHoveredHouse(null)}
            >
                <div className="house-top-row">
                    <span className="house-number">{unit.blockNumber}</span>
                    <span className={`house-chip ${visualStatus}`}>{chipText}</span>
                </div>
                <div className="house-icon" aria-hidden="true">🏠</div>
                <span className="house-resident">{getShortResidentName(unit.residentName)}</span>
            </button>
        );
    };

    const renderBlockWithRoad = (block, blockUnits) => {
        const isBlockA = block === 'A';
        const row1Count = isBlockA ? 9 : 10;
        const maxHouses = isBlockA ? 18 : 20;

        const row1 = [];
        for (let i = 1; i <= row1Count; i += 1) {
            const unit = blockUnits.find((u) => u.unitNumber === i);
            const blockNum = `${block}-${i}`;
            row1.push({ unit, blockNum });
        }

        const row2 = [];
        for (let i = maxHouses; i > row1Count; i -= 1) {
            const unit = blockUnits.find((u) => u.unitNumber === i);
            const blockNum = `${block}-${i}`;
            row2.push({ unit, blockNum });
        }

        return (
            <div className={`block-container block-${block.toLowerCase()}`}>
                <div className="block-label">
                    <div className="block-label-left">
                        <Home size={18} aria-hidden="true" />
                        <span>Blok {block} ({blockUnits.length} Unit Terisi / {maxHouses} Kavling)</span>
                    </div>
                </div>

                <div className="houses-row" style={{ '--cols': row1Count }}>
                    {row1.map((pos) => renderHouseCell(pos.blockNum, pos.unit))}
                </div>

                <div className="block-road">
                    <div className="road-line" />
                    <span className="road-label">JALAN UTAMA BLOK {block}</span>
                    <div className="road-line" />
                </div>

                <div className="houses-row" style={{ '--cols': row1Count }}>
                    {row2.map((pos) => renderHouseCell(pos.blockNum, pos.unit))}
                </div>
            </div>
        );
    };

    if (loading) {
        return (
            <div className="housing-map-page">
                <div className="loading-state">
                    <div className="loading-spinner" />
                    <p>Memuat peta blok perumahan...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="housing-map-page">
            {/* Header */}
            <div className="map-hero-header">
                <div>
                    <div className="map-eyebrow">
                        <Sparkles size={13} aria-hidden="true" />
                        <span>DENAH INTERAKTIF · {MONTHS_ID[selectedPeriod.month].toUpperCase()} {selectedPeriod.year}</span>
                    </div>
                    <h1>
                        <MapIcon size={26} aria-hidden="true" />
                        <span>Peta Blok Perumahan</span>
                    </h1>
                    <p>
                        Visualisasi status pembayaran &amp; rapel per rumah. Ketuk rumah untuk detail, WA, kwitansi, atau invoice.
                    </p>
                </div>

                <div className="map-header-actions">
                    <button
                        type="button"
                        className="map-btn-primary"
                        onClick={() => navigate('/angsuran/admin/monitoring')}
                    >
                        <Activity size={16} aria-hidden="true" />
                        <span>{isDeveloperOnly ? 'Cek Pembayaran' : 'Monitoring Tabel'}</span>
                    </button>
                    <button
                        type="button"
                        className="map-btn-secondary"
                        onClick={loadData}
                        disabled={loading}
                    >
                        <RefreshCw size={16} aria-hidden="true" />
                        <span>Muat Ulang</span>
                    </button>
                </div>
            </div>

            {/* Smart Controls Bar */}
            <div className="map-controls-card">
                <div className="map-period-controls">
                    <button
                        type="button"
                        className="nav-btn"
                        onClick={() => navigateMonth(-1)}
                        aria-label="Bulan sebelumnya"
                    >
                        <ChevronLeft size={19} />
                    </button>

                    <select
                        className="map-select"
                        aria-label="Pilih bulan"
                        value={selectedPeriod.month}
                        onChange={(e) => setSelectedPeriod((p) => ({ ...p, month: Number(e.target.value) }))}
                    >
                        {MONTHS_ID.map((m, idx) => (
                            <option key={m} value={idx}>{m}</option>
                        ))}
                    </select>

                    <select
                        className="map-select"
                        aria-label="Pilih tahun"
                        value={selectedPeriod.year}
                        onChange={(e) => setSelectedPeriod((p) => ({ ...p, year: Number(e.target.value) }))}
                    >
                        {availableYears.map((yr) => (
                            <option key={yr} value={yr}>{yr}</option>
                        ))}
                    </select>

                    <button
                        type="button"
                        className="nav-btn"
                        onClick={() => navigateMonth(1)}
                        aria-label="Bulan berikutnya"
                    >
                        <ChevronRight size={19} />
                    </button>

                    <button
                        type="button"
                        className="map-today-btn"
                        onClick={jumpToCurrentMonth}
                    >
                        Bulan Ini
                    </button>
                </div>

                <div className="map-filter-controls">
                    <div className="map-block-tabs" role="tablist">
                        {[
                            { id: 'all', label: 'Semua Blok' },
                            { id: 'A', label: `Blok A (${unitsByBlock.A.length})` },
                            { id: 'B', label: `Blok B (${unitsByBlock.B.length})` }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={blockFilter === tab.id}
                                className={`map-block-tab ${blockFilter === tab.id ? 'active' : ''}`}
                                onClick={() => setBlockFilter(tab.id)}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="map-search-box">
                        <Search size={16} aria-hidden="true" />
                        <input
                            type="text"
                            placeholder="Cari blok A-5 atau nama..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                className="map-search-clear"
                                onClick={() => setSearchTerm('')}
                                aria-label="Hapus pencarian"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Stats Summary */}
            <div className="stats-row">
                <div className="stat-box paid">
                    <CheckCircle size={22} aria-hidden="true" />
                    <div>
                        <span className="stat-value">{stats.settled}</span>
                        <span className="stat-label">
                            Sudah Bayar / Rapel ({stats.rapel > 0 ? `${stats.rapel} rapel` : 'Lunas'})
                        </span>
                    </div>
                </div>
                <div className="stat-box unpaid">
                    <XCircle size={22} aria-hidden="true" />
                    <div>
                        <span className="stat-value">{stats.unpaid}</span>
                        <span className="stat-label">Belum Bayar / No Respon</span>
                    </div>
                </div>
                <div className="stat-box pending">
                    <Clock size={22} aria-hidden="true" />
                    <div>
                        <span className="stat-value">{stats.pending}</span>
                        <span className="stat-label">Menunggu Pelunasan</span>
                    </div>
                </div>
                <div className="stat-box lunas">
                    <Trophy size={22} aria-hidden="true" />
                    <div>
                        <span className="stat-value">{formatRupiah(stats.totalMonthIncome)}</span>
                        <span className="stat-label">Total Masuk {MONTHS_SHORT[selectedPeriod.month]} {selectedPeriod.year}</span>
                    </div>
                </div>
            </div>

            {/* Interactive Clickable Legend */}
            <div className="legend-bar" role="region" aria-label="Filter warna status peta">
                {[
                    { id: 'all', dot: 'all', label: 'Semua Status' },
                    { id: 'paid', dot: 'paid', label: `Sudah Bayar / Rapel (${stats.settled})` },
                    { id: 'unpaid', dot: 'unpaid', label: `Belum Bayar (${stats.unpaid})` },
                    { id: 'attention', dot: 'attention', label: `Konf. / Kurang (${stats.attention})` },
                    { id: 'pending_lunas', dot: 'pending_lunas', label: `Pelunasan (${stats.pending})` },
                    { id: 'lunas_total', dot: 'lunas_total', label: `Lunas Total (${stats.lunas})` }
                ].map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        className={`legend-chip-btn ${statusHighlight === item.id ? 'active' : ''}`}
                        onClick={() =>
                            setStatusHighlight(statusHighlight === item.id ? 'all' : item.id)
                        }
                    >
                        <span className={`legend-dot ${item.dot}`} />
                        <span>{item.label}</span>
                    </button>
                ))}
            </div>

            {/* Housing Map Site Plan */}
            <div className="map-container">
                {(blockFilter === 'all' || blockFilter === 'A') && renderBlockWithRoad('A', unitsByBlock.A)}
                {(blockFilter === 'all' || blockFilter === 'B') && renderBlockWithRoad('B', unitsByBlock.B)}
            </div>

            {/* Info Tip */}
            <div className="info-box">
                <Info size={18} aria-hidden="true" />
                <span>
                    {isDeveloperOnly
                        ? 'Klik rumah mana saja untuk melihat status pembayaran, catatan rapel, kwitansi, atau profil lengkap unit.'
                        : 'Klik rumah mana saja untuk membuka kartu rincian lengkap (status rapel, kwitansi, invoice, WA pengingat, atau profil unit).'}
                </span>
            </div>

            {/* Desktop Hover Tooltip */}
            {hoveredHouse && !selectedHouse && (
                <div
                    className="house-tooltip"
                    style={{
                        left: tooltipPos.x,
                        top: tooltipPos.y,
                        position: 'fixed'
                    }}
                >
                    <div className="tooltip-header">
                        <strong>{hoveredHouse.unit.blockNumber}</strong>
                        <span className={`status-badge ${hoveredHouse.visualStatus}`}>
                            {STATUS_META[hoveredHouse.visualStatus]?.badgeText}
                        </span>
                    </div>
                    <div className="tooltip-body">
                        <p><User size={14} /> {hoveredHouse.unit.residentName}</p>
                        {hoveredHouse.row?.paidAmount > 0 && (
                            <p>Bayar: <strong>{formatRupiah(hoveredHouse.row.paidAmount)}</strong></p>
                        )}
                        {hoveredHouse.row?.notes && (
                            <p className="tooltip-note">{hoveredHouse.row.notes}</p>
                        )}
                    </div>
                </div>
            )}

            {/* Interactive Tap-to-Inspect Modal (Mobile & Desktop) */}
            {selectedHouse && (
                <div className="map-modal-overlay" onClick={() => setSelectedHouse(null)}>
                    <div
                        className="map-house-modal"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="map-modal-head">
                            <div>
                                <div className="map-modal-blok-row">
                                    <span className="map-modal-blok">{selectedHouse.unit.blockNumber}</span>
                                    <span className={`status-badge ${selectedHouse.visualStatus}`}>
                                        {STATUS_META[selectedHouse.visualStatus]?.label}
                                    </span>
                                </div>
                                <h3>{selectedHouse.unit.residentName}</h3>
                                <p>{MONTHS_ID[selectedPeriod.month]} {selectedPeriod.year}</p>
                            </div>
                            <button
                                type="button"
                                className="map-modal-close"
                                onClick={() => setSelectedHouse(null)}
                                aria-label="Tutup detail rumah"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="map-modal-body">
                            <div className="map-modal-metrics">
                                <div className="map-metric-box">
                                    <span>Cicilan Standar</span>
                                    <strong>{formatRupiah(selectedHouse.unit.monthlyPayment || 0)}</strong>
                                </div>
                                <div className="map-metric-box">
                                    <span>Sudah Dibayar</span>
                                    <strong className="is-emerald">
                                        {formatRupiah(selectedHouse.row?.paidAmount || 0)}
                                    </strong>
                                </div>
                            </div>

                            <div className="map-modal-details">
                                <div className="map-detail-row">
                                    <span>Status Sistem</span>
                                    <strong>{selectedHouse.row?.status || STATUS_META[selectedHouse.visualStatus]?.label}</strong>
                                </div>
                                <div className="map-detail-row">
                                    <span>Tanggal Jatuh Tempo</span>
                                    <strong>Setiap tgl {selectedHouse.unit.dueDay || 10}</strong>
                                </div>
                                {selectedHouse.row?.paymentDate && (
                                    <div className="map-detail-row">
                                        <span>Tanggal Bayar</span>
                                        <strong>{formatDate(selectedHouse.row.paymentDate)}</strong>
                                    </div>
                                )}
                                {selectedHouse.unit.phone && (
                                    <div className="map-detail-row">
                                        <span>Kontak WA</span>
                                        <strong>{selectedHouse.unit.phone}</strong>
                                    </div>
                                )}
                                {selectedHouse.row?.notes && (
                                    <div className="map-detail-note">
                                        <span>Keterangan</span>
                                        <p>{selectedHouse.row.notes}</p>
                                    </div>
                                )}
                            </div>

                            <div className="map-modal-actions">
                                {!isDeveloperOnly && selectedHouse.unit.phone && (
                                    <button
                                        type="button"
                                        className="map-act-btn wa"
                                        onClick={() => {
                                            const msg = getReminderMessage(
                                                selectedHouse.unit,
                                                selectedHouse.row?.shortfallAmount || selectedHouse.unit.monthlyPayment
                                            );
                                            window.open(generateWhatsAppLink(selectedHouse.unit.phone, msg), '_blank', 'noopener,noreferrer');
                                        }}
                                    >
                                        <Phone size={15} />
                                        <span>WhatsApp</span>
                                    </button>
                                )}

                                {selectedHouse.row?.primaryPayment && (
                                    <button
                                        type="button"
                                        className="map-act-btn kwitansi"
                                        onClick={() =>
                                            generateKwitansi(selectedHouse.row.primaryPayment, selectedHouse.unit, {
                                                txId: selectedHouse.row.txId,
                                                periodLabel: `${MONTHS_ID[selectedPeriod.month]} ${selectedPeriod.year}`
                                            })
                                        }
                                    >
                                        <Printer size={15} />
                                        <span>Kwitansi PDF</span>
                                    </button>
                                )}

                                {!isDeveloperOnly && selectedHouse.visualStatus === 'unpaid' && (
                                    <button
                                        type="button"
                                        className="map-act-btn invoice"
                                        onClick={() =>
                                            generateInvoice({
                                                unit: selectedHouse.unit,
                                                year: selectedPeriod.year,
                                                monthIndex: selectedPeriod.month,
                                                standardAmount: selectedHouse.unit.monthlyPayment,
                                                paidAmount: selectedHouse.row?.paidAmount || 0,
                                                statusLabel: selectedHouse.row?.status || 'Belum Bayar',
                                                notes: selectedHouse.row?.notes || ''
                                            })
                                        }
                                    >
                                        <FileText size={15} />
                                        <span>Invoice PDF</span>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    className="map-act-btn detail"
                                    onClick={() => {
                                        const id = selectedHouse.unit.id;
                                        setSelectedHouse(null);
                                        navigate(`/angsuran/admin/units/${id}`);
                                    }}
                                >
                                    <span>Profil Unit</span>
                                    <ExternalLink size={14} />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default HousingMap;
