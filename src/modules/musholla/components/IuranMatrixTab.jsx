import React, { useState } from 'react';
import { Search, Users, Calendar } from 'lucide-react';
import { formatRupiah } from '../lib/utils';

const YEARS = [2023, 2024, 2025, 2026, 2027];

function formatShortDate(iso) {
    if (!iso) return null;
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return iso;
    return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
}

export default function IuranMatrixTab({ data, theme, darkMode }) {
    const [selectedYear, setSelectedYear] = useState(2025);
    const [searchQuery, setSearchQuery] = useState('');

    const yearData = data.iuranByYear[selectedYear];
    const months = yearData?.months || [];
    const q = searchQuery.trim().toLowerCase();

    const filteredResidents = data.residents.filter((r) =>
        !q ? true : r.nama.toLowerCase().includes(q)
    );

    const specialEntries = Object.entries(yearData?.specialSources || {});

    // Monthly column totals (residents + special sources)
    const monthlyTotals = months.map((_, idx) => {
        const resSum = data.residents.reduce((sum, r) => {
            const cell = yearData?.residents[r.nama]?.[idx];
            return sum + (cell?.amount || 0);
        }, 0);
        const spSum = specialEntries.reduce((sum, [, arr]) => sum + (arr[idx]?.amount || 0), 0);
        return resSum + spSum;
    });
    const grandTotalYear = monthlyTotals.reduce((a, b) => a + b, 0);

    const thStyle = {
        padding: '10px 10px',
        fontSize: '11px',
        fontWeight: 700,
        color: '#ffffff',
        background: '#065F46',
        whiteSpace: 'nowrap',
        textAlign: 'right',
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Header & Year Pills */}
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
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                }}
                            >
                                <Calendar size={14} />
                                {yr === 2023 ? '2023 (Mar–Des)' : String(yr)}
                            </button>
                        );
                    })}
                </div>

                <div style={{ position: 'relative' }}>
                    <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: theme.textMuted }} />
                    <input
                        type="text"
                        placeholder="Cari nama warga..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        style={{ ...theme.inputStyle, paddingLeft: '30px', width: '210px' }}
                    />
                </div>
            </div>

            {/* Matrix Table */}
            <div style={{
                background: theme.cardBg,
                border: `1px solid ${theme.cardBorder}`,
                borderRadius: '14px',
                overflow: 'hidden'
            }}>
                <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Users size={16} color={theme.emerald} />
                        <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                            MATRIKS IURAN WARGA JL. TMMD 124 TAHUN {selectedYear}
                        </h3>
                    </div>
                    <span style={{ fontSize: '13px', fontWeight: 800, color: theme.emerald }}>
                        Total Tercatat {selectedYear}: {formatRupiah(grandTotalYear)}
                    </span>
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                        <thead>
                            <tr>
                                <th style={{
                                    ...thStyle,
                                    textAlign: 'left',
                                    position: 'sticky',
                                    left: 0,
                                    zIndex: 3,
                                    minWidth: '175px'
                                }}>
                                    Nama Warga / Sumber
                                </th>
                                {months.map((m) => (
                                    <th key={m} style={{ ...thStyle, minWidth: '92px' }}>{m}</th>
                                ))}
                                <th style={{ ...thStyle, minWidth: '110px', background: '#064E3B' }}>Total {selectedYear}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td
                                    colSpan={months.length + 2}
                                    style={{
                                        padding: '8px 12px',
                                        fontWeight: 800,
                                        fontSize: '12px',
                                        background: darkMode ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5',
                                        color: darkMode ? '#6ee7b7' : '#065F46',
                                        borderBottom: `1px solid ${theme.rowBorder}`,
                                    }}
                                >
                                    Warga Jl. TMMD 124 ({filteredResidents.length} Warga)
                                </td>
                            </tr>
                            {filteredResidents.map((res) => {
                                const entries = yearData?.residents[res.nama] || [];
                                const rowTotal = entries.reduce((s, e) => s + e.amount, 0);
                                return (
                                    <tr key={res.id}>
                                        <td style={{
                                            padding: '8px 12px',
                                            fontWeight: 700,
                                            color: rowTotal > 0 ? theme.textPrimary : theme.textMuted,
                                            position: 'sticky',
                                            left: 0,
                                            zIndex: 2,
                                            background: darkMode ? '#111827' : '#ffffff',
                                            borderBottom: `1px solid ${theme.rowBorder}`,
                                            borderRight: `1px solid ${theme.rowBorder}`,
                                            whiteSpace: 'nowrap',
                                        }}>
                                            {res.nama}
                                        </td>
                                        {months.map((m, idx) => {
                                            const cell = entries[idx] || { amount: 0, date: null };
                                            return (
                                                <td
                                                    key={m}
                                                    style={{
                                                        padding: '6px 8px',
                                                        textAlign: 'right',
                                                        borderBottom: `1px solid ${theme.rowBorder}`,
                                                        fontVariantNumeric: 'tabular-nums',
                                                        background: cell.amount > 0
                                                            ? (darkMode ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.05)')
                                                            : 'transparent'
                                                    }}
                                                >
                                                    {cell.amount > 0 ? (
                                                        <div>
                                                            <div style={{ fontWeight: 700, color: theme.emerald }}>
                                                                {formatRupiah(cell.amount)}
                                                            </div>
                                                            {cell.date && (
                                                                <div style={{ fontSize: '10px', color: theme.textMuted }}>
                                                                    {formatShortDate(cell.date)}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span style={{ color: theme.textMuted, opacity: 0.4 }}>—</span>
                                                    )}
                                                </td>
                                            );
                                        })}
                                        <td style={{
                                            padding: '8px 10px',
                                            textAlign: 'right',
                                            fontWeight: 800,
                                            color: rowTotal > 0 ? theme.textPrimary : theme.textMuted,
                                            borderBottom: `1px solid ${theme.rowBorder}`,
                                            borderLeft: `1px solid ${theme.rowBorder}`,
                                            fontVariantNumeric: 'tabular-nums',
                                        }}>
                                            {formatRupiah(rowTotal)}
                                        </td>
                                    </tr>
                                );
                            })}

                            {/* Special Sources (AMCF, Jalan COR / Molen, Kotak Amal) */}
                            {!q && specialEntries.length > 0 && (
                                <>
                                    <tr>
                                        <td
                                            colSpan={months.length + 2}
                                            style={{
                                                padding: '8px 12px',
                                                fontWeight: 800,
                                                fontSize: '12px',
                                                background: darkMode ? 'rgba(59, 130, 246, 0.14)' : '#dbeafe',
                                                color: darkMode ? '#93C5FD' : '#1E40AF',
                                                borderBottom: `1px solid ${theme.rowBorder}`,
                                            }}
                                        >
                                            Sumber Dana Non-Iuran / Bantuan / Kotak Amal
                                        </td>
                                    </tr>
                                    {specialEntries.map(([sourceName, entries]) => {
                                        const rowTotal = entries.reduce((s, e) => s + e.amount, 0);
                                        return (
                                            <tr key={sourceName}>
                                                <td style={{
                                                    padding: '8px 12px',
                                                    fontWeight: 700,
                                                    color: theme.textPrimary,
                                                    position: 'sticky',
                                                    left: 0,
                                                    zIndex: 2,
                                                    background: darkMode ? '#111827' : '#ffffff',
                                                    borderBottom: `1px solid ${theme.rowBorder}`,
                                                    borderRight: `1px solid ${theme.rowBorder}`,
                                                    whiteSpace: 'nowrap',
                                                }}>
                                                    {sourceName}
                                                </td>
                                                {months.map((m, idx) => {
                                                    const cell = entries[idx] || { amount: 0, date: null };
                                                    return (
                                                        <td key={m} style={{
                                                            padding: '6px 8px',
                                                            textAlign: 'right',
                                                            borderBottom: `1px solid ${theme.rowBorder}`,
                                                            fontVariantNumeric: 'tabular-nums',
                                                        }}>
                                                            {cell.amount > 0 ? (
                                                                <div>
                                                                    <div style={{ fontWeight: 700, color: '#3B82F6' }}>
                                                                        {formatRupiah(cell.amount)}
                                                                    </div>
                                                                    {cell.date && (
                                                                        <div style={{ fontSize: '10px', color: theme.textMuted }}>
                                                                            {formatShortDate(cell.date)}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <span style={{ color: theme.textMuted, opacity: 0.4 }}>—</span>
                                                            )}
                                                        </td>
                                                    );
                                                })}
                                                <td style={{
                                                    padding: '8px 10px',
                                                    textAlign: 'right',
                                                    fontWeight: 800,
                                                    color: rowTotal > 0 ? theme.textPrimary : theme.textMuted,
                                                    borderBottom: `1px solid ${theme.rowBorder}`,
                                                    borderLeft: `1px solid ${theme.rowBorder}`,
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}>
                                                    {formatRupiah(rowTotal)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </>
                            )}

                            {/* Footer Total Row */}
                            <tr style={{ background: darkMode ? 'rgba(16, 185, 129, 0.16)' : '#ecfdf5' }}>
                                <td style={{
                                    padding: '10px 12px',
                                    fontWeight: 800,
                                    color: theme.textPrimary,
                                    position: 'sticky',
                                    left: 0,
                                    zIndex: 2,
                                    background: darkMode ? '#064E3B' : '#d1fae5',
                                    borderRight: `1px solid ${theme.rowBorder}`,
                                }}>
                                    TOTAL {selectedYear}
                                </td>
                                {monthlyTotals.map((t, idx) => (
                                    <td key={idx} style={{
                                        padding: '10px 8px',
                                        textAlign: 'right',
                                        fontWeight: 800,
                                        color: t > 0 ? theme.emerald : theme.textMuted,
                                        fontVariantNumeric: 'tabular-nums',
                                    }}>
                                        {formatRupiah(t)}
                                    </td>
                                ))}
                                <td style={{
                                    padding: '10px 10px',
                                    textAlign: 'right',
                                    fontWeight: 900,
                                    color: theme.emerald,
                                    borderLeft: `1px solid ${theme.rowBorder}`,
                                    fontVariantNumeric: 'tabular-nums',
                                }}>
                                    {formatRupiah(grandTotalYear)}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
