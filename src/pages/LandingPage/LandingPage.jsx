import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Home,
    Wifi,
    HeartHandshake,
    Users,
    Moon,
    Sun,
    Menu,
    X,
    LogIn,
    LogOut,
    ShieldCheck,
    KeyRound,
    ArrowUpRight,
    LayoutDashboard,
    MapPin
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
    const navigate = useNavigate();

    const [theme, setTheme] = useState(() => {
        const saved = localStorage.getItem('theme');
        return saved === 'dark' ? 'dark' : 'light';
    });

    const [activeSession, setActiveSession] = useState(() => readActiveSession());
    const [loginModalOpen, setLoginModalOpen] = useState(false);
    const [loginInitialTab, setLoginInitialTab] = useState('portal');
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

    const openLoginModal = useCallback((tab = 'portal') => {
        setMobileMenuOpen(false);
        setLoginInitialTab(tab);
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

    const handleAngsuranAdminClick = () => {
        if (
            activeSession &&
            ['super_admin', 'superadmin', 'admin_angsuran', 'developer', 'admin'].includes(
                activeSession.role
            )
        ) {
            navigate('/angsuran/admin/dashboard');
            return;
        }
        openLoginModal('angsuran');
    };

    const handlePortalAdminClick = () => {
        if (
            activeSession &&
            ['super_admin', 'superadmin'].includes(activeSession.role)
        ) {
            navigate('/admin/dashboard');
            return;
        }
        openLoginModal('portal');
    };

    const supportingServices = [
        {
            index: '02',
            id: 'internet',
            category: 'Koneksi Warga',
            title: 'Internet Sakinah',
            description:
                'Pantau tagihan internet bulanan Blok A dan Blok B, informasi paket aktif, serta riwayat pembayaran warga.',
            icon: Wifi,
            link: '/internet',
            cta: 'Buka Internet Warga',
            items: ['Cek Tagihan', 'Info Paket', 'Riwayat']
        },
        {
            index: '03',
            id: 'musholla',
            category: 'Ibadah & Kas',
            title: 'Musholla Sakinah',
            description:
                'Akses laporan keuangan musholla secara terbuka, catatan infaq dan donasi, serta agenda kegiatan keagamaan.',
            icon: HeartHandshake,
            link: '/musholla',
            cta: 'Lihat Kas Musholla',
            items: ['Donasi', 'Laporan Kas', 'Kegiatan']
        },
        {
            index: '04',
            id: 'komunitas',
            category: 'Kebersamaan',
            title: 'Komunitas Sakinah',
            description:
                'Informasi arisan warga, jadwal takjil Ramadan, program peduli tetangga, dan direktori kontak perumahan.',
            icon: Users,
            link: '/komunitas',
            cta: 'Masuk Hub Komunitas',
            items: ['Arisan', 'Takjil', 'Peduli', 'Direktori']
        }
    ];

    const dashboardRoute = getDashboardTarget(activeSession);
    const dashboardLabel = activeSession?.name
        ? `Dashboard ${activeSession.name.split(' ')[0]}`
        : 'Buka Dashboard';

    return (
        <div className="gs-landing">
            {/* Header */}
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
                                    <span>{dashboardLabel}</span>
                                </Link>
                                <button
                                    type="button"
                                    className="gs-logout-btn"
                                    onClick={handleLogout}
                                    aria-label="Keluar dari sesi pengurus"
                                >
                                    <LogOut size={17} aria-hidden="true" />
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                className="gs-login-cta"
                                onClick={() => openLoginModal('portal')}
                            >
                                <LogIn size={17} aria-hidden="true" />
                                <span>Masuk Pengurus</span>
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
                                onClick={() => openLoginModal('portal')}
                            >
                                <LogIn size={16} aria-hidden="true" />
                                <span>Masuk</span>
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
                                Tentang &amp; Akses Pengurus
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
                                        <span>{dashboardLabel}</span>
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
                                <div className="gs-drawer-login-group">
                                    <button
                                        type="button"
                                        className="gs-drawer-action is-primary"
                                        onClick={() => openLoginModal('portal')}
                                    >
                                        <ShieldCheck size={18} aria-hidden="true" />
                                        <span>Login Admin Utama (Pak Ardy)</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="gs-drawer-action"
                                        onClick={() => openLoginModal('angsuran')}
                                    >
                                        <KeyRound size={18} aria-hidden="true" />
                                        <span>Login Angsuran (Ibu Devi)</span>
                                    </button>
                                </div>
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
                                Cek status angsuran rumah, pantau tagihan internet blok, lihat laporan kas musholla, dan ikuti agenda komunitas warga Griya Sakinah kapan saja.
                            </p>

                            <div className="gs-hero-actions">
                                <a href="#layanan" className="gs-btn gs-btn-primary">
                                    <span>Pilih Layanan Warga</span>
                                    <ArrowUpRight size={18} aria-hidden="true" />
                                </a>

                                {activeSession ? (
                                    <Link to={dashboardRoute} className="gs-btn gs-btn-secondary">
                                        <LayoutDashboard size={18} aria-hidden="true" />
                                        <span>{dashboardLabel}</span>
                                    </Link>
                                ) : (
                                    <button
                                        type="button"
                                        className="gs-btn gs-btn-secondary"
                                        onClick={() => openLoginModal('portal')}
                                    >
                                        <LogIn size={18} aria-hidden="true" />
                                        <span>Masuk Pengurus</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        <aside className="gs-quick-panel" aria-label="Pintasan layanan warga dan fakta perumahan">
                            <div className="gs-quick-panel-head">
                                <span className="gs-panel-label">Akses Cepat Warga</span>
                                <span className="gs-panel-meta">38+ Kepala Keluarga</span>
                            </div>

                            <div className="gs-quick-links">
                                <Link to="/angsuran" className="gs-quick-item">
                                    <span className="gs-quick-icon">
                                        <Home size={20} aria-hidden="true" />
                                    </span>
                                    <span className="gs-quick-body">
                                        <span className="gs-quick-title">Cek Angsuran Rumah</span>
                                        <span className="gs-quick-desc">
                                            Cari nama warga atau nomor blok rumah
                                        </span>
                                    </span>
                                    <ArrowUpRight size={18} className="gs-quick-arrow" aria-hidden="true" />
                                </Link>

                                <Link to="/internet" className="gs-quick-item">
                                    <span className="gs-quick-icon">
                                        <Wifi size={20} aria-hidden="true" />
                                    </span>
                                    <span className="gs-quick-body">
                                        <span className="gs-quick-title">Cek Tagihan Internet</span>
                                        <span className="gs-quick-desc">
                                            Status pembayaran Blok A dan Blok B
                                        </span>
                                    </span>
                                    <ArrowUpRight size={18} className="gs-quick-arrow" aria-hidden="true" />
                                </Link>
                            </div>

                            <div className="gs-quick-pengurus">
                                <div className="gs-quick-pengurus-text">
                                    <strong>Pengurus Perumahan?</strong>
                                    <span>Login khusus Pak Ardy dan Ibu Devi tersedia di satu pintu.</span>
                                </div>
                                <div className="gs-quick-pengurus-btns">
                                    <button
                                        type="button"
                                        className="gs-chip-btn"
                                        onClick={handlePortalAdminClick}
                                    >
                                        Admin (Pak Ardy)
                                    </button>
                                    <button
                                        type="button"
                                        className="gs-chip-btn is-gold"
                                        onClick={handleAngsuranAdminClick}
                                    >
                                        Angsuran (Ibu Devi)
                                    </button>
                                </div>
                            </div>
                        </aside>
                    </div>
                </section>

                {/* Section 2: Layanan Warga (Asymmetric Flagship + 3 Supporting Columns) */}
                <section id="layanan" className="gs-services">
                    <div className="gs-container">
                        <div className="gs-section-head">
                            <span className="gs-section-index">01 · Layanan Warga</span>
                            <h2 className="gs-section-title">
                                Empat layanan utama Griya Sakinah.
                            </h2>
                            <p className="gs-section-subtitle">
                                Warga dapat memantau informasi secara mandiri, sedangkan pengelolaan data dilakukan oleh pengurus masing-masing bidang.
                            </p>
                        </div>

                        {/* Flagship Card: Angsuran Sakinah */}
                        <article className="gs-flagship-card">
                            <div className="gs-flagship-main">
                                <div className="gs-flagship-top">
                                    <span className="gs-service-index">01 · Hunian &amp; Cicilan</span>
                                    <span className="gs-flagship-tag">Layanan Inti</span>
                                </div>
                                <h3 className="gs-flagship-title">Angsuran Sakinah</h3>
                                <p className="gs-flagship-desc">
                                    Pantau status cicilan rumah, riwayat pembayaran setiap bulan, tanda terima, dan pengingat jatuh tempo secara terbuka untuk setiap unit warga.
                                </p>
                                <div className="gs-tag-row">
                                    <span className="gs-tag">Status Cicilan</span>
                                    <span className="gs-tag">Riwayat Bayar</span>
                                    <span className="gs-tag">Pengingat Jatuh Tempo</span>
                                </div>
                            </div>

                            <div className="gs-flagship-actions">
                                <Link to="/angsuran" className="gs-btn gs-btn-primary">
                                    <span>Cek Angsuran Warga</span>
                                    <ArrowUpRight size={18} aria-hidden="true" />
                                </Link>
                                <button
                                    type="button"
                                    className="gs-btn gs-btn-outline"
                                    onClick={handleAngsuranAdminClick}
                                >
                                    <KeyRound size={17} aria-hidden="true" />
                                    <span>Kelola Angsuran (Ibu Devi)</span>
                                </button>
                            </div>
                        </article>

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
                    </div>
                </section>

                {/* Section 3: Tentang & Tata Kelola Pengurus */}
                <section id="tentang" className="gs-about">
                    <div className="gs-container gs-about-grid">
                        <div className="gs-about-copy">
                            <span className="gs-section-index">02 · Tentang Portal</span>
                            <h2 className="gs-section-title">
                                Keterbukaan informasi untuk seluruh keluarga besar Griya Sakinah.
                            </h2>
                            <p className="gs-about-paragraph">
                                Portal ini menyatukan pencatatan angsuran rumah, iuran internet warga, kas musholla, dan agenda komunitas dalam satu alamat web yang ringan diakses dari ponsel maupun komputer.
                            </p>
                            <p className="gs-about-paragraph">
                                Warga dapat langsung memeriksa tagihan dan laporan publik tanpa harus login, sementara pembaruan data dibatasi hanya untuk akun pengurus resmi.
                            </p>
                        </div>

                        <div className="gs-pengurus-card">
                            <div className="gs-pengurus-card-head">
                                <h3>Akses Pengurus</h3>
                                <p>Pilih jalur masuk sesuai tugas pengelolaan Anda.</p>
                            </div>

                            <div className="gs-pengurus-rows">
                                <div className="gs-pengurus-row">
                                    <div className="gs-pengurus-info">
                                        <span className="gs-pengurus-role">Admin Portal Utama</span>
                                        <strong>Pak Ardy (Super Admin)</strong>
                                        <p>Mengelola seluruh modul, akun pengurus, dan data warga.</p>
                                    </div>
                                    <button
                                        type="button"
                                        className="gs-btn gs-btn-primary gs-btn-compact"
                                        onClick={handlePortalAdminClick}
                                    >
                                        <ShieldCheck size={17} aria-hidden="true" />
                                        <span>
                                            {activeSession &&
                                            ['super_admin', 'superadmin'].includes(activeSession.role)
                                                ? 'Buka Dashboard'
                                                : 'Login Ardy'}
                                        </span>
                                    </button>
                                </div>

                                <div className="gs-pengurus-row">
                                    <div className="gs-pengurus-info">
                                        <span className="gs-pengurus-role">Pengurus Angsuran</span>
                                        <strong>Ibu Devi (Angsuran)</strong>
                                        <p>Masuk cepat dengan 6 digit PIN langsung ke dashboard angsuran.</p>
                                    </div>
                                    <button
                                        type="button"
                                        className="gs-btn gs-btn-outline gs-btn-compact"
                                        onClick={handleAngsuranAdminClick}
                                    >
                                        <KeyRound size={17} aria-hidden="true" />
                                        <span>
                                            {activeSession &&
                                            ['admin_angsuran', 'developer', 'admin'].includes(
                                                activeSession.role
                                            )
                                                ? 'Buka Angsuran'
                                                : 'Login PIN'}
                                        </span>
                                    </button>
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
                            <Link to="/angsuran">Angsuran</Link>
                            <Link to="/internet">Internet</Link>
                            <Link to="/musholla">Musholla</Link>
                            <Link to="/komunitas">Komunitas</Link>
                            <button
                                type="button"
                                className="gs-footer-login-link"
                                onClick={() => openLoginModal('portal')}
                            >
                                Masuk Pengurus
                            </button>
                        </nav>
                    </div>

                    <div className="gs-footer-bottom">
                        <p>&copy; 2026 Portal Griya Sakinah Samarinda.</p>
                    </div>
                </div>
            </footer>

            <PengurusLoginModal
                isOpen={loginModalOpen}
                initialTab={loginInitialTab}
                onClose={() => setLoginModalOpen(false)}
            />
        </div>
    );
};

export default LandingPage;
