/**
 * Takjil Admin - Edit Schedule + Completion Tracker
 * All data stored in Supabase (Musholla instance)
 * Protected via Portal Admin / Superadmin SSO (no hardcoded password)
 */
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowLeft, Shield, CheckCircle, XCircle, BarChart3,
    Save, X, Edit2, Loader2, RefreshCw, Share2, Copy, Check, LogIn
} from 'lucide-react';
import { fetchTakjilSchedule, toggleTakjilSlotDone, updateTakjilSlotDonor } from '../../services/communityService';
import { getAuthorizedCommunityAdmin } from '../utils/communityAuth';
import './TakjilAdmin.css';

const COLS = ['nasi1', 'nasi2', 'takjil', 'minuman'];
const COL_LABELS = { nasi1: '🍱 Nasi 1', nasi2: '🍱 Nasi 2', takjil: '🧁 Takjil', minuman: '🥤 Minuman' };

const TakjilAdmin = () => {
    const [authChecked, setAuthChecked] = useState(false);
    const [adminUser, setAdminUser] = useState(null);
    const [schedule, setSchedule] = useState([]);
    const [years, setYears] = useState([2026]);
    const [selectedYear, setSelectedYear] = useState(2026);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(null);
    const [editCell, setEditCell] = useState(null);
    const [editNama, setEditNama] = useState('');
    const [editBlok, setEditBlok] = useState('');
    const [copied, setCopied] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        let mounted = true;
        getAuthorizedCommunityAdmin('takjil').then((user) => {
            if (!mounted) return;
            setAdminUser(user);
            setAuthChecked(true);
        });
        return () => { mounted = false; };
    }, []);

    useEffect(() => {
        if (adminUser) loadSchedule();
    }, [adminUser]);

    async function loadSchedule() {
        setLoading(true);
        setErrorMsg('');
        const res = await fetchTakjilSchedule();
        if (res.source === 'supabase') {
            setSchedule(res.data);
            setYears(res.years);
            setSelectedYear((prev) => (res.years.includes(prev) ? prev : res.years[0]));
        } else {
            setErrorMsg(res.error || 'Database Musholla belum terhubung.');
        }
        setLoading(false);
    }

    const visibleRows = schedule.filter((row) => (Number(row.tahun) || 2026) === selectedYear);

    const toggleDone = async (row, col) => {
        const field = `${col}_done`;
        const newVal = !row[field];
        const key = `${row.id}-${col}`;
        setSaving(key);
        setErrorMsg('');
        try {
            await toggleTakjilSlotDone(row.id, col, newVal);
            setSchedule((prev) => prev.map((r) => (r.id === row.id ? { ...r, [field]: newVal } : r)));
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal memperbarui status.');
        } finally {
            setSaving(null);
        }
    };

    const startEdit = (row, col) => {
        setEditCell({ id: row.id, col });
        setEditNama(row[`${col}_nama`] || '');
        setEditBlok(row[`${col}_blok`] || '');
    };

    const cancelEdit = () => {
        setEditCell(null);
        setEditNama('');
        setEditBlok('');
    };

    const saveEdit = async () => {
        if (!editCell) return;
        const { id, col } = editCell;
        const key = `${id}-edit`;
        setSaving(key);
        setErrorMsg('');
        try {
            await updateTakjilSlotDonor(id, col, editNama, editBlok);
            setSchedule((prev) => prev.map((r) =>
                r.id === id
                    ? { ...r, [`${col}_nama`]: editNama.trim() || null, [`${col}_blok`]: editBlok.trim() || null }
                    : r
            ));
            cancelEdit();
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menyimpan perubahan.');
        } finally {
            setSaving(null);
        }
    };

    const handleShareLink = () => {
        const url = `${window.location.origin}/komunitas/takjil`;
        navigator.clipboard.writeText(url).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    const totalCells = visibleRows.reduce((count, row) => {
        COLS.forEach((col) => { if (row[`${col}_nama`]) count++; });
        return count;
    }, 0);
    const completedCount = visibleRows.reduce((count, row) => {
        COLS.forEach((col) => { if (row[`${col}_done`] && row[`${col}_nama`]) count++; });
        return count;
    }, 0);
    const percentage = totalCells > 0 ? Math.round((completedCount / totalCells) * 100) : 0;

    if (!authChecked) {
        return (
            <div className="takjil-admin">
                <div className="loading-state">
                    <Loader2 size={36} className="spin" />
                    <p>Memeriksa akses pengurus...</p>
                </div>
            </div>
        );
    }

    if (!adminUser) {
        return (
            <div className="takjil-login">
                <div className="login-card">
                    <div className="login-icon">
                        <Shield size={44} />
                    </div>
                    <h1>Akses Admin Takjil</h1>
                    <p>Silakan masuk melalui Portal Admin Griya Sakinah menggunakan akun pengurus (Super Admin, Admin Takjil, atau Admin Musholla).</p>
                    <Link to="/admin" className="login-button" style={{ textDecoration: 'none', justifyContent: 'center' }}>
                        <LogIn size={18} /> Masuk ke Portal Admin
                    </Link>
                    <Link to="/komunitas/takjil" className="back-link">
                        <ArrowLeft size={16} /> Kembali ke Jadwal Takjil
                    </Link>
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="takjil-admin">
                <div className="loading-state">
                    <Loader2 size={40} className="spin" />
                    <p>Memuat jadwal dari database...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="takjil-admin">
            <header className="admin-header">
                <div className="header-left">
                    <Link to="/komunitas/takjil" className="back-btn"><ArrowLeft size={20} /></Link>
                    <div>
                        <h1>Admin Takjil</h1>
                        <p>Edit jadwal & tandai donatur yang sudah menunaikan</p>
                    </div>
                </div>
                <div className="header-actions">
                    {years.length > 1 && (
                        <select
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(Number(e.target.value))}
                            style={{ padding: '8px 10px', borderRadius: '8px', background: '#1e293b', color: '#fff', border: '1px solid #334155' }}
                        >
                            {years.map((y) => (
                                <option key={y} value={y}>{y}</option>
                            ))}
                        </select>
                    )}
                    <button className="share-btn" onClick={handleShareLink} title="Salin link jadwal">
                        {copied ? <><Check size={16} /> Tersalin!</> : <><Share2 size={16} /> Share</>}
                    </button>
                    <button className="refresh-btn" onClick={loadSchedule} title="Refresh data">
                        <RefreshCw size={16} />
                    </button>
                    <Link to="/admin/dashboard" className="logout-btn" style={{ textDecoration: 'none' }}>Admin Portal</Link>
                </div>
            </header>

            {errorMsg && (
                <div className="auth-error" style={{ maxWidth: 1100, margin: '0 auto 16px', justifyContent: 'center' }}>
                    {errorMsg}
                </div>
            )}

            <div className="share-banner">
                <span>Link untuk donatur:</span>
                <code>{window.location.origin}/komunitas/takjil</code>
                <button onClick={handleShareLink}>
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
            </div>

            <div className="tracker-stats">
                <div className="stat-card emerald">
                    <CheckCircle size={22} />
                    <div>
                        <span className="value">{completedCount}</span>
                        <span className="label">Sudah</span>
                    </div>
                </div>
                <div className="stat-card amber">
                    <XCircle size={22} />
                    <div>
                        <span className="value">{totalCells - completedCount}</span>
                        <span className="label">Belum</span>
                    </div>
                </div>
                <div className="stat-card blue">
                    <BarChart3 size={22} />
                    <div>
                        <span className="value">{percentage}%</span>
                        <span className="label">Progress</span>
                    </div>
                </div>
            </div>

            <div className="progress-section">
                <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${percentage}%` }}></div>
                </div>
                <span className="progress-text">{completedCount}/{totalCells} slot terpenuhi</span>
            </div>

            <div className="tracker-legend">
                <span>Klik cell = tandai sudah · Double-klik / ikon pensil = edit nama</span>
                <div className="legend-items">
                    <span className="legend-done">Sudah</span>
                    <span className="legend-pending">Belum</span>
                </div>
            </div>

            <div className="tracker-table-wrapper">
                <table className="tracker-table">
                    <thead>
                        <tr>
                            <th style={{ width: '4%' }}>No</th>
                            <th style={{ width: '14%' }}>Tanggal</th>
                            <th style={{ width: '20.5%' }}>🍱 Nasi 1</th>
                            <th style={{ width: '20.5%' }}>🍱 Nasi 2</th>
                            <th style={{ width: '20.5%' }}>🧁 Takjil Kue</th>
                            <th style={{ width: '20.5%' }}>🥤 Minuman/Es</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visibleRows.flatMap((row, i) => {
                            const rows = [];
                            if (row.no === 10 || row.no === 21) {
                                rows.push(<tr key={`div-${i}`} className="divider-row"><td colSpan="6"></td></tr>);
                            }
                            rows.push(
                                <tr key={row.id}>
                                    <td className="no-cell" data-label="No">{row.no}</td>
                                    <td className="date-cell" data-label="Tanggal">{row.tanggal}</td>
                                    {COLS.map((col) => {
                                        const nama = row[`${col}_nama`];
                                        const blok = row[`${col}_blok`];
                                        const isDone = row[`${col}_done`];
                                        const isSaving = saving === `${row.id}-${col}`;
                                        const isEditing = editCell?.id === row.id && editCell?.col === col;

                                        if (isEditing) {
                                            return (
                                                <td key={col} className="editing-cell" data-label={COL_LABELS[col]}>
                                                    <input
                                                        type="text"
                                                        value={editNama}
                                                        onChange={(e) => setEditNama(e.target.value)}
                                                        placeholder="Nama"
                                                        autoFocus
                                                        className="edit-input"
                                                    />
                                                    <input
                                                        type="text"
                                                        value={editBlok}
                                                        onChange={(e) => setEditBlok(e.target.value)}
                                                        placeholder="Blok"
                                                        className="edit-input blok-input"
                                                    />
                                                    <div className="edit-actions">
                                                        <button className="edit-save" onClick={saveEdit} disabled={saving === `${row.id}-edit`}>
                                                            {saving === `${row.id}-edit` ? <Loader2 size={12} className="spin" /> : <Save size={12} />}
                                                        </button>
                                                        <button className="edit-cancel" onClick={cancelEdit}>
                                                            <X size={12} />
                                                        </button>
                                                    </div>
                                                </td>
                                            );
                                        }

                                        return (
                                            <td
                                                key={col}
                                                data-label={COL_LABELS[col]}
                                                className={`clickable-cell ${isDone ? 'cell-done' : 'cell-pending'}`}
                                                onClick={() => toggleDone(row, col)}
                                                onDoubleClick={(e) => { e.stopPropagation(); startEdit(row, col); }}
                                                title="Klik = tandai · Double-klik = edit"
                                            >
                                                <div className="cell-content">
                                                    {isSaving ? (
                                                        <Loader2 size={14} className="spin" />
                                                    ) : (
                                                        <>
                                                            <span className="cell-status-icon">{isDone ? '✅' : ''}</span>
                                                            <span className={`donor-name ${isDone ? 'done' : ''}`}>{nama || '-'}</span>
                                                            {blok && <span className="donor-blok">({blok})</span>}
                                                        </>
                                                    )}
                                                </div>
                                                <button
                                                    className="edit-cell-btn"
                                                    onClick={(e) => { e.stopPropagation(); startEdit(row, col); }}
                                                    title="Edit nama"
                                                >
                                                    <Edit2 size={10} />
                                                </button>
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                            return rows;
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default TakjilAdmin;
