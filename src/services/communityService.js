/**
 * Community Service Layer — Griya Sakinah
 * Unified Supabase-first data access with graceful localStorage fallback (v2 keys)
 * Covers: Pengumuman, Kerja Bakti (+ RSVP), Arisan, Peduli, and Takjil (Musholla DB)
 */
import { supabase as portalSupabase } from '../lib/supabase';
import { supabaseAngsuran, supabaseMusholla } from '../lib/multiSupabase';

export const STORAGE_KEYS = {
    ANNOUNCEMENTS: 'griya_announcements_v2',
    KERJA_BAKTI: 'griya_kerja_bakti_v2',
    ARISAN: 'griya_arisan_v2',
    PEDULI: 'griya_peduli_v2',
    DIREKTORI: 'griya_direktori_warga'
};

export const DEFAULT_ARISAN = {
    name: 'Arisan Warga Griya Sakinah',
    amount: 100000,
    period: 'monthly',
    nextDraw: '',
    members: [],
    history: []
};

export const DEFAULT_PEDULI = {
    cases: [],
    totalDonations: 0,
    totalCases: 0,
    completedCases: 0
};

/**
 * Safe local YYYY-MM-DD formatter (avoids UTC-8 / WITA -1 day shift from toISOString()).
 */
export function formatLocalDateISO(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Parse YYYY-MM-DD safely in local timezone (no UTC midnight rollover).
 */
export function parseLocalDate(dateStr) {
    if (!dateStr) return null;
    const raw = String(dateStr).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const [y, m, d] = raw.split('-').map(Number);
        return new Date(y, m - 1, d);
    }
    const parsed = new Date(dateStr);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatIndoDate(dateStr, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
    const d = parseLocalDate(dateStr);
    if (!d) return '-';
    return d.toLocaleDateString('id-ID', options);
}

export function formatRupiah(value) {
    const num = Number(value) || 0;
    return `Rp${new Intl.NumberFormat('id-ID').format(Math.round(num))}`;
}

// ============================================================================
// Internal helpers
// ============================================================================

let cachedClient = null;
let cachedChecked = false;

const readLocal = (key, fallback) => {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) {
            localStorage.setItem(key, JSON.stringify(fallback));
            return fallback;
        }
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
};

const writeLocal = (key, value) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
        console.warn('Failed to persist local community store:', err?.message);
    }
};

const isTableMissing = (error) => {
    if (!error) return false;
    const msg = String(error.message || '').toLowerCase();
    return (
        error.code === 'PGRST205' ||
        error.code === '42P01' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist')
    );
};

async function resolveCommunityClient(forceRecheck = false) {
    if (cachedChecked && !forceRecheck) return cachedClient;

    const candidates = [portalSupabase, supabaseAngsuran].filter(Boolean);
    for (const client of candidates) {
        try {
            const { error } = await client
                .from('community_announcements')
                .select('id')
                .limit(1);
            if (!error) {
                cachedClient = client;
                cachedChecked = true;
                return client;
            }
        } catch {
            // Try next candidate
        }
    }

    cachedClient = null;
    cachedChecked = true;
    return null;
}

const mapAnnouncementFromDb = (row) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    type: row.type || 'info',
    pinned: Boolean(row.pinned),
    author: row.author || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
});

const mapKerjaBaktiFromDb = (row, rsvps = []) => ({
    id: row.id,
    title: row.title,
    description: row.description || '',
    date: String(row.event_date).slice(0, 10),
    time: row.event_time || '07:00 WIB',
    location: row.location || '',
    status: row.status || 'upcoming',
    participants: rsvps
        .filter((r) => r.kerja_bakti_id === row.id)
        .map((r) => ({ id: r.id, nama: r.nama, blok: r.blok, createdAt: r.created_at }))
});

const normalizeParticipantList = (participants = []) =>
    (Array.isArray(participants) ? participants : []).map((p, idx) =>
        typeof p === 'string'
            ? { id: `legacy-${idx}`, nama: p, blok: '' }
            : { id: p.id || `p-${idx}`, nama: p.nama || p.name || '', blok: p.blok || '' }
    );

const mapMemberFromDb = (row) => ({
    id: row.id,
    name: row.name,
    blok: row.blok,
    phone: row.phone || '',
    status: row.status || 'active',
    hasWon: Boolean(row.has_won),
    wonDate: row.won_date || null,
    payments: Array.isArray(row.payments) ? row.payments : [],
    joinedAt: row.joined_at
});

