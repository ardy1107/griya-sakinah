import React from 'react';
import { Link } from 'react-router-dom';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
    PieChart, Pie, Cell, ResponsiveContainer
} from 'recharts';
import {
    Wallet, TrendingUp, TrendingDown, Users, Search, RotateCcw,
    ArrowUpRight, Package, Hammer, Building2, FileSpreadsheet, Image as ImageIcon, Calendar
} from 'lucide-react';
import { formatRupiah, calculatePercentage } from '../lib/utils';
import { MONTHS_ID } from '../data/mushollaVerifiedData';

const DONUT_COLORS = ['#10B981', '#F59E0B', '#3B82F6', '#06B6D4', '#EA580C', '#84CC16'];

function formatShortMillions(val) {
    if (!val) return '0';
    if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(0)}jt`;
    if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(0)}rb`;
    return String(val);
}

function ChartTooltip({ active, payload, label, darkMode }) {
    if (!active || !payload || !payload.length) return null;
    return (
        <div style={{
            background: darkMode ? '#0f172a' : '#ffffff',
            border: `1px solid ${darkMode ? 'rgba(16, 185, 129, 0.35)' : '#d1fae5'}`,
            borderRadius: '10px',
            padding: '10px 14px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.25)',
            fontSize: '12px'
        }}>
            {label && (
                <p style={{ fontWeight: 700, marginBottom: '6px', color: darkMode ? '#f9fafb' : '#111827' }}>
                    {label}
                </p>
            )}
            {payload.map((entry, idx) => (
                <p key={idx} style={{ color: entry.color || '#10b981', fontWeight: 600, margin: '2px 0' }}>
                    {entry.name}: {formatRupiah(entry.value)}
                </p>
            ))}
        </div>
    );
}

