import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Moon, Sun, ShieldCheck } from 'lucide-react';
import { loadDonasiSantriYear } from '../../services/donasiSantriService';
import DonationQrisFlow from '../../components/DonasiSantri/DonationQrisFlow';
import './DonasiSantriPublic.css';

export default function DonasiSantriKonfirmasi() {
    const [theme, setTheme] = useState(() =>
        localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
    );
    const [settings, setSettings] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    useEffect(() => {
        let mounted = true;
        loadDonasiSantriYear(2027).then((res) => {
            if (!mounted) return;
            setSettings(res.settings);
            setLoading(false);
        });
        return () => {
            mounted = false;
        };
    }, []);

    return (
        <div className="dsp-page" style={{ paddingBottom: '2.5rem' }}>
            <header className="dsp-header">
                <div className="dsp-container dsp-header-inner">
                    <div className="dsp-brand">
                        <Link
                            to="/donasi-santri"
                            className="dsp-back-btn"
                            aria-label="Kembali ke Transparansi Donasi Santri"
                        >
                            <ArrowLeft size={18} />
                        </Link>
                        <div className="dsp-brand-text">
                            <span className="dsp-brand-title">Salurkan &amp; Konfirmasi Donasi</span>
                            <span className="dsp-brand-sub">Donasi Santri Musholla As-Sakinah • 2027</span>
                        </div>
                    </div>

                    <div className="dsp-header-actions">
                        <button
                            type="button"
                            className="dsp-icon-btn dsp-theme-pill"
                            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                            aria-label={theme === 'light' ? 'Aktifkan mode gelap' : 'Aktifkan mode terang'}
                            aria-pressed={theme === 'dark'}
                        >
                            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
                            <span className="dsp-btn-label">{theme === 'light' ? 'Gelap' : 'Terang'}</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="dsp-container" style={{ maxWidth: '640px', marginTop: '1.25rem' }}>
                <article className="dsp-card">
                    <div className="dsp-card-head" style={{ marginBottom: '1rem' }}>
                        <div>
                            <span
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    color: 'var(--dsp-emerald-ink)',
                                    marginBottom: '0.2rem'
                                }}
                            >
                                <ShieldCheck size={15} />
                                <span>Program Aktif 2027 • Transparan &amp; Terbuka</span>
                            </span>
                            <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
                                Donasi Santri Musholla As-Sakinah
                            </h1>
                        </div>
                    </div>

                    {loading ? (
                        <div className="dsp-empty">Memuat informasi QRIS &amp; konfirmasi...</div>
                    ) : (
                        <DonationQrisFlow settings={settings} initialStep="donate" />
                    )}
                </article>
            </main>
        </div>
    );
}