const mapHistoryFromDb = (row) => ({
    id: row.id,
    memberId: row.member_id,
    winner: row.winner_name,
    blok: row.blok,
    amount: Number(row.amount) || 0,
    date: row.drawn_at
});

const buildPeduliSummary = (cases = []) => {
    const normalizedCases = cases.map((c) => {
        const donations = Array.isArray(c.donations) ? c.donations : [];
        const verifiedDonations = donations.filter((d) => (d.status || 'verified') === 'verified');
        const collectedAmount = verifiedDonations.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
        return {
            ...c,
            targetAmount: Number(c.targetAmount) || 0,
            collectedAmount,
            donations,
            verifiedDonations
        };
    });

    const totalDonations = normalizedCases.reduce((sum, c) => sum + c.collectedAmount, 0);
    const activeCases = normalizedCases.filter((c) => c.status === 'active');
    const pendingCases = normalizedCases.filter((c) => c.status === 'pending');
    const completedCases = normalizedCases.filter((c) => c.status === 'completed' || c.status === 'closed');

    return {
        cases: normalizedCases,
        totalDonations,
        totalCases: normalizedCases.filter((c) => c.status !== 'rejected').length,
        activeCount: activeCases.length,
        pendingCount: pendingCases.length,
        completedCases: completedCases.length
    };
};

// ============================================================================
// LOAD ALL COMMUNITY DATA
// ============================================================================

export async function loadCommunityData({ forceRecheck = false } = {}) {
    const client = await resolveCommunityClient(forceRecheck);

    if (!client) {
        const announcements = readLocal(STORAGE_KEYS.ANNOUNCEMENTS, []);
        const kerjaBakti = readLocal(STORAGE_KEYS.KERJA_BAKTI, []).map((kb) => ({
            ...kb,
            participants: normalizeParticipantList(kb.participants)
        }));
        const arisan = { ...DEFAULT_ARISAN, ...readLocal(STORAGE_KEYS.ARISAN, DEFAULT_ARISAN) };
        const rawPeduli = { ...DEFAULT_PEDULI, ...readLocal(STORAGE_KEYS.PEDULI, DEFAULT_PEDULI) };

        return {
            source: 'local',
            announcements,
            kerjaBakti,
            arisan,
            peduli: buildPeduliSummary(rawPeduli.cases || [])
        };
    }

    try {
        const [
            annRes,
            kbRes,
            rsvpRes,
            arisanSettingsRes,
            arisanMembersRes,
            arisanHistoryRes,
            peduliCasesRes,
            peduliDonationsRes
        ] = await Promise.all([
            client.from('community_announcements').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false }),
            client.from('community_kerja_bakti').select('*').order('event_date', { ascending: true }),
            client.from('community_kerja_bakti_rsvps').select('*').order('created_at', { ascending: true }),
            client.from('community_arisan_settings').select('*').eq('id', 'default').maybeSingle(),
            client.from('community_arisan_members').select('*').order('joined_at', { ascending: true }),
            client.from('community_arisan_history').select('*').order('drawn_at', { ascending: false }),
            client.from('community_peduli_cases').select('*').order('created_at', { ascending: false }),
            client.from('community_peduli_donations').select('*').order('created_at', { ascending: false })
        ]);

        const firstErr =
            annRes.error || kbRes.error || rsvpRes.error ||
            arisanSettingsRes.error || arisanMembersRes.error || arisanHistoryRes.error ||
            peduliCasesRes.error || peduliDonationsRes.error;

        if (firstErr) {
            if (isTableMissing(firstErr)) {
                cachedClient = null;
            }
            throw firstErr;
        }

        const donationsByCase = new Map();
        (peduliDonationsRes.data || []).forEach((d) => {
            const list = donationsByCase.get(d.case_id) || [];
            list.push({
                id: d.id,
                caseId: d.case_id,
                donor: d.is_anonymous ? 'Hamba Allah' : d.donor_name,
                donorRaw: d.donor_name,
                anonymous: Boolean(d.is_anonymous),
                amount: Number(d.amount) || 0,
                status: d.status || 'pending',
                notes: d.notes || '',
                date: String(d.donated_at || d.created_at).slice(0, 10)
            });
            donationsByCase.set(d.case_id, list);
        });

        const peduliCases = (peduliCasesRes.data || []).map((c) => ({
            id: c.id,
            title: c.title,
            beneficiary: c.beneficiary,
            blok: c.blok || '',
            description: c.description || '',
            targetAmount: Number(c.target_amount) || 0,
            status: c.status || 'pending',
            createdBy: c.created_by || 'Warga',
            createdAt: c.created_at,
            donations: donationsByCase.get(c.id) || []
        }));

        const settings = arisanSettingsRes.data;
        const arisan = {
            name: settings?.name || DEFAULT_ARISAN.name,
            amount: Number(settings?.amount) || DEFAULT_ARISAN.amount,
            period: settings?.period || DEFAULT_ARISAN.period,
            nextDraw: settings?.next_draw ? String(settings.next_draw).slice(0, 10) : '',
            members: (arisanMembersRes.data || []).map(mapMemberFromDb),
            history: (arisanHistoryRes.data || []).map(mapHistoryFromDb)
        };

        return {
            source: 'supabase',
            announcements: (annRes.data || []).map(mapAnnouncementFromDb),
            kerjaBakti: (kbRes.data || []).map((kb) => mapKerjaBaktiFromDb(kb, rsvpRes.data || [])),
            arisan,
            peduli: buildPeduliSummary(peduliCases)
        };
    } catch (err) {
        console.warn('Community DB unavailable, falling back to localStorage:', err?.message);
        const announcements = readLocal(STORAGE_KEYS.ANNOUNCEMENTS, []);
        const kerjaBakti = readLocal(STORAGE_KEYS.KERJA_BAKTI, []).map((kb) => ({
            ...kb,
            participants: normalizeParticipantList(kb.participants)
        }));
        const arisan = { ...DEFAULT_ARISAN, ...readLocal(STORAGE_KEYS.ARISAN, DEFAULT_ARISAN) };
        const rawPeduli = { ...DEFAULT_PEDULI, ...readLocal(STORAGE_KEYS.PEDULI, DEFAULT_PEDULI) };

        return {
            source: 'local',
            announcements,
            kerjaBakti,
            arisan,
            peduli: buildPeduliSummary(rawPeduli.cases || [])
        };
    }
}

