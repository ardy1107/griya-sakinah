import { supabase as portalSupabase, isSupabaseConfigured as isPortalConfigured } from '../lib/supabase';
import { supabaseAngsuran } from '../lib/multiSupabase';
import {
    DEFAULT_SETTINGS,
    DEFAULT_SHEET_URL,
    DEFAULT_WHATSAPP_NUMBER,
    computeDonasiSantriAnalytics,
    generateCalendarDaysForYear,
    getDayNameFromDate,
    getGoogleSheetExportUrl,
    getMonthLabelFromDate,
    normalizeWhatsappNumber,
    parseWorkbookBuffer
} from '../utils/donasiSantriAnalytics';

const LOCAL_STORAGE_KEY = 'gs_donasi_santri_v1';

let cachedClient = null;

/**
 * Resolve which Supabase instance has the Donasi Santri tables installed
 * (checks Portal/Musholla instance first, then Angsuran instance).
 */
async function resolveSupabaseClient() {
    if (cachedClient) return cachedClient;

    const candidates = [portalSupabase, supabaseAngsuran].filter(Boolean);
    for (const client of candidates) {
        try {
            const { error } = await client
                .from('santri_donasi_settings')
                .select('tahun')
                .limit(1);
            if (!error) {
                cachedClient = client;
                return client;
            }
        } catch {
            // Try next candidate
        }
    }
    return null;
}

const isSupabaseConfigured = () => isPortalConfigured() || Boolean(supabaseAngsuran);

const isTableMissingError = (error) => {
    if (!error) return false;
    const msg = String(error.message || '').toLowerCase();
    return (
        error.code === 'PGRST205' ||
        error.code === '42P01' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist')
    );
};

const isMissingColumnError = (error) => {
    if (!error) return false;
    const msg = String(error.message || '').toLowerCase();
    return (
        error.code === 'PGRST204' ||
        error.code === '42703' ||
        msg.includes('qris_image_url') ||
        msg.includes('whatsapp_number')
    );
};

const formatWriteError = (error) => {
    if (!error) return 'Terjadi kesalahan saat menyimpan ke database.';
    const msg = String(error.message || '');
    if (error.code === '42501' || msg.toLowerCase().includes('permission denied')) {
        return 'Izin tulis database ditolak (permission denied). Jalankan sql/donasi_santri_restore_writes.sql di Supabase SQL Editor (Project Angsuran).';
    }
    return msg;
};

const readLocalStore = () => {
    try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
    } catch {
        // Ignore malformed local store
    }
    return {
        settingsByYear: {
            2027: { ...DEFAULT_SETTINGS, tahun: 2027 }
        },
        transactions: [],
        dailyByYear: {}
    };
};

const writeLocalStore = (store) => {
    try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(store));
    } catch (e) {
        console.warn('Failed to persist local Donasi Santri store:', e);
    }
};

const ensureLocalDailyYear = (store, tahun) => {
    const key = String(tahun);
    if (!Array.isArray(store.dailyByYear[key]) || store.dailyByYear[key].length === 0) {
        store.dailyByYear[key] = generateCalendarDaysForYear(tahun);
        writeLocalStore(store);
    }
    return store.dailyByYear[key];
};

const mergeCalendarDays = (tahun, dbDays = []) => {
    const baseDays = generateCalendarDaysForYear(tahun);
    if (!dbDays || dbDays.length === 0) return baseDays;
    const map = new Map(dbDays.map((d) => [String(d.tanggal).slice(0, 10), d]));
    return baseDays.map((base) => {
        const existing = map.get(base.tanggal);
        return existing ? { ...base, ...existing } : base;
    });
};

/**
 * Load all Donasi Santri data for a given fiscal year.
 */
