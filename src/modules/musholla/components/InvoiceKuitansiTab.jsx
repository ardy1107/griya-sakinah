import React, { useState } from 'react';
import { Receipt, Download, Printer } from 'lucide-react';
import { formatRupiah, formatDate } from '../lib/utils';
import { buildResidentReceiptData } from '../lib/mushollaDataService';
import { downloadMushollaStatementPDF } from '../lib/pdf';

const PERIODES = [
    'All-Time (2023–2027+)',
    '2023',
    '2024',
    '2025',
    '2026',
    '2027+',
];

const DOC_TYPES = [
    'BUKTI PEMBAYARAN (KUITANSI)',
    'INVOICE / TAGIHAN IURAN',
];

export default function InvoiceKuitansiTab({ data, initialResident = 'Pak Fitra', theme, darkMode }) {
    const [selectedResident, setSelectedResident] = useState(initialResident);
    const [periode, setPeriode] = useState('All-Time (2023–2027+)');
    const [docType, setDocType] = useState('BUKTI PEMBAYARAN (KUITANSI)');

    const receipt = buildResidentReceiptData(data, selectedResident, periode, docType);

    if (!receipt) return null;

    function handlePrint() {
        window.print();
    }

    function handleDownloadPDF() {
        downloadMushollaStatementPDF(receipt);
    }

    return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '20px', alignItems: 'start' }}>
            {/* Settings Panel (Left, mirrors PENGATURAN & PILIHAN DOKUMEN) */}
            <div style={{
                background: theme.cardBg,
                border: `1px solid ${theme.cardBorder}`,
                borderRadius: '14px',
                overflow: 'hidden',
                maxWidth: '420px',
                width: '100%'
            }}>
                <div style={{ background: '#065F46', color: '#ffffff', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Receipt size={16} />
                    <h3 style={{ fontSize: '13px', fontWeight: 800 }}>PENGATURAN &amp; PILIHAN DOKUMEN</h3>
                </div>
                <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: theme.textMuted, marginBottom: '4px' }}>
                            Pilih Nama Warga
                        </label>
                        <select
                            value={selectedResident}
                            onChange={(e) => setSelectedResident(e.target.value)}
                            style={theme.inputStyle}
                        >
                            {data.residents.map((r) => (
                                <option key={r.id} value={r.nama}>
                                    {r.nama} ({r.blok})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: theme.textMuted, marginBottom: '4px' }}>
                            Jenis Dokumen
                        </label>
                        <select
                            value={docType}
                            onChange={(e) => setDocType(e.target.value)}
                            style={theme.inputStyle}
                        >
                            {DOC_TYPES.map((t) => (
                                <option key={t} value={t}>{t}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: theme.textMuted, marginBottom: '4px' }}>
                            Periode Acuan
                        </label>
                        <select
                            value={periode}
                            onChange={(e) => setPeriode(e.target.value)}
                            style={theme.inputStyle}
                        >
                            {PERIODES.map((p) => (
                                <option key={p} value={p}>{p}</option>
                            ))}
                        </select>
                    </div>

                    <div style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: darkMode ? 'rgba(255,255,255,0.04)' : '#f9fafb',
                        border: `1px solid ${theme.rowBorder}`,
                        fontSize: '12px',
                        display: 'grid',
                        gap: '4px'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: theme.textMuted }}>Target Iuran / Bulan:</span>
                            <strong style={{ color: theme.textPrimary }}>{formatRupiah(receipt.targetPerBulan)}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: theme.textMuted }}>Bendahara DKM:</span>
                            <strong style={{ color: theme.textPrimary }}>{receipt.bendaharaName}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ color: theme.textMuted }}>No. Rekening:</span>
                            <strong style={{ color: theme.textPrimary, textAlign: 'right' }}>{receipt.rekeningMusholla}</strong>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                        <button
                            type="button"
                            onClick={handleDownloadPDF}
                            style={{
                                flex: 1,
                                minHeight: '44px',
                                borderRadius: '10px',
                                border: 'none',
                                background: '#059669',
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: '13px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px'
                            }}
                        >
                            <Download size={16} /> Unduh PDF
                        </button>
                        <button
                            type="button"
                            onClick={handlePrint}
                            style={{
                                minHeight: '44px',
                                padding: '0 14px',
                                borderRadius: '10px',
                                border: `1px solid ${theme.cardBorder}`,
                                background: darkMode ? 'rgba(255,255,255,0.06)' : '#ffffff',
                                color: theme.textPrimary,
                                fontWeight: 700,
                                fontSize: '13px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                            }}
                        >
                            <Printer size={16} /> Cetak
                        </button>
                    </div>
                </div>
            </div>

            {/* Live Printable Document Preview (Right, white paper card just like sheet E2:K28) */}
            <div style={{
                background: '#ffffff',
                color: '#1f2937',
                borderRadius: '14px',
                border: '1px solid #d1d5db',
                boxShadow: '0 12px 32px rgba(0,0,0,0.18)',
                overflow: 'hidden',
                gridColumn: 'span 1'
            }}>
                {/* Emerald Banner */}
                <div style={{ background: '#064E3B', color: '#ffffff', padding: '18px 20px', textAlign: 'center' }}>
                    <h2 style={{ fontSize: '18px', fontWeight: 800, letterSpacing: '0.04em' }}>MUSHOLLA AS-SAKINAH</h2>
                    <p style={{ fontSize: '11px', color: '#d1fae5', marginTop: '2px' }}>{receipt.sekretariat}</p>
                    <p style={{ fontSize: '13px', fontWeight: 700, color: '#6ee7b7', marginTop: '8px' }}>{receipt.docType}</p>
                </div>

                <div style={{ padding: '20px' }}>
                    {/* Meta Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px 18px', fontSize: '13px', marginBottom: '16px' }}>
                        <div><span style={{ color: '#6b7280' }}>No. Dokumen:</span> <strong>{receipt.docNumber}</strong></div>
                        <div><span style={{ color: '#6b7280' }}>Tanggal Dokumen:</span> <strong>{formatDate(receipt.tanggalDokumen)}</strong></div>
                        <div><span style={{ color: '#6b7280' }}>Nama Warga:</span> <strong>{receipt.resident.nama}</strong></div>
                        <div><span style={{ color: '#6b7280' }}>Blok:</span> <strong>{receipt.resident.blok}{receipt.resident.noRumah ? ` (${receipt.resident.noRumah})` : ''}</strong></div>
                        <div><span style={{ color: '#6b7280' }}>Periode Laporan:</span> <strong>{receipt.periode}</strong></div>
                        <div><span style={{ color: '#6b7280' }}>Target / Bulan:</span> <strong>{formatRupiah(receipt.targetPerBulan)}</strong></div>
                    </div>

                    {/* Contribution Breakdown Table */}
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                            <thead>
                                <tr style={{ background: '#065F46', color: '#ffffff' }}>
                                    <th style={{ padding: '9px 10px', textAlign: 'left', width: '40px' }}>No</th>
                                    <th style={{ padding: '9px 10px', textAlign: 'left' }}>Tahun / Keterangan Iuran</th>
                                    <th style={{ padding: '9px 10px', textAlign: 'left' }}>Status</th>
                                    <th style={{ padding: '9px 10px', textAlign: 'right' }}>Nominal Tercatat</th>
                                </tr>
                            </thead>
                            <tbody>
                                {receipt.rows.map((r, idx) => (
                                    <tr key={r.yearKey} style={{ background: idx % 2 === 1 ? '#f3faf6' : '#ffffff', borderBottom: '1px solid #e5e7eb' }}>
                                        <td style={{ padding: '9px 10px' }}>{r.no}</td>
                                        <td style={{ padding: '9px 10px', fontWeight: 500 }}>{r.label}</td>
                                        <td style={{ padding: '9px 10px', fontWeight: 700, color: r.nominal > 0 ? '#059669' : '#6b7280' }}>{r.status}</td>
                                        <td style={{ padding: '9px 10px', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{formatRupiah(r.nominal)}</td>
                                    </tr>
                                ))}
                                <tr style={{ background: '#ecfdf5', borderTop: '2px solid #065F46' }}>
                                    <td colSpan={3} style={{ padding: '10px', fontWeight: 800, color: '#064E3B' }}>TOTAL KONTRIBUSI TERCATAT</td>
                                    <td style={{ padding: '10px', textAlign: 'right', fontWeight: 900, fontSize: '15px', color: '#064E3B', fontVariantNumeric: 'tabular-nums' }}>
                                        {formatRupiah(receipt.totalKontribusi)}
                                    </td>
                                </tr>
                                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                                    <td colSpan={3} style={{ padding: '9px 10px', color: '#4b5563' }}>Estimasi Target Iuran Periode Ini</td>
                                    <td style={{ padding: '9px 10px', textAlign: 'right', fontWeight: 700, color: '#4b5563', fontVariantNumeric: 'tabular-nums' }}>
                                        {formatRupiah(receipt.estimasiTarget)}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    {/* Transfer Note */}
                    <div style={{ marginTop: '16px', padding: '12px 14px', borderRadius: '10px', background: '#f0fdf4', border: '1px solid #86efac', fontSize: '12px' }}>
                        <p style={{ fontWeight: 700, color: '#065F46', marginBottom: '4px' }}>Keterangan &amp; Informasi Transfer:</p>
                        <p style={{ color: '#1f2937' }}>
                            Pembayaran dapat ditransfer ke: <strong>{receipt.rekeningMusholla}</strong>. Terima kasih atas infaq &amp; partisipasi Bapak/Ibu.
                        </p>
                    </div>

                    {/* Signatures */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginTop: '26px', textAlign: 'center', fontSize: '13px' }}>
                        <div>
                            <p style={{ color: '#4b5563' }}>Penyetor / Warga,</p>
                            <p style={{ marginTop: '42px', fontWeight: 800, color: '#111827' }}>{receipt.resident.nama}</p>
                        </div>
                        <div>
                            <p style={{ color: '#4b5563' }}>Mengetahui, Bendahara DKM</p>
                            <p style={{ marginTop: '42px', fontWeight: 800, color: '#111827' }}>{receipt.bendaharaName}</p>
                        </div>
                    </div>

                    <p style={{ textAlign: 'center', fontSize: '11px', fontStyle: 'italic', color: '#6b7280', marginTop: '18px' }}>
                        Dokumen ini dihasilkan otomatis dari Sistem Kas Musholla As-Sakinah
                    </p>
                </div>
            </div>
        </div>
    );
}