// ============================================================================
// PENGUMUMAN CRUD
// ============================================================================

export async function createAnnouncementRecord(payload, currentList = []) {
    const client = await resolveCommunityClient();
    const clean = {
        title: String(payload.title || '').trim(),
        content: String(payload.content || '').trim(),
        type: ['info', 'penting', 'umum'].includes(payload.type) ? payload.type : 'info',
        pinned: Boolean(payload.pinned),
        author: String(payload.author || 'Pengurus Griya Sakinah').trim()
    };

    if (client) {
        const { data, error } = await client
            .from('community_announcements')
            .insert([clean])
            .select()
            .single();
        if (error) throw error;
        return { item: mapAnnouncementFromDb(data), source: 'supabase' };
    }

    const newItem = {
        id: `ann-${Date.now()}`,
        ...clean,
        createdAt: new Date().toISOString()
    };
    writeLocal(STORAGE_KEYS.ANNOUNCEMENTS, [newItem, ...currentList]);
    return { item: newItem, source: 'local' };
}

export async function updateAnnouncementRecord(id, payload, currentList = []) {
    const client = await resolveCommunityClient();
    const updates = {};
    if (payload.title !== undefined) updates.title = String(payload.title).trim();
    if (payload.content !== undefined) updates.content = String(payload.content).trim();
    if (payload.type !== undefined) updates.type = payload.type;
    if (payload.pinned !== undefined) updates.pinned = Boolean(payload.pinned);
    if (payload.author !== undefined) updates.author = String(payload.author).trim();

    if (client) {
        const { data, error } = await client
            .from('community_announcements')
            .update({ ...updates, updated_at: new Date().toISOString() })
            .eq('id', id)
            .select()
            .single();
        if (error) throw error;
        return { item: mapAnnouncementFromDb(data), source: 'supabase' };
    }

    const updated = currentList.map((a) => (a.id === id ? { ...a, ...updates } : a));
    writeLocal(STORAGE_KEYS.ANNOUNCEMENTS, updated);
    return { item: updated.find((a) => a.id === id), source: 'local' };
}

