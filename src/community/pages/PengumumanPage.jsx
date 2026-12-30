/**
 * Pengumuman Warga Page
 * Displays community announcements (Supabase-first via CommunityContext)
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCommunity } from '../contexts/CommunityContext';
import { formatIndoDate } from '../../services/communityService';
import { ArrowLeft, Pin, Calendar, Megaphone, AlertTriangle, Info, Bell, Loader2, Shield } from 'lucide-react';
import './PengumumanPage.css';

const TYPE_META = {
    info: { label: 'Info', icon: Info },
    penting: { label: 'Penting', icon: AlertTriangle },
    umum: { label: 'Umum', icon: Megaphone }
};

const PengumumanPage = () => {
    const { announcements, loading, dataSource } = useCommunity();
    const [filter, setFilter] = useState('all');

    const filteredAnnouncements = filter === 'all'
        ? announcements
        : announcements.filter((a) => a.type === filter);

    const pinnedFirst = [...filteredAnnouncements].sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
    });

    return (
        <div className="pengumuman-page">
            <div className="pengumuman-inner">
                <header className="page-header">
                    <div className="header-left">
                        <Link to="/komunitas" className="back-btn" aria-label="Kembali ke Komunitas">
                            <ArrowLeft size={20} />
                        </Link>
                        <div>
                            <h1>Pengumuman Warga</h1>
                            <p>Informasi terkini dari pengurus perumahan</p>
                        </div>
                    </div>
                    <Link to="/admin/dashboard" className="header-admin-link">
                        <Shield size={15} aria-hidden="true" />
                        <span>Kelola</span>
                    </Link>
                </header>

                {!loading && dataSource === 'local' && (
                    <div className="source-note">Mode lokal — jalankan migrasi database agar pengumuman sinkron ke semua warga.</div>
                )}

                <div className="filter-tabs">
                    <button
                        type="button"
                        className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
                        onClick={() => setFilter('all')}
                    >
                        Semua ({announcements.length})
                    </button>
                    <button
                        type="button"
                        className={`filter-btn ${filter === 'penting' ? 'active' : ''}`}
                        onClick={() => setFilter('penting')}
                    >
                        <AlertTriangle size={14} /> Penting
                    </button>
                    <button
                        type="button"
                        className={`filter-btn ${filter === 'info' ? 'active' : ''}`}
                        onClick={() => setFilter('info')}
                    >
                        <Info size={14} /> Info
                    </button>
                    <button
                        type="button"
                        className={`filter-btn ${filter === 'umum' ? 'active' : ''}`}
                        onClick={() => setFilter('umum')}
                    >
                        <Megaphone size={14} /> Umum
                    </button>
                </div>

                {loading ? (
                    <div className="empty-state">
                        <Loader2 size={36} className="spin" />
                        <p>Memuat pengumuman...</p>
                    </div>
                ) : (
                    <div className="announcements-list">
                        {pinnedFirst.map((ann) => {
                            const meta = TYPE_META[ann.type] || TYPE_META.info;
                            const Icon = meta.icon;
                            return (
                                <article key={ann.id} className={`announcement-card ${ann.pinned ? 'pinned' : ''}`}>
                                    {ann.pinned && (
                                        <div className="pinned-badge">
                                            <Pin size={12} /> Disematkan
                                        </div>
                                    )}
                                    <div className="ann-header">
                                        <span className={`ann-type type-${ann.type}`}>
                                            <Icon size={12} />
                                            {meta.label}
                                        </span>
                                        <span className="ann-date">
                                            <Calendar size={12} />
                                            {formatIndoDate(ann.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })}
                                        </span>
                                    </div>
                                    <h3>{ann.title}</h3>
                                    <p>{ann.content}</p>
                                    {ann.author && (
                                        <div className="ann-author">— {ann.author}</div>
                                    )}
                                </article>
                            );
                        })}

                        {filteredAnnouncements.length === 0 && (
                            <div className="empty-state">
                                <Bell size={44} />
                                <p>Belum ada pengumuman{filter !== 'all' ? ` untuk kategori ${filter}` : ''}.</p>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PengumumanPage;
