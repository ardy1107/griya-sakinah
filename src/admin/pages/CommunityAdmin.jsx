/**
 * Community Admin Panel (Unified)
 * Manages ALL 5 community features + Direktori using the exact same
 * CommunityProvider / Supabase-first service layer as /komunitas/*.
 */
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    Users, Trophy, Gift, Calendar, Heart, Home, Megaphone, Shovel,
    Plus, Edit2, Trash2, Check, X, DollarSign, Phone, Search,
    Save, MapPin, Pin, RefreshCw, ExternalLink, Loader2, CheckCircle
} from 'lucide-react';
import { CommunityProvider, useCommunity } from '../../community/contexts/CommunityContext';
import {
    STORAGE_KEYS,
    fetchTakjilSchedule,
    toggleTakjilSlotDone,
    updateTakjilSlotDonor,
    formatLocalDateISO,
    formatIndoDate,
    formatRupiah
} from '../../services/communityService';
import './CommunityAdmin.css';

const CommunityAdminInner = () => {
    const { dataSource, loading } = useCommunity();
    const [activePanel, setActivePanel] = useState('takjil');

    const panels = [
        { id: 'takjil', label: 'Takjil', icon: Calendar, color: '#0d9488' },
        { id: 'pengumuman', label: 'Pengumuman', icon: Megaphone, color: '#0284c7' },
        { id: 'kerja_bakti', label: 'Kerja Bakti', icon: Shovel, color: '#d97706' },
        { id: 'arisan', label: 'Arisan', icon: Gift, color: '#10B981' },
        { id: 'peduli', label: 'Peduli', icon: Heart, color: '#e11d48' },
        { id: 'direktori', label: 'Direktori', icon: Home, color: '#3B82F6' }
    ];

    return (
        <div className="community-admin">
            <div className={`ca-source-bar ${dataSource === 'supabase' ? 'live' : 'local'}`}>
                <span>
                    {loading
                        ? 'Memuat data komunitas...'
                        : dataSource === 'supabase'
                            ? 'Terhubung database live (sinkron ke seluruh warga)'
                            : 'Mode lokal untuk Pengumuman/Kerja Bakti/Arisan/Peduli (jalankan sql/community_setup.sql untuk sinkronisasi server)'}
                </span>
                <Link to="/komunitas" className="ca-preview-link">
                    <ExternalLink size={13} /> Lihat Hub Warga
                </Link>
            </div>

            <div className="panel-tabs ca-tabs-scroll">
                {panels.map((panel) => (
                    <button
                        key={panel.id}
                        type="button"
                        className={`panel-tab ${activePanel === panel.id ? 'active' : ''}`}
                        onClick={() => setActivePanel(panel.id)}
                        style={{ '--tab-color': panel.color }}
                    >
                        <panel.icon size={16} />
                        <span>{panel.label}</span>
                    </button>
                ))}
            </div>

            <div className="panel-content">
                {activePanel === 'takjil' && <TakjilPanel />}
                {activePanel === 'pengumuman' && <PengumumanPanel />}
                {activePanel === 'kerja_bakti' && <KerjaBaktiPanel />}
                {activePanel === 'arisan' && <ArisanPanel />}
                {activePanel === 'peduli' && <PeduliPanel />}
                {activePanel === 'direktori' && <DirektoriPanel />}
            </div>
        </div>
    );
};

const CommunityAdmin = () => (
    <CommunityProvider>
        <CommunityAdminInner />
    </CommunityProvider>
);

// ========== TAKJIL PANEL (Live Musholla Supabase) ==========
const COLS = ['nasi1', 'nasi2', 'takjil', 'minuman'];
const COL_LABEL = { nasi1: 'Nasi 1', nasi2: 'Nasi 2', takjil: 'Takjil', minuman: 'Minuman' };