export async function deleteAnnouncementRecord(id, currentList = []) {
    const client = await resolveCommunityClient();
    if (client) {
        const { error } = await client.from('community_announcements').delete().eq('id', id);
        if (error) throw error;
        return { source: 'supabase' };
    }
    writeLocal(STORAGE_KEYS.ANNOUNCEMENTS, currentList.filter((a) => a.id !== id));
    return { source: 'local' };
}

// ============================================================================
// KERJA BAKTI CRUD & RSVP
// ============================================================================

export async function createKerjaBaktiRecord(payload, currentList = []) {
    const client = await resolveCommunityClient();
    const clean = {
        title: String(payload.title || '').trim(),
        description: String(payload.description || '').trim(),
        date: String(payload.date || formatLocalDateISO()).slice(0, 10),
        time: String(payload.time || '07:00 WIB').trim(),
        location: String(payload.location || '').trim(),
        status: 'upcoming'
    };

    if (client) {
        const { data, error } = await client
            .from('community_kerja_bakti')
            .insert([{
                title: clean.title,
                description: clean.description,
                event_date: clean.date,
                event_time: clean.time,
                location: clean.location,
                status: clean.status
            }])
            .select()
            .single();
        if (error) throw error;
        return { item: mapKerjaBaktiFromDb(data, []), source: 'supabase' };
    }

    const newItem = { id: `kb-${Date.now()}`, ...clean, participants: [] };
    writeLocal(STORAGE_KEYS.KERJA_BAKTI, [...currentList, newItem]);
    return { item: newItem, source: 'local' };
}

export async function updateKerjaBaktiRecord(id, payload, currentList = []) {
    const client = await resolveCommunityClient();
    const dbUpdates = {};
    const localUpdates = {};

    if (payload.title !== undefined) {
        dbUpdates.title = localUpdates.title = String(payload.title).trim();
    }
    if (payload.description !== undefined) {
        dbUpdates.description = localUpdates.description = String(payload.description).trim();
    }
    if (payload.date !== undefined) {
        const d = String(payload.date).slice(0, 10);
        dbUpdates.event_date = d;
        localUpdates.date = d;
    }
    if (payload.time !== undefined) {
        const t = String(payload.time).trim();
        dbUpdates.event_time = t;
        localUpdates.time = t;
    }
    if (payload.location !== undefined) {
        dbUpdates.location = localUpdates.location = String(payload.location).trim();
    }
    if (payload.status !== undefined) {
        dbUpdates.status = localUpdates.status = payload.status;
    }

    if (client) {
        const { data, error } = await client
            .from('community_kerja_bakti')
            .update({ ...dbUpdates, updated_at: new Date().toISOString() })
            .eq('id', id)
            .select()
            .single();
        if (error) throw error;
        const existing = currentList.find((kb) => kb.id === id);
        return {
            item: {
                id: data.id,
                title: data.title,
                description: data.description || '',
                date: String(data.event_date).slice(0, 10),
                time: data.event_time || '07:00 WIB',
                location: data.location || '',
                status: data.status || 'upcoming',
                participants: existing?.participants || []
            },
            source: 'supabase'
        };
    }

    const updated = currentList.map((kb) => (kb.id === id ? { ...kb, ...localUpdates } : kb));
    writeLocal(STORAGE_KEYS.KERJA_BAKTI, updated);
    return { item: updated.find((kb) => kb.id === id), source: 'local' };
}

export async function deleteKerjaBaktiRecord(id, currentList = []) {
    const client = await resolveCommunityClient();
    if (client) {
        const { error } = await client.from('community_kerja_bakti').delete().eq('id', id);
        if (error) throw error;
        return { source: 'supabase' };
    }
    writeLocal(STORAGE_KEYS.KERJA_BAKTI, currentList.filter((kb) => kb.id !== id));
    return { source: 'local' };
}

