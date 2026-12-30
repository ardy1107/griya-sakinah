/**
 * Peduli Admin Management
 * Protected via Portal Admin / Superadmin SSO (no hardcoded password)
 * Supports approving pending cases & verifying pending donations.
 */
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCommunity } from '../contexts/CommunityContext';
import { getAuthorizedCommunityAdmin } from '../utils/communityAuth';
import { formatRupiah } from '../../services/communityService';
import {
    ArrowLeft, Heart, Plus, Check, X, Users, DollarSign,
    Shield, CheckCircle, Clock, Loader2, LogIn
} from 'lucide-react';
import './PeduliAdmin.css';

const PeduliAdmin = () => {
    const {
        peduli,
        addPeduliCase,
        donateToPeduli,
        closePeduliCase,
        updatePeduliCaseStatus,
        updatePeduliDonationStatus
    } = useCommunity();

    const [authChecked, setAuthChecked] = useState(false);
    const [adminUser, setAdminUser] = useState(null);
    const [errorMsg, setErrorMsg] = useState('');

    const [showAddModal, setShowAddModal] = useState(false);
    const [showDonateModal, setShowDonateModal] = useState(false);
    const [selectedCase, setSelectedCase] = useState(null);
    const [newCase, setNewCase] = useState({
        title: '', description: '', beneficiary: '', blok: '', targetAmount: ''
    });
    const [donation, setDonation] = useState({ donor: '', amount: '', anonymous: false, notes: '' });

    useEffect(() => {
        let mounted = true;
        getAuthorizedCommunityAdmin('peduli').then((user) => {
            if (!mounted) return;
            setAdminUser(user);
            setAuthChecked(true);
        });
        return () => { mounted = false; };
    }, []);

    const cases = peduli.cases || [];
    const pendingCases = cases.filter((c) => c.status === 'pending');
    const activeCases = cases.filter((c) => c.status === 'active');
    const completedCases = cases.filter((c) => c.status === 'completed' || c.status === 'closed');
    const pendingDonations = cases.flatMap((c) =>
        (c.donations || [])
            .filter((d) => d.status === 'pending')
            .map((d) => ({ ...d, caseTitle: c.title, caseId: c.id }))
    );

    const getProgress = (collected, target) => (target > 0 ? Math.min((collected / target) * 100, 100) : 0);

    const handleAddCase = async (e) => {
        e.preventDefault();
        try {
            setErrorMsg('');
            await addPeduliCase(
                { ...newCase, targetAmount: parseInt(newCase.targetAmount, 10), createdBy: adminUser?.name || 'Admin' },
                { asAdmin: true }
            );
            setNewCase({ title: '', description: '', beneficiary: '', blok: '', targetAmount: '' });
            setShowAddModal(false);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal membuat program.');
        }
    };

    const handleDonate = async (e) => {
        e.preventDefault();
        try {
            setErrorMsg('');
            await donateToPeduli(
                selectedCase.id,
                {
                    donor: donation.anonymous ? 'Hamba Allah' : donation.donor,
                    amount: parseInt(donation.amount, 10),
                    anonymous: donation.anonymous,
                    notes: donation.notes
                },
                { asAdmin: true }
            );
            setDonation({ donor: '', amount: '', anonymous: false, notes: '' });
            setShowDonateModal(false);
            setSelectedCase(null);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal mencatat donasi.');
        }
    };

    const handleClose = async (caseItem) => {
        if (!window.confirm(`Yakin ingin menutup program "${caseItem.title}"?`)) return;
        try {
            await closePeduliCase(caseItem.id);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menutup program.');
        }
    };

    const handleCaseStatus = async (caseId, status) => {
        try {
            await updatePeduliCaseStatus(caseId, status);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal memperbarui status program.');
        }
    };

    const handleDonationStatus = async (caseId, donationId, status) => {
        try {
            await updatePeduliDonationStatus(caseId, donationId, status);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal memverifikasi donasi.');
        }
    };

    if (!authChecked) {
        return (
            <div className="peduli-login">
                <div className="login-card">
                    <Loader2 size={36} className="spin" />
                    <p>Memeriksa akses pengurus...</p>
                </div>
            </div>
        );
    }

    if (!adminUser) {
        return (
            <div className="peduli-login">
                <div className="login-card">
                    <div className="login-icon"><Shield size={44} /></div>
                    <h1>Akses Admin Peduli</h1>
                    <p>Silakan masuk melalui Portal Admin Griya Sakinah menggunakan akun pengurus (Super Admin atau Admin Peduli).</p>
                    <Link to="/admin" className="login-button" style={{ textDecoration: 'none', justifyContent: 'center' }}>
                        <LogIn size={18} /> Masuk ke Portal Admin
                    </Link>
                    <Link to="/komunitas/peduli" className="back-link">
                        <ArrowLeft size={16} /> Kembali ke Peduli
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="peduli-admin">
            <header className="admin-header">
                <div className="header-left">
                    <Link to="/komunitas/peduli" className="back-btn"><ArrowLeft size={20} /></Link>
                    <div>
                        <h1>Admin Peduli</h1>
                        <p>Griya Sakinah Peduli — Verifikasi & Pengelolaan</p>
                    </div>
                </div>
                <div className="header-actions" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <Link to="/admin/dashboard" style={{
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '8px 14px', background: '#065f46',
                        borderRadius: '8px', color: 'white', textDecoration: 'none',
                        fontSize: '13px', fontWeight: 600
                    }}>
                        Admin Portal
                    </Link>
                    <button className="add-btn" onClick={() => setShowAddModal(true)}>
                        <Plus size={18} /> Buat Program
                    </button>
                </div>
            </header>

            {errorMsg && (
                <div className="auth-error" style={{ maxWidth: 1100, margin: '0 auto 14px', justifyContent: 'center' }}>
                    {errorMsg}
                </div>
            )}

            <div className="admin-stats">
                <div className="stat-card rose">
                    <Heart size={24} />
                    <div>
                        <span className="value">{peduli.totalCases || 0}</span>
                        <span className="label">Total Program</span>
                    </div>
                </div>
                <div className="stat-card emerald">
                    <DollarSign size={24} />
                    <div>
                        <span className="value">{formatRupiah(peduli.totalDonations || 0)}</span>
                        <span className="label">Terverifikasi</span>
                    </div>
                </div>
                <div className="stat-card blue">
                    <Clock size={24} />
                    <div>
                        <span className="value">{pendingCases.length + pendingDonations.length}</span>
                        <span className="label">Perlu Verifikasi</span>
                    </div>
                </div>
                <div className="stat-card gold">
                    <CheckCircle size={24} />
                    <div>
                        <span className="value">{completedCases.length}</span>
                        <span className="label">Selesai</span>
                    </div>
                </div>
            </div>

            {/* Pending Donations */}
            {pendingDonations.length > 0 && (
                <section className="cases-section">
                    <h2>Donasi Menunggu Verifikasi ({pendingDonations.length})</h2>
                    <div className="completed-list">
                        {pendingDonations.map((d) => (
                            <div key={d.id} className="completed-item" style={{ flexWrap: 'wrap', gap: 12 }}>
                                <div className="completed-info">
                                    <h4>{d.anonymous ? 'Hamba Allah' : d.donor} — {formatRupiah(d.amount)}</h4>
                                    <span>{d.caseTitle}{d.notes ? ` · ${d.notes}` : ''}</span>
                                </div>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <button className="action-btn donate" onClick={() => handleDonationStatus(d.caseId, d.id, 'verified')}>
                                        <Check size={14} /> Verifikasi
                                    </button>
                                    <button className="action-btn close" onClick={() => handleDonationStatus(d.caseId, d.id, 'rejected')}>
                                        <X size={14} /> Tolak
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Pending Cases */}
            {pendingCases.length > 0 && (
                <section className="cases-section">
                    <h2>Usulan Program Menunggu Persetujuan ({pendingCases.length})</h2>
                    <div className="cases-grid">
                        {pendingCases.map((c) => (
                            <div key={c.id} className="case-card">
                                <div className="case-header">
                                    <h3>{c.title}</h3>
                                    <span className="status-badge">Pending</span>
                                </div>
                                <p className="case-beneficiary"><Users size={14} /> {c.beneficiary} {c.blok ? `(Blok ${c.blok})` : ''}</p>
                                <p className="case-description">{c.description}</p>
                                <p style={{ fontSize: 13, marginBottom: 12 }}>Target: <strong>{formatRupiah(c.targetAmount)}</strong></p>
                                <div className="case-actions">
                                    <button className="action-btn donate" onClick={() => handleCaseStatus(c.id, 'active')}>
                                        <Check size={16} /> Setujui
                                    </button>
                                    <button className="action-btn close" onClick={() => handleCaseStatus(c.id, 'rejected')}>
                                        <X size={16} /> Tolak
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Active Cases */}
            <section className="cases-section">
                <h2>Program Aktif ({activeCases.length})</h2>
                {activeCases.length === 0 ? (
                    <div className="empty-state">
                        <Heart size={48} />
                        <p>Tidak ada program aktif</p>
                    </div>
                ) : (
                    <div className="cases-grid">
                        {activeCases.map((caseItem) => {
                            const verified = caseItem.verifiedDonations || [];
                            return (
                                <div key={caseItem.id} className="case-card">
                                    <div className="case-header">
                                        <h3>{caseItem.title}</h3>
                                        <span className="status-badge active">Aktif</span>
                                    </div>
                                    <p className="case-beneficiary">
                                        <Users size={14} /> {caseItem.beneficiary} {caseItem.blok && `(Blok ${caseItem.blok})`}
                                    </p>
                                    <p className="case-description">{caseItem.description}</p>
                                    <div className="progress-section">
                                        <div className="progress-header">
                                            <span>Terverifikasi</span>
                                            <span>{formatRupiah(caseItem.collectedAmount)} / {formatRupiah(caseItem.targetAmount)}</span>
                                        </div>
                                        <div className="progress-bar">
                                            <div className="progress-fill" style={{ width: `${getProgress(caseItem.collectedAmount, caseItem.targetAmount)}%` }} />
                                        </div>
                                        <span className="progress-percent">{Math.round(getProgress(caseItem.collectedAmount, caseItem.targetAmount))}%</span>
                                    </div>
                                    <div className="case-donations">
                                        <h4>Donatur Terverifikasi ({verified.length})</h4>
                                        <div className="donations-list">
                                            {verified.slice(0, 3).map((d) => (
                                                <div key={d.id} className="donation-item">
                                                    <span>{d.donor}</span>
                                                    <span>{formatRupiah(d.amount)}</span>
                                                </div>
                                            ))}
                                            {verified.length > 3 && <span className="more-donors">+{verified.length - 3} lainnya</span>}
                                        </div>
                                    </div>
                                    <div className="case-actions">
                                        <button className="action-btn donate" onClick={() => { setSelectedCase(caseItem); setShowDonateModal(true); }}>
                                            <DollarSign size={16} /> Input Donasi
                                        </button>
                                        <button className="action-btn close" onClick={() => handleClose(caseItem)}>
                                            <Check size={16} /> Tutup
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {completedCases.length > 0 && (
                <section className="cases-section completed">
                    <h2>Program Selesai ({completedCases.length})</h2>
                    <div className="completed-list">
                        {completedCases.map((caseItem) => (
                            <div key={caseItem.id} className="completed-item">
                                <div className="completed-info">
                                    <h4>{caseItem.title}</h4>
                                    <span>{caseItem.beneficiary}</span>
                                </div>
                                <div className="completed-amount">
                                    <span>{formatRupiah(caseItem.collectedAmount)}</span>
                                    <span className="status-badge completed">Selesai</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {showAddModal && (
                <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Buat Program Baru</h2>
                            <button className="close-btn" onClick={() => setShowAddModal(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleAddCase} className="modal-form">
                            <div className="form-group">
                                <label>Judul Program</label>
                                <input type="text" value={newCase.title} onChange={(e) => setNewCase({ ...newCase, title: e.target.value })} required />
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label>Penerima Manfaat</label>
                                    <input type="text" value={newCase.beneficiary} onChange={(e) => setNewCase({ ...newCase, beneficiary: e.target.value })} required />
                                </div>
                                <div className="form-group">
                                    <label>Blok</label>
                                    <input type="text" value={newCase.blok} onChange={(e) => setNewCase({ ...newCase, blok: e.target.value })} placeholder="A-12 / B-5" />
                                </div>
                            </div>
                            <div className="form-group">
                                <label>Deskripsi</label>
                                <textarea value={newCase.description} onChange={(e) => setNewCase({ ...newCase, description: e.target.value })} rows="3" />
                            </div>
                            <div className="form-group">
                                <label>Target Dana (Rp)</label>
                                <input type="number" min="1000" value={newCase.targetAmount} onChange={(e) => setNewCase({ ...newCase, targetAmount: e.target.value })} required />
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="cancel-btn" onClick={() => setShowAddModal(false)}>Batal</button>
                                <button type="submit" className="submit-btn"><Plus size={18} /> Buat Program</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showDonateModal && selectedCase && (
                <div className="modal-overlay" onClick={() => setShowDonateModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Input Donasi Terverifikasi</h2>
                            <button className="close-btn" onClick={() => setShowDonateModal(false)}><X size={20} /></button>
                        </div>
                        <div className="case-info">
                            <p><strong>{selectedCase.title}</strong></p>
                            <p>Untuk: {selectedCase.beneficiary}</p>
                        </div>
                        <form onSubmit={handleDonate} className="modal-form">
                            <div className="form-group">
                                <label>Nama Donatur</label>
                                <input type="text" value={donation.donor} onChange={(e) => setDonation({ ...donation, donor: e.target.value })} disabled={donation.anonymous} required={!donation.anonymous} />
                            </div>
                            <div className="form-group checkbox-group">
                                <label>
                                    <input type="checkbox" checked={donation.anonymous} onChange={(e) => setDonation({ ...donation, anonymous: e.target.checked })} />
                                    <span>Donasi sebagai Hamba Allah (Anonim)</span>
                                </label>
                            </div>
                            <div className="form-group">
                                <label>Jumlah Donasi (Rp)</label>
                                <input type="number" min="1000" value={donation.amount} onChange={(e) => setDonation({ ...donation, amount: e.target.value })} required />
                            </div>
                            <div className="form-group">
                                <label>Catatan (Opsional)</label>
                                <input type="text" value={donation.notes} onChange={(e) => setDonation({ ...donation, notes: e.target.value })} />
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="cancel-btn" onClick={() => setShowDonateModal(false)}>Batal</button>
                                <button type="submit" className="submit-btn"><Heart size={18} /> Catat Terverifikasi</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PeduliAdmin;