const TakjilPanel = () => {
    const [rows, setRows] = useState([]);
    const [years, setYears] = useState([2026]);
    const [selectedYear, setSelectedYear] = useState(2026);
    const [loading, setLoading] = useState(true);
    const [source, setSource] = useState('loading');
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState({ nama: '', blok: '' });
    const [savingKey, setSavingKey] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const load = async () => {
        setLoading(true);
        setErrorMsg('');
        const res = await fetchTakjilSchedule();
        setSource(res.source);
        if (res.source === 'supabase') {
            setRows(res.data);
            setYears(res.years);
            setSelectedYear((prev) => (res.years.includes(prev) ? prev : res.years[0]));
        } else {
            setErrorMsg(res.error || 'Database Musholla belum terhubung.');
        }
        setLoading(false);
    };

    useEffect(() => {
        load();
    }, []);

    const visibleRows = rows.filter((r) => (Number(r.tahun) || 2026) === selectedYear);

    const handleToggle = async (row, col) => {
        const key = `${row.id}-${col}`;
        const nextVal = !row[`${col}_done`];
        setSavingKey(key);
        setErrorMsg('');
        try {
            await toggleTakjilSlotDone(row.id, col, nextVal);
            setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, [`${col}_done`]: nextVal } : r)));
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal memperbarui status.');
        } finally {
            setSavingKey('');
        }
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!editing) return;
        setSavingKey(`${editing.id}-${editing.col}`);
        setErrorMsg('');
        try {
            await updateTakjilSlotDonor(editing.id, editing.col, form.nama, form.blok);
            setRows((prev) => prev.map((r) =>
                r.id === editing.id
                    ? { ...r, [`${editing.col}_nama`]: form.nama.trim() || null, [`${editing.col}_blok`]: form.blok.trim() || null }
                    : r
            ));
            setEditing(null);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menyimpan donatur.');
        } finally {
            setSavingKey('');
        }
    };

    if (loading) {
        return <div className="ca-loading"><Loader2 size={24} className="spinning" /> Memuat jadwal takjil live...</div>;
    }

    return (
        <div className="takjil-panel">
            <div className="panel-header">
                <h3>
                    Jadwal Donatur Takjil ({source === 'supabase' ? 'Live Musholla DB' : 'Offline'})
                </h3>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {years.length > 1 && (
                        <select value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))}>
                            {years.map((y) => <option key={y} value={y}>{y}</option>)}
                        </select>
                    )}
                    <button type="button" className="btn-add" onClick={load}>
                        <RefreshCw size={14} /> Muat Ulang
                    </button>
                    <Link to="/komunitas/takjil/admin" className="ca-link-btn">
                        <ExternalLink size={13} /> Layar Penuh
                    </Link>
                </div>
            </div>

            {errorMsg && <div className="ca-error">{errorMsg}</div>}

            <div className="ca-takjil-table-wrap">
                <table className="ca-takjil-table">
                    <thead>
                        <tr>
                            <th>No</th>
                            <th>Tanggal</th>
                            {COLS.map((c) => <th key={c}>{COL_LABEL[c]}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {visibleRows.map((row) => (
                            <tr key={row.id || row.no}>
                                <td>{row.no}</td>
                                <td>{row.tanggal}</td>
                                {COLS.map((col) => {
                                    const nama = row[`${col}_nama`];
                                    const blok = row[`${col}_blok`];
                                    const done = Boolean(row[`${col}_done`]);
                                    const busy = savingKey === `${row.id}-${col}`;
                                    return (
                                        <td key={col} className={done ? 'done' : ''}>
                                            <div className="ca-slot-cell">
                                                <button
                                                    type="button"
                                                    className="ca-slot-toggle"
                                                    disabled={busy}
                                                    onClick={() => handleToggle(row, col)}
                                                    title="Klik untuk ubah status selesai"
                                                >
                                                    {done ? '✅' : '⏳'} {nama || '-'} {blok ? `(${blok})` : ''}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="ca-slot-edit"
                                                    onClick={() => {
                                                        setEditing({ id: row.id, col, tanggal: row.tanggal });
                                                        setForm({ nama: nama || '', blok: blok || '' });
                                                    }}
                                                    title="Edit donatur"
                                                >
                                                    <Edit2 size={12} />
                                                </button>
                                            </div>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {editing && (
                <div className="panel-modal">
                    <div className="modal-box">
                        <h4>Edit {COL_LABEL[editing.col]} — {editing.tanggal}</h4>
                        <form onSubmit={handleSaveEdit}>
                            <input
                                type="text"
                                placeholder="Nama Donatur"
                                value={form.nama}
                                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                            />
                            <input
                                type="text"
                                placeholder="Blok (A-12 / B-5 / Kav)"
                                value={form.blok}
                                onChange={(e) => setForm({ ...form, blok: e.target.value })}
                            />
                            <div className="modal-buttons">
                                <button type="button" onClick={() => setEditing(null)}>Batal</button>
                                <button type="submit"><Check size={16} /> Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

// ========== PENGUMUMAN PANEL ==========
const PengumumanPanel = () => {
    const { announcements, addAnnouncement, updateAnnouncement, deleteAnnouncement } = useCommunity();
    const [showModal, setShowModal] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [form, setForm] = useState({ title: '', content: '', type: 'info', pinned: false, author: 'Pengurus Griya Sakinah' });
    const [errorMsg, setErrorMsg] = useState('');

    const openNew = () => {
        setEditingItem(null);
        setForm({ title: '', content: '', type: 'info', pinned: false, author: 'Pengurus Griya Sakinah' });
        setErrorMsg('');
        setShowModal(true);
    };

    const openEdit = (ann) => {
        setEditingItem(ann);
        setForm({ title: ann.title, content: ann.content, type: ann.type || 'info', pinned: Boolean(ann.pinned), author: ann.author || '' });
        setErrorMsg('');
        setShowModal(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            setErrorMsg('');
            if (editingItem) {
                await updateAnnouncement(editingItem.id, form);
            } else {
                await addAnnouncement(form);
            }
            setShowModal(false);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menyimpan pengumuman.');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Hapus pengumuman ini?')) return;
        await deleteAnnouncement(id);
    };

    return (
        <div className="pengumuman-panel">
            <div className="panel-header">
                <h3>Pengumuman Warga ({announcements.length})</h3>
                <button type="button" className="btn-add" onClick={openNew}>
                    <Plus size={16} /> Tambah
                </button>
            </div>

            {announcements.length === 0 ? (
                <p className="ca-empty">Belum ada pengumuman. Klik &quot;Tambah&quot; untuk membuat info pertama.</p>
            ) : (
                <div className="members-list" style={{ maxHeight: 420 }}>
                    {announcements.map((ann) => (
                        <div key={ann.id} className="member-item" style={{ alignItems: 'flex-start' }}>
                            <div className="member-info">
                                <span className="name">
                                    {ann.pinned && '📌 '}
                                    {ann.title}
                                </span>
                                <span className="blok" style={{ marginTop: 2 }}>
                                    {ann.type.toUpperCase()} • {formatIndoDate(ann.createdAt)}
                                </span>
                                <p style={{ fontSize: 12, color: '#9ca3af', margin: '4px 0 0' }}>{ann.content}</p>
                            </div>
                            <div className="member-actions">
                                <button
                                    type="button"
                                    title={ann.pinned ? 'Lepas sematan' : 'Sematkan'}
                                    onClick={() => updateAnnouncement(ann.id, { pinned: !ann.pinned })}
                                >
                                    <Pin size={14} />
                                </button>
                                <button type="button" onClick={() => openEdit(ann)} title="Edit"><Edit2 size={14} /></button>
                                <button type="button" onClick={() => handleDelete(ann.id)} title="Hapus"><Trash2 size={14} /></button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showModal && (
                <div className="panel-modal">
                    <div className="modal-box">
                        <h4>{editingItem ? 'Edit Pengumuman' : 'Buat Pengumuman'}</h4>
                        <form onSubmit={handleSubmit}>
                            <input type="text" placeholder="Judul pengumuman" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                            <textarea placeholder="Isi pengumuman" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={4} required />
                            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                                <option value="info">Info</option>
                                <option value="penting">Penting</option>
                                <option value="umum">Umum</option>
                            </select>
                            <input type="text" placeholder="Penulis / Pengurus" value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} />
                            <label className="checkbox-label">
                                <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />
                                Sematkan di halaman utama Komunitas
                            </label>
                            {errorMsg && <div className="ca-error">{errorMsg}</div>}
                            <div className="modal-buttons">
                                <button type="button" onClick={() => setShowModal(false)}>Batal</button>
                                <button type="submit"><Check size={16} /> Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

// ========== KERJA BAKTI PANEL ==========
const KerjaBaktiPanel = () => {
    const { kerjaBakti, addKerjaBakti, updateKerjaBakti, deleteKerjaBakti } = useCommunity();
    const [showModal, setShowModal] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [form, setForm] = useState({
        title: '',
        description: '',
        date: formatLocalDateISO(),
        time: '07:00 WIB',
        location: ''
    });
    const [errorMsg, setErrorMsg] = useState('');

    const openNew = () => {
        setEditingItem(null);
        setForm({ title: '', description: '', date: formatLocalDateISO(), time: '07:00 WIB', location: '' });
        setErrorMsg('');
        setShowModal(true);
    };

    const openEdit = (kb) => {
        setEditingItem(kb);
        setForm({ title: kb.title, description: kb.description || '', date: kb.date, time: kb.time || '07:00 WIB', location: kb.location || '' });
        setErrorMsg('');
        setShowModal(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            setErrorMsg('');
            if (editingItem) {
                await updateKerjaBakti(editingItem.id, form);
            } else {
                await addKerjaBakti(form);
            }
            setShowModal(false);
        } catch (err) {
            setErrorMsg(err?.message || 'Gagal menyimpan jadwal kerja bakti.');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Hapus jadwal kerja bakti ini?')) return;
        await deleteKerjaBakti(id);
    };

    return (
        <div className="kerjabakti-panel">
            <div className="panel-header">
                <h3>Jadwal Kerja Bakti ({kerjaBakti.length})</h3>
                <button type="button" className="btn-add" onClick={openNew}>
                    <Plus size={16} /> Tambah Jadwal
                </button>
            </div>

            {kerjaBakti.length === 0 ? (
                <p className="ca-empty">Belum ada jadwal kerja bakti. Klik &quot;Tambah Jadwal&quot; untuk menjadwalkan.</p>
            ) : (
                <div className="members-list" style={{ maxHeight: 420 }}>
                    {kerjaBakti.map((kb) => (
                        <div key={kb.id} className="member-item" style={{ alignItems: 'flex-start' }}>
                            <div className="member-info">
                                <span className="name">
                                    {kb.title}{' '}
                                    <span className="won-badge" style={{ display: 'inline-flex', marginLeft: 6 }}>
                                        {kb.status === 'completed' ? 'Selesai' : kb.status === 'cancelled' ? 'Batal' : 'Aktif'}
                                    </span>
                                </span>
                                <span className="blok" style={{ marginTop: 2 }}>
                                    {formatIndoDate(kb.date)} • {kb.time} • {kb.location} • {(kb.participants || []).length} peserta RSVP
                                </span>
                                {kb.description && <p style={{ fontSize: 12, color: '#9ca3af', margin: '4px 0 0' }}>{kb.description}</p>}
                            </div>
                            <div className="member-actions">
                                {kb.status === 'upcoming' && (
                                    <button type="button" title="Tandai Selesai" onClick={() => updateKerjaBakti(kb.id, { status: 'completed' })}>
                                        <CheckCircle size={14} />
                                    </button>
                                )}
                                <button type="button" onClick={() => openEdit(kb)} title="Edit"><Edit2 size={14} /></button>
                                <button type="button" onClick={() => handleDelete(kb.id)} title="Hapus"><Trash2 size={14} /></button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showModal && (
                <div className="panel-modal">
                    <div className="modal-box">
                        <h4>{editingItem ? 'Edit Kerja Bakti' : 'Tambah Jadwal Kerja Bakti'}</h4>
                        <form onSubmit={handleSubmit}>
                            <input type="text" placeholder="Judul kegiatan" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
                            <input type="text" placeholder="Jam (cth: 07:00 WIB)" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required />
                            <input type="text" placeholder="Lokasi (cth: Jalan Utama Blok A & B)" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required />
                            <textarea placeholder="Catatan / alat yang dibawa" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                            {errorMsg && <div className="ca-error">{errorMsg}</div>}
                            <div className="modal-buttons">
                                <button type="button" onClick={() => setShowModal(false)}>Batal</button>
                                <button type="submit"><Check size={16} /> Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

// ========== ARISAN PANEL ==========
const ArisanPanel = () => {
    const {
        arisan, addArisanMember, updateArisanMember, removeArisanMember, resetArisan
    } = useCommunity();
    const [showModal, setShowModal] = useState(false);
    const [editingMember, setEditingMember] = useState(null);
    const [formData, setFormData] = useState({ name: '', blok: '', phone: '' });

    const members = arisan.members || [];
    const eligible = members.filter((m) => m.status !== 'inactive' && !m.hasWon);
    const totalPot = (Number(arisan.amount) || 0) * members.length;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (editingMember) {
            await updateArisanMember(editingMember.id, formData);
        } else {
            await addArisanMember(formData);
        }
        setShowModal(false);
        setEditingMember(null);
        setFormData({ name: '', blok: '', phone: '' });
    };

    const handleRemove = async (id) => {
        if (!window.confirm('Hapus anggota ini?')) return;
        await removeArisanMember(id);
    };

    const handleReset = async () => {
        if (!window.confirm('Reset semua status pemenang siklus ini?')) return;
        await resetArisan();
    };

    return (
        <div className="arisan-panel">
            <div className="panel-stats">
                <div className="stat emerald">
                    <Users size={20} />
                    <div><span className="value">{members.length}</span><span className="label">Anggota</span></div>
                </div>
                <div className="stat blue">
                    <Gift size={20} />
                    <div><span className="value">{formatRupiah(totalPot)}</span><span className="label">Total Pot</span></div>
                </div>
                <div className="stat gold">
                    <Trophy size={20} />
                    <div><span className="value">{eligible.length}</span><span className="label">Eligible</span></div>
                </div>
            </div>

            <div className="section-header">
                <h3>Daftar Anggota</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                    <Link to="/komunitas/arisan/admin" className="ca-link-btn">
                        <ExternalLink size={13} /> Buka Spin Wheel
                    </Link>
                    <button type="button" className="btn-reset" onClick={handleReset}>Reset Siklus</button>
                    <button type="button" className="btn-add" onClick={() => { setEditingMember(null); setFormData({ name: '', blok: '', phone: '' }); setShowModal(true); }}>
                        <Plus size={16} /> Tambah
                    </button>
                </div>
            </div>

            {members.length === 0 ? (
                <p className="ca-empty">Belum ada anggota arisan.</p>
            ) : (
                <div className="members-list" style={{ maxHeight: 360 }}>
                    {members.map((member) => (
                        <div key={member.id} className={`member-item ${member.hasWon ? 'won' : ''}`}>
                            <div className="member-info">
                                <span className="name">{member.name}</span>
                                <span className="blok">Blok {member.blok}{member.phone ? ` • ${member.phone}` : ''}</span>
                            </div>
                            {member.hasWon && <span className="won-badge"><Trophy size={12} /> Menang</span>}
                            <div className="member-actions">
                                <button type="button" onClick={() => { setEditingMember(member); setFormData({ name: member.name, blok: member.blok, phone: member.phone || '' }); setShowModal(true); }}><Edit2 size={14} /></button>
                                <button type="button" onClick={() => handleRemove(member.id)}><Trash2 size={14} /></button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showModal && (
                <div className="panel-modal">
                    <div className="modal-box">
                        <h4>{editingMember ? 'Edit Anggota' : 'Tambah Anggota'}</h4>
                        <form onSubmit={handleSubmit}>
                            <input type="text" placeholder="Nama" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
                            <input type="text" placeholder="Blok (A-12 / B-5)" value={formData.blok} onChange={(e) => setFormData({ ...formData, blok: e.target.value })} required />
                            <input type="text" placeholder="No. HP (Opsional)" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                            <div className="modal-buttons">
                                <button type="button" onClick={() => setShowModal(false)}>Batal</button>
                                <button type="submit"><Check size={16} /> Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

// ========== PEDULI PANEL ==========
const PeduliPanel = () => {
    const {
        peduli, addPeduliCase, donateToPeduli, closePeduliCase,
        updatePeduliCaseStatus, updatePeduliDonationStatus
    } = useCommunity();
    const [showModal, setShowModal] = useState(false);
    const [showDonateModal, setShowDonateModal] = useState(false);
    const [selectedCase, setSelectedCase] = useState(null);
    const [formData, setFormData] = useState({ title: '', beneficiary: '', blok: '', targetAmount: '', description: '' });
    const [donation, setDonation] = useState({ donor: '', amount: '', anonymous: false });

    const cases = peduli.cases || [];
    const pendingCases = cases.filter((c) => c.status === 'pending');
    const activeCases = cases.filter((c) => c.status === 'active');
    const pendingDonations = cases.flatMap((c) =>
        (c.donations || []).filter((d) => d.status === 'pending').map((d) => ({ ...d, caseTitle: c.title, caseId: c.id }))
    );

    const handleAddCase = async (e) => {
        e.preventDefault();
        await addPeduliCase({ ...formData, targetAmount: parseInt(formData.targetAmount, 10) }, { asAdmin: true });
        setFormData({ title: '', beneficiary: '', blok: '', targetAmount: '', description: '' });
        setShowModal(false);
    };

    const handleDonate = async (e) => {
        e.preventDefault();
        await donateToPeduli(
            selectedCase.id,
            { donor: donation.anonymous ? 'Hamba Allah' : donation.donor, amount: parseInt(donation.amount, 10), anonymous: donation.anonymous },
            { asAdmin: true }
        );
        setDonation({ donor: '', amount: '', anonymous: false });
        setShowDonateModal(false);
    };

    return (
        <div className="peduli-panel">
            <div className="panel-header">
                <h3>Program Peduli ({activeCases.length} aktif · {pendingCases.length + pendingDonations.length} pending)</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                    <Link to="/komunitas/peduli/admin" className="ca-link-btn">
                        <ExternalLink size={13} /> Layar Penuh
                    </Link>
                    <button type="button" className="btn-add" onClick={() => setShowModal(true)}>
                        <Plus size={16} /> Buat Program
                    </button>
                </div>
            </div>

            {pendingDonations.length > 0 && (
                <div className="ca-pending-box">
                    <h4>Donasi Menunggu Verifikasi ({pendingDonations.length})</h4>
                    {pendingDonations.map((d) => (
                        <div key={d.id} className="member-item">
                            <div className="member-info">
                                <span className="name">{d.anonymous ? 'Hamba Allah' : d.donor} — {formatRupiah(d.amount)}</span>
                                <span className="blok">{d.caseTitle}</span>
                            </div>
                            <div className="member-actions">
                                <button type="button" title="Verifikasi" onClick={() => updatePeduliDonationStatus(d.caseId, d.id, 'verified')}><Check size={14} /></button>
                                <button type="button" title="Tolak" onClick={() => updatePeduliDonationStatus(d.caseId, d.id, 'rejected')}><X size={14} /></button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {pendingCases.length > 0 && (
                <div className="ca-pending-box">
                    <h4>Usulan Program Menunggu Persetujuan ({pendingCases.length})</h4>
                    {pendingCases.map((c) => (
                        <div key={c.id} className="member-item">
                            <div className="member-info">
                                <span className="name">{c.title}</span>
                                <span className="blok">{c.beneficiary} • Target {formatRupiah(c.targetAmount)}</span>
                            </div>
                            <div className="member-actions">
                                <button type="button" title="Setujui" onClick={() => updatePeduliCaseStatus(c.id, 'active')}><Check size={14} /></button>
                                <button type="button" title="Tolak" onClick={() => updatePeduliCaseStatus(c.id, 'rejected')}><X size={14} /></button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {activeCases.length === 0 ? (
                <p className="ca-empty">Belum ada program peduli aktif.</p>
            ) : (
                <div className="cases-list">
                    {activeCases.map((c) => {
                        const pct = c.targetAmount > 0 ? Math.min(((c.collectedAmount || 0) / c.targetAmount) * 100, 100) : 0;
                        return (
                            <div key={c.id} className="case-card">
                                <div className="case-info">
                                    <h4>{c.title}</h4>
                                    <span>{c.beneficiary}{c.blok ? ` (Blok ${c.blok})` : ''}</span>
                                </div>
                                <div className="case-progress">
                                    <div className="progress-bar"><div className="fill" style={{ width: `${pct}%` }} /></div>
                                    <span>{formatRupiah(c.collectedAmount || 0)} / {formatRupiah(c.targetAmount)}</span>
                                </div>
                                <div className="case-actions">
                                    <button type="button" onClick={() => { setSelectedCase(c); setShowDonateModal(true); }}><DollarSign size={14} /> Input Donasi</button>
                                    <button type="button" onClick={() => closePeduliCase(c.id)}><Check size={14} /> Tutup</button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {showModal && (
                <div className="panel-modal">
                    <div className="modal-box">
                        <h4>Buat Program Peduli</h4>
                        <form onSubmit={handleAddCase}>
                            <input type="text" placeholder="Judul Program" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} required />
                            <input type="text" placeholder="Penerima" value={formData.beneficiary} onChange={(e) => setFormData({ ...formData, beneficiary: e.target.value })} required />
                            <input type="text" placeholder="Blok (A-12 / B-5)" value={formData.blok} onChange={(e) => setFormData({ ...formData, blok: e.target.value })} />
                            <input type="number" min="1000" placeholder="Target Dana" value={formData.targetAmount} onChange={(e) => setFormData({ ...formData, targetAmount: e.target.value })} required />
                            <textarea placeholder="Deskripsi" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
                            <div className="modal-buttons">
                                <button type="button" onClick={() => setShowModal(false)}>Batal</button>
                                <button type="submit"><Plus size={16} /> Buat</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showDonateModal && (
                <div className="panel-modal">
                    <div className="modal-box">
                        <h4>Input Donasi — {selectedCase?.title}</h4>
                        <form onSubmit={handleDonate}>
                            <input type="text" placeholder="Nama Donatur" value={donation.donor} onChange={(e) => setDonation({ ...donation, donor: e.target.value })} disabled={donation.anonymous} required={!donation.anonymous} />
                            <label className="checkbox-label">
                                <input type="checkbox" checked={donation.anonymous} onChange={(e) => setDonation({ ...donation, anonymous: e.target.checked })} />
                                Donasi Anonim (Hamba Allah)
                            </label>
                            <input type="number" min="1000" placeholder="Jumlah Donasi" value={donation.amount} onChange={(e) => setDonation({ ...donation, amount: e.target.value })} required />
                            <div className="modal-buttons">
                                <button type="button" onClick={() => setShowDonateModal(false)}>Batal</button>
                                <button type="submit"><Heart size={16} /> Catat Terverifikasi</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

// ========== DIREKTORI PANEL ==========
const DirektoriPanel = () => {
    const [residents, setResidents] = useState([]);
    const [search, setSearch] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editingResident, setEditingResident] = useState(null);
    const [formData, setFormData] = useState({ name: '', blok: '', phone: '', role: 'Warga' });

    useEffect(() => {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.DIREKTORI);
            setResidents(raw ? JSON.parse(raw) : []);
        } catch {
            setResidents([]);
        }
    }, []);

    const saveResidents = (data) => {
        setResidents(data);
        localStorage.setItem(STORAGE_KEYS.DIREKTORI, JSON.stringify(data));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (editingResident) {
            saveResidents(residents.map((r) => (r.id === editingResident.id ? { ...r, ...formData } : r)));
        } else {
            saveResidents([...residents, { id: Date.now().toString(), ...formData }]);
        }
        setFormData({ name: '', blok: '', phone: '', role: 'Warga' });
        setShowModal(false);
        setEditingResident(null);
    };

    const handleDelete = (id) => {
        if (window.confirm('Hapus warga ini?')) {
            saveResidents(residents.filter((r) => r.id !== id));
        }
    };

    const filtered = residents.filter((r) =>
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        r.blok.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="direktori-panel">
            <div className="panel-header">
                <div className="search-box">
                    <Search size={16} />
                    <input type="text" placeholder="Cari nama/blok..." value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <button type="button" className="btn-add" onClick={() => { setEditingResident(null); setFormData({ name: '', blok: '', phone: '', role: 'Warga' }); setShowModal(true); }}>
                    <Plus size={16} /> Tambah
                </button>
            </div>
            <div className="residents-list">
                {filtered.map((r) => (
                    <div key={r.id} className="resident-item">
                        <div className="resident-avatar">{r.name.charAt(0)}</div>
                        <div className="resident-info">
                            <span className="name">{r.name} {r.role !== 'Warga' && <span className="role">{r.role}</span>}</span>
                            <span className="details"><MapPin size={12} /> {r.blok} {r.phone && <> | <Phone size={12} /> {r.phone}</>}</span>
                        </div>
                        <div className="resident-actions">
                            <button type="button" onClick={() => { setEditingResident(r); setFormData({ ...r }); setShowModal(true); }}><Edit2 size={14} /></button>
                            <button type="button" onClick={() => handleDelete(r.id)}><Trash2 size={14} /></button>
                        </div>
                    </div>
                ))}
            </div>

            {showModal && (
                <div className="panel-modal">
                    <div className="modal-box">
                        <h4>{editingResident ? 'Edit Warga' : 'Tambah Warga'}</h4>
                        <form onSubmit={handleSubmit}>
                            <input type="text" placeholder="Nama" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
                            <input type="text" placeholder="Blok" value={formData.blok} onChange={(e) => setFormData({ ...formData, blok: e.target.value })} required />
                            <input type="text" placeholder="No. HP" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                            <select value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })}>
                                <option value="Warga">Warga</option>
                                <option value="Ketua RT">Ketua RT</option>
                                <option value="Ketua RW">Ketua RW</option>
                                <option value="Sekretaris">Sekretaris</option>
                                <option value="Bendahara">Bendahara</option>
                            </select>
                            <div className="modal-buttons">
                                <button type="button" onClick={() => setShowModal(false)}>Batal</button>
                                <button type="submit"><Save size={16} /> Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CommunityAdmin;