export async function rsvpKerjaBaktiRecord(eventId, { nama, blok }, currentList = []) {
    const cleanNama = String(nama || '').trim();
    const cleanBlok = String(blok || '').trim().toUpperCase();
    if (!cleanNama || !cleanBlok) throw new Error('Nama dan blok wajib diisi.');

    const client = await resolveCommunityClient();
    if (client) {
        const { data, error } = await client
            .from('community_kerja_bakti_rsvps')
            .insert([{ kerja_bakti_id: eventId, nama: cleanNama, blok: cleanBlok }])
            .select()
            .single();
        if (error) {
            if (error.code === '23505') {
                throw new Error('Anda sudah terdaftar hadir pada jadwal ini.');
            }
            throw error;
        }
        return {
            participant: { id: data.id, nama: data.nama, blok: data.blok, createdAt: data.created_at },
            source: 'supabase'
        };
    }

    const existingKb = currentList.find((kb) => kb.id === eventId);
    const alreadyJoined = (existingKb?.participants || []).some(
        (p) => p.nama.toLowerCase() === cleanNama.toLowerCase() && (p.blok || '').toUpperCase() === cleanBlok
    );
    if (alreadyJoined) {
        throw new Error('Anda sudah terdaftar hadir pada jadwal ini.');
    }

    const participant = {
        id: `rsvp-${Date.now()}`,
        nama: cleanNama,
        blok: cleanBlok,
        createdAt: new Date().toISOString()
    };
    const updated = currentList.map((kb) =>
        kb.id === eventId
            ? { ...kb, participants: [...normalizeParticipantList(kb.participants), participant] }
            : kb
    );
    writeLocal(STORAGE_KEYS.KERJA_BAKTI, updated);
    return { participant, source: 'local' };
}

// ============================================================================
// ARISAN CRUD
// ============================================================================

export async function addArisanMemberRecord(payload, currentArisan) {
    const clean = {
        name: String(payload.name || '').trim(),
        blok: String(payload.blok || '').trim().toUpperCase(),
        phone: String(payload.phone || '').trim()
    };
    const client = await resolveCommunityClient();

    if (client) {
        const { data, error } = await client
            .from('community_arisan_members')
            .insert([{ ...clean, status: 'active', has_won: false, payments: [] }])
            .select()
            .single();
        if (error) throw error;
        return { member: mapMemberFromDb(data), source: 'supabase' };
    }

    const newMember = {
        id: `m${Date.now()}`,
        ...clean,
        status: 'active',
        hasWon: false,
        wonDate: null,
        payments: [],
        joinedAt: new Date().toISOString()
    };
    writeLocal(STORAGE_KEYS.ARISAN, {
        ...currentArisan,
        members: [...(currentArisan.members || []), newMember]
    });
    return { member: newMember, source: 'local' };
}

export async function updateArisanMemberRecord(id, payload, currentArisan) {
    const updates = {};
    if (payload.name !== undefined) updates.name = String(payload.name).trim();
    if (payload.blok !== undefined) updates.blok = String(payload.blok).trim().toUpperCase();
    if (payload.phone !== undefined) updates.phone = String(payload.phone).trim();
    if (payload.status !== undefined) updates.status = payload.status;

    const client = await resolveCommunityClient();
    if (client) {
        const { data, error } = await client
            .from('community_arisan_members')
            .update({ ...updates, updated_at: new Date().toISOString() })
            .eq('id', id)
            .select()
            .single();
        if (error) throw error;
        return { member: mapMemberFromDb(data), source: 'supabase' };
    }

    const updatedMembers = (currentArisan.members || []).map((m) =>
        m.id === id ? { ...m, ...updates } : m
    );
    writeLocal(STORAGE_KEYS.ARISAN, { ...currentArisan, members: updatedMembers });
    return { member: updatedMembers.find((m) => m.id === id), source: 'local' };
}

export async function removeArisanMemberRecord(id, currentArisan) {
    const client = await resolveCommunityClient();
    if (client) {
        const { error } = await client.from('community_arisan_members').delete().eq('id', id);
        if (error) throw error;
        return { source: 'supabase' };
    }
    writeLocal(STORAGE_KEYS.ARISAN, {
        ...currentArisan,
        members: (currentArisan.members || []).filter((m) => m.id !== id)
    });
    return { source: 'local' };
}

export async function recordArisanPaymentRecord(memberId, period, amount, currentArisan) {
    const numericAmount = Math.round(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        throw new Error('Nominal iuran harus lebih dari 0.');
    }

    const payment = {
        id: `pay${Date.now()}`,
        period,
        amount: numericAmount,
        paidAt: new Date().toISOString()
    };

    const member = (currentArisan.members || []).find((m) => m.id === memberId);
    const updatedPayments = [...(member?.payments || []), payment];
    const client = await resolveCommunityClient();

    if (client) {
        const { error } = await client
            .from('community_arisan_members')
            .update({ payments: updatedPayments, updated_at: new Date().toISOString() })
            .eq('id', memberId);
        if (error) throw error;
        return { payment, source: 'supabase' };
    }

    const updatedMembers = (currentArisan.members || []).map((m) =>
        m.id === memberId ? { ...m, payments: updatedPayments } : m
    );
    writeLocal(STORAGE_KEYS.ARISAN, { ...currentArisan, members: updatedMembers });
    return { payment, source: 'local' };
}