export async function loadDonasiSantriYear(tahun = 2027) {
    const yearNum = Number(tahun) || 2027;

    if (!isSupabaseConfigured()) {
        const store = readLocalStore();
        const settings = store.settingsByYear[String(yearNum)] || { ...DEFAULT_SETTINGS, tahun: yearNum };
        const transactions = (store.transactions || []).filter((t) => Number(t.tahun) === yearNum);
        const dailyRecords = ensureLocalDailyYear(store, yearNum);
        const availableYears = Object.keys(store.settingsByYear || { 2027: true })
            .map(Number)
            .sort((a, b) => b - a);
        return {
            storageMode: 'local',
            needsSqlSetup: false,
            availableYears: availableYears.length ? availableYears : [2027],
            settings,
            analytics: computeDonasiSantriAnalytics(transactions, dailyRecords, settings)
        };
    }

    try {
        const db = await resolveSupabaseClient();
        if (!db) {
            const store = readLocalStore();
            const settings = store.settingsByYear[String(yearNum)] || { ...DEFAULT_SETTINGS, tahun: yearNum };
            const transactions = (store.transactions || []).filter((t) => Number(t.tahun) === yearNum);
            const dailyRecords = ensureLocalDailyYear(store, yearNum);
            return {
                storageMode: 'local',
                needsSqlSetup: true,
                availableYears: [2027],
                settings,
                analytics: computeDonasiSantriAnalytics(transactions, dailyRecords, settings)
            };
        }

        const [settingsRes, allYearsRes, txRes, dailyRes] = await Promise.all([
            db
                .from('santri_donasi_settings')
                .select('*')
                .eq('tahun', yearNum)
                .maybeSingle(),
            db
                .from('santri_donasi_settings')
                .select('tahun')
                .order('tahun', { ascending: false }),
            db
                .from('santri_donasi_transactions')
                .select('*')
                .eq('tahun', yearNum)
                .order('tanggal', { ascending: false, nullsFirst: true })
                .order('created_at', { ascending: false }),
            db
                .from('santri_transport_daily')
                .select('*')
                .eq('tahun', yearNum)
                .order('tanggal', { ascending: true })
        ]);

        const firstErr = settingsRes.error || allYearsRes.error || txRes.error || dailyRes.error;
        if (firstErr) {
            if (isTableMissingError(firstErr)) {
                const store = readLocalStore();
                const settings = store.settingsByYear[String(yearNum)] || { ...DEFAULT_SETTINGS, tahun: yearNum };
                const transactions = (store.transactions || []).filter((t) => Number(t.tahun) === yearNum);
                const dailyRecords = ensureLocalDailyYear(store, yearNum);
                return {
                    storageMode: 'local',
                    needsSqlSetup: true,
                    availableYears: [2027],
                    settings,
                    analytics: computeDonasiSantriAnalytics(transactions, dailyRecords, settings)
                };
            }
            throw firstErr;
        }

        const dbSettings = settingsRes.data || { ...DEFAULT_SETTINGS, tahun: yearNum };
        const localStore = readLocalStore();
        const localSettings = localStore.settingsByYear?.[String(yearNum)] || {};
        const settings = {
            ...DEFAULT_SETTINGS,
            ...dbSettings,
            qris_image_url: dbSettings.qris_image_url || localSettings.qris_image_url || '',
            whatsapp_number: normalizeWhatsappNumber(
                dbSettings.whatsapp_number || localSettings.whatsapp_number || DEFAULT_WHATSAPP_NUMBER
            )
        };
        const availableYears = Array.from(
            new Set([yearNum, ...(allYearsRes.data || []).map((r) => Number(r.tahun))])
        ).sort((a, b) => b - a);

        const mergedDaily = mergeCalendarDays(yearNum, dailyRes.data || []);

        return {
            storageMode: 'supabase',
            needsSqlSetup: false,
            needsQrisMigration: dbSettings && !Object.prototype.hasOwnProperty.call(dbSettings, 'qris_image_url'),
            availableYears,
            settings,
            analytics: computeDonasiSantriAnalytics(txRes.data || [], mergedDaily, settings)
        };
    } catch (err) {
        console.error('Error loading Donasi Santri data:', err);
        const store = readLocalStore();
        const settings = store.settingsByYear[String(yearNum)] || { ...DEFAULT_SETTINGS, tahun: yearNum };
        const transactions = (store.transactions || []).filter((t) => Number(t.tahun) === yearNum);
        const dailyRecords = ensureLocalDailyYear(store, yearNum);
        return {
            storageMode: 'local',
            needsSqlSetup: isTableMissingError(err),
            error: err.message,
            availableYears: [yearNum],
            settings,
            analytics: computeDonasiSantriAnalytics(transactions, dailyRecords, settings)
        };
    }
}

