import React, { useState } from 'react';
import { BookOpen, Search, ExternalLink, Info } from 'lucide-react';
import { formatRupiah, formatDate } from '../lib/utils';

const YEARS = [2023, 2024, 2025, 2026, 2027];

export default function PembukuanTab({ data, initialYear = 2025, theme, darkMode }) {
    const [selectedYear, setSelectedYear] = useState(initialYear);
    const [flowFilter, setFlowFilter] = useState('all'); // all | masuk | keluar
    const [searchQuery, setSearchQuery] = useState('');

    const pb = data.pembukuanByYear[selectedYear] || {
        year: selectedYear,
        totalMasuk: 0,
        totalKeluar: 0,
        saldoTahun: 0,
        auditNote: null,
        entries: [],
    };

    const q = searchQuery.trim().toLowerCase();
    const filteredEntries = pb.entries.filter((e) => {
        if (flowFilter === 'masuk' && !(e.masuk > 0)) return false;
        if (flowFilter === 'keluar' && !(e.keluar > 0)) return false;
        if (q) {
            const matchText = `${e.keterangan || ''} ${e.catatan || ''} ${e.bulanLabel || ''}`.toLowerCase();
            if (!matchText.includes(q)) return false;
        }
        return true;
    });

    const thStyle = {
        padding: '10px 12px',
        fontSize: '11px',
        fontWeight: 700,
        color: '#ffffff',
        background: '#065F46',
        whiteSpace: 'nowrap',
        textAlign: 'left',
    };

    const tdStyle = {
        padding: '10px 12px',
        fontSize: '13px',
        borderBottom: `1px solid ${theme.rowBorder}`,
        fontVariantNumeric: 'tabular-nums',
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Year Selector & Filters */}
            <div style={{
                background: theme.cardBg,
                border: `1px solid ${theme.cardBorder}`,
                borderRadius: '14px',
                padding: '16px',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px'
            }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {YEARS.map((yr) => {
                        const active = selectedYear === yr;
                        return (
                            <button
                                key={yr}
                                type="button"
                                onClick={() => setSelectedYear(yr)}
                                style={{
                                    minHeight: '40px',
                                    padding: '0 14px',
                                    borderRadius: '10px',
                                    border: `1px solid ${active ? '#10B981' : theme.cardBorder}`,
                                    background: active ? '#065F46' : (darkMode ? 'rgba(255,255,255,0.05)' : '#f9fafb'),
                                    color: active ? '#ffffff' : theme.textSecondary,
                                    fontWeight: 700,
                                    fontSize: '13px',
                                    cursor: 'pointer',
                                }}
                            >
                                Pembukuan {yr === 2027 ? '2027+' : yr}
                            </button>
                        );
                    })}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                    <select
                        value={flowFilter}
                        onChange={(e) => setFlowFilter(e.target.value)}
                        style={{ ...theme.inputStyle, width: 'auto' }}
                    >
                        <option value="all">Semua Mutasi</option>
                        <option value="masuk">Uang Masuk Saja</option>
                        <option value="keluar">Uang Keluar Saja</option>
                    </select>
                    <div style={{ position: 'relative' }}>
                        <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: theme.textMuted }} />
                        <input
                            type="text"
                            placeholder="Cari transaksi..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{ ...theme.inputStyle, paddingLeft: '30px', width: '190px' }}
                        />
                    </div>
                </div>
            </div>

            {/* Yearly Summary Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                <div style={{ background: theme.cardBg, border: `1px solid ${theme.cardBorder}`, borderRadius: '12px', padding: '14px' }}>
                    <p style={{ fontSize: '11px', fontWeight: 700, color: theme.textMuted }}>UANG MASUK ({selectedYear === 2027 ? '2027+' : selectedYear})</p>
                    <p style={{ fontSize: '1.3rem', fontWeight: 800, color: theme.emerald, marginTop: '4px' }}>{formatRupiah(pb.totalMasuk)}</p>
                </div>
                <div style={{ background: theme.cardBg, border: `1px solid ${theme.cardBorder}`, borderRadius: '12px', padding: '14px' }}>
                    <p style={{ fontSize: '11px', fontWeight: 700, color: theme.textMuted }}>UANG KELUAR ({selectedYear === 2027 ? '2027+' : selectedYear})</p>
                    <p style={{ fontSize: '1.3rem', fontWeight: 800, color: theme.rose, marginTop: '4px' }}>{formatRupiah(pb.totalKeluar)}</p>
                </div>
                <div style={{ background: theme.cardBg, border: `1px solid ${theme.cardBorder}`, borderRadius: '12px', padding: '14px' }}>
                    <p style={{ fontSize: '11px', fontWeight: 700, color: theme.textMuted }}>SISA KAS / SELISIH TAHUN</p>
                    <p style={{ fontSize: '1.3rem', fontWeight: 800, color: pb.saldoTahun >= 0 ? theme.emerald : theme.rose, marginTop: '4px' }}>{formatRupiah(pb.saldoTahun)}</p>
                </div>
            </div>

            {pb.auditNote && (
                <div style={{
                    background: darkMode ? 'rgba(245, 158, 11, 0.14)' : '#fef3c7',
                    border: `1px solid ${darkMode ? 'rgba(245, 158, 11, 0.35)' : '#fcd34d'}`,
                    borderRadius: '12px',
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    color: darkMode ? '#FDE68A' : '#92400E',
                    fontSize: '13px',
                    fontWeight: 600
                }}>
                    <Info size={16} style={{ flexShrink: 0 }} />
                    <span>{pb.auditNote}</span>
                </div>
            )}

            {/* Ledger Table */}
            <div style={{
                background: theme.cardBg,
                border: `1px solid ${theme.cardBorder}`,
                borderRadius: '14px',
                overflow: 'hidden'
            }}>
                <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <BookOpen size={16} color={theme.emerald} />
                    <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                        BUKU KAS DETAIL TAHUN {selectedYear === 2027 ? '2027+' : selectedYear} ({filteredEntries.length} Baris)
                    </h3>
                </div>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr>
                                <th style={thStyle}>Tanggal</th>
                                <th style={thStyle}>Bulan</th>
                                <th style={thStyle}>Keterangan</th>
                                <th style={{ ...thStyle, textAlign: 'right' }}>Uang Masuk</th>
                                <th style={{ ...thStyle, textAlign: 'right' }}>Uang Keluar</th>
                                <th style={thStyle}>Catatan / Link Nota</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredEntries.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ ...tdStyle, textAlign: 'center', padding: '24px', color: theme.textMuted }}>
                                        Belum ada catatan transaksi pada filter ini.
                                    </td>
                                </tr>
                            ) : (
                                filteredEntries.map((row) => (
                                    <tr key={row.id}>
                                        <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: theme.textMuted }}>{formatDate(row.tanggal)}</td>
                                        <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: theme.textSecondary }}>{row.bulanLabel || '-'}</td>
                                        <td style={{ ...tdStyle, fontWeight: 600, color: theme.textPrimary }}>{row.keterangan}</td>
                                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: row.masuk > 0 ? theme.emerald : theme.textMuted }}>
                                            {formatRupiah(row.masuk)}
                                        </td>
                                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: row.keluar > 0 ? theme.rose : theme.textMuted }}>
                                            {formatRupiah(row.keluar)}
                                        </td>
                                        <td style={{ ...tdStyle, fontSize: '12px', color: theme.textMuted }}>
                                            {row.catatan && <span>{row.catatan}</span>}
                                            {row.linkBukti && (
                                                <a
                                                    href={row.linkBukti}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    style={{
                                                        color: theme.emerald,
                                                        fontWeight: 700,
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '4px',
                                                        marginLeft: row.catatan ? '8px' : 0,
                                                        textDecoration: 'none'
                                                    }}
                                                >
                                                    Lihat Nota <ExternalLink size={12} />
                                                </a>
                                            )}
                                            {!row.catatan && !row.linkBukti && '—'}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