export async function updateArisanSettingsRecord(settings, currentArisan) {
    const clean = {
        name: String(settings.name || DEFAULT_ARISAN.name).trim(),
        amount: Math.max(0, Math.round(Number(settings.amount) || 0)),
        period: settings.period === 'weekly' ? 'weekly' : 'monthly',
        nextDraw: settings.nextDraw ? String(settings.nextDraw).slice(0, 10) : null
    };
    const client = await resolveCommunityClient();

    if (client) {
        const { error } = await client
            .from('community_arisan_settings')
            .upsert({
                id: 'default',
                name: clean.name,
                amount: clean.amount,
                period: clean.period,
                next_draw: clean.nextDraw,
                updated_at: new Date().toISOString()
            });
        if (error) throw error;
        return { settings: { ...clean, nextDraw: clean.nextDraw || '' }, source: 'supabase' };
    }

    writeLocal(STORAGE_KEYS.ARISAN, { ...currentArisan, ...clean, nextDraw: clean.nextDraw || '' });
    return { settings: { ...clean, nextDraw: clean.nextDraw || '' }, source: 'local' };
}

export async function recordArisanWinnerRecord(winner, currentArisan) {
    const today = formatLocalDateISO();
    const potAmount = (Number(currentArisan.amount) || 0) * (currentArisan.members?.length || 0);
    const client = await resolveCommunityClient();

    if (client) {
        const [memberRes, histRes] = await Promise.all([
            client
                .from('community_arisan_members')
                .update({ has_won: true, won_date: today, updated_at: new Date().toISOString() })
                .eq('id', winner.id),
            client
                .from('community_arisan_history')
                .insert([{
                    member_id: winner.id,
                    winner_name: winner.name,
                    blok: winner.blok,
                    amount: potAmount
                }])
                .select()
                .single()
        ]);
        if (memberRes.error) throw memberRes.error;
        if (histRes.error) throw histRes.error;

        return {
            winner: { ...winner, hasWon: true, wonDate: today },
            historyItem: mapHistoryFromDb(histRes.data),
            source: 'supabase'
        };
    }

    const historyItem = {
        id: `hist-${Date.now()}`,
        memberId: winner.id,
        date: new Date().toISOString(),
        winner: winner.name,
        blok: winner.blok,
        amount: potAmount
    };
    const updatedMembers = (currentArisan.members || []).map((m) =>
        m.id === winner.id ? { ...m, hasWon: true, wonDate: today } : m
    );
    writeLocal(STORAGE_KEYS.ARISAN, {
        ...currentArisan,
        members: updatedMembers,
        history: [historyItem, ...(currentArisan.history || [])]
    });
    return { winner: { ...winner, hasWon: true, wonDate: today }, historyItem, source: 'local' };
}

export async function resetArisanCycleRecord(currentArisan) {
    const client = await resolveCommunityClient();
    if (client) {
        const [memberRes, histRes] = await Promise.all([
            client
                .from('community_arisan_members')
                .update({ has_won: false, won_date: null, updated_at: new Date().toISOString() })
                .neq('id', '00000000-0000-0000-0000-000000000000'),
            client
                .from('community_arisan_history')
                .delete()
                .neq('id', '00000000-0000-0000-0000-000000000000')
        ]);
        if (memberRes.error) throw memberRes.error;
        if (histRes.error) throw histRes.error;
        return { source: 'supabase' };
    }

    const resetMembers = (currentArisan.members || []).map((m) => ({
        ...m,
        hasWon: false,
        wonDate: null
    }));
    writeLocal(STORAGE_KEYS.ARISAN, { ...currentArisan, members: resetMembers, history: [] });
    return { source: 'local' };
}

// ============================================================================
// PEDULI CRUD (dengan alur verifikasi admin)
// ============================================================================

