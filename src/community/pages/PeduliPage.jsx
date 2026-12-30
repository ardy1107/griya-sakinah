/**
 * Griya Sakinah Peduli — Public Page
 * Resident case submissions & donation confirmations go into 'pending' status
 * and are displayed in totals only after admin verification.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCommunity } from '../contexts/CommunityContext';
import { formatIndoDate, formatRupiah } from '../../services/communityService';
import {
    ArrowLeft, Heart, Plus, X, Check, User, Users, Gift,
    Eye, EyeOff, Shield, Loader2, Clock
} from 'lucide-react';
import './PeduliPage.css';

const QUICK_AMOUNTS = [50000, 100000, 250000, 500000, 1000000];

const PeduliPage = () => {
    const { peduli, addPeduliCase, donateToPeduli, loading, dataSource } = useCommunity();
    const [showDonateModal, setShowDonateModal] = useState(false);
    const [showAddCaseModal, setShowAddCaseModal] = useState(false);
    const [selectedCase, setSelectedCase] = useState(null);
    const [expandedCase, setExpandedCase] = useState(null);
    const [feedback, setFeedback] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Donation Form State
    const [donorName, setDonorName] = useState('');
    const [donationAmount, setDonationAmount] = useState('');
    const [donationNotes, setDonationNotes] = useState('');
    const [isAnonymous, setIsAnonymous] = useState(false);

    // New Case Form State
    const [newCase, setNewCase] = useState({
        title: '',
        description: '',
        beneficiary: '',
        blok: '',
        targetAmount: ''
    });

    const cases = peduli.cases || [];
    const activeCases = cases.filter((c) => c.status === 'active');
    const completedCases = cases.filter((c) => c.status === 'completed' || c.status === 'closed');

    const handleDonate = async (e) => {
        e.preventDefault();
        if (!selectedCase || !donationAmount) return;
        setSubmitting(true);
        setErrorMsg('');
        try {
            await donateToPeduli(
                selectedCase.id,
                {
                    donor: isAnonymous ? 'Hamba Allah' : donorName,
                    amount: parseInt(donationAmount, 10),
                    anonymous: isAnonymous,
                    notes: donationNotes
                },
                { asAdmin: false }
            );
            setShowDonateModal(false);
            setDonorName('');
            setDonationAmount('');
            setDonationNotes('');
            setIsAnonymous(false);
            setSelectedCase(null);
            setFeedback('Konfirmasi donasi terkirim! Akan tampil pada total terkumpul setelah diverifikasi pengurus.');
            setTimeout(() => setFeedback(''), 6000);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal mengirim konfirmasi donasi.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleAddCase = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setErrorMsg('');
        try {
            await addPeduliCase(
                { ...newCase, targetAmount: parseInt(newCase.targetAmount, 10) },
                { asAdmin: false }
            );
            setShowAddCaseModal(false);
            setNewCase({ title: '', description: '', beneficiary: '', blok: '', targetAmount: '' });
            setFeedback('Usulan program berhasil dikirim! Pengurus akan meninjau sebelum dipublikasikan.');
            setTimeout(() => setFeedback(''), 6000);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal mengajukan program.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="peduli-page">
            <div className="peduli-inner">
                <header className="peduli-header">
                    <div className="header-left">
                        <Link to="/komunitas" className="back-button" aria-label="Kembali ke Komunitas">
                            <ArrowLeft size={20} />
                        </Link>
                        <div>
                            <h1>Griya Sakinah Peduli</h1>
                            <p>Program kepedulian sosial warga terverifikasi pengurus</p>
                        </div>
                    </div>
                    <Link to="/komunitas/peduli/admin" className="header-admin-link">
                        <Shield size={15} aria-hidden="true" />
                        <span>Kelola</span>
                    </Link>
                </header>

                {!loading && dataSource === 'local' && (
                    <div className="source-note">Mode lokal — jalankan migrasi database agar program & donasi sinkron ke semua warga.</div>
                )}

                {feedback && <div className="peduli-toast">{feedback}</div>}

                {/* Stats */}
                <div className="peduli-stats">
                    <div className="stat-card">
                        <Heart size={22} />
                        <div>
                            <span className="value">{formatRupiah(peduli.totalDonations || 0)}</span>
                            <span className="label">Terverifikasi</span>
                        </div>
                    </div>
                    <div className="stat-card">
                        <Users size={22} />
                        <div>
                            <span className="value">{activeCases.length}</span>
                            <span className="label">Program Aktif</span>
                        </div>
                    </div>
                    <div className="stat-card">
                        <Gift size={22} />
                        <div>
                            <span className="value">{completedCases.length}</span>
                            <span className="label">Terbantu</span>
                        </div>
                    </div>
                </div>

                {/* Add Case Button */}
                <div className="add-case-section">
                    <button
                        type="button"
                        className="add-case-btn"
                        onClick={() => { setErrorMsg(''); setShowAddCaseModal(true); }}
                    >
                        <Plus size={18} />
                        Ajukan Usulan Bantuan
                    </button>
                </div>

                {loading ? (
                    <div className="empty-state">
                        <Loader2 size={36} className="spin" />
                        <p>Memuat program kepedulian...</p>
                    </div>
                ) : (
                    <>
                        <section className="cases-section">
                            <h2>Program Aktif</h2>
                            {activeCases.length === 0 ? (
                                <div className="empty-state">
                                    <Heart size={42} />
                                    <p>Belum ada program bantuan aktif saat ini.</p>
                                </div>
                            ) : (
                                <div className="cases-grid">
                                    {activeCases.map((caseItem) => {
                                        const progress = caseItem.targetAmount > 0
                                            ? Math.min(((caseItem.collectedAmount || 0) / caseItem.targetAmount) * 100, 100)
                                            : 0;
                                        const isExpanded = expandedCase === caseItem.id;
                                        const verifiedDonors = caseItem.verifiedDonations || [];
                                        const pendingCount = (caseItem.donations || []).filter((d) => d.status === 'pending').length;

                                        return (
                                            <div key={caseItem.id} className="case-card">
                                                <div className="case-header">
                                                    <h3>{caseItem.title}</h3>
                                                    <span className="case-beneficiary">
                                                        {caseItem.beneficiary}{caseItem.blok ? ` — Blok ${caseItem.blok}` : ''}
                                                    </span>
                                                </div>
                                                <p className="case-description">{caseItem.description}</p>

                                                <div className="progress-section">
                                                    <div className="progress-bar">
                                                        <div className="progress-fill" style={{ width: `${progress}%` }} />
                                                    </div>
                                                    <div className="progress-info">
                                                        <span>
                                                            <strong className="collected">{formatRupiah(caseItem.collectedAmount || 0)}</strong>
                                                            {' '}dari {formatRupiah(caseItem.targetAmount)}
                                                        </span>
                                                        <span className="progress-percent">{Math.round(progress)}%</span>
                                                    </div>
                                                    {pendingCount > 0 && (
                                                        <div className="pending-donor-note">
                                                            <Clock size={12} /> {pendingCount} konfirmasi donasi menunggu verifikasi
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="case-actions">
                                                    <button
                                                        type="button"
                                                        className="donate-btn"
                                                        onClick={() => { setErrorMsg(''); setSelectedCase(caseItem); setShowDonateModal(true); }}
                                                    >
                                                        <Heart size={16} />
                                                        Konfirmasi Donasi
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="transparency-btn"
                                                        onClick={() => setExpandedCase(isExpanded ? null : caseItem.id)}
                                                    >
                                                        {isExpanded ? <EyeOff size={16} /> : <Eye size={16} />}
                                                        {isExpanded ? 'Tutup' : `Donatur (${verifiedDonors.length})`}
                                                    </button>
                                                </div>

                                                {isExpanded && (
                                                    <div className="donor-list">
                                                        <h4>Donatur Terverifikasi ({verifiedDonors.length})</h4>
                                                        {verifiedDonors.length === 0 ? (
                                                            <p className="no-donors">Belum ada donasi terverifikasi.</p>
                                                        ) : (
                                                            <ul>
                                                                {verifiedDonors.map((d) => (
                                                                    <li key={d.id}>
                                                                        <span className="donor-info">
                                                                            <User size={14} />
                                                                            {d.anonymous ? 'Hamba Allah' : d.donor}
                                                                        </span>
                                                                        <span className="donor-amount">{formatRupiah(d.amount)}</span>
                                                                        <span className="donor-date">{formatIndoDate(d.date)}</span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>

                        {completedCases.length > 0 && (
                            <section className="cases-section completed">
                                <h2>Sudah Terbantu</h2>
                                <div className="cases-grid">
                                    {completedCases.map((caseItem) => (
                                        <div key={caseItem.id} className="case-card completed">
                                            <div className="case-header">
                                                <h3>{caseItem.title}</h3>
                                                <span className="completed-badge">Selesai</span>
                                            </div>
                                            <p className="case-beneficiary">{caseItem.beneficiary}</p>
                                            <p className="case-total">Total terverifikasi: {formatRupiah(caseItem.collectedAmount || 0)}</p>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}
                    </>
                )}
            </div>

            {/* Donate Modal */}
            {showDonateModal && selectedCase && (
                <div className="modal-overlay" onClick={() => setShowDonateModal(false)}>
                    <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Konfirmasi Donasi — {selectedCase.beneficiary}</h2>
                            <button type="button" className="modal-close" onClick={() => setShowDonateModal(false)} aria-label="Tutup">
                                <X size={20} />
                            </button>
                        </div>
                        <p className="modal-hint">Donasi akan dicatat sebagai menunggu verifikasi hingga pengurus mengonfirmasi dana masuk.</p>
                        <form onSubmit={handleDonate} className="donate-form">
                            <div className="form-group">
                                <label>Nama Donatur</label>
                                <input
                                    type="text"
                                    value={donorName}
                                    onChange={(e) => setDonorName(e.target.value)}
                                    placeholder="Nama Anda"
                                    disabled={isAnonymous}
                                    required={!isAnonymous}
                                />
                                <label className="anonymous-check">
                                    <input
                                        type="checkbox"
                                        checked={isAnonymous}
                                        onChange={(e) => setIsAnonymous(e.target.checked)}
                                    />
                                    Donasi sebagai Hamba Allah (anonim)
                                </label>
                            </div>
                            <div className="form-group">
                                <label>Jumlah Donasi (Rp)</label>
                                <div className="quick-amounts">
                                    {QUICK_AMOUNTS.map((amt) => (
                                        <button
                                            key={amt}
                                            type="button"
                                            className={donationAmount === String(amt) ? 'active' : ''}
                                            onClick={() => setDonationAmount(String(amt))}
                                        >
                                            {formatRupiah(amt)}
                                        </button>
                                    ))}
                                </div>
                                <input
                                    type="number"
                                    value={donationAmount}
                                    onChange={(e) => setDonationAmount(e.target.value)}
                                    placeholder="Atau masukkan nominal lain"
                                    min="1000"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Catatan / Bukti Transfer (Opsional)</label>
                                <input
                                    type="text"
                                    value={donationNotes}
                                    onChange={(e) => setDonationNotes(e.target.value)}
                                    placeholder="Contoh: Transfer BSI a.n. Budi"
                                />
                            </div>
                            {errorMsg && <div className="form-error">{errorMsg}</div>}
                            <div className="modal-actions">
                                <button type="button" className="btn-cancel" onClick={() => setShowDonateModal(false)}>Batal</button>
                                <button type="submit" className="btn-donate" disabled={submitting}>
                                    <Heart size={16} />
                                    {submitting ? 'Mengirim...' : `Kirim ${donationAmount ? formatRupiah(parseInt(donationAmount, 10)) : ''}`}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Add Case Modal */}
            {showAddCaseModal && (
                <div className="modal-overlay" onClick={() => setShowAddCaseModal(false)}>
                    <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Ajukan Usulan Bantuan</h2>
                            <button type="button" className="modal-close" onClick={() => setShowAddCaseModal(false)} aria-label="Tutup">
                                <X size={20} />
                            </button>
                        </div>
                        <p className="modal-hint">Usulan akan ditinjau pengurus terlebih dahulu sebelum ditampilkan ke warga.</p>
                        <form onSubmit={handleAddCase} className="case-form">
                            <div className="form-group">
                                <label>Judul Program</label>
                                <input
                                    type="text"
                                    value={newCase.title}
                                    onChange={(e) => setNewCase({ ...newCase, title: e.target.value })}
                                    placeholder="Contoh: Bantuan Kesehatan Warga"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Nama Penerima</label>
                                <input
                                    type="text"
                                    value={newCase.beneficiary}
                                    onChange={(e) => setNewCase({ ...newCase, beneficiary: e.target.value })}
                                    placeholder="Nama warga yang membutuhkan"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Blok</label>
                                <input
                                    type="text"
                                    value={newCase.blok}
                                    onChange={(e) => setNewCase({ ...newCase, blok: e.target.value })}
                                    placeholder="Contoh: A-12, B-5"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Deskripsi</label>
                                <textarea
                                    value={newCase.description}
                                    onChange={(e) => setNewCase({ ...newCase, description: e.target.value })}
                                    placeholder="Jelaskan kondisi dan kebutuhan bantuan"
                                    rows={3}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Target Dana (Rp)</label>
                                <input
                                    type="number"
                                    value={newCase.targetAmount}
                                    onChange={(e) => setNewCase({ ...newCase, targetAmount: e.target.value })}
                                    placeholder="Contoh: 2000000"
                                    min="100000"
                                    required
                                />
                            </div>
                            {errorMsg && <div className="form-error">{errorMsg}</div>}
                            <div className="modal-actions">
                                <button type="button" className="btn-cancel" onClick={() => setShowAddCaseModal(false)}>Batal</button>
                                <button type="submit" className="btn-submit" disabled={submitting}>
                                    <Check size={16} />
                                    {submitting ? 'Mengirim...' : 'Kirim Usulan'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PeduliPage;
