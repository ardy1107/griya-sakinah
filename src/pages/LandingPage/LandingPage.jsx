import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
    Wifi,
    HeartHandshake,
    Users,
    Moon,
    Sun,
    Menu,
    X,
    LogIn,
    LogOut,
    ArrowUpRight,
    LayoutDashboard,
    MapPin,
    ShieldCheck,
    QrCode
} from 'lucide-react';
import PengurusLoginModal from '../../components/PengurusLoginModal';
import { clearSSOSession } from '../../shared/utils/hashUtils';
import './LandingPage.css';

const readActiveSession = () => {
    try {
        const raw = sessionStorage.getItem('griya_admin_session');
        if (raw) {
            return JSON.parse(raw);
        }
    } catch {
        // Ignore malformed session data
    }
    return null;
};

const getDashboardTarget = (session) => {
    if (!session) return '/admin';
    if (
        session.role === 'admin_angsuran' ||
        session.role === 'developer' ||
        session.role === 'admin'
    ) {
        return '/angsuran/admin/dashboard';
    }
    if (session.role === 'admin_internet') return '/internet/admin';
    if (session.role === 'admin_musholla') return '/musholla/admin';
    return '/admin/dashboard';
};

const LandingPage = () => {
    const [theme, setTheme] = useState(() => {
        const saved = localStorage.getItem('theme');
        return saved === 'dark' ? 'dark' : 'light';
    });

    const [activeSession, setActiveSession] = useState(() => readActiveSession());
    const [loginModalOpen, setLoginModalOpen] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    // Sync active session when returning to the landing page
    useEffect(() => {
        const syncSession = () => setActiveSession(readActiveSession());
        window.addEventListener('focus', syncSession);
        return () => window.removeEventListener('focus', syncSession);
    }, []);

    // Close mobile menu on Escape
    useEffect(() => {
        if (!mobileMenuOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setMobileMenuOpen(false);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [mobileMenuOpen]);

    const toggleTheme = () => {
        setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
    };

    const openLoginModal = useCallback(() => {
        setMobileMenuOpen(false);
        setLoginModalOpen(true);
    }, []);

    const handleLogout = () => {
        sessionStorage.removeItem('griya_admin_session');
        sessionStorage.removeItem('portal_user');
        sessionStorage.removeItem('angsuran_user');
        localStorage.removeItem('angsuran_user');
        clearSSOSession();
        setActiveSession(null);
        setMobileMenuOpen(false);
    };

    const supportingServices = [
        {
            index: '01',
            id: 'internet',
            category: 'Koneksi Warga',
            title: 'Internet Sakinah',
            description:
                'Status pembayaran internet bulanan Blok A dan Blok B, laporan kas, serta unduh kwitansi warga dengan kode akses blok.',
            icon: Wifi,
            link: '/internet',
            cta: 'Buka Internet Warga',
            items: ['Kode Akses Blok', 'Laporan Kas', 'Kwitansi']
        },
        {
            index: '02',
            id: 'musholla',
            category: 'Ibadah & Kas',
            title: 'Musholla Sakinah',
            description:
                'Akses laporan keuangan musholla secara terbuka, catatan infaq dan donasi, serta agenda kegiatan keagamaan.',
            icon: HeartHandshake,
            link: '/musholla',
            cta: 'Lihat Kas Musholla',
            items: ['Donasi', 'Laporan Kas', 'Agenda Ibadah']
        },
        {
            index: '03',
            id: 'komunitas',
            category: 'Kebersamaan',
            title: 'Komunitas Sakinah',
            description:
                'Jadwal takjil Ramadhan, pengumuman warga, kerja bakti, dan kegiatan kebersamaan perumahan.',
            icon: Users,
            link: '/komunitas',
            cta: 'Masuk Hub Komunitas',
            items: ['Takjil Ramadhan', 'Pengumuman', 'Kerja Bakti']
        }
    ];

    const dashboardRoute = getDashboardTarget(activeSession);

    return (
        <div className="gs-landing">
            {/* Header (Single Admin Login Trigger) */}
            <header className="gs-header">
                <div className="gs-container gs-header-inner">
                    <a href="#beranda" className="gs-brand">
                        <img
                            src="/logo-griya-sakinah.png"
                            alt="Logo Perumahan Griya Sakinah"
                            width="40"
                            height="40"
                            fetchPriority="high"
                            className="gs-brand-logo"
                        />
                        <span className="gs-brand-text">
                            <span className="gs-brand-name">Griya Sakinah</span>
                            <span className="gs-brand-sub">Samarinda</span>
                        </span>
                    </a>

                    {/* Desktop Navigation */}
                    <nav className="gs-nav-desktop" aria-label="Navigasi utama">
                        <a href="#layanan" className="gs-nav-link">
                            Layanan
                        </a>
                        <a href="#tentang" className="gs-nav-link">
                            Tentang
                        </a>
                        <button
                            type="button"
                            className="gs-theme-btn"
                            onClick={toggleTheme}
                            aria-label={
                                theme === 'light'
                                    ? 'Aktifkan mode gelap'
                                    : 'Aktifkan mode terang'
                            }
                            aria-pressed={theme === 'dark'}
                        >
                            {theme === 'light' ? (
                                <Moon size={18} aria-hidden="true" />
                            ) : (
                                <Sun size={18} aria-hidden="true" />
                            )}
                            <span>{theme === 'light' ? 'Gelap' : 'Terang'}</span>
                        </button>

                        {activeSession ? (
                            <div className="gs-session-actions">
                                <Link to={dashboardRoute} className="gs-login-cta">
                                    <LayoutDashboard size={17} aria-hidden="true" />
                                    <span>Dashboard</span>
                                </Link>
                                <button
                                    type="button"
                                    className="gs-logout-btn"
                                    onClick={handleLogout}
                                    aria-label="Keluar dari sesi admin"
                                >
                                    <LogOut size={17} aria-hidden="true" />
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                className="gs-login-cta"
                                onClick={openLoginModal}
                            >
                                <LogIn size={17} aria-hidden="true" />
                                <span>Login Admin</span>
                            </button>
                        )}
                    </nav>

                    {/* Mobile Compact Actions */}
                    <div className="gs-nav-mobile-bar">
                        <button
                            type="button"
                            className="gs-icon-btn"
                            onClick={toggleTheme}
                            aria-label={
                                theme === 'light'
                                    ? 'Aktifkan mode gelap'
                                    : 'Aktifkan mode terang'
                            }
                            aria-pressed={theme === 'dark'}
                        >
                            {theme === 'light' ? (
                                <Moon size={18} aria-hidden="true" />
                            ) : (
                                <Sun size={18} aria-hidden="true" />
                            )}
                        </button>

                        {activeSession ? (
                            <Link to={dashboardRoute} className="gs-mobile-login-btn">
                                <LayoutDashboard size={16} aria-hidden="true" />
                                <span>Dashboard</span>
                            </Link>
                        ) : (
                            <button
                                type="button"
                                className="gs-mobile-login-btn"
                                onClick={openLoginModal}
                            >
                                <LogIn size={16} aria-hidden="true" />
                                <span>Admin</span>
                            </button>
                        )}

                        <button
                            type="button"
                            className="gs-menu-btn"
                            onClick={() => setMobileMenuOpen((prev) => !prev)}
                            aria-expanded={mobileMenuOpen}
                            aria-controls="gs-mobile-drawer"
                            aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu navigasi'}
                        >
                            {mobileMenuOpen ? (
                                <X size={18} aria-hidden="true" />
                            ) : (
                                <Menu size={18} aria-hidden="true" />
                            )}
                            <span>Menu</span>
                        </button>
                    </div>
                </div>

                {/* Mobile Drawer */}
                {mobileMenuOpen && (
                    <div id="gs-mobile-drawer" className="gs-mobile-drawer">
                        <div className="gs-container gs-mobile-drawer-inner">
                            <a
                                href="#layanan"
                                className="gs-drawer-link"
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                Layanan Warga
                            </a>
                            <a
                                href="#tentang"
                                className="gs-drawer-link"
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                Tentang Portal
                            </a>
                            <div className="gs-drawer-divider" />
                            {activeSession ? (
                                <>
                                    <Link
                                        to={dashboardRoute}
                                        className="gs-drawer-action is-primary"
                                        onClick={() => setMobileMenuOpen(false)}
                                    >
                                        <LayoutDashboard size={18} aria-hidden="true" />
                                        <span>Buka Dashboard</span>
                                    </Link>
                                    <button
                                        type="button"
                                        className="gs-drawer-action"
                                        onClick={handleLogout}
                                    >
                                        <LogOut size={18} aria-hidden="true" />
                                        <span>Keluar dari Sesi</span>
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    className="gs-drawer-action is-primary"
                                    onClick={openLoginModal}
                                >
                                    <LogIn size={18} aria-hidden="true" />
                                    <span>Login Admin / Pengurus</span>
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </header>

            <main id="main-content">
                {/* Section 1: Asymmetric Editorial Hero + Direct Resident Shortcuts */}
                <section id="beranda" className="gs-hero">
                    <div className="gs-container gs-hero-grid">
                        <div className="gs-hero-copy">
                            <p className="gs-location-kicker">
                                <MapPin size={15} aria-hidden="true" />
                                <span>Perumahan Griya Sakinah, Samarinda</span>
                            </p>

                            <h1 className="gs-hero-title">
                                Hunian Nyaman, Urusan Warga Satu Pintu.
                            </h1>

                            <p className="gs-hero-lead">
                                Pantau tagihan internet blok, lihat laporan kas musholla, dukung Donasi Santri As-Sakinah 2027, dan ikuti agenda komunitas warga Griya Sakinah kapan saja.
                            </p>

                            <div className="gs-hero-actions">
                                <a href="#layanan" className="gs-btn gs-btn-primary">
                                    <span>Pilih Layanan Warga</span>
                                    <ArrowUpRight size={18} aria-hidden="true" />
                                </a>

                                <a href="#tentang" className="gs-btn gs-btn-secondary">
                                    <span>Tentang Portal</span>
                                </a>
                            </div>
                        </div>

                        <aside className="gs-quick-panel" aria-label="Pintasan layanan warga">
                            <div className="gs-quick-panel-head">
                                <span className="gs-panel-label">Akses Cepat Warga</span>
                                <span className="gs-panel-meta">38+ Kepala Keluarga</span>
                            </div>

                            <div className="gs-quick-links">
                                <Link to="/internet" className="gs-quick-item">
                                    <span className="gs-quick-icon">
                                        <Wifi size={20} aria-hidden="true" />
                                    </span>
                                    <span className="gs-quick-body">
                                        <span className="gs-quick-title">Cek Tagihan Internet</span>
                                        <span className="gs-quick-desc">
                                            Blok A dan Blok B (kode akses blok)
                                        </span>
                                    </span>
                                    <ArrowUpRight size={18} className="gs-quick-arrow" aria-hidden="true" />
                                </Link>

                                <Link to="/musholla" className="gs-quick-item">
                                    <span className="gs-quick-icon">
                                        <HeartHandshake size={20} aria-hidden="true" />
                                    </span>
                                    <span className="gs-quick-body">
                                        <span className="gs-quick-title">Laporan Kas Musholla</span>
                                        <span className="gs-quick-desc">
                                            Catatan donasi dan agenda kegiatan ibadah
                                        </span>
                                    </span>
                                    <ArrowUpRight size={18} className="gs-quick-arrow" aria-hidden="true" />
                                </Link>

                                <Link to="/donasi-santri" className="gs-quick-item is-santri-active">
                                    <span className="gs-quick-icon">
                                        <QrCode size={20} aria-hidden="true" />
                                    </span>
                                    <span className="gs-quick-body">
                                        <span className="gs-quick-title">Donasi Santri As-Sakinah</span>
                                        <span className="gs-quick-desc">
                                            Program aktif 2027 • Transparansi, QRIS &amp; konfirmasi WA
                                        </span>
                                    </span>
                                    <ArrowUpRight size={18} className="gs-quick-arrow" aria-hidden="true" />
                                </Link>

                                <Link to="/komunitas" className="gs-quick-item">
                                    <span className="gs-quick-icon">
                                        <Users size={20} aria-hidden="true" />
                                    </span>
                                    <span className="gs-quick-body">
                                        <span className="gs-quick-title">Komunitas Sakinah</span>
                                        <span className="gs-quick-desc">
                                            Jadwal takjil, pengumuman &amp; kegiatan warga
                                        </span>
                                    </span>
                                    <ArrowUpRight size={18} className="gs-quick-arrow" aria-hidden="true" />
                                </Link>
                            </div>
                        </aside>
                    </div>
                </section>

                {/* Section 2: Layanan Warga */}
                <section id="layanan" className="gs-services">
                    <div className="gs-container">
                        <div className="gs-section-head">
                            <span className="gs-section-index">01 · Layanan Warga</span>
                            <h2 className="gs-section-title">
                                Empat layanan utama Griya Sakinah.
                            </h2>
                            <p className="gs-section-subtitle">
                                Pilih layanan yang dibutuhkan untuk memantau iuran internet blok, kas musholla, donasi santri, atau agenda komunitas warga.
                            </p>
                        </div>

                        {/* Supporting Services Grid */}
                        <div className="gs-supporting-grid">
                            {supportingServices.map((service) => {
                                const IconComponent = service.icon;
                                return (
                                    <article key={service.id} className="gs-service-card">
                                        <div className="gs-service-card-head">
                                            <span className="gs-service-index">
                                                {service.index} · {service.category}
                                            </span>
                                            <span className="gs-service-icon">
                                                <IconComponent size={20} aria-hidden="true" />
                                            </span>
                                        </div>

                                        <h3 className="gs-service-title">{service.title}</h3>
                                        <p className="gs-service-desc">{service.description}</p>

                                        <div className="gs-tag-row">
                                            {service.items.map((item) => (
                                                <span key={item} className="gs-tag">
                                                    {item}
                                                </span>
                                            ))}
                                        </div>

                                        <Link to={service.link} className="gs-service-link">
                                            <span>{service.cta}</span>
                                            <ArrowUpRight size={17} aria-hidden="true" />
                                        </Link>
                                    </article>
                                );
                            })}
                        </div>

                        {/* Program Aktif 2027: Donasi Santri Musholla As-Sakinah */}
                        <article className="gs-flagship-card gs-santri-band">
                            <div className="gs-flagship-main">
                                <div className="gs-flagship-top">
                                    <span className="gs-service-index">04 · Program Donasi Santri</span>
                                    <span className="gs-flagship-tag">Program Berjalan 2027</span>
                                </div>
                                <h3 className="gs-flagship-title">Donasi Santri Musholla As-Sakinah</h3>
                                <p className="gs-flagship-desc">
                                    Dukung transportasi dan kegiatan santri As-Sakinah tahun 2027. Laporan pemasukan, daftar lengkap donatur, dan kehadiran harian tercatat terbuka untuk seluruh warga.
                                </p>
                                <div className="gs-tag-row">
                                    <span className="gs-tag">Minimal Rp 15.000</span>
                                    <span className="gs-tag">Bayar QRIS &amp; Tunai</span>
                                    <span className="gs-tag">Konfirmasi WA Pak Ardy</span>
                                </div>
                            </div>

                            <div className="gs-flagship-actions">
                                <Link to="/donasi-santri" className="gs-btn gs-btn-primary">
                                    <span>Lihat Transparansi 2027</span>
                                    <ArrowUpRight size={18} aria-hidden="true" />
                                </Link>
                                <Link to="/donasi-santri/konfirmasi" className="gs-btn gs-btn-outline">
                                    <QrCode size={17} aria-hidden="true" />
                                    <span>Donasi QRIS / Konfirmasi WA</span>
                                </Link>
                            </div>
                        </article>
                    </div>
                </section>

                {/* Section 3: Tentang Portal */}
                <section id="tentang" className="gs-about">
                    <div className="gs-container gs-about-grid">
                        <div className="gs-about-copy">
                            <span className="gs-section-index">02 · Tentang Portal</span>
                            <h2 className="gs-section-title">
                                Keterbukaan informasi untuk seluruh keluarga besar Griya Sakinah.
                            </h2>
                            <p className="gs-about-paragraph">
                                Portal ini menyatukan transparansi iuran internet warga, kas musholla, donasi santri, dan agenda komunitas dalam satu alamat web yang ringan diakses dari ponsel maupun komputer.
                            </p>
                            <p className="gs-about-paragraph">
                                Demi menjaga privasi data pribadi warga, pencatatan angsuran rumah dikelola khusus oleh pengurus melalui Login Admin, sedangkan layanan fasilitas bersama dapat diakses terbuka.
                            </p>
                        </div>

                        <div className="gs-pengurus-card">
                            <div className="gs-pengurus-card-head">
                                <h3>Privasi &amp; Transparansi Warga</h3>
                                <p>Pembagian akses yang jelas antara data pribadi dan fasilitas bersama.</p>
                            </div>

                            <div className="gs-pengurus-rows">
                                <div className="gs-pengurus-row">
                                    <div className="gs-pengurus-info">
                                        <span className="gs-pengurus-role">Perlindungan Data</span>
                                        <strong>Akses Sesuai Peran</strong>
                                        <p>Internet Blok A dan Blok B menggunakan kode akses blok, sedangkan data angsuran rumah dikelola khusus oleh pengurus melalui Login Admin.</p>
                                    </div>
                                    <ShieldCheck size={22} className="gs-about-icon" aria-hidden="true" />
                                </div>

                                <div className="gs-pengurus-row">
                                    <div className="gs-pengurus-info">
                                        <span className="gs-pengurus-role">Transparansi Lingkungan</span>
                                        <strong>Laporan Kas &amp; Ibadah Terbuka</strong>
                                        <p>Laporan kas musholla, donasi santri 2027, serta jadwal takjil warga dapat dipantau kapan saja dari ponsel maupun komputer.</p>
                                    </div>
                                    <Users size={22} className="gs-about-icon" aria-hidden="true" />
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            {/* Footer */}
            <footer className="gs-footer">
                <div className="gs-container gs-footer-inner">
                    <div className="gs-footer-top">
                        <div>
                            <strong className="gs-footer-brand">Portal Griya Sakinah</strong>
                            <p className="gs-footer-addr">
                                Perumahan Griya Sakinah, Samarinda, Kalimantan Timur
                            </p>
                        </div>

                        <nav className="gs-footer-links" aria-label="Tautan layanan">
                            <Link to="/internet">Internet</Link>
                            <Link to="/musholla">Musholla</Link>
                            <Link to="/donasi-santri">Donasi Santri</Link>
                            <Link to="/komunitas">Komunitas</Link>
                        </nav>
                    </div>

                    <div className="gs-footer-bottom">
                        <p>&copy; 2026 Portal Griya Sakinah Samarinda.</p>
                    </div>
                </div>
            </footer>

            <PengurusLoginModal
                isOpen={loginModalOpen}
                initialTab="portal"
                onClose={() => setLoginModalOpen(false)}
            />
        </div>
    );
};

export default LandingPage;