export async function createPeduliCaseRecord(payload, currentCases = [], { asAdmin = false } = {}) {
    const targetAmount = Math.round(Number(payload.targetAmount));
    if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
        throw new Error('Target dana harus lebih dari 0.');
    }

    const status = asAdmin ? 'active' : 'pending';
    const clean = {
        title: String(payload.title || '').trim(),
        beneficiary: String(payload.beneficiary || '').trim(),
        blok: String(payload.blok || '').trim().toUpperCase(),
        description: String(payload.description || '').trim(),
        targetAmount,
        status,
        createdBy: asAdmin ? String(payload.createdBy || 'Admin').trim() : 'Warga'
    };

    const client = await resolveCommunityClient();
    if (client) {
        const { data, error } = await client
            .from('community_peduli_cases')
            .insert([{
                title: clean.title,
                beneficiary: clean.beneficiary,
                blok: clean.blok,
                description: clean.description,
                target_amount: clean.targetAmount,
                status: clean.status,
                created_by: clean.createdBy
            }])
            .select()
            .single();
        if (error) throw error;
        return {
            item: {
                id: data.id,
                title: data.title,
                beneficiary: data.beneficiary,
                blok: data.blok || '',
                description: data.description || '',
                targetAmount: Number(data.target_amount) || 0,
                collectedAmount: 0,
                status: data.status,
                createdBy: data.created_by || clean.createdBy,
                createdAt: data.created_at,
                donations: [],
                verifiedDonations: []
            },
            source: 'supabase'
        };
    }

    const newCase = {
        id: `case-${Date.now()}`,
        ...clean,
        collectedAmount: 0,
        createdAt: new Date().toISOString(),
        donations: [],
        verifiedDonations: []
    };
    const updated = buildPeduliSummary([newCase, ...currentCases]);
    writeLocal(STORAGE_KEYS.PEDULI, updated);
    return { item: newCase, source: 'local' };
}

export async function updatePeduliCaseStatusRecord(caseId, status, currentCases = []) {
    const client = await resolveCommunityClient();
    if (client) {
        const { error } = await client
            .from('community_peduli_cases')
            .update({ status, updated_at: new Date().toISOString() })
            .eq('id', caseId);
        if (error) throw error;
        return { source: 'supabase' };
    }

    const updatedCases = currentCases.map((c) => (c.id === caseId ? { ...c, status } : c));
    writeLocal(STORAGE_KEYS.PEDULI, buildPeduliSummary(updatedCases));
    return { source: 'local' };
}

export async function createPeduliDonationRecord(caseId, payload, currentCases = [], { asAdmin = false } = {}) {
    const numericAmount = Math.round(Number(payload.amount));
    if (!Number.isFinite(numericAmount) || numericAmount < 1000) {
        throw new Error('Nominal donasi minimal Rp1.000.');
    }

    const isAnonymous = Boolean(payload.anonymous);
    const rawName = String(payload.donor || '').trim();
    if (!isAnonymous && !rawName) {
        throw new Error('Nama donatur wajib diisi atau pilih anonim.');
    }

    const status = asAdmin ? 'verified' : 'pending';
    const donatedAt = formatLocalDateISO();
    const client = await resolveCommunityClient();

    if (client) {
        const { data, error } = await client
            .from('community_peduli_donations')
            .insert([{
                case_id: caseId,
                donor_name: isAnonymous ? 'Hamba Allah' : rawName,
                is_anonymous: isAnonymous,
                amount: numericAmount,
                status,
                notes: String(payload.notes || '').trim(),
                donated_at: donatedAt
            }])
            .select()
            .single();
        if (error) throw error;

        if (asAdmin) {
            await autoCompleteCaseIfReached(client, caseId, currentCases, numericAmount);
        }

        return {
            donation: {
                id: data.id,
                caseId: data.case_id,
                donor: data.is_anonymous ? 'Hamba Allah' : data.donor_name,
                donorRaw: data.donor_name,
                anonymous: Boolean(data.is_anonymous),
                amount: Number(data.amount) || 0,
                status: data.status,
                notes: data.notes || '',
                date: String(data.donated_at || data.created_at).slice(0, 10)
            },
            source: 'supabase'
        };
    }

    const donation = {
        id: `d${Date.now()}`,
        caseId,
        donor: isAnonymous ? 'Hamba Allah' : rawName,
        donorRaw: isAnonymous ? 'Hamba Allah' : rawName,
        anonymous: isAnonymous,
        amount: numericAmount,
        status,
        notes: String(payload.notes || '').trim(),
        date: donatedAt
    };

    const updatedCases = currentCases.map((c) => {
        if (c.id !== caseId) return c;
        const donations = [donation, ...(c.donations || [])];
        const verifiedTotal = donations
            .filter((d) => (d.status || 'verified') === 'verified')
            .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
        return {
            ...c,
            donations,
            status: c.status === 'active' && verifiedTotal >= c.targetAmount ? 'completed' : c.status
        };
    });

    writeLocal(STORAGE_KEYS.PEDULI, buildPeduliSummary(updatedCases));
    return { donation, source: 'local' };
}

