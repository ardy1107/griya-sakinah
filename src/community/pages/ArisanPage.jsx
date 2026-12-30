/**
 * Arisan Warga Page (Public Read-Only View)
 * Spin & Reset are restricted to Admin Arisan (/komunitas/arisan/admin)
 */
import { Link } from 'react-router-dom';
import { useCommunity } from '../contexts/CommunityContext';
import { formatIndoDate, formatRupiah } from '../../services/communityService';
import { ArrowLeft, Trophy, Users, Calendar, Gift, Shield, Loader2 } from 'lucide-react';
import './ArisanPage.css';

const WHEEL_COLORS = ['#065f46', '#0369a1', '#b45309', '#0f766e', '#1d4ed8', '#92400e'];

const ArisanPage = () => {
    const { arisan, loading, dataSource } = useCommunity();

    const members = arisan.members || [];
    const eligibleMembers = members.filter((m) => m.status !== 'inactive' && !m.hasWon);
    const totalMembers = members.length;
    const totalPot = (Number(arisan.amount) || 0) * totalMembers;
    const history = arisan.history || [];

    const conicStops = eligibleMembers.length > 0
        ? eligibleMembers.map((_, idx) => {
            const start = (idx / eligibleMembers.length) * 100;
            const end = ((idx + 1) / eligibleMembers.length) * 100;
            return `${WHEEL_COLORS[idx % WHEEL_COLORS.length]} ${start}% ${end}%`;
        }).join(', ')
        : 'var(--gs-surface-muted) 0% 100%';

    return (
        <div className="arisan-page">
            <div className="arisan-inner">
                {/* Header */}
                <header className="arisan-header">
                    <div className="header-left">
                        <Link to="/komunitas" className="back-button" aria-label="Kembali ke Komunitas">
                            <ArrowLeft size={20} />
                        </Link>
                        <div>
                            <h1>Arisan Warga</h1>
                            <p>{arisan.name}</p>
                        </div>
                    </div>
                    <Link to="/komunitas/arisan/admin" className="admin-link-btn">
                        <Shield size={15} aria-hidden="true" />
                        <span>Putar / Kelola</span>
                    </Link>
                </header>

                {!loading && dataSource === 'local' && (
                    <div className="source-note">Mode lokal — jalankan migrasi database agar data peserta & pemenang sinkron ke semua warga.</div>
                )}

                {/* Stats */}
                <div className="arisan-stats">
                    <div className="stat-card">
                        <Gift size={22} />
                        <div>
                            <span className="value">{formatRupiah(arisan.amount)}</span>
                            <span className="label">Iuran / {arisan.period === 'weekly' ? 'Minggu' : 'Bulan'}</span>
                        </div>
                    </div>
                    <div className="stat-card">
                        <Users size={22} />
                        <div>
                            <span className="value">{totalMembers}</span>
                            <span className="label">Total Anggota</span>
                        </div>
                    </div>
                    <div className="stat-card">
                        <Trophy size={22} />
                        <div>
                            <span className="value">{eligibleMembers.length}</span>
                            <span className="label">Belum Dapat</span>
                        </div>
                    </div>
                    <div className="stat-card">
                        <Calendar size={22} />
                        <div>
                            <span className="value">{formatRupiah(totalPot)}</span>
                            <span className="label">Total Pot</span>
                        </div>
                    </div>
                </div>

                {loading ? (
                    <div className="empty-state">
                        <Loader2 size={36} className="spin" />
                        <p>Memuat data arisan...</p>
                    </div>
                ) : (
                    <>
                        {/* Latest winner highlight */}
                        {history.length > 0 && (
                            <section className="latest-winner-card">
                                <Trophy size={28} />
                                <div>
                                    <span className="winner-tag">Pemenang Terakhir</span>
                                    <h2>{history[0].winner}</h2>
                                    <p>
                                        Blok {history[0].blok} • {formatIndoDate(history[0].date)} • {formatRupiah(history[0].amount || totalPot)}
                                    </p>
                                </div>
                            </section>
                        )}

                        {/* Read-only wheel preview */}
                        <section className="spin-section">
                            <div className="wheel-preview-wrap">
                                <div className="wheel-preview" style={{ background: `conic-gradient(${conicStops})` }}>
                                    <div className="wheel-center">
                                        <Gift size={26} />
                                        <span>{eligibleMembers.length}</span>
                                    </div>
                                </div>
                                <div className="wheel-meta">
                                    <h2>Putaran Arisan Dikelola Pengurus</h2>
                                    <p>
                                        Untuk menjaga keadilan dan transparansi, pengundian roda arisan & reset siklus hanya dapat dilakukan melalui halaman Admin Arisan.
                                    </p>
                                    <Link to="/komunitas/arisan/admin" className="admin-cta-btn">
                                        <Shield size={16} />
                                        Buka Panel Admin Arisan
                                    </Link>
                                </div>
                            </div>
                        </section>

                        {/* Members List */}
                        <section className="members-section">
                            <div className="section-header">
                                <h2>Daftar Anggota ({totalMembers})</h2>
                            </div>
                            {members.length === 0 ? (
                                <div className="empty-state">
                                    <Users size={40} />
                                    <p>Belum ada data peserta arisan.</p>
                                </div>
                            ) : (
                                <div className="members-grid">
                                    {members.map((member) => (
                                        <div key={member.id} className={`member-card ${member.hasWon ? 'won' : ''}`}>
                                            <div className="member-avatar">
                                                {(member.name || '?').charAt(0).toUpperCase()}
                                            </div>
                                            <div className="member-info">
                                                <span className="member-name">{member.name}</span>
                                                <span className="member-blok">Blok {member.blok}</span>
                                            </div>
                                            {member.hasWon ? (
                                                <span className="won-badge">
                                                    <Trophy size={13} /> Sudah Dapat
                                                </span>
                                            ) : member.status === 'inactive' ? (
                                                <span className="inactive-badge">Nonaktif</span>
                                            ) : (
                                                <span className="eligible-badge">Eligible</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* History */}
                        {history.length > 0 && (
                            <section className="history-section">
                                <h2>Riwayat Pemenang</h2>
                                <div className="history-list">
                                    {history.map((item, idx) => (
                                        <div key={item.id || idx} className="history-item">
                                            <div className="history-date">
                                                <Calendar size={14} />
                                                {formatIndoDate(item.date)}
                                            </div>
                                            <div className="history-winner">
                                                <Trophy size={14} />
                                                <strong>{item.winner}</strong> (Blok {item.blok})
                                            </div>
                                            <div className="history-amount">
                                                {formatRupiah(item.amount || 0)}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default ArisanPage;
