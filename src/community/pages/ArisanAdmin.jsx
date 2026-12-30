/**
 * Arisan Admin Management System
 * Protected via Portal Admin / Superadmin SSO (no hardcoded password)
 * Spin wheel angle is mathematically synced to the selected winner and always spins forward.
 */
import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useCommunity } from '../contexts/CommunityContext';
import { getAuthorizedCommunityAdmin } from '../utils/communityAuth';
import { formatIndoDate, formatRupiah } from '../../services/communityService';
import {
    ArrowLeft, Users, Trophy, Settings, Plus, Trash2, Edit2, X,
    RefreshCw, Gift, Calendar, DollarSign, History, Shield, Save,
    CheckCircle, Loader2, LogIn, Video, Download
} from 'lucide-react';
import './ArisanAdmin.css';

const WHEEL_COLORS = ['#065f46', '#0369a1', '#b45309', '#0f766e', '#1d4ed8', '#92400e', '#047857', '#ca8a04'];

const ArisanWheelSvg = ({ members, rotation, durationSec, isSpinning }) => {
    const count = members.length;
    if (count === 0) {
        return (
            <div style={{
                width: 280, height: 280, borderRadius: '50%',
                border: '4px dashed #475569', display: 'flex',
                alignItems: 'center', justifyContent: 'center', color: '#94a3b8'
            }}>
                Tidak ada peserta eligible
            </div>
        );
    }

    const size = 280;
    const cx = size / 2;
    const cy = size / 2;
    const r = 132;
    const sliceAngle = 360 / count;

    const slices = members.map((member, idx) => {
        const startDeg = idx * sliceAngle - 90;
        const endDeg = startDeg + sliceAngle;
        const startRad = (startDeg * Math.PI) / 180;
        const endRad = (endDeg * Math.PI) / 180;
        const x1 = cx + r * Math.cos(startRad);
        const y1 = cy + r * Math.sin(startRad);
        const x2 = cx + r * Math.cos(endRad);
        const y2 = cy + r * Math.sin(endRad);
        const largeArc = sliceAngle > 180 ? 1 : 0;
        const d = count === 1
            ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
            : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;

        const midDeg = startDeg + sliceAngle / 2;
        const label = member.name.length > 13 ? `${member.name.slice(0, 12)}…` : member.name;

        return { id: member.id, d, color: WHEEL_COLORS[idx % WHEEL_COLORS.length], midDeg, label };
    });

    return (
        <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
            <div style={{
                position: 'absolute', top: -10, left: '50%', transform: 'translateX(-50%)',
                zIndex: 10, fontSize: 24, color: '#fbbf24', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))'
            }}>
                ▼
            </div>
            <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                style={{
                    transform: `rotate(${rotation}deg)`,
                    transition: isSpinning ? `transform ${durationSec}s cubic-bezier(0.15, 0.72, 0.14, 0.99)` : 'none',
                    borderRadius: '50%',
                    boxShadow: '0 10px 30px rgba(0,0,0,0.35)'
                }}
            >
                {slices.map((s) => (
                    <g key={s.id}>
                        <path d={s.d} fill={s.color} stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
                        <text
                            x={cx + r * 0.62}
                            y={cy}
                            fill="#fff"
                            fontSize={count > 12 ? '9' : '11'}
                            fontWeight="700"
                            textAnchor="middle"
                            dominantBaseline="middle"
                            transform={`rotate(${s.midDeg}, ${cx}, ${cy})`}
                        >
                            {s.label}
                        </text>
                    </g>
                ))}
                <circle cx={cx} cy={cy} r={26} fill="#0f172a" stroke="#fff" strokeWidth="3" />
            </svg>
        </div>
    );
};

