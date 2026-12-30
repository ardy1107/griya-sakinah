/**
 * Kerja Bakti Page
 * Displays gotong royong schedule with resident RSVP ("Saya Ikut")
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCommunity } from '../contexts/CommunityContext';
import { parseLocalDate } from '../../services/communityService';
import {
    ArrowLeft, Calendar, Clock, MapPin, Users, CheckCircle,
    AlertCircle, UserPlus, X, ChevronDown, ChevronUp, Loader2, Shield
} from 'lucide-react';
import './KerjaBaktiPage.css';

const KerjaBaktiPage = () => {
    const { kerjaBakti, joinKerjaBakti, loading, dataSource } = useCommunity();
    const [rsvpTarget, setRsvpTarget] = useState(null);
    const [rsvpForm, setRsvpForm] = useState({ nama: '', blok: '' });
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [expandedId, setExpandedId] = useState(null);

    const upcoming = kerjaBakti.filter((kb) => kb.status === 'upcoming');
    const completed = kerjaBakti.filter((kb) => kb.status === 'completed');

    const handleOpenRsvp = (kb) => {
        setRsvpTarget(kb);
        setRsvpForm({ nama: '', blok: '' });
        setErrorMsg('');
    };

    const handleSubmitRsvp = async (e) => {
        e.preventDefault();
        if (!rsvpTarget) return;
        setSubmitting(true);
        setErrorMsg('');
        try {
            await joinKerjaBakti(rsvpTarget.id, rsvpForm);
            setFeedback(`Terima kasih ${rsvpForm.nama.trim()}, kehadiran Anda sudah tercatat!`);
            setRsvpTarget(null);
            setTimeout(() => setFeedback(''), 5000);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal mencatat kehadiran.');
        } finally {
            setSubmitting(false);
        }
    };

    const renderDateBox = (dateStr) => {
        const d = parseLocalDate(dateStr);
        if (!d) return { day: '-', month: '' };
        return {
            day: d.getDate(),
            month: d.toLocaleDateString('id-ID', { month: 'short' })
        };
    };

    return (
        <div className="kerjabakti-page">
            <div className="kerjabakti-inner">
                <header className="page-header">
                    <div className="header-left">
                        <Link to="/komunitas" className="back-btn" aria-label="Kembali ke Komunitas">
                            <ArrowLeft size={20} />
                        </Link>
                        <div>
                            <h1>Info Kerja Bakti</h1>
                            <p>Jadwal gotong royong & konfirmasi hadir warga</p>
                        </div>
                    </div>
                    <Link to="/admin/dashboard" className="header-admin-link">
                        <Shield size={15} aria-hidden="true" />
                        <span>Kelola</span>
                    </Link>
                </header>

                {!loading && dataSource === 'local' && (
                    <div className="source-note">Mode lokal — jalankan migrasi database agar jadwal & RSVP tersinkron ke semua warga.</div>
                )}

                {feedback && <div className="kb-toast">{feedback}</div>}

                <div className="kb-stats">
                    <div className="stat-card upcoming">
                        <AlertCircle size={24} />
                        <div>
                            <span className="value">{upcoming.length}</span>
                            <span className="label">Jadwal Aktif</span>
                        </div>
                    </div>
                    <div className="stat-card completed">
                        <CheckCircle size={24} />
                        <div>
                            <span className="value">{completed.length}</span>
                            <span className="label">Selesai</span>
                        </div>
                    </div>
                </div>

                {loading ? (
                    <div className="empty-state">
                        <Loader2 size={36} className="spin" />
                        <p>Memuat jadwal kerja bakti...</p>
                    </div>
                ) : (
                    <>
                        {upcoming.length > 0 && (
                            <section className="kb-section">
                                <h2>Jadwal Mendatang</h2>
                                <div className="kb-list">
                                    {upcoming.map((kb) => {
                                        const dateBox = renderDateBox(kb.date);
                                        const participants = kb.participants || [];
                                        const isExpanded = expandedId === kb.id;
                                        return (
                                            <article key={kb.id} className="kb-card">
                                                <div className="kb-main">
                                                    <div className="kb-date-box">
                                                        <span className="day">{dateBox.day}</span>
                                                        <span className="month">{dateBox.month}</span>
                                                    </div>
                                                    <div className="kb-info">
                                                        <div className="kb-title-row">
                                                            <h3>{kb.title}</h3>
                                                            <span className="kb-status upcoming">Akan Datang</span>
                                                        </div>
                                                        {kb.description && <p>{kb.description}</p>}
                                                        <div className="kb-meta">
                                                            <span><Clock size={14} /> {kb.time}</span>
                                                            <span><MapPin size={14} /> {kb.location}</span>
                                                            <span><Users size={14} /> {participants.length} peserta</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="kb-card-actions">
                                                    <button
                                                        type="button"
                                                        className="kb-rsvp-btn"
                                                        onClick={() => handleOpenRsvp(kb)}
                                                    >
                                                        <UserPlus size={16} />
                                                        Saya Ikut
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="kb-toggle-list"
                                                        onClick={() => setExpandedId(isExpanded ? null : kb.id)}
                                                    >
                                                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                                        Daftar Peserta ({participants.length})
                                                    </button>
                                                </div>

                                                {isExpanded && (
                                                    <div className="kb-participants-box">
                                                        {participants.length === 0 ? (
                                                            <p className="kb-empty-participants">Belum ada warga yang konfirmasi hadir. Jadilah yang pertama!</p>
                                                        ) : (
                                                            <ul>
                                                                {participants.map((p) => (
                                                                    <li key={p.id}>
                                                                        <span>{p.nama}</span>
                                                                        {p.blok && <span className="kb-blok-badge">{p.blok}</span>}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </div>
                                                )}
                                            </article>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {completed.length > 0 && (
                            <section className="kb-section">
                                <h2>Selesai</h2>
                                <div className="kb-list">
                                    {completed.map((kb) => {
                                        const dateBox = renderDateBox(kb.date);
                                        return (
                                            <article key={kb.id} className="kb-card completed">
                                                <div className="kb-main">
                                                    <div className="kb-date-box">
                                                        <span className="day">{dateBox.day}</span>
                                                        <span className="month">{dateBox.month}</span>
                                                    </div>
                                                    <div className="kb-info">
                                                        <div className="kb-title-row">
                                                            <h3>{kb.title}</h3>
                                                            <span className="kb-status completed">Selesai</span>
                                                        </div>
                                                        <div className="kb-meta">
                                                            <span><MapPin size={14} /> {kb.location}</span>
                                                            <span><Users size={14} /> {(kb.participants || []).length} peserta</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {kerjaBakti.length === 0 && (
                            <div className="empty-state">
                                <Calendar size={44} />
                                <p>Belum ada jadwal kerja bakti.</p>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* RSVP Modal */}
            {rsvpTarget && (
                <div className="kb-modal-overlay" onClick={() => setRsvpTarget(null)}>
                    <div className="kb-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="kb-modal-header">
                            <h3>Konfirmasi Hadir Kerja Bakti</h3>
                            <button type="button" onClick={() => setRsvpTarget(null)} aria-label="Tutup">
                                <X size={18} />
                            </button>
                        </div>
                        <p className="kb-modal-subtitle">{rsvpTarget.title} • {rsvpTarget.location}</p>
                        <form onSubmit={handleSubmitRsvp}>
                            <label>
                                Nama Lengkap
                                <input
                                    type="text"
                                    value={rsvpForm.nama}
                                    onChange={(e) => setRsvpForm({ ...rsvpForm, nama: e.target.value })}
                                    placeholder="Contoh: Pak Budi"
                                    required
                                />
                            </label>
                            <label>
                                Blok Rumah
                                <input
                                    type="text"
                                    value={rsvpForm.blok}
                                    onChange={(e) => setRsvpForm({ ...rsvpForm, blok: e.target.value })}
                                    placeholder="Contoh: A-12 atau B-5"
                                    required
                                />
                            </label>
                            {errorMsg && <div className="kb-error">{errorMsg}</div>}
                            <div className="kb-modal-actions">
                                <button type="button" className="btn-cancel" onClick={() => setRsvpTarget(null)}>Batal</button>
                                <button type="submit" className="btn-confirm" disabled={submitting}>
                                    {submitting ? 'Menyimpan...' : 'Konfirmasi Hadir'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default KerjaBaktiPage;
