import React from 'react';
import { Hammer, DoorOpen, Building2, Package, ExternalLink, Info } from 'lucide-react';
import { formatRupiah, formatDate } from '../lib/utils';

export default function ProyekBarangTab({ data, theme, darkMode }) {
    const cardStyle = {
        background: theme.cardBg,
        border: `1px solid ${theme.cardBorder}`,
        borderRadius: '14px',
        overflow: 'hidden',
    };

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

    const totalTukang = data.tukangPayments.reduce((s, t) => s + t.nominal, 0);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Top grid: Pembayaran Tukang & Iuran Jendela Pintu */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', alignItems: 'start' }}>
                {/* Pembayaran Tukang */}
                <div style={cardStyle}>
                    <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Hammer size={16} color="#F59E0B" />
                            <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                                PEMBAYARAN TUKANG MUSHOLLA (2024)
                            </h3>
                        </div>
                        <span style={{ fontSize: '13px', fontWeight: 800, color: theme.rose }}>
                            {formatRupiah(totalTukang)}
                        </span>
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    <th style={thStyle}>Tanggal</th>
                                    <th style={thStyle}>Keterangan</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Pembayaran</th>
                                    <th style={{ ...thStyle, textAlign: 'center' }}>Bukti</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.tukangPayments.map((t) => (
                                    <tr key={t.termin}>
                                        <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: theme.textMuted }}>{formatDate(t.tanggal)}</td>
                                        <td style={{ ...tdStyle, fontWeight: 600, color: theme.textPrimary }}>{t.keterangan}</td>
                                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: theme.rose }}>{formatRupiah(t.nominal)}</td>
                                        <td style={{ ...tdStyle, textAlign: 'center' }}>
                                            {t.linkBukti ? (
                                                <a
                                                    href={t.linkBukti}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    style={{ color: theme.emerald, fontWeight: 700, fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                                                >
                                                    Nota <ExternalLink size={12} />
                                                </a>
                                            ) : (
                                                <span style={{ color: theme.textMuted }}>—</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                                <tr style={{ background: darkMode ? 'rgba(225,29,72,0.12)' : '#fff1f2' }}>
                                    <td colSpan={2} style={{ ...tdStyle, fontWeight: 800, color: theme.textPrimary }}>TOTAL (12 Termin)</td>
                                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: theme.rose }}>{formatRupiah(totalTukang)}</td>
                                    <td style={tdStyle} />
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Iuran Jendela & Pintu */}
                <div style={cardStyle}>
                    <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <DoorOpen size={16} color="#3B82F6" />
                            <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                                IURAN JENDELA &amp; PINTU ALUMUNIUM
                            </h3>
                        </div>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: theme.rose }}>
                            Selisih: {formatRupiah(data.jendelaPintu.selisihBersih)}
                        </span>
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    <th style={thStyle}>Tanggal</th>
                                    <th style={thStyle}>Nama</th>
                                    <th style={thStyle}>Keterangan</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Masuk</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Keluar</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.jendelaPintu.entries.map((e) => (
                                    <tr key={e.id}>
                                        <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: theme.textMuted }}>{formatDate(e.tanggal)}</td>
                                        <td style={{ ...tdStyle, fontWeight: 700, color: theme.textPrimary }}>{e.nama}</td>
                                        <td style={{ ...tdStyle, fontSize: '12px', color: theme.textSecondary }}>
                                            {e.keterangan}
                                            {e.catatan && <span style={{ display: 'block', fontSize: '11px', color: theme.textMuted }}>{e.catatan}</span>}
                                        </td>
                                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: e.masuk > 0 ? theme.emerald : theme.textMuted }}>{formatRupiah(e.masuk)}</td>
                                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: e.keluar > 0 ? theme.rose : theme.textMuted }}>{formatRupiah(e.keluar)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div style={{ padding: '14px 18px', background: darkMode ? 'rgba(59,130,246,0.1)' : '#eff6ff', borderTop: `1px solid ${theme.rowBorder}`, fontSize: '12px', display: 'grid', gap: '4px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: theme.textSecondary }}>Total Tercatat (Termasuk Talangan Pak Narto Rp10jt):</span>
                            <strong style={{ color: theme.textPrimary }}>{formatRupiah(data.jendelaPintu.totalTercatatMasuk)}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: theme.textSecondary }}>Dana Sumbangan Murni:</span>
                            <strong style={{ color: theme.emerald }}>{formatRupiah(data.jendelaPintu.danaMurni)}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: theme.textSecondary }}>Realisasi Biaya Alumunium:</span>
                            <strong style={{ color: theme.rose }}>{formatRupiah(data.jendelaPintu.realisasiBiaya)}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '4px', borderTop: `1px dashed ${theme.cardBorder}` }}>
                            <span style={{ fontWeight: 700, color: theme.textPrimary }}>Selisih Bersih (Ditutup Kas Umum):</span>
                            <strong style={{ color: theme.rose }}>{formatRupiah(data.jendelaPintu.selisihBersih)}</strong>
                        </div>
                    </div>
                </div>
            </div>

            {/* Rekap Pembangunan Musholla */}
            <div style={{
                background: theme.cardBg,
                border: `1px solid ${theme.cardBorder}`,
                borderRadius: '14px',
                padding: '16px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Building2 size={16} color={theme.emerald} />
                    <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                        REKAP PEMBANGUNAN MUSHOLLA (JUNI 2024)
                    </h3>
                </div>
                {data.rekapPembangunan.entries.map((r) => (
                    <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '13px', padding: '10px 12px', borderRadius: '10px', background: darkMode ? 'rgba(255,255,255,0.04)' : '#f9fafb' }}>
                        <span><strong>{formatDate(r.tanggal)}</strong> — {r.keterangan}</span>
                        <strong style={{ color: theme.emerald }}>{formatRupiah(r.masuk)}</strong>
                    </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: darkMode ? '#FDE68A' : '#92400E' }}>
                    <Info size={14} />
                    <span>{data.rekapPembangunan.catatanAudit}</span>
                </div>
            </div>

            {/* Sumbangan Barang & Bahan (Non-Tunai) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', alignItems: 'start' }}>
                <div style={cardStyle}>
                    <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}`, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Package size={16} color={theme.emerald} />
                        <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                            REKAP SUMBANGAN BARANG &amp; BAHAN (NON-TUNAI)
                        </h3>
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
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
                        </tbody>
                    </table>
                </div>

                <div style={cardStyle}>
                    <div style={{ padding: '14px 18px', borderBottom: `1px solid ${theme.rowBorder}` }}>
                        <h3 style={{ fontSize: '14px', fontWeight: 800, color: theme.textPrimary }}>
                            CATATAN DONASI MATERIAL TERCATAT ({data.materialDonations.length})
                        </h3>
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    <th style={thStyle}>Tanggal</th>
                                    <th style={thStyle}>Donatur</th>
                                    <th style={thStyle}>Bahan</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Jumlah</th>
                                    <th style={thStyle}>Keterangan</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.materialDonations.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} style={{ ...tdStyle, textAlign: 'center', padding: '24px', color: theme.textMuted }}>
                                            Belum ada catatan sumbangan barang non-tunai terbaru (terpisah dari saldo kas tunai).
                                        </td>
                                    </tr>
                                ) : (
                                    data.materialDonations.map((m, idx) => (
                                        <tr key={m.id || idx}>
                                            <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: theme.textMuted }}>{formatDate(m.tanggal)}</td>
                                            <td style={{ ...tdStyle, fontWeight: 700, color: theme.textPrimary }}>
                                                {m.nama_donatur} {m.blok ? <span style={{ fontWeight: 400, color: theme.textMuted }}>({m.blok})</span> : null}
                                            </td>
                                            <td style={{ ...tdStyle, color: theme.emerald, fontWeight: 600 }}>{m.jenis_bahan}</td>
                                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700 }}>{m.jumlah} {m.satuan}</td>
                                            <td style={{ ...tdStyle, fontSize: '12px', color: theme.textMuted }}>{m.keterangan || '—'}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