const ArisanAdmin = () => {
    const {
        arisan,
        spinArisan,
        addArisanMember,
        updateArisanMember,
        removeArisanMember,
        recordArisanPayment,
        updateArisanSettings,
        resetArisan
    } = useCommunity();

    const [authChecked, setAuthChecked] = useState(false);
    const [adminUser, setAdminUser] = useState(null);

    const [activeTab, setActiveTab] = useState('members');
    const [showAddModal, setShowAddModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const [selectedMember, setSelectedMember] = useState(null);

    const [isSpinning, setIsSpinning] = useState(false);
    const [rotation, setRotation] = useState(0);
    const [winner, setWinner] = useState(null);
    const [spinDuration, setSpinDuration] = useState(8);
    const [spinSnapshot, setSpinSnapshot] = useState([]);
    const [errorMsg, setErrorMsg] = useState('');

    // Recording
    const [isRecording, setIsRecording] = useState(false);
    const [recordedVideoUrl, setRecordedVideoUrl] = useState(null);
    const mediaRecorderRef = useRef(null);
    const recordedChunksRef = useRef([]);

    // Forms
    const [newMember, setNewMember] = useState({ name: '', blok: '', phone: '' });
    const [editMember, setEditMember] = useState({});
    const [paymentForm, setPaymentForm] = useState({ period: '', amount: '' });
    const [settingsForm, setSettingsForm] = useState({ name: '', amount: 100000, period: 'monthly' });

    useEffect(() => {
        let mounted = true;
        getAuthorizedCommunityAdmin('arisan').then((user) => {
            if (!mounted) return;
            setAdminUser(user);
            setAuthChecked(true);
        });
        return () => { mounted = false; };
    }, []);

    useEffect(() => {
        if (arisan) {
            setSettingsForm({
                name: arisan.name || 'Arisan Warga Griya Sakinah',
                amount: arisan.amount || 100000,
                period: arisan.period || 'monthly'
            });
        }
    }, [arisan]);

    const members = arisan.members || [];
    const eligibleMembers = members.filter((m) => m.status !== 'inactive' && !m.hasWon);
    const totalMembers = members.length;
    const totalPot = (Number(arisan.amount) || 0) * totalMembers;
    const wonMembers = members.filter((m) => m.hasWon);
    const displayWheelMembers = isSpinning && spinSnapshot.length > 0 ? spinSnapshot : eligibleMembers;

    const getCurrentPeriod = () => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    };

    const startRecording = async () => {
        try {
            setErrorMsg('');
            setRecordedVideoUrl(null);
            recordedChunksRef.current = [];
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
                audio: false
            });
            const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
                ? 'video/webm;codecs=vp8'
                : 'video/webm';
            const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2500000 });
            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) recordedChunksRef.current.push(e.data);
            };
            recorder.onstop = () => {
                const blob = new Blob(recordedChunksRef.current, { type: mimeType });
                setRecordedVideoUrl(URL.createObjectURL(blob));
                setIsRecording(false);
                stream.getTracks().forEach((t) => t.stop());
            };
            mediaRecorderRef.current = recorder;
            recorder.start(1000);
            setIsRecording(true);
            return true;
        } catch {
            setErrorMsg('Tidak bisa merekam layar. Pastikan izin screen sharing diberikan.');
            return false;
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            mediaRecorderRef.current.stop();
        }
    };

    const downloadVideo = () => {
        if (!recordedVideoUrl) return;
        const a = document.createElement('a');
        a.href = recordedVideoUrl;
        a.download = `arisan-spin-${new Date().toISOString().slice(0, 10)}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const handleSpin = () => {
        if (isSpinning || eligibleMembers.length === 0) return;

        setErrorMsg('');
        const snapshot = [...eligibleMembers];
        const winnerIdx = Math.floor(Math.random() * snapshot.length);
        const chosenWinner = snapshot[winnerIdx];
        const sliceAngle = 360 / snapshot.length;

        // Top pointer sits at -90deg (same origin as SVG slice 0 start).
        // Align center of winnerIdx slice to the top pointer, always spinning forward.
        const targetMod = (360 - ((winnerIdx + 0.5) * sliceAngle)) % 360;
        const currentMod = ((rotation % 360) + 360) % 360;
        const deltaToTarget = (targetMod - currentMod + 360) % 360;
        const fullTurns = Math.max(5, spinDuration) * 360;
        const nextRotation = rotation + fullTurns + deltaToTarget;

        setSpinSnapshot(snapshot);
        setWinner(null);
        setIsSpinning(true);
        setRotation(nextRotation);

        setTimeout(async () => {
            try {
                const saved = await spinArisan(chosenWinner.id);
                setWinner(saved || chosenWinner);
            } catch (err) {
                setErrorMsg(err?.message || 'Gagal menyimpan pemenang arisan.');
            } finally {
                setIsSpinning(false);
                setSpinSnapshot([]);
                setTimeout(() => stopRecording(), 1500);
            }
        }, spinDuration * 1000);
    };

    const handleSpinWithRecord = async () => {
        const started = await startRecording();
        if (started) {
            setTimeout(() => handleSpin(), 400);
        }
    };

    const handleAddMember = async (e) => {
        e.preventDefault();
        if (!newMember.name || !newMember.blok) return;
        try {
            setErrorMsg('');
            await addArisanMember(newMember);
            setNewMember({ name: '', blok: '', phone: '' });
            setShowAddModal(false);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menambah anggota.');
        }
    };

    const handleEditMember = async (e) => {
        e.preventDefault();
        if (!editMember.name || !editMember.blok) return;
        try {
            setErrorMsg('');
            await updateArisanMember(selectedMember.id, editMember);
            setShowEditModal(false);
            setSelectedMember(null);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal memperbarui anggota.');
        }
    };

    const handleRemoveMember = async (member) => {
        if (!window.confirm(`Yakin ingin menghapus ${member.name} dari arisan?`)) return;
        try {
            setErrorMsg('');
            await removeArisanMember(member.id);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menghapus anggota.');
        }
    };

    const handlePayment = async (e) => {
        e.preventDefault();
        if (!paymentForm.period || !paymentForm.amount) return;
        try {
            setErrorMsg('');
            await recordArisanPayment(selectedMember.id, paymentForm.period, parseInt(paymentForm.amount, 10));
            setPaymentForm({ period: '', amount: '' });
            setShowPaymentModal(false);
            setSelectedMember(null);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal mencatat pembayaran.');
        }
    };

    const handleSaveSettings = async (e) => {
        e.preventDefault();
        try {
            setErrorMsg('');
            await updateArisanSettings(settingsForm);
            setShowSettingsModal(false);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menyimpan pengaturan.');
        }
    };

    const handleReset = async () => {
        if (!window.confirm('Yakin ingin reset arisan? Semua riwayat pemenang siklus ini akan dihapus.')) return;
        try {
            setErrorMsg('');
            await resetArisan();
            setWinner(null);
            setRotation(0);
            setRecordedVideoUrl(null);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal mereset arisan.');
        }
    };

    if (!authChecked) {
        return (
            <div className="arisan-login">
                <div className="login-card">
                    <Loader2 size={36} className="spin-icon" />
                    <p>Memeriksa akses pengurus...</p>
                </div>
            </div>
        );
    }

    if (!adminUser) {
        return (
            <div className="arisan-login">
                <div className="login-card">
                    <div className="login-icon">
                        <Shield size={44} />
                    </div>
                    <h1>Akses Admin Arisan</h1>
                    <p>Silakan masuk melalui Portal Admin Griya Sakinah menggunakan akun pengurus (Super Admin atau Admin Arisan).</p>
                    <Link to="/admin" className="login-button" style={{ textDecoration: 'none', justifyContent: 'center' }}>
                        <LogIn size={18} /> Masuk ke Portal Admin
                    </Link>
                    <Link to="/komunitas/arisan" className="back-link">
                        <ArrowLeft size={16} /> Kembali ke halaman publik
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="arisan-admin">
            <header className="admin-header">
                <div className="header-left">
                    <Link to="/komunitas/arisan" className="back-btn">
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <h1>Admin Arisan</h1>
                        <p>{arisan.name}</p>
                    </div>
                </div>
                <div className="header-actions">
                    <Link to="/admin/dashboard" className="admin-portal-btn" style={{
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '8px 14px', background: '#065f46',
                        borderRadius: '8px', color: 'white', textDecoration: 'none',
                        fontSize: '13px', fontWeight: 600
                    }}>
                        Admin Portal
                    </Link>
                    <button className="settings-btn" onClick={() => setShowSettingsModal(true)} aria-label="Pengaturan">
                        <Settings size={20} />
                    </button>
                </div>
            </header>

            {errorMsg && (
                <div className="auth-error" style={{ maxWidth: 1100, margin: '0 auto 14px', justifyContent: 'center' }}>
                    {errorMsg}
                </div>
            )}

            <div className="admin-stats">
                <div className="stat-card emerald">
                    <Users size={24} />
                    <div>
                        <span className="value">{totalMembers}</span>
                        <span className="label">Anggota</span>
                    </div>
                </div>
                <div className="stat-card blue">
                    <Gift size={24} />
                    <div>
                        <span className="value">{formatRupiah(totalPot)}</span>
                        <span className="label">Total Pot</span>
                    </div>
                </div>
                <div className="stat-card gold">
                    <Trophy size={24} />
                    <div>
                        <span className="value">{wonMembers.length}</span>
                        <span className="label">Sudah Menang</span>
                    </div>
                </div>
                <div className="stat-card purple">
                    <DollarSign size={24} />
                    <div>
                        <span className="value">{formatRupiah(arisan.amount)}</span>
                        <span className="label">Iuran/{arisan.period === 'weekly' ? 'Minggu' : 'Bulan'}</span>
                    </div>
                </div>
            </div>

            <div className="admin-tabs">
                <button className={`tab ${activeTab === 'members' ? 'active' : ''}`} onClick={() => setActiveTab('members')}>
                    <Users size={18} /> Anggota
                </button>
                <button className={`tab ${activeTab === 'spin' ? 'active' : ''}`} onClick={() => setActiveTab('spin')}>
                    <Gift size={18} /> Spin
                </button>
                <button className={`tab ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
                    <History size={18} /> Riwayat
                </button>
            </div>

            <div className="admin-content">
                {activeTab === 'members' && (
                    <div className="members-section">
                        <div className="section-header">
                            <h2>Daftar Anggota ({totalMembers})</h2>
                            <button className="add-btn" onClick={() => setShowAddModal(true)}>
                                <Plus size={18} /> Tambah
                            </button>
                        </div>

                        <div className="members-table">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Nama</th>
                                        <th>Blok</th>
                                        <th>Status</th>
                                        <th>Pembayaran</th>
                                        <th>Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {members.map((member) => (
                                        <tr key={member.id} className={member.hasWon ? 'won' : ''}>
                                            <td>
                                                <div className="member-name">
                                                    {member.name}
                                                    {member.hasWon && <Trophy size={14} className="trophy-icon" />}
                                                </div>
                                            </td>
                                            <td><span className="blok-badge">{member.blok}</span></td>
                                            <td>
                                                <span className={`status-badge ${member.hasWon ? 'won' : 'active'}`}>
                                                    {member.hasWon ? 'Sudah Menang' : member.status === 'inactive' ? 'Nonaktif' : 'Aktif'}
                                                </span>
                                            </td>
                                            <td><span className="payment-count">{member.payments?.length || 0} kali bayar</span></td>
                                            <td>
                                                <div className="action-buttons">
                                                    <button
                                                        className="action-btn payment"
                                                        onClick={() => {
                                                            setSelectedMember(member);
                                                            setPaymentForm({ period: getCurrentPeriod(), amount: arisan.amount });
                                                            setShowPaymentModal(true);
                                                        }}
                                                        title="Catat Pembayaran"
                                                    >
                                                        <DollarSign size={16} />
                                                    </button>
                                                    <button
                                                        className="action-btn edit"
                                                        onClick={() => {
                                                            setSelectedMember(member);
                                                            setEditMember({ name: member.name, blok: member.blok, phone: member.phone || '', status: member.status || 'active' });
                                                            setShowEditModal(true);
                                                        }}
                                                        title="Edit"
                                                    >
                                                        <Edit2 size={16} />
                                                    </button>
                                                    <button className="action-btn delete" onClick={() => handleRemoveMember(member)} title="Hapus">
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'spin' && (
                    <div className="spin-section">
                        <div className="spin-info">
                            <h3>Peserta Eligible: {eligibleMembers.length}</h3>
                            <p>{eligibleMembers.map((m) => m.name).join(', ') || 'Tidak ada peserta eligible'}</p>
                        </div>

                        <div className="duration-selector">
                            <label>Durasi Putar:</label>
                            <div className="duration-options">
                                {[5, 8, 12, 15].map((sec) => (
                                    <button
                                        key={sec}
                                        className={`duration-btn ${spinDuration === sec ? 'active' : ''}`}
                                        onClick={() => setSpinDuration(sec)}
                                        disabled={isSpinning}
                                    >
                                        {sec}s
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div style={{ margin: '24px 0' }}>
                            <ArisanWheelSvg
                                members={displayWheelMembers}
                                rotation={rotation}
                                durationSec={spinDuration}
                                isSpinning={isSpinning}
                            />
                        </div>

                        <div className="spin-actions">
                            <button
                                className={`spin-button ${isSpinning ? 'spinning' : ''}`}
                                onClick={handleSpin}
                                disabled={isSpinning || eligibleMembers.length === 0}
                            >
                                <RefreshCw size={20} className={isSpinning ? 'spin-icon' : ''} />
                                {isSpinning ? `Memutar ${spinDuration}s...` : 'PUTAR!'}
                            </button>
                            <button
                                className="settings-btn"
                                onClick={handleSpinWithRecord}
                                disabled={isSpinning || eligibleMembers.length === 0 || isRecording}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 14px' }}
                            >
                                <Video size={18} />
                                {isRecording ? 'Merekam...' : 'Putar + Rekam'}
                            </button>
                            <button className="reset-btn" onClick={handleReset} disabled={isSpinning}>
                                Reset Siklus
                            </button>
                        </div>

                        {recordedVideoUrl && !isSpinning && (
                            <div style={{ marginTop: 16, textAlign: 'center' }}>
                                <button className="add-btn" onClick={downloadVideo} style={{ margin: '0 auto' }}>
                                    <Download size={16} /> Download Video (.webm)
                                </button>
                            </div>
                        )}

                        {winner && (
                            <div className="winner-announcement">
                                <Trophy size={44} />
                                <h2>Selamat!</h2>
                                <p className="winner-name">{winner.name}</p>
                                <p className="winner-blok">Blok {winner.blok}</p>
                                <p className="winner-amount">Mendapat {formatRupiah(totalPot)}</p>
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'history' && (
                    <div className="history-section">
                        <h2>Riwayat Pemenang</h2>
                        {arisan.history?.length > 0 ? (
                            <div className="history-list">
                                {arisan.history.map((item, idx) => (
                                    <div key={item.id || idx} className="history-item">
                                        <div className="history-rank">#{idx + 1}</div>
                                        <div className="history-info">
                                            <span className="history-name">{item.winner}</span>
                                            <span className="history-blok">Blok {item.blok}</span>
                                        </div>
                                        <div className="history-meta">
                                            <span className="history-date">
                                                <Calendar size={14} /> {formatIndoDate(item.date)}
                                            </span>
                                            <span className="history-amount">{formatRupiah(item.amount || 0)}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="empty-state">
                                <History size={48} />
                                <p>Belum ada riwayat pemenang</p>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {showAddModal && (
                <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Tambah Anggota</h2>
                            <button className="close-btn" onClick={() => setShowAddModal(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleAddMember} className="modal-form">
                            <div className="form-group">
                                <label>Nama Lengkap</label>
                                <input type="text" value={newMember.name} onChange={(e) => setNewMember({ ...newMember, name: e.target.value })} placeholder="Masukkan nama" required />
                            </div>
                            <div className="form-group">
                                <label>Blok Rumah</label>
                                <input type="text" value={newMember.blok} onChange={(e) => setNewMember({ ...newMember, blok: e.target.value })} placeholder="Contoh: A-12 / B-5" required />
                            </div>
                            <div className="form-group">
                                <label>No. HP (Opsional)</label>
                                <input type="text" value={newMember.phone} onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })} placeholder="08xxxxxxxxxx" />
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="cancel-btn" onClick={() => setShowAddModal(false)}>Batal</button>
                                <button type="submit" className="submit-btn"><Plus size={18} /> Tambah</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showEditModal && (
                <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Edit Anggota</h2>
                            <button className="close-btn" onClick={() => setShowEditModal(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleEditMember} className="modal-form">
                            <div className="form-group">
                                <label>Nama Lengkap</label>
                                <input type="text" value={editMember.name || ''} onChange={(e) => setEditMember({ ...editMember, name: e.target.value })} required />
                            </div>
                            <div className="form-group">
                                <label>Blok Rumah</label>
                                <input type="text" value={editMember.blok || ''} onChange={(e) => setEditMember({ ...editMember, blok: e.target.value })} required />
                            </div>
                            <div className="form-group">
                                <label>No. HP</label>
                                <input type="text" value={editMember.phone || ''} onChange={(e) => setEditMember({ ...editMember, phone: e.target.value })} />
                            </div>
                            <div className="form-group">
                                <label>Status</label>
                                <select value={editMember.status || 'active'} onChange={(e) => setEditMember({ ...editMember, status: e.target.value })}>
                                    <option value="active">Aktif</option>
                                    <option value="inactive">Nonaktif</option>
                                </select>
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="cancel-btn" onClick={() => setShowEditModal(false)}>Batal</button>
                                <button type="submit" className="submit-btn"><Save size={18} /> Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showPaymentModal && (
                <div className="modal-overlay" onClick={() => setShowPaymentModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Catat Pembayaran</h2>
                            <button className="close-btn" onClick={() => setShowPaymentModal(false)}><X size={20} /></button>
                        </div>
                        <div className="payment-info">
                            <p>Anggota: <strong>{selectedMember?.name}</strong></p>
                            <p>Blok: <strong>{selectedMember?.blok}</strong></p>
                        </div>
                        <form onSubmit={handlePayment} className="modal-form">
                            <div className="form-group">
                                <label>Periode (YYYY-MM)</label>
                                <input type="month" value={paymentForm.period} onChange={(e) => setPaymentForm({ ...paymentForm, period: e.target.value })} required />
                            </div>
                            <div className="form-group">
                                <label>Jumlah Iuran</label>
                                <input type="number" min="1000" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} required />
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="cancel-btn" onClick={() => setShowPaymentModal(false)}>Batal</button>
                                <button type="submit" className="submit-btn"><CheckCircle size={18} /> Catat</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showSettingsModal && (
                <div className="modal-overlay" onClick={() => setShowSettingsModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Pengaturan Arisan</h2>
                            <button className="close-btn" onClick={() => setShowSettingsModal(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleSaveSettings} className="modal-form">
                            <div className="form-group">
                                <label>Nama Arisan</label>
                                <input type="text" value={settingsForm.name} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} required />
                            </div>
                            <div className="form-group">
                                <label>Iuran per Periode (Rp)</label>
                                <input type="number" min="0" value={settingsForm.amount} onChange={(e) => setSettingsForm({ ...settingsForm, amount: parseInt(e.target.value, 10) || 0 })} required />
                            </div>
                            <div className="form-group">
                                <label>Periode</label>
                                <select value={settingsForm.period} onChange={(e) => setSettingsForm({ ...settingsForm, period: e.target.value })}>
                                    <option value="weekly">Mingguan</option>
                                    <option value="monthly">Bulanan</option>
                                </select>
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="cancel-btn" onClick={() => setShowSettingsModal(false)}>Batal</button>
                                <button type="submit" className="submit-btn"><Save size={18} /> Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ArisanAdmin;