export default function PublicOverviewTab({
    data,
    filtered,
    filters,
    setFilters,
    theme,
    darkMode,
    galleryPhotos = [],
    onNavigateTab
}) {
    const { filterYear, filterMonth, searchQuery } = filters;

    const chartYearlyData = data.yearlySummaries.map((y) => ({
        name: y.year === 2026 ? '2026 (Berjalan)' : y.year === 2027 ? '2027+' : String(y.year),
        Pemasukan: y.pemasukan,
        Pengeluaran: y.pengeluaran,
    }));

    const chartSourceData = data.sourceBreakdown
        .filter((s) => s.total > 0)
        .map((s) => ({
            name: s.kategori,
            value: s.total,
            pct: (s.persentase * 100).toFixed(1),
        }));

    const chartWargaData = filtered.wargaYearlyTotals.map((w) => ({
        name: `Tahun ${w.year}`,
        Total: w.total,
    }));

    const targetProgress = calculatePercentage(data.kpisAllTime.totalPemasukan, data.settings.target_donasi || 500000000);

    const cardStyle = {
        background: theme.cardBg,
        border: `1px solid ${theme.cardBorder}`,
        borderRadius: '14px',
        padding: '18px',
    };

    const thStyle = {
        padding: '10px 12px',
        fontSize: '11px',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        color: '#ffffff',
        background: '#065F46',
        whiteSpace: 'nowrap',
    };

    const tdStyle = {
        padding: '10px 12px',
        fontSize: '13px',
        borderBottom: `1px solid ${theme.rowBorder}`,
        fontVariantNumeric: 'tabular-nums',
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Filter Bar (matching Filter Bulan, Filter Tahun, Filter Blok, Cari Nama Warga) */}
            <div style={cardStyle}>
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: '12px',
                    alignItems: 'end'
                }}>
                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: theme.textMuted, marginBottom: '6px', textTransform: 'uppercase' }}>
                            Filter Tahun
                        </label>
                        <select
                            value={filterYear}
                            onChange={(e) => setFilters((f) => ({ ...f, filterYear: e.target.value }))}
                            style={theme.inputStyle}
                        >
                            <option value="All-Time">All-Time (2023–2027+)</option>
                            <option value="2023">Tahun 2023</option>
                            <option value="2024">Tahun 2024</option>
                            <option value="2025">Tahun 2025</option>
                            <option value="2026">Tahun 2026</option>
                            <option value="2027+">Tahun 2027+</option>
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: theme.textMuted, marginBottom: '6px', textTransform: 'uppercase' }}>
                            Filter Bulan
                        </label>
                        <select
                            value={filterMonth}
                            onChange={(e) => setFilters((f) => ({ ...f, filterMonth: e.target.value }))}
                            style={theme.inputStyle}
                        >
                            <option value="all">Semua Bulan</option>
                            {MONTHS_ID.map((m, idx) => (
                                <option key={m} value={String(idx + 1)}>{m}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: theme.textMuted, marginBottom: '6px', textTransform: 'uppercase' }}>
                            Cari Nama Warga
                        </label>
                        <div style={{ position: 'relative' }}>
                            <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: theme.textMuted }} />
                            <input
                                type="text"
                                placeholder="Contoh: Pak Fitra..."
                                value={searchQuery}
                                onChange={(e) => setFilters((f) => ({ ...f, searchQuery: e.target.value }))}
                                style={{ ...theme.inputStyle, paddingLeft: '34px' }}
                            />
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setFilters({ filterYear: 'All-Time', filterMonth: 'all', filterBlok: 'all', searchQuery: '' })}
                        style={{
                            minHeight: '42px',
                            padding: '0 14px',
                            borderRadius: '10px',
                            border: `1px solid ${theme.cardBorder}`,
                            background: darkMode ? 'rgba(255,255,255,0.06)' : '#f3f4f6',
                            color: theme.textSecondary,
                            fontWeight: 600,
                            fontSize: '13px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px'
                        }}
                    >
                        <RotateCcw size={14} />
                        Reset Filter
                    </button>
                </div>
            </div>

            {/* 4 Executive KPI Cards */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '14px'
            }}>
                <div style={{ ...cardStyle, borderLeft: '4px solid #10B981' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: theme.textMuted, letterSpacing: '0.05em' }}>SALDO KAS</span>
                        <Wallet size={18} color="#10B981" />
                    </div>
                    <p style={{ fontSize: '1.5rem', fontWeight: 800, color: filtered.saldoKas >= 0 ? theme.emerald : theme.rose, fontVariantNumeric: 'tabular-nums' }}>
                        {formatRupiah(filtered.saldoKas)}
                    </p>
                    <p style={{ fontSize: '11px', color: theme.textMuted, marginTop: '4px' }}>
                        {filterYear === 'All-Time' && filterMonth === 'all' ? 'Saldo kas riil all-time' : 'Sesuai Filter Periode'}
                    </p>
                </div>

                <div style={{ ...cardStyle, borderLeft: '4px solid #059669' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: theme.textMuted, letterSpacing: '0.05em' }}>TOTAL PEMASUKAN</span>
                        <TrendingUp size={18} color="#10B981" />
                    </div>
                    <p style={{ fontSize: '1.5rem', fontWeight: 800, color: theme.emerald, fontVariantNumeric: 'tabular-nums' }}>
                        {formatRupiah(filtered.totalPemasukan)}
                    </p>
                    <p style={{ fontSize: '11px', color: theme.textMuted, marginTop: '4px' }}>
                        Sesuai Filter Periode ({filterYear})
                    </p>
                </div>

                <div style={{ ...cardStyle, borderLeft: '4px solid #E11D48' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: theme.textMuted, letterSpacing: '0.05em' }}>TOTAL PENGELUARAN</span>
                        <TrendingDown size={18} color="#FB7185" />
                    </div>
                    <p style={{ fontSize: '1.5rem', fontWeight: 800, color: theme.rose, fontVariantNumeric: 'tabular-nums' }}>
                        {formatRupiah(filtered.totalPengeluaran)}
                    </p>
                    <p style={{ fontSize: '11px', color: theme.textMuted, marginTop: '4px' }}>
                        Pembangunan & operasional
                    </p>
                </div>

                <div style={{ ...cardStyle, borderLeft: '4px solid #D97706' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: theme.textMuted, letterSpacing: '0.05em' }}>TOTAL IURAN WARGA AKTIF</span>
                        <Users size={18} color="#F59E0B" />
                    </div>
                    <p style={{ fontSize: '1.5rem', fontWeight: 800, color: theme.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
                        {formatRupiah(filtered.totalIuranAktif)}
                    </p>
                    <p style={{ fontSize: '11px', color: theme.textMuted, marginTop: '4px' }}>
                        {filtered.activeDonorCount} dari {data.residents.length} warga terdaftar (&gt; Rp0)
                    </p>
                </div>
            </div>

            {/* Charts Row 1: Pemasukan vs Pengeluaran Tahunan + Komposisi Sumber Dana */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '16px'
            }}>
                <div style={cardStyle}>
                    <h3 style={{ fontSize: '15px', fontWeight: 700, color: theme.textPrimary, marginBottom: '4px' }}>
                        Pemasukan vs Pengeluaran Tahunan (2023–2027+)
                    </h3>
                    <p style={{ fontSize: '12px', color: theme.textMuted, marginBottom: '14px' }}>
                        Perbandingan arus kas masuk dan keluar lintas tahun
                    </p>
                    <ResponsiveContainer width="100%" height={260}>
                        <BarChart data={chartYearlyData}>
                            <CartesianGrid strokeDasharray="3 3" stroke={theme.gridStroke} />
                            <XAxis dataKey="name" tick={{ fill: theme.textMuted, fontSize: 11 }} />
                            <YAxis tick={{ fill: theme.textMuted, fontSize: 11 }} tickFormatter={formatShortMillions} />
                            <Tooltip content={<ChartTooltip darkMode={darkMode} />} />
                            <Legend wrapperStyle={{ fontSize: '12px' }} />
                            <Bar dataKey="Pemasukan" fill="#065F46" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="Pengeluaran" fill="#EA580C" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>

                <div style={cardStyle}>
                    <h3 style={{ fontSize: '15px', fontWeight: 700, color: theme.textPrimary, marginBottom: '4px' }}>
                        Komposisi Sumber Dana All-Time
                    </h3>
                    <p style={{ fontSize: '12px', color: theme.textMuted, marginBottom: '14px' }}>
                        Proporsi kontribusi warga, bantuan AMCF, jalan COR & kotak amal
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 1fr) minmax(150px, 1fr)', gap: '8px', alignItems: 'center' }}>
                        <ResponsiveContainer width="100%" height={230}>
                            <PieChart>
                                <Pie
                                    data={chartSourceData}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={52}
                                    outerRadius={84}
                                    paddingAngle={2}
                                >
                                    {chartSourceData.map((_, idx) => (
                                        <Cell key={idx} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip content={<ChartTooltip darkMode={darkMode} />} />
                            </PieChart>
                        </ResponsiveContainer>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {chartSourceData.map((s, idx) => (
                                <div key={s.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', fontSize: '12px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                                        <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: DONUT_COLORS[idx % DONUT_COLORS.length], flexShrink: 0 }} />
                                        <span style={{ color: theme.textSecondary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                                    </div>
                                    <span style={{ fontWeight: 700, color: theme.textPrimary, fontVariantNumeric: 'tabular-nums' }}>{s.pct}%</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Chart + Rekap Kas Umum Tahunan & Proyek Khusus */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
                gap: '16px',
                alignItems: 'start'
            }}>
                {/* Left: Kontribusi Iuran Warga Jl. TMMD 124 */}
                <div style={cardStyle}>
                    <h3 style={{ fontSize: '15px', fontWeight: 700, color: theme.textPrimary, marginBottom: '4px' }}>
                        Kontribusi Iuran Warga Jl. TMMD 124 ({filterYear})
                    </h3>
                    <p style={{ fontSize: '12px', color: theme.textMuted, marginBottom: '14px' }}>
                        Akumulasi iuran seluruh warga Jl. TMMD 124 tanpa sekat blok
                    </p>
                    <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={chartWargaData} layout="vertical" margin={{ left: 10, right: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={theme.gridStroke} />
                            <XAxis type="number" tick={{ fill: theme.textMuted, fontSize: 11 }} tickFormatter={formatShortMillions} />
                            <YAxis type="category" dataKey="name" width={100} tick={{ fill: theme.textSecondary, fontSize: 11 }} />
                            <Tooltip content={<ChartTooltip darkMode={darkMode} />} />
                            <Bar dataKey="Total" name="Warga Jl. TMMD 124" fill="#10B981" radius={[0, 4, 4, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginTop: '12px', paddingTop: '12px', borderTop: `1px solid ${theme.rowBorder}`, textAlign: 'center' }}>
                        <div>
                            <p style={{ fontSize: '11px', color: theme.textMuted }}>Komunitas</p>
                            <p style={{ fontSize: '13px', fontWeight: 700, color: theme.textPrimary }}>Warga Jl. TMMD 124</p>
                        </div>
                        <div>
                            <p style={{ fontSize: '11px', color: theme.textMuted }}>Partisipasi</p>
                            <p style={{ fontSize: '13px', fontWeight: 700, color: theme.textPrimary }}>{filtered.activeDonorCount}/{filtered.totalWargaCount} aktif</p>
                        </div>
                        <div>
                            <p style={{ fontSize: '11px', color: theme.textMuted }}>Total Terfilter</p>
                            <p style={{ fontSize: '13px', fontWeight: 800, color: theme.emerald }}>{formatRupiah(filtered.totalIuranAktif)}</p>
                        </div>
                    </div>
                </div>

                {/* Right: Rekap Kas Umum Tahunan */}
                <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
                    <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary, letterSpacing: '0.02em' }}>
                            REKAP KAS UMUM TAHUNAN
                        </h3>
                        <FileSpreadsheet size={16} color={theme.emerald} />
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                            <thead>
                                <tr>
                                    <th style={thStyle}>Periode</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Pemasukan</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Pengeluaran</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Selisih Tahun</th>
                                    <th style={thStyle}>Keterangan</th>
                                    <th style={{ ...thStyle, textAlign: 'center' }}>Tab</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.yearlySummaries.map((row) => (
                                    <tr key={row.year}>
                                        <td style={{ ...tdStyle, fontWeight: 700, color: theme.textPrimary, whiteSpace: 'nowrap' }}>{row.periode}</td>
                                        <td style={{ ...tdStyle, textAlign: 'right', color: theme.emerald, fontWeight: 600 }}>{formatRupiah(row.pemasukan)}</td>
                                        <td style={{ ...tdStyle, textAlign: 'right', color: row.pengeluaran > 0 ? theme.rose : theme.textMuted, fontWeight: 600 }}>{formatRupiah(row.pengeluaran)}</td>
                                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: row.saldoBersih >= 0 ? theme.emerald : theme.rose }}>{formatRupiah(row.saldoBersih)}</td>
                                        <td style={{ ...tdStyle, fontSize: '12px', color: theme.textMuted, minWidth: '180px' }}>{row.keterangan}</td>
                                        <td style={{ ...tdStyle, textAlign: 'center' }}>
                                            <button
                                                type="button"
                                                onClick={() => onNavigateTab('pembukuan', { pembukuanYear: row.year })}
                                                style={{
                                                    padding: '4px 9px',
                                                    borderRadius: '6px',
                                                    border: `1px solid ${theme.cardBorder}`,
                                                    background: darkMode ? 'rgba(16,185,129,0.12)' : '#ecfdf5',
                                                    color: theme.emerald,
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '3px',
                                                    whiteSpace: 'nowrap'
                                                }}
                                            >
                                                Buka <ArrowUpRight size={12} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                <tr style={{ background: darkMode ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5' }}>
                                    <td style={{ ...tdStyle, fontWeight: 800, color: theme.textPrimary }}>TOTAL KAS UMUM</td>
                                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: theme.emerald }}>{formatRupiah(data.kpisAllTime.totalPemasukan)}</td>
                                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: theme.rose }}>{formatRupiah(data.kpisAllTime.totalPengeluaran)}</td>
                                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: theme.emerald }}>{formatRupiah(data.kpisAllTime.saldoKas)}</td>
                                    <td style={{ ...tdStyle, fontSize: '12px', fontWeight: 600, color: theme.textSecondary }}>Saldo kas riil all-time</td>
                                    <td style={{ ...tdStyle, textAlign: 'center', fontSize: '11px', fontWeight: 700, color: theme.emerald }}>Saldo Akhir</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Rincian Pos Pembangunan & Proyek Khusus */}
            <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Hammer size={16} color="#F59E0B" />
                    <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                        RINCIAN POS PEMBANGUNAN &amp; PROYEK KHUSUS
                    </h3>
                </div>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead>
                            <tr>
                                <th style={thStyle}>Pos Khusus</th>
                                <th style={{ ...thStyle, textAlign: 'right' }}>Dana Terkumpul</th>
                                <th style={{ ...thStyle, textAlign: 'right' }}>Realisasi Biaya</th>
                                <th style={{ ...thStyle, textAlign: 'right' }}>Selisih</th>
                                <th style={thStyle}>Status / Keterangan</th>
                                <th style={{ ...thStyle, textAlign: 'center' }}>Akses Tab</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.specialProjects.map((pos) => (
                                <tr key={pos.id}>
                                    <td style={{ ...tdStyle, fontWeight: 700, color: theme.textPrimary }}>{pos.nama}</td>
                                    <td style={{ ...tdStyle, textAlign: 'right', color: pos.danaTerkumpul !== null ? theme.emerald : theme.textMuted }}>
                                        {pos.danaTerkumpul !== null ? formatRupiah(pos.danaTerkumpul) : pos.danaLabel}
                                    </td>
                                    <td style={{ ...tdStyle, textAlign: 'right', color: pos.realisasiBiaya > 0 ? theme.rose : theme.textMuted, fontWeight: 600 }}>
                                        {formatRupiah(pos.realisasiBiaya)}
                                    </td>
                                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: pos.selisih === null ? theme.textMuted : pos.selisih >= 0 ? theme.emerald : theme.rose }}>
                                        {pos.selisih === null ? '—' : formatRupiah(pos.selisih)}
                                    </td>
                                    <td style={{ ...tdStyle, fontSize: '12px', color: theme.textMuted }}>{pos.keterangan}</td>
                                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                                        <button
                                            type="button"
                                            onClick={() => onNavigateTab('proyek')}
                                            style={{
                                                padding: '4px 9px',
                                                borderRadius: '6px',
                                                border: `1px solid ${theme.cardBorder}`,
                                                background: darkMode ? 'rgba(245,158,11,0.14)' : '#fef3c7',
                                                color: darkMode ? '#FBBF24' : '#B45309',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '3px',
                                                whiteSpace: 'nowrap'
                                            }}
                                        >
                                            Detail <ArrowUpRight size={12} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Rincian Donatur Aktif + Ringkasan Sumbangan Barang & Bahan */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
                gap: '16px',
                alignItems: 'start'
            }}>
                {/* Rincian Donatur Aktif */}
                <div style={{ ...cardStyle, padding: 0, overflow: 'hidden', gridColumn: 'span 1' }}>
                    <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                            <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                                RINCIAN DONATUR AKTIF WARGA JL. TMMD 124 ({filtered.activeDonorCount} Warga Berinfaq &gt; Rp0)
                            </h3>
                            <p style={{ fontSize: '12px', color: theme.emerald, fontWeight: 700 }}>
                                Total Terfilter: {formatRupiah(filtered.totalIuranAktif)}
                            </p>
                        </div>
                    </div>
                    <div style={{ overflowX: 'auto', maxHeight: '520px', overflowY: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                            <thead style={{ position: 'sticky', top: 0, zIndex: 2 }}>
                                <tr>
                                    <th style={thStyle}>Nama Warga</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>2023</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>2024</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>2025</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>2026</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>2027+</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.activeDonors.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} style={{ ...tdStyle, textAlign: 'center', padding: '24px', color: theme.textMuted }}>
                                            Tidak ada data donatur aktif pada filter ini.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.activeDonors.map((d) => (
                                        <tr key={d.id}>
                                            <td style={{ ...tdStyle, fontWeight: 700, color: theme.textPrimary }}>
                                                {d.nama}
                                            </td>
                                            <td style={{ ...tdStyle, textAlign: 'right', color: d.y2023 > 0 ? theme.textSecondary : theme.textMuted }}>{formatRupiah(d.y2023)}</td>
                                            <td style={{ ...tdStyle, textAlign: 'right', color: d.y2024 > 0 ? theme.textSecondary : theme.textMuted }}>{formatRupiah(d.y2024)}</td>
                                            <td style={{ ...tdStyle, textAlign: 'right', color: d.y2025 > 0 ? theme.textSecondary : theme.textMuted }}>{formatRupiah(d.y2025)}</td>
                                            <td style={{ ...tdStyle, textAlign: 'right', color: d.y2026 > 0 ? theme.textSecondary : theme.textMuted }}>{formatRupiah(d.y2026)}</td>
                                            <td style={{ ...tdStyle, textAlign: 'right', color: d.y2027 > 0 ? theme.textSecondary : theme.textMuted }}>{formatRupiah(d.y2027)}</td>
                                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: theme.textPrimary }}>{formatRupiah(d.totalPeriode)}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Right Column: Sumbangan Barang + Progress Target */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
                        <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Package size={16} color={theme.emerald} />
                                <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                                    SUMBANGAN BARANG &amp; BAHAN (NON-TUNAI)
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => onNavigateTab('proyek')}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    color: theme.emerald,
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                }}
                            >
                                Buka Tab ↗
                            </button>
                        </div>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                            <thead>
                                <tr>
                                    <th style={thStyle}>Jenis Bahan</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Total Jumlah</th>
                                    <th style={thStyle}>Satuan</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Frekuensi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.materialSummary.map((m) => (
                                    <tr key={m.jenisBahan}>
                                        <td style={{ ...tdStyle, fontWeight: 600, color: theme.textPrimary }}>{m.jenisBahan}</td>
                                        <td style={{ ...tdStyle, textAlign: 'right', color: m.totalJumlah > 0 ? theme.emerald : theme.textMuted }}>{m.totalJumlah}</td>
                                        <td style={{ ...tdStyle, color: theme.textMuted }}>{m.satuan}</td>
                                        <td style={{ ...tdStyle, textAlign: 'right', color: theme.textMuted }}>{m.frekuensi}</td>
                                    </tr>
                                ))}
                                <tr style={{ background: darkMode ? 'rgba(255,255,255,0.04)' : '#f9fafb' }}>
                                    <td style={{ ...tdStyle, fontWeight: 800, color: theme.textPrimary }}>TOTAL</td>
                                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: theme.textPrimary }}>
                                        {data.materialSummary.reduce((s, x) => s + x.totalJumlah, 0)}
                                    </td>
                                    <td style={{ ...tdStyle, fontWeight: 700, color: theme.textMuted }}>Unit / Item</td>
                                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: theme.textPrimary }}>
                                        {data.materialSummary.reduce((s, x) => s + x.frekuensi, 0)}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    {/* Progress Target Pembangunan */}
                    <div style={cardStyle}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Building2 size={16} color="#F59E0B" />
                                <span style={{ fontSize: '13px', fontWeight: 700, color: theme.textPrimary }}>
                                    Target Dana Pembangunan Musholla
                                </span>
                            </div>
                            <span style={{ fontSize: '14px', fontWeight: 800, color: theme.emerald }}>{targetProgress}%</span>
                        </div>
                        <div style={{ height: '10px', borderRadius: '999px', background: darkMode ? 'rgba(255,255,255,0.08)' : '#e5e7eb', overflow: 'hidden' }}>
                            <div style={{ width: `${targetProgress}%`, height: '100%', background: 'linear-gradient(90deg, #059669, #10b981, #f59e0b)' }} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', fontSize: '12px', color: theme.textMuted }}>
                            <span>Terkumpul: <strong style={{ color: theme.emerald }}>{formatRupiah(data.kpisAllTime.totalPemasukan)}</strong></span>
                            <span>Target: <strong style={{ color: theme.textPrimary }}>{formatRupiah(data.settings.target_donasi)}</strong></span>
                        </div>
                    </div>

                    {/* Galeri Progres Preview if photos exist */}
                    {galleryPhotos.length > 0 && (
                        <div style={cardStyle}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                                <ImageIcon size={16} color={theme.emerald} />
                                <h3 style={{ fontSize: '14px', fontWeight: 700, color: theme.textPrimary }}>
                                    Galeri Progres Pembangunan ({galleryPhotos.length} Foto)
                                </h3>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '8px' }}>
                                {galleryPhotos.slice(0, 6).map((p) => (
                                    <a
                                        key={p.id}
                                        href={p.foto_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        style={{ display: 'block', borderRadius: '8px', overflow: 'hidden', border: `1px solid ${theme.cardBorder}` }}
                                    >
                                        <img
                                            src={p.thumbnail_url || p.foto_url}
                                            alt={p.judul || 'Progres Musholla'}
                                            style={{ width: '100%', height: '80px', objectFit: 'cover', display: 'block' }}
                                        />
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Agenda & Program Ibadah Musholla */}
                    <div style={cardStyle}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                            <Calendar size={16} color={theme.emerald} />
                            <h3 style={{ fontSize: '14px', fontWeight: 700, color: theme.textPrimary, margin: 0 }}>
                                Agenda &amp; Program Kegiatan Ibadah
                            </h3>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                            <Link
                                to="/komunitas/takjil"
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '10px',
                                    padding: '12px 14px',
                                    borderRadius: '10px',
                                    border: `1px solid ${theme.cardBorder}`,
                                    background: darkMode ? 'rgba(16, 185, 129, 0.08)' : '#ecfdf5',
                                    color: theme.textPrimary,
                                    textDecoration: 'none'
                                }}
                            >
                                <div>
                                    <div style={{ fontSize: '13px', fontWeight: 700 }}>Jadwal Takjil Ramadhan</div>
                                    <div style={{ fontSize: '12px', color: theme.textMuted }}>Daftar donatur &amp; giliran harian</div>
                                </div>
                                <ArrowUpRight size={16} color={theme.emerald} />
                            </Link>

                            <Link
                                to="/donasi-santri"
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '10px',
                                    padding: '12px 14px',
                                    borderRadius: '10px',
                                    border: `1px solid ${theme.cardBorder}`,
                                    background: darkMode ? 'rgba(245, 158, 11, 0.08)' : '#fffbeb',
                                    color: theme.textPrimary,
                                    textDecoration: 'none'
                                }}
                            >
                                <div>
                                    <div style={{ fontSize: '13px', fontWeight: 700 }}>Donasi Santri As-Sakinah</div>
                                    <div style={{ fontSize: '12px', color: theme.textMuted }}>Program aktif 2027, QRIS &amp; WA</div>
                                </div>
                                <ArrowUpRight size={16} color="#F59E0B" />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