async function autoCompleteCaseIfReached(client, caseId, currentCases, addedAmount) {
    const targetCase = currentCases.find((c) => c.id === caseId);
    if (!targetCase || targetCase.status !== 'active') return;
    if ((targetCase.collectedAmount || 0) + addedAmount >= targetCase.targetAmount) {
        await client
            .from('community_peduli_cases')
            .update({ status: 'completed', updated_at: new Date().toISOString() })
            .eq('id', caseId);
    }
}

export async function updatePeduliDonationStatusRecord(caseId, donationId, status, currentCases = []) {
    const client = await resolveCommunityClient();
    if (client) {
        const { error } = await client
            .from('community_peduli_donations')
            .update({ status })
            .eq('id', donationId);
        if (error) throw error;

        if (status === 'verified') {
            const targetCase = currentCases.find((c) => c.id === caseId);
            const donation = targetCase?.donations?.find((d) => d.id === donationId);
            if (donation) {
                await autoCompleteCaseIfReached(client, caseId, currentCases, donation.amount);
            }
        }
        return { source: 'supabase' };
    }

    const updatedCases = currentCases.map((c) => {
        if (c.id !== caseId) return c;
        const donations = (c.donations || []).map((d) =>
            d.id === donationId ? { ...d, status } : d
        );
        const verifiedTotal = donations
            .filter((d) => (d.status || 'verified') === 'verified')
            .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
        return {
            ...c,
            donations,
            status: c.status === 'active' && verifiedTotal >= c.targetAmount ? 'completed' : c.status
        };
    });

    writeLocal(STORAGE_KEYS.PEDULI, buildPeduliSummary(updatedCases));
    return { source: 'local' };
}

// ============================================================================
// TAKJIL SCHEDULE (Musholla Supabase — Single Source of Truth)
// ============================================================================

export async function fetchTakjilSchedule(tahun = null) {
    if (!supabaseMusholla) {
        return { data: [], years: [], source: 'offline' };
    }

    try {
        let query = supabaseMusholla.from('takjil_schedule').select('*').order('no', { ascending: true });
        if (tahun) {
            query = query.eq('tahun', tahun);
        }
        const { data, error } = await query;

        if (error) {
            // Backward compatibility when `tahun` column has not been added yet
            if (tahun && (error.code === '42703' || String(error.message || '').includes('tahun'))) {
                const retry = await supabaseMusholla
                    .from('takjil_schedule')
                    .select('*')
                    .order('no', { ascending: true });
                if (retry.error) throw retry.error;
                const rows = retry.data || [];
                return { data: rows, years: [2026], source: 'supabase' };
            }
            throw error;
        }

        const rows = data || [];
        const yearsSet = new Set(
            rows.map((r) => Number(r.tahun) || 2026)
        );
        const years = Array.from(yearsSet).sort((a, b) => b - a);
        return { data: rows, years: years.length ? years : [2026], source: 'supabase' };
    } catch (err) {
        console.warn('Takjil Supabase fetch failed:', err?.message);
        return { data: [], years: [], source: 'offline', error: err?.message };
    }
}

export async function toggleTakjilSlotDone(id, col, newValue) {
    if (!supabaseMusholla) throw new Error('Database Musholla tidak terhubung.');
    const field = `${col}_done`;
    const { error } = await supabaseMusholla
        .from('takjil_schedule')
        .update({ [field]: Boolean(newValue), updated_at: new Date().toISOString() })
        .eq('id', id);
    if (error) throw error;
}

export async function updateTakjilSlotDonor(id, col, nama, blok) {
    if (!supabaseMusholla) throw new Error('Database Musholla tidak terhubung.');
    const { error } = await supabaseMusholla
        .from('takjil_schedule')
        .update({
            [`${col}_nama`]: nama ? String(nama).trim() : null,
            [`${col}_blok`]: blok ? String(blok).trim() : null,
            updated_at: new Date().toISOString()
        })
        .eq('id', id);
    if (error) throw error;
}
