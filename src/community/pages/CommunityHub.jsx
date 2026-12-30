import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCommunity } from '../contexts/CommunityContext';
import { fetchTakjilSchedule, formatIndoDate, formatRupiah } from '../../services/communityService';
import {
    Megaphone, Calendar, Shovel, Gift, Heart, ChevronRight,
    Pin, Moon, Sun, Clock, Users, Database, WifiOff, Shield
} from 'lucide-react';
import './CommunityHub.css';

const TYPE_LABELS = {
    info: 'Info',
    penting: 'Penting',
    umum: 'Umum'
};

const CommunityHub = () => {
    const { announcements, kerjaBakti, arisan, peduli, dataSource, loading } = useCommunity();
    const [takjilStatus, setTakjilStatus] = useState({ source: 'loading', count: 0, latestYear: 2026 });
    const [theme, setTheme] = useState(() => {
        const saved = localStorage.getItem('theme');
        return saved === 'light' ? 'light' : 'dark';
    });

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    useEffect(() => {
        let mounted = true;
        fetchTakjilSchedule().then((res) => {
            if (!mounted) return;
            setTakjilStatus({
                source: res.source,
                count: res.data?.length || 0,
                latestYear: res.years?.[0] || 2026
            });
        });
        return () => { mounted = false; };
    }, []);

    const toggleTheme = () => {
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
    };

    const pinnedAnnouncements = announcements.filter((a) => a.pinned).slice(0, 2);
    const allUpcomingKerjaBakti = kerjaBakti.filter((kb) => kb.status === 'upcoming');
    const previewKerjaBakti = allUpcomingKerjaBakti.slice(0, 2);
    const activePeduliCases = (peduli.cases || []).filter((c) => c.status === 'active');
    const eligibleArisan = (arisan.members || []).filter((m) => m.status !== 'inactive' && !m.hasWon).length;

    const takjilStatText = takjilStatus.source === 'loading'
        ? 'Memeriksa database...'
        : takjilStatus.source === 'supabase'
            ? `Data Live · ${takjilStatus.count} hari (${takjilStatus.latestYear})`
            : 'Mode Offline (jadwal lokal)';

    const featureCards = [
        {
            id: 'takjil',
            title: 'Jadwal Donatur Takjil',
            description: 'Jadwal donasi takjil Ramadhan terhubung database',
            icon: Calendar,
            color: 'teal',
            link: '/komunitas/takjil',
            stat: takjilStatText
        },
        {
            id: 'pengumuman',
            title: 'Pengumuman Warga',
            description: 'Info terkini dari pengurus perumahan',
            icon: Megaphone,
            color: 'blue',
            link: '/komunitas/pengumuman',
            stat: announcements.length > 0 ? `${announcements.length} pengumuman` : 'Belum ada pengumuman'
        },
        {
            id: 'kerja-bakti',
            title: 'Info Kerja Bakti',
            description: 'Jadwal gotong royong & konfirmasi hadir warga',
            icon: Shovel,
            color: 'amber',
            link: '/komunitas/kerja-bakti',
            stat: allUpcomingKerjaBakti.length > 0 ? `${allUpcomingKerjaBakti.length} jadwal aktif` : 'Belum ada jadwal aktif'
        },
        {
            id: 'arisan',
            title: 'Arisan Warga',
            description: 'Arisan bulanan warga Griya Sakinah',
            icon: Gift,
            color: 'emerald',
            link: '/komunitas/arisan',
            stat: eligibleArisan > 0 ? `${eligibleArisan} peserta eligible` : 'Belum ada data peserta'
        },
        {
            id: 'peduli',
            title: 'Griya Sakinah Peduli',
            description: 'Program kepedulian sosial untuk warga',
            icon: Heart,
            color: 'rose',
            link: '/komunitas/peduli',
            stat: activePeduliCases.length > 0 ? `${activePeduliCases.length} program aktif` : 'Belum ada program aktif'
        }
    ];

    return (
        <div className="community-hub">
            {/* Header */}
            <header className="hub-header">
                <div className="header-left">
                    <Link to="/" className="portal-return-btn">
                        Portal Griya Sakinah
                    </Link>
                </div>
                <div className="header-center">
                    <h1>Komunitas Griya Sakinah</h1>
                    <p>Pusat informasi dan kegiatan warga</p>
                </div>
                <div className="header-actions">
                    <Link to="/admin/dashboard" className="admin-quick-btn" title="Kelola di Admin Portal">
                        <Shield size={16} aria-hidden="true" />
                        <span>Pengurus</span>
                    </Link>
                    <button
                        type="button"
                        className="theme-toggle"
                        onClick={toggleTheme}
                        aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                    >
                        {theme === 'dark' ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
                    </button>
                </div>
            </header>

            {/* Honest data source indicator */}
            {!loading && (
                <div className={`hub-source-banner ${dataSource === 'supabase' ? 'live' : 'local'}`}>
                    {dataSource === 'supabase' ? (
                        <>
                            <Database size={14} aria-hidden="true" />
                            <span>Data komunitas terhubung ke database secara langsung.</span>
                        </>
                    ) : (
                        <>
                            <WifiOff size={14} aria-hidden="true" />
                            <span>Mode lokal: Pengumuman, Kerja Bakti, Arisan & Peduli belum terhubung ke database server.</span>
                        </>
                    )}
                </div>
            )}

            {/* Quick Stats (hidden when no live records yet) */}
            {((arisan.members || []).length > 0 || peduli.totalDonations > 0 || kerjaBakti.length > 0) && (
                <div className="quick-stats">
                    <div className="stat-item">
                        <span className="stat-value">{(arisan.members || []).length}</span>
                        <span className="stat-label">Anggota Arisan</span>
                    </div>
                    <div className="stat-item">
                        <span className="stat-value">{formatRupiah(peduli.totalDonations)}</span>
                        <span className="stat-label">Total Donasi Peduli</span>
                    </div>
                    <div className="stat-item">
                        <span className="stat-value">{kerjaBakti.length}</span>
                        <span className="stat-label">Kerja Bakti</span>
                    </div>
                </div>
            )}

            {/* Feature Cards */}
            <section className="feature-section">
                <h2>Menu Komunitas</h2>
                <div className="feature-cards">
                    {featureCards.map((card) => (
                        <Link key={card.id} to={card.link} className={`feature-card ${card.color}`}>
                            <div className="card-icon">
                                <card.icon size={28} aria-hidden="true" />
                            </div>
                            <div className="card-content">
                                <h3>{card.title}</h3>
                                <p>{card.description}</p>
                                <span className="card-stat">{card.stat}</span>
                            </div>
                            <ChevronRight size={20} className="card-arrow" aria-hidden="true" />
                        </Link>
                    ))}
                </div>
            </section>

            {/* Pinned Announcements */}
            {pinnedAnnouncements.length > 0 && (
                <section className="announcements-section">
                    <h2><Pin size={18} aria-hidden="true" /> Pengumuman Terbaru</h2>
                    <div className="announcement-cards">
                        {pinnedAnnouncements.map((ann) => (
                            <Link key={ann.id} to="/komunitas/pengumuman" className="announcement-card">
                                <div className="ann-header">
                                    <span className={`ann-type ${ann.type}`}>{TYPE_LABELS[ann.type] || ann.type}</span>
                                    <span className="ann-date">{formatIndoDate(ann.createdAt)}</span>
                                </div>
                                <h3>{ann.title}</h3>
                                <p>{ann.content}</p>
                            </Link>
                        ))}
                    </div>
                </section>
            )}

            {/* Active Peduli Cases */}
            {activePeduliCases.length > 0 && (
                <section className="peduli-section">
                    <h2><Heart size={18} aria-hidden="true" /> Butuh Bantuan</h2>
                    <div className="peduli-cards">
                        {activePeduliCases.slice(0, 2).map((c) => {
                            const progress = c.targetAmount > 0
                                ? Math.min(((c.collectedAmount || 0) / c.targetAmount) * 100, 100)
                                : 0;
                            const verifiedCount = (c.verifiedDonations || []).length;
                            return (
                                <Link key={c.id} to="/komunitas/peduli" className="peduli-card">
                                    <h3>{c.title}</h3>
                                    <p>{c.description}</p>
                                    <div className="progress-bar">
                                        <div className="progress-fill" style={{ width: `${progress}%` }} />
                                    </div>
                                    <div className="peduli-stats">
                                        <span>{formatRupiah(c.collectedAmount || 0)} / {formatRupiah(c.targetAmount)}</span>
                                        <span>{verifiedCount} donatur</span>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* Upcoming Events */}
            {previewKerjaBakti.length > 0 && (
                <section className="events-section">
                    <h2><Clock size={18} aria-hidden="true" /> Agenda Mendatang</h2>
                    <div className="event-cards">
                        {previewKerjaBakti.map((kb) => {
                            const eventDate = new Date(`${String(kb.date).slice(0, 10)}T00:00:00`);
                            const dayNum = Number.isNaN(eventDate.getTime()) ? '-' : eventDate.getDate();
                            const monthLabel = Number.isNaN(eventDate.getTime())
                                ? ''
                                : eventDate.toLocaleDateString('id-ID', { month: 'short' });
                            return (
                                <Link key={kb.id} to="/komunitas/kerja-bakti" className="event-card">
                                    <div className="event-date">
                                        <span className="day">{dayNum}</span>
                                        <span className="month">{monthLabel}</span>
                                    </div>
                                    <div className="event-info">
                                        <h3>{kb.title}</h3>
                                        <p>{kb.time} • {kb.location}</p>
                                        <span className="participants">
                                            <Users size={14} aria-hidden="true" /> {(kb.participants || []).length} peserta
                                        </span>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </section>
            )}
        </div>
    );
};

export default CommunityHub;