export async function saveDonasiSantriSettings(tahun, updates, storageMode = 'supabase') {
    const yearNum = Number(tahun) || 2027;
    const basePayload = {
        tahun: yearNum,
        min_donation: Number(updates.min_donation ?? 15000),
        transport_rate: Number(updates.transport_rate ?? 15000),
        sheet_url: updates.sheet_url ?? DEFAULT_SHEET_URL,
        updated_by: updates.updated_by || 'Ardy'
    };
    const fullPayload = {
        ...basePayload,
        qris_image_url: updates.qris_image_url ?? '',
        whatsapp_number: normalizeWhatsappNumber(updates.whatsapp_number || DEFAULT_WHATSAPP_NUMBER)
    };

    // Always cache QRIS/WA in localStore as immediate fallback
    const localStore = readLocalStore();
    localStore.settingsByYear[String(yearNum)] = {
        ...(localStore.settingsByYear[String(yearNum)] || DEFAULT_SETTINGS),
        ...fullPayload
    };
    writeLocalStore(localStore);

    if (storageMode !== 'supabase' || !isSupabaseConfigured()) {
        return { success: true, data: localStore.settingsByYear[String(yearNum)] };
    }

    const db = await resolveSupabaseClient();
    if (!db) return { success: false, error: 'Tabel Supabase belum tersedia.' };

    const { data, error } = await db
        .from('santri_donasi_settings')
        .upsert(fullPayload, { onConflict: 'tahun' })
        .select()
        .single();

    if (error && isMissingColumnError(error)) {
        const fallbackRes = await db
            .from('santri_donasi_settings')
            .upsert(basePayload, { onConflict: 'tahun' })
            .select()
            .single();
        if (fallbackRes.error) return { success: false, error: formatWriteError(fallbackRes.error) };
        return {
            success: true,
            needsQrisMigration: true,
            data: { ...fallbackRes.data, ...fullPayload }
        };
    }

    if (error) return { success: false, error: formatWriteError(error) };
    return { success: true, data };
}

