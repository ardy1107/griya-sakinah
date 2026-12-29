import { useState } from 'react';
import {
    QrCode,
    Banknote,
    Download,
    MessageCircle,
    ArrowRight,
    ArrowLeft,
    AlertCircle
} from 'lucide-react';
import {
    DEFAULT_WHATSAPP_NUMBER,
    buildDonationWhatsAppMessage,
    buildDonationWhatsAppUrl,
    formatRupiah
} from '../../utils/donasiSantriAnalytics';
import './DonationQrisFlow.css';

const QUICK_AMOUNTS = [15000, 30000, 50000, 100000];

export default function DonationQrisFlow({ settings, initialStep = 'donate' }) {
    const minDonation = Number(settings?.min_donation ?? 15000);
    const qrisUrl = settings?.qris_image_url || '';
    const waNumber = settings?.whatsapp_number || DEFAULT_WHATSAPP_NUMBER;
    const tahun = Number(settings?.tahun) || 2027;

    const [step, setStep] = useState(initialStep); // 'donate' | 'confirm'
    const [metode, setMetode] = useState('QRIS'); // 'QRIS' | 'Tunai'
    const [nominal, setNominal] = useState(String(Math.max(minDonation, 15000)));
    const [nama, setNama] = useState('');
    const [catatan, setCatatan] = useState('');
    const [formError, setFormError] = useState('');

    const numericNominal = Number(nominal) || 0;
    const belowMinimum = numericNominal > 0 && numericNominal < minDonation;

    const handleDownloadQris = () => {
        if (!qrisUrl) return;
        const link = document.createElement('a');
        link.href = qrisUrl;
        link.download = `QRIS-Donasi-Santri-As-Sakinah-${tahun}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleConfirmSubmit = (e) => {
        e.preventDefault();
        setFormError('');

        if (!nama.trim()) {
            setFormError('Mohon isi Nama Donatur terlebih dahulu.');
            return;
        }
        if (numericNominal < minDonation) {
            setFormError(`Nominal minimal donasi adalah ${formatRupiah(minDonation)}.`);
            return;
        }

        const waUrl = buildDonationWhatsAppUrl(waNumber, {
            nama,
            nominal: numericNominal,
            metode,
            catatan,
            tahun
        });
        window.open(waUrl, '_blank', 'noopener,noreferrer');
    };

    const waPreviewText = buildDonationWhatsAppMessage({
        nama: nama || '[Nama Anda]',
        nominal: numericNominal || minDonation,
        metode,
        catatan,
        tahun
    });

    return (
        <div className="dqf-root">
            {/* Stepper */}
            <div className="dqf-steps" role="tablist">
                <button
                    type="button"
                    role="tab"
                    aria-selected={step === 'donate'}
                    className={`dqf-step-btn ${step === 'donate' ? 'active' : ''}`}
                    onClick={() => setStep('donate')}
                >
                    <span className="dqf-step-num">1</span>
                    <span>QRIS / Tunai</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={step === 'confirm'}
                    className={`dqf-step-btn ${step === 'confirm' ? 'active' : ''}`}
                    onClick={() => setStep('confirm')}
                >
                    <span className="dqf-step-num">2</span>
                    <span>Konfirmasi ke WA</span>
                </button>
            </div>

            {step === 'donate' && (
                <>
                    <div>
                        <span className="dqf-section-label">Pilih Metode Donasi</span>
                        <div className="dqf-method-grid">
                            <button
                                type="button"
                                className={`dqf-method-card ${metode === 'QRIS' ? 'active' : ''}`}
                                onClick={() => setMetode('QRIS')}
                            >
                                <QrCode size={22} />
                                <div>
                                    <strong>QRIS</strong>
                                    <span>Scan atau simpan gambar</span>
                                </div>
                            </button>

                            <button
                                type="button"
                                className={`dqf-method-card ${metode === 'Tunai' ? 'active' : ''}`}
                                onClick={() => setMetode('Tunai')}
                            >
                                <Banknote size={22} />
                                <div>
                                    <strong>Tunai</strong>
                                    <span>Serahkan ke Pak Ardy</span>
                                </div>
                            </button>
                        </div>
                    </div>

                    <div>
                        <span className="dqf-section-label">
                            Pilih Nominal (Minimal {formatRupiah(minDonation)})
                        </span>
                        <div className="dqf-nominal-chips">
                            {QUICK_AMOUNTS.map((amt) => (
                                <button
                                    key={amt}
                                    type="button"
                                    className={`dqf-nominal-chip ${numericNominal === amt ? 'active' : ''}`}
                                    onClick={() => setNominal(String(amt))}
                                >
                                    {amt / 1000}rb
                                </button>
                            ))}
                        </div>
                        <input
                            type="number"
                            min={minDonation}
                            step="1000"
                            className="dqf-input"
                            value={nominal}
                            onChange={(e) => setNominal(e.target.value)}
                            placeholder={`Minimal ${minDonation}`}
                        />
                        {belowMinimum && (
                            <p className="dqf-hint warn">
                                Nominal di bawah batas minimal ({formatRupiah(minDonation)}).
                            </p>
                        )}
                    </div>

                    {metode === 'QRIS' ? (
                        <div className="dqf-qris-box">
                            {qrisUrl ? (
                                <>
                                    <div className="dqf-qris-frame">
                                        <img
                                            src={qrisUrl}
                                            alt="QRIS Donasi Santri Musholla As-Sakinah"
                                            className="dqf-qris-img"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        className="dqf-btn-secondary"
                                        onClick={handleDownloadQris}
                                    >
                                        <Download size={16} />
                                        <span>Simpan / Unduh Gambar QRIS</span>
                                    </button>
                                    <ol className="dqf-qris-tips">
                                        <li>Unduh gambar QRIS di atas (jika bayar dari HP yang sama).</li>
                                        <li>Buka aplikasi m-Banking / DANA / GoPay / OVO, lalu pilih Scan dari Galeri.</li>
                                        <li>Setelah berhasil bayar, lanjut ke langkah 2 untuk konfirmasi ke Pak Ardy.</li>
                                    </ol>
                                </>
                            ) : (
                                <>
                                    <AlertCircle size={26} />
                                    <div>
                                        <strong>Gambar QRIS Belum Diunggah Admin</strong>
                                        <p className="dqf-hint">
                                            Silakan lanjut konfirmasi ke WhatsApp Pak Ardy untuk meminta QRIS atau
                                            menyalurkan donasi secara tunai.
                                        </p>
                                    </div>
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="dqf-tunai-box">
                            <strong>Penyerahan Tunai ke Pengurus (Pak Ardy)</strong>
                            <span>
                                Anda dapat menyerahkan donasi tunai secara langsung kepada Pak Ardy (0852-4751-5122).
                                Silakan lanjut ke langkah konfirmasi WhatsApp agar pencatatan masuk ke laporan
                                transparansi warga.
                            </span>
                        </div>
                    )}

                    <div className="dqf-btn-row">
                        <button
                            type="button"
                            className="dqf-btn-primary"
                            onClick={() => setStep('confirm')}
                        >
                            <span>Sudah Bayar / Konfirmasi ke WhatsApp</span>
                            <ArrowRight size={18} />
                        </button>
                    </div>
                </>
            )}

            {step === 'confirm' && (
                <form onSubmit={handleConfirmSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    <div>
                        <label className="dqf-section-label">Nama Donatur *</label>
                        <input
                            type="text"
                            className="dqf-input"
                            placeholder="Contoh: Bapak Ahmad (Blok A1)"
                            value={nama}
                            onChange={(e) => setNama(e.target.value)}
                            required
                        />
                        <p className="dqf-hint">
                            Nama ini akan tercatat pada laporan transparansi publik Donasi Santri.
                        </p>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                        <div>
                            <label className="dqf-section-label">Nominal (Rp) *</label>
                            <input
                                type="number"
                                min={minDonation}
                                step="1000"
                                className="dqf-input"
                                value={nominal}
                                onChange={(e) => setNominal(e.target.value)}
                                required
                            />
                        </div>
                        <div>
                            <label className="dqf-section-label">Metode *</label>
                            <select
                                className="dqf-input"
                                value={metode}
                                onChange={(e) => setMetode(e.target.value)}
                            >
                                <option value="QRIS">QRIS</option>
                                <option value="Tunai">Tunai</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="dqf-section-label">Catatan / Doa (Opsional)</label>
                        <textarea
                            className="dqf-textarea"
                            placeholder="Contoh: Donasi transport santri bulan Januari"
                            value={catatan}
                            onChange={(e) => setCatatan(e.target.value)}
                        />
                    </div>

                    <div>
                        <span className="dqf-section-label">Pratinjau Pesan WhatsApp ke Pak Ardy</span>
                        <div className="dqf-wa-preview">{waPreviewText}</div>
                    </div>

                    {metode === 'QRIS' && (
                        <div className="dqf-wa-reminder">
                            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
                            <span>
                                Jangan lupa lampirkan screenshot bukti pembayaran QRIS saat chat WhatsApp terbuka.
                            </span>
                        </div>
                    )}

                    {formError && <p className="dqf-hint warn">{formError}</p>}

                    <div className="dqf-btn-row">
                        <button type="submit" className="dqf-btn-primary dqf-btn-wa">
                            <MessageCircle size={18} />
                            <span>Kirim Konfirmasi ke WA Pak Ardy (0852-4751-5122)</span>
                        </button>
                        <button
                            type="button"
                            className="dqf-btn-secondary"
                            onClick={() => setStep('donate')}
                        >
                            <ArrowLeft size={16} />
                            <span>Kembali ke Tampilan QRIS / Nominal</span>
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}
