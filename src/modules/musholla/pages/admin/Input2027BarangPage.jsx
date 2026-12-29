import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Plus, Package, Settings, CheckCircle, Heart } from 'lucide-react';
import { LoadingSpinner } from '../../components/ui';
import { formatRupiah, formatDate, parseCurrency, generateReferenceNumber } from '../../lib/utils';
import { createDonation, createDonor, getDonors, getNextDonationSequence } from '../../lib/supabase';
import {
    loadUnifiedMushollaData,
    createMaterialDonation,
    saveMushollaSettings,
} from '../../lib/mushollaDataService';
import { MATERIAL_CATEGORIES, MONTHS_ID } from '../../data/mushollaVerifiedData';

const JENIS_PEMASUKAN = [
    'Iuran Wajib Warga',
    'Infak & Kotak Amal',
    'Donasi Luar / Lainnya',
];

const METODE_BAYAR = ['Transfer', 'Tunai', 'QRIS'];

export default function Input2027BarangPage() {
    const context = useOutletContext() || {};
    const darkMode = context.darkMode ?? true;
    const colors = context.colors || {
        text: darkMode ? '#ffffff' : '#1f2937',
        textSecondary: darkMode ? 'rgba(255,255,255,0.8)' : '#374151',
        textMuted: darkMode ? 'rgba(255,255,255,0.5)' : '#6b7280',
        cardBg: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.95)',
        cardBorder: darkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
        greenText: darkMode ? '#34D399' : '#059669',
    };

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeSection, setActiveSection] = useState('kas2027'); // kas2027 | barang | settings
    const [toast, setToast] = useState('');

    // Form 2027+ cash donation
    const [cashForm, setCashForm] = useState({
        tanggal: '2027-01-01',
        nama: 'Pak Fitra',
        customNama: '',
        blok: 'Blok A',
        jenisPemasukan: 'Iuran Wajib Warga',
        nominal: '',
        metode: 'Transfer',
        catatan: '',
    });
    const [savingCash, setSavingCash] = useState(false);

    // Form Material Donation
    const [matForm, setMatForm] = useState({
        tanggal: new Date().toISOString().split('T')[0],
        nama_donatur: '',
        blok: 'Blok A',
        jenis_bahan: 'Semen',
        jumlah: '',
        satuan: 'Sak',
        keterangan: '',
        link_bukti: '',
    });
    const [savingMat, setSavingMat] = useState(false);

    // Settings Form
    const [settingsForm, setSettingsForm] = useState({
        bendahara_name: '',
        rekening_musholla: '',
        target_iuran_bulanan: '50000',
        target_donasi: '500000000',
        sekretariat: '',
    });
    const [savingSettings, setSavingSettings] = useState(false);

    useEffect(() => {
        loadAll();
    }, []);

    async function loadAll() {
        setLoading(true);
        try {
            const unified = await loadUnifiedMushollaData();
            setData(unified);
            setSettingsForm({
                bendahara_name: unified.settings.bendahara_name || '',
                rekening_musholla: unified.settings.rekening_musholla || '',
                target_iuran_bulanan: String(unified.settings.target_iuran_bulanan || 50000),
                target_donasi: String(unified.settings.target_donasi || 500000000),
                sekretariat: unified.settings.sekretariat || '',
            });
        } catch (err) {
            console.error('Failed loading unified data:', err);
        } finally {
            setLoading(false);
        }
    }

    function showSuccessToast(msg) {
        setToast(msg);
        setTimeout(() => setToast(''), 4000);
    }

    function handleSelectResident(name) {
        if (name === '__CUSTOM__') {
            setCashForm((f) => ({ ...f, nama: '__CUSTOM__', blok: 'Donatur Luar / Lembaga' }));
            return;
        }
        const found = data?.residents.find((r) => r.nama === name);
        setCashForm((f) => ({
            ...f,
            nama: name,
            blok: found?.blok || 'Umum',
        }));
    }

    async function handleSubmitCash(e) {
        e.preventDefault();
        const nominal = parseCurrency(cashForm.nominal);
        const finalName = cashForm.nama === '__CUSTOM__' ? cashForm.customNama.trim() : cashForm.nama;
        if (!finalName || nominal <= 0) {
            alert('Lengkapi nama donatur dan nominal yang valid.');
            return;
        }

        setSavingCash(true);
        try {
            const { data: donors } = await getDonors();
            let donor = (donors || []).find((d) => d.nama?.toLowerCase() === finalName.toLowerCase());
            if (!donor) {
                const { data: created, error: dErr } = await createDonor({
                    nama: finalName,
                    blok_rumah: cashForm.blok,
                });
                if (dErr) throw dErr;
                donor = created;
            }

            const dateObj = new Date(cashForm.tanggal);
            const tahun = dateObj.getFullYear();
            const bulan = dateObj.getMonth() + 1;
            const seq = await getNextDonationSequence();
            const ref = generateReferenceNumber(seq);

            const { error } = await createDonation({
                donor_id: donor?.id || null,
                nominal,
                tanggal_bayar: cashForm.tanggal,
                metode_bayar: cashForm.metode,
                nomor_referensi: ref,
                keterangan: `[${cashForm.jenisPemasukan}] ${cashForm.catatan}`.trim(),
            });
            if (error) throw error;

            setCashForm((f) => ({ ...f, nominal: '', catatan: '', customNama: '' }));
            await loadAll();
            showSuccessToast(`Tersimpan (${MONTHS_ID[bulan - 1]} ${tahun}) — No. Ref: ${ref}`);
        } catch (err) {
            console.error(err);
            alert('Gagal menyimpan pemasukan: ' + err.message);
        } finally {
            setSavingCash(false);
        }
    }

    async function handleSubmitMaterial(e) {
        e.preventDefault();
        if (!matForm.nama_donatur.trim() || Number(matForm.jumlah) <= 0) {
            alert('Lengkapi nama donatur dan jumlah barang.');
            return;
        }
        setSavingMat(true);
        try {
            const { error } = await createMaterialDonation(matForm);
            if (error) throw error;
            setMatForm((f) => ({ ...f, nama_donatur: '', jumlah: '', keterangan: '', link_bukti: '' }));
            await loadAll();
            showSuccessToast('Sumbangan barang / bahan non-tunai berhasil dicatat.');
        } catch (err) {
            console.error(err);
            alert('Gagal menyimpan sumbangan barang: ' + err.message);
        } finally {
            setSavingMat(false);
        }
    }

    async function handleSubmitSettings(e) {
        e.preventDefault();
        setSavingSettings(true);
        try {
            await saveMushollaSettings(settingsForm);
            await loadAll();
            showSuccessToast('Pengaturan Bendahara, Rekening & Target Iuran berhasil diperbarui.');
        } catch (err) {
            console.error(err);
            alert('Gagal menyimpan pengaturan: ' + err.message);
        } finally {
            setSavingSettings(false);
        }
    }

    const inputStyle = {
        width: '100%',
        minHeight: '42px',
        padding: '0 12px',
        borderRadius: '10px',
        border: `1px solid ${colors.cardBorder}`,
        background: darkMode ? 'rgba(15, 23, 42, 0.7)' : '#ffffff',
        color: colors.text,
        fontSize: '13px',
    };

    const cardStyle = {
        background: colors.cardBg,
        border: `1px solid ${colors.cardBorder}`,
        borderRadius: '16px',
        padding: '20px',
    };

    if (loading || !data) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
                <LoadingSpinner size={42} />
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
                <h1 style={{ fontSize: '1.6rem', fontWeight: 900, color: colors.text }}>
                    Input 2027+, Barang Non-Tunai &amp; Pengaturan
                </h1>
                <p style={{ color: colors.textMuted, fontSize: '13px' }}>
                    Kelola input pemasukan 2027+, catatan material non-tunai, serta identitas Bendahara &amp; No. Rekening untuk Kuitansi.
                </p>
            </div>

            {toast && (
                <div style={{
                    padding: '12px 16px',
                    borderRadius: '12px',
                    background: 'rgba(16, 185, 129, 0.18)',
                    border: '1px solid #10B981',
                    color: colors.greenText,
                    fontWeight: 700,
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                }}>
                    <CheckCircle size={16} />
                    <span>{toast}</span>
                </div>
            )}

            {/* Section Tabs */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {[
                    { id: 'kas2027', label: 'Input Sumbangan 2027+', icon: Heart },
                    { id: 'barang', label: 'Sumbangan Barang & Bahan', icon: Package },
                    { id: 'settings', label: 'Pengaturan Kuitansi & Target', icon: Settings },
                ].map((t) => {
                    const Icon = t.icon;
                    const active = activeSection === t.id;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveSection(t.id)}
                            style={{
                                minHeight: '42px',
                                padding: '0 16px',
                                borderRadius: '10px',
                                border: `1px solid ${active ? '#10B981' : colors.cardBorder}`,
                                background: active ? '#059669' : colors.cardBg,
                                color: active ? '#ffffff' : colors.textSecondary,
                                fontWeight: 700,
                                fontSize: '13px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '7px'
                            }}
                        >
                            <Icon size={15} /> {t.label}
                        </button>
                    );
                })}
            </div>

            {/* Section 1: Input Sumbangan 2027+ */}
            {activeSection === 'kas2027' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', alignItems: 'start' }}>
                    <form onSubmit={handleSubmitCash} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, color: colors.text }}>Catat Pemasukan 2027+</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Tanggal</label>
                                <input
                                    type="date"
                                    value={cashForm.tanggal}
                                    onChange={(e) => setCashForm((f) => ({ ...f, tanggal: e.target.value }))}
                                    style={inputStyle}
                                    required
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Jenis Pemasukan</label>
                                <select
                                    value={cashForm.jenisPemasukan}
                                    onChange={(e) => setCashForm((f) => ({ ...f, jenisPemasukan: e.target.value }))}
                                    style={inputStyle}
                                >
                                    {JENIS_PEMASUKAN.map((j) => <option key={j} value={j}>{j}</option>)}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Nama Warga / Donatur</label>
                            <select
                                value={cashForm.nama}
                                onChange={(e) => handleSelectResident(e.target.value)}
                                style={inputStyle}
                            >
                                {data.residents.map((r) => (
                                    <option key={r.id} value={r.nama}>{r.nama} ({r.blok})</option>
                                ))}
                                <option value="__CUSTOM__">+ Donatur Luar / Lainnya...</option>
                            </select>
                        </div>

                        {cashForm.nama === '__CUSTOM__' && (
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Nama Donatur Luar</label>
                                <input
                                    type="text"
                                    placeholder="Nama donatur / lembaga"
                                    value={cashForm.customNama}
                                    onChange={(e) => setCashForm((f) => ({ ...f, customNama: e.target.value }))}
                                    style={inputStyle}
                                    required
                                />
                            </div>
                        )}

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Blok / Kategori</label>
                                <input
                                    type="text"
                                    value={cashForm.blok}
                                    onChange={(e) => setCashForm((f) => ({ ...f, blok: e.target.value }))}
                                    style={inputStyle}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Metode</label>
                                <select
                                    value={cashForm.metode}
                                    onChange={(e) => setCashForm((f) => ({ ...f, metode: e.target.value }))}
                                    style={inputStyle}
                                >
                                    {METODE_BAYAR.map((m) => <option key={m} value={m}>{m}</option>)}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Nominal (Rp)</label>
                            <input
                                type="number"
                                min="1000"
                                step="1000"
                                placeholder="50000"
                                value={cashForm.nominal}
                                onChange={(e) => setCashForm((f) => ({ ...f, nominal: e.target.value }))}
                                style={inputStyle}
                                required
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>No. Bukti / Catatan</label>
                            <input
                                type="text"
                                placeholder="Contoh: Iuran bulan Januari 2027"
                                value={cashForm.catatan}
                                onChange={(e) => setCashForm((f) => ({ ...f, catatan: e.target.value }))}
                                style={inputStyle}
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={savingCash}
                            style={{
                                minHeight: '44px',
                                borderRadius: '10px',
                                border: 'none',
                                background: '#059669',
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: '14px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px'
                            }}
                        >
                            <Plus size={16} /> {savingCash ? 'Menyimpan...' : 'Simpan Pemasukan 2027+'}
                        </button>
                    </form>

                    <div style={cardStyle}>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, color: colors.text, marginBottom: '12px' }}>
                            Daftar Pemasukan 2027+ Tercatat ({data.donations2027Plus.length})
                        </h3>
                        {data.donations2027Plus.length === 0 ? (
                            <p style={{ color: colors.textMuted, fontSize: '13px' }}>
                                Belum ada catatan pemasukan tahun 2027+.
                            </p>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
                                {data.donations2027Plus.map((d) => (
                                    <div key={d.id} style={{
                                        padding: '10px 12px',
                                        borderRadius: '10px',
                                        border: `1px solid ${colors.cardBorder}`,
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: '8px'
                                    }}>
                                        <div>
                                            <p style={{ fontWeight: 700, fontSize: '13px', color: colors.text }}>{d.nama} <span style={{ fontWeight: 400, color: colors.textMuted }}>({d.blok})</span></p>
                                            <p style={{ fontSize: '11px', color: colors.textMuted }}>{formatDate(d.tanggal)} • {d.jenisPemasukan} • {d.metode}</p>
                                        </div>
                                        <strong style={{ color: colors.greenText, fontSize: '14px' }}>{formatRupiah(d.nominal)}</strong>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Section 2: Sumbangan Barang & Bahan (Non-Tunai) */}
            {activeSection === 'barang' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', alignItems: 'start' }}>
                    <form onSubmit={handleSubmitMaterial} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, color: colors.text }}>Catat Sumbangan Barang / Bahan</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Tanggal</label>
                                <input type="date" value={matForm.tanggal} onChange={(e) => setMatForm((f) => ({ ...f, tanggal: e.target.value }))} style={inputStyle} required />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Jenis Bahan</label>
                                <select value={matForm.jenis_bahan} onChange={(e) => setMatForm((f) => ({ ...f, jenis_bahan: e.target.value }))} style={inputStyle}>
                                    {MATERIAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Nama Donatur</label>
                                <input type="text" placeholder="Contoh: Pak Jumberi" value={matForm.nama_donatur} onChange={(e) => setMatForm((f) => ({ ...f, nama_donatur: e.target.value }))} style={inputStyle} required />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Blok</label>
                                <input type="text" value={matForm.blok} onChange={(e) => setMatForm((f) => ({ ...f, blok: e.target.value }))} style={inputStyle} />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Jumlah</label>
                                <input type="number" min="1" value={matForm.jumlah} onChange={(e) => setMatForm((f) => ({ ...f, jumlah: e.target.value }))} style={inputStyle} required />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Satuan</label>
                                <input type="text" placeholder="Sak / Ret / Pcs" value={matForm.satuan} onChange={(e) => setMatForm((f) => ({ ...f, satuan: e.target.value }))} style={inputStyle} required />
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Keterangan</label>
                            <input type="text" placeholder="Catatan serah terima..." value={matForm.keterangan} onChange={(e) => setMatForm((f) => ({ ...f, keterangan: e.target.value }))} style={inputStyle} />
                        </div>

                        <button
                            type="submit"
                            disabled={savingMat}
                            style={{ minHeight: '44px', borderRadius: '10px', border: 'none', background: '#059669', color: '#ffffff', fontWeight: 700, fontSize: '14px', cursor: 'pointer' }}
                        >
                            {savingMat ? 'Menyimpan...' : 'Simpan Sumbangan Barang'}
                        </button>
                    </form>

                    <div style={cardStyle}>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, color: colors.text, marginBottom: '12px' }}>
                            Rekap Barang Non-Tunai ({data.materialDonations.length} Entri)
                        </h3>
                        {data.materialDonations.length === 0 ? (
                            <p style={{ color: colors.textMuted, fontSize: '13px' }}>Belum ada sumbangan barang non-tunai tercatat.</p>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {data.materialDonations.map((m, idx) => (
                                    <div key={m.id || idx} style={{ padding: '10px 12px', borderRadius: '10px', border: `1px solid ${colors.cardBorder}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div>
                                            <p style={{ fontWeight: 700, fontSize: '13px', color: colors.text }}>{m.nama_donatur} ({m.blok})</p>
                                            <p style={{ fontSize: '11px', color: colors.textMuted }}>{formatDate(m.tanggal)} • {m.keterangan || '-'}</p>
                                        </div>
                                        <strong style={{ color: colors.greenText }}>{m.jumlah} {m.satuan} {m.jenis_bahan}</strong>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Section 3: Pengaturan Kuitansi & Target */}
            {activeSection === 'settings' && (
                <form onSubmit={handleSubmitSettings} style={{ ...cardStyle, maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: colors.text }}>
                        Pengaturan Identitas DKM, Rekening &amp; Target Iuran
                    </h3>
                    <p style={{ fontSize: '12px', color: colors.textMuted }}>
                        Nilai ini tampil otomatis di halaman publik dan pada dokumen PDF Invoice &amp; Kuitansi warga.
                    </p>

                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Nama Bendahara / DKM</label>
                        <input
                            type="text"
                            value={settingsForm.bendahara_name}
                            onChange={(e) => setSettingsForm((s) => ({ ...s, bendahara_name: e.target.value }))}
                            style={inputStyle}
                            required
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>No. Rekening Musholla</label>
                        <input
                            type="text"
                            value={settingsForm.rekening_musholla}
                            onChange={(e) => setSettingsForm((s) => ({ ...s, rekening_musholla: e.target.value }))}
                            style={inputStyle}
                            required
                        />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Target Iuran / Bulan (Rp)</label>
                            <input
                                type="number"
                                value={settingsForm.target_iuran_bulanan}
                                onChange={(e) => setSettingsForm((s) => ({ ...s, target_iuran_bulanan: e.target.value }))}
                                style={inputStyle}
                                required
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Target Pembangunan (Rp)</label>
                            <input
                                type="number"
                                value={settingsForm.target_donasi}
                                onChange={(e) => setSettingsForm((s) => ({ ...s, target_donasi: e.target.value }))}
                                style={inputStyle}
                                required
                            />
                        </div>
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: colors.textMuted, marginBottom: '4px' }}>Alamat / Sekretariat</label>
                        <input
                            type="text"
                            value={settingsForm.sekretariat}
                            onChange={(e) => setSettingsForm((s) => ({ ...s, sekretariat: e.target.value }))}
                            style={inputStyle}
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={savingSettings}
                        style={{ minHeight: '44px', borderRadius: '10px', border: 'none', background: '#059669', color: '#ffffff', fontWeight: 700, fontSize: '14px', cursor: 'pointer' }}
                    >
                        {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
                    </button>
                </form>
            )}
        </div>
    );
}