export async function createDonasiTransaction(tx, storageMode = 'supabase') {
    const tanggal = tx.tanggal || null;
    const tahun = Number(tx.tahun) || (tanggal ? Number(tanggal.slice(0, 4)) : 2027);
    const payload = {
        tahun,
        tanggal,
        bulan_label: tx.bulan_label || getMonthLabelFromDate(tanggal) || '',
        jenis_transaksi: tx.jenis_transaksi || 'Donasi Masuk',
        nama_donatur_keperluan: String(tx.nama_donatur_keperluan || '').trim(),
        metode_bayar: tx.metode_bayar || 'Transfer',
        jml_santri: Number(tx.jml_santri) || 0,
        jml_hari: Number(tx.jml_hari) || 0,
        nominal: Number(tx.nominal) || 0,
        keterangan: String(tx.keterangan || '').trim()
    };

    if (storageMode !== 'supabase' || !isSupabaseConfigured()) {
        const store = readLocalStore();
        const created = {
            ...payload,
            id: `local-tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            created_at: new Date().toISOString()
        };
        store.transactions = [created, ...(store.transactions || [])];
        writeLocalStore(store);
        return { success: true, data: created };
    }

    const db = await resolveSupabaseClient();
    if (!db) return { success: false, error: 'Tabel Supabase belum tersedia.' };

    const { data, error } = await db
        .from('santri_donasi_transactions')
        .insert(payload)
        .select()
        .single();

    if (error) return { success: false, error: formatWriteError(error) };
    return { success: true, data };
}

export async function updateDonasiTransaction(id, tx, storageMode = 'supabase') {
    const tanggal = tx.tanggal || null;
    const tahun = Number(tx.tahun) || (tanggal ? Number(tanggal.slice(0, 4)) : 2027);
    const payload = {
        tahun,
        tanggal,
        bulan_label: tx.bulan_label || getMonthLabelFromDate(tanggal) || '',
        jenis_transaksi: tx.jenis_transaksi || 'Donasi Masuk',
        nama_donatur_keperluan: String(tx.nama_donatur_keperluan || '').trim(),
        metode_bayar: tx.metode_bayar || 'Transfer',
        jml_santri: Number(tx.jml_santri) || 0,
        jml_hari: Number(tx.jml_hari) || 0,
        nominal: Number(tx.nominal) || 0,
        keterangan: String(tx.keterangan || '').trim()
    };

    if (storageMode !== 'supabase' || !isSupabaseConfigured()) {
        const store = readLocalStore();
        store.transactions = (store.transactions || []).map((item) =>
            item.id === id ? { ...item, ...payload, updated_at: new Date().toISOString() } : item
        );
        writeLocalStore(store);
        return { success: true };
    }

    const db = await resolveSupabaseClient();
    if (!db) return { success: false, error: 'Tabel Supabase belum tersedia.' };

    const { data, error } = await db
        .from('santri_donasi_transactions')
        .update(payload)
        .eq('id', id)
        .select()
        .single();

    if (error) return { success: false, error: formatWriteError(error) };
    return { success: true, data };
}

export async function deleteDonasiTransaction(id, storageMode = 'supabase') {
    if (storageMode !== 'supabase' || !isSupabaseConfigured()) {
        const store = readLocalStore();
        store.transactions = (store.transactions || []).filter((item) => item.id !== id);
        writeLocalStore(store);
        return { success: true };
    }

    const db = await resolveSupabaseClient();
    if (!db) return { success: false, error: 'Tabel Supabase belum tersedia.' };

    const { error } = await db
        .from('santri_donasi_transactions')
        .delete()
        .eq('id', id);

    if (error) return { success: false, error: formatWriteError(error) };
    return { success: true };
}

export async function upsertDailyTransport(dayRecord, updates, transportRate = 15000, storageMode = 'supabase') {
    const tanggal = String(dayRecord.tanggal).slice(0, 10);
    const tahun = Number(dayRecord.tahun) || Number(tanggal.slice(0, 4)) || 2027;
    const hadir = updates.hadir !== undefined ? Boolean(updates.hadir) : Boolean(dayRecord.hadir);
    const tarif = hadir
        ? Number(updates.tarif !== undefined ? updates.tarif : transportRate)
        : 0;
    const catatan = updates.catatan !== undefined ? String(updates.catatan) : String(dayRecord.catatan || '');

    const payload = {
        tahun,
        tanggal,
        hari: dayRecord.hari || getDayNameFromDate(tanggal),
        bulan_label: dayRecord.bulan_label || getMonthLabelFromDate(tanggal),
        hadir,
        tarif,
        catatan
    };

    if (storageMode !== 'supabase' || !isSupabaseConfigured()) {
        const store = readLocalStore();
        const key = String(tahun);
        const days = ensureLocalDailyYear(store, tahun);
        store.dailyByYear[key] = days.map((d) =>
            d.tanggal === tanggal ? { ...d, ...payload } : d
        );
        writeLocalStore(store);
        return { success: true, data: payload };
    }

    const db = await resolveSupabaseClient();
    if (!db) return { success: false, error: 'Tabel Supabase belum tersedia.' };

    const { data, error } = await db
        .from('santri_transport_daily')
        .upsert(payload, { onConflict: 'tahun,tanggal' })
        .select()
        .single();

    if (error) return { success: false, error: formatWriteError(error) };
    return { success: true, data };
}

export async function seedYearDailyCalendar(tahun, storageMode = 'supabase') {
    const yearNum = Number(tahun) || 2027;
    const days = generateCalendarDaysForYear(yearNum).map(({ id: _id, ...rest }) => rest);

    if (storageMode !== 'supabase' || !isSupabaseConfigured()) {
        const store = readLocalStore();
        ensureLocalDailyYear(store, yearNum);
        return { success: true, count: days.length };
    }

    const db = await resolveSupabaseClient();
    if (!db) return { success: false, error: 'Tabel Supabase belum tersedia.' };

    const { error } = await db
        .from('santri_transport_daily')
        .upsert(days, { onConflict: 'tahun,tanggal', ignoreDuplicates: true });

    if (error) return { success: false, error: error.message };
    return { success: true, count: days.length };
}

/**
 * Apply parsed spreadsheet buffer (either from Google Sheet URL fetch or local XLSX upload).
 */
export async function importWorkbookBufferToStore(
    arrayBuffer,
    {
        targetYear = 2027,
        replaceExisting = false,
        syncRulesFromSheet = false,
        sheetUrl = DEFAULT_SHEET_URL,
        storageMode = 'supabase',
        updatedBy = 'Ardy'
    } = {}
) {
    const XLSX = await import('xlsx');
    const parsed = parseWorkbookBuffer(XLSX, arrayBuffer, targetYear);
    const activeYear = parsed.detectedYear || Number(targetYear) || 2027;

    if (storageMode !== 'supabase' || !isSupabaseConfigured()) {
        const store = readLocalStore();
        const prevSettings = store.settingsByYear[String(activeYear)] || { ...DEFAULT_SETTINGS, tahun: activeYear };
        store.settingsByYear[String(activeYear)] = {
            ...prevSettings,
            tahun: activeYear,
            min_donation:
                syncRulesFromSheet && parsed.detectedMinDonation
                    ? parsed.detectedMinDonation
                    : prevSettings.min_donation,
            transport_rate:
                syncRulesFromSheet && parsed.detectedTransportRate
                    ? parsed.detectedTransportRate
                    : prevSettings.transport_rate,
            sheet_url: sheetUrl || prevSettings.sheet_url,
            last_synced_at: new Date().toISOString()
        };

        if (replaceExisting) {
            store.transactions = (store.transactions || []).filter((t) => Number(t.tahun) !== activeYear);
        }

        const existingMap = new Map(
            (store.transactions || [])
                .filter((t) => t.external_key)
                .map((t) => [t.external_key, t])
        );
        parsed.transactions.forEach((tx, idx) => {
            const key = tx.external_key || `sheet-${activeYear}-${idx}`;
            existingMap.set(key, {
                ...tx,
                id: existingMap.get(key)?.id || `local-tx-${activeYear}-${idx}`,
                external_key: key
            });
        });

        const nonKeyed = (store.transactions || []).filter((t) => !t.external_key);
        store.transactions = [...Array.from(existingMap.values()), ...nonKeyed];

        if (parsed.dailyRecords.length > 0) {
            const dailyMap = new Map(
                ensureLocalDailyYear(store, activeYear).map((d) => [d.tanggal, d])
            );
            parsed.dailyRecords.forEach((d) => {
                dailyMap.set(d.tanggal, { ...(dailyMap.get(d.tanggal) || {}), ...d, id: `daily-${d.tanggal}` });
            });
            store.dailyByYear[String(activeYear)] = Array.from(dailyMap.values()).sort((a, b) =>
                a.tanggal.localeCompare(b.tanggal)
            );
        }

        writeLocalStore(store);
        return {
            success: true,
            tahun: activeYear,
            transactionsImported: parsed.transactions.length,
            dailyImported: parsed.dailyRecords.length
        };
    }

    // Supabase mode
    const db = await resolveSupabaseClient();
    if (!db) return { success: false, error: 'Tabel Supabase belum tersedia.' };

    const { data: currentSettings } = await db
        .from('santri_donasi_settings')
        .select('*')
        .eq('tahun', activeYear)
        .maybeSingle();

    const nextSettings = {
        tahun: activeYear,
        min_donation:
            syncRulesFromSheet && parsed.detectedMinDonation
                ? parsed.detectedMinDonation
                : currentSettings?.min_donation ?? 15000,
        transport_rate:
            syncRulesFromSheet && parsed.detectedTransportRate
                ? parsed.detectedTransportRate
                : currentSettings?.transport_rate ?? 15000,
        sheet_url: sheetUrl || currentSettings?.sheet_url || DEFAULT_SHEET_URL,
        last_synced_at: new Date().toISOString(),
        updated_by: updatedBy
    };

    const { error: settingsErr } = await db
        .from('santri_donasi_settings')
        .upsert(nextSettings, { onConflict: 'tahun' });
    if (settingsErr) return { success: false, error: settingsErr.message };

    if (replaceExisting) {
        const { error: delErr } = await db
            .from('santri_donasi_transactions')
            .delete()
            .eq('tahun', activeYear);
        if (delErr) return { success: false, error: delErr.message };
    }

    if (parsed.transactions.length > 0) {
        const { error: txErr } = await db
            .from('santri_donasi_transactions')
            .upsert(parsed.transactions, { onConflict: 'external_key' });
        if (txErr) return { success: false, error: txErr.message };
    }

    if (parsed.dailyRecords.length > 0) {
        const chunkSize = 150;
        for (let i = 0; i < parsed.dailyRecords.length; i += chunkSize) {
            const chunk = parsed.dailyRecords.slice(i, i + chunkSize);
            const { error: dailyErr } = await db
                .from('santri_transport_daily')
                .upsert(chunk, { onConflict: 'tahun,tanggal' });
            if (dailyErr) return { success: false, error: dailyErr.message };
        }
    }

    return {
        success: true,
        tahun: activeYear,
        transactionsImported: parsed.transactions.length,
        dailyImported: parsed.dailyRecords.length
    };
}

/**
 * Fetch and sync directly from a public Google Sheet URL.
 */
export async function syncFromGoogleSheetUrl(sheetUrl, options = {}) {
    const exportUrl = getGoogleSheetExportUrl(sheetUrl);
    if (!exportUrl) {
        return { success: false, error: 'Link Google Sheet tidak valid.' };
    }

    try {
        const resp = await fetch(exportUrl, { cache: 'no-store' });
        if (!resp.ok) {
            return {
                success: false,
                error: `Gagal mengunduh Google Sheet (HTTP ${resp.status}). Pastikan akses spreadsheet diset "Anyone with the link can view".`
            };
        }
        const buffer = await resp.arrayBuffer();
        return await importWorkbookBufferToStore(buffer, { ...options, sheetUrl });
    } catch (err) {
        return {
            success: false,
            error: `Koneksi ke Google Sheet gagal (${err.message}). Anda juga bisa mengunduh .xlsx dari Google Sheet lalu mengunggahnya lewat tombol Import Excel.`
        };
    }
}
