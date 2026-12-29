import {
    supabase,
    getDonations,
    getConstructionCosts,
    getSetting,
    updateSetting,
} from './supabase.js';
import {
    MONTHS_ID,
    DEFAULT_MUSHOLLA_SETTINGS,
    MATERIAL_CATEGORIES,
    VERIFIED_RESIDENTS,
    VERIFIED_YEARLY_SUMMARIES,
    VERIFIED_SOURCE_BREAKDOWN,
    VERIFIED_SPECIAL_PROJECTS,
    VERIFIED_TUKANG_PAYMENTS,
    VERIFIED_JENDELA_PINTU,
    VERIFIED_REKAP_PEMBANGUNAN,
    VERIFIED_PEMBUKUAN,
    VERIFIED_IURAN_BY_YEAR,
} from '../data/mushollaVerifiedData.js';

const MATERIAL_FALLBACK_SETTING_KEY = 'material_donations_json';

/**
 * Safely parse numeric setting with fallback.
 */
function toNumber(val, fallback = 0) {
    const num = Number(val);
    return Number.isFinite(num) ? num : fallback;
}

/**
 * Load editable Musholla settings from Supabase with verified defaults.
 */
export async function getMushollaSettings() {
    if (!supabase) return { ...DEFAULT_MUSHOLLA_SETTINGS };

    try {
        const { data, error } = await supabase
            .from('mush_settings')
            .select('key, value');

        if (error || !data) return { ...DEFAULT_MUSHOLLA_SETTINGS };

        const map = { ...DEFAULT_MUSHOLLA_SETTINGS };
        data.forEach((row) => {
            if (row.key === 'target_donasi' || row.key === 'target_iuran_bulanan') {
                map[row.key] = toNumber(row.value, map[row.key]);
            } else if (row.value !== null && row.value !== undefined && row.value !== '') {
                map[row.key] = row.value;
            }
        });
        return map;
    } catch {
        return { ...DEFAULT_MUSHOLLA_SETTINGS };
    }
}

export async function saveMushollaSettings(settingsObj) {
    const entries = Object.entries(settingsObj);
    for (const [key, value] of entries) {
        await updateSetting(key, String(value ?? ''));
    }
    return getMushollaSettings();
}

/**
 * Load non-cash material donations (Sumbangan Barang & Bahan).
 * Uses mush_material_donations table when available, falling back to mush_settings JSON store.
 */
export async function getMaterialDonations() {
    if (!supabase) return [];

    try {
        const { data, error } = await supabase
            .from('mush_material_donations')
            .select('*')
            .order('tanggal', { ascending: false });

        if (!error && Array.isArray(data)) {
            return data;
        }
    } catch {
        // Table may not exist yet — fallback below
    }

    try {
        const { data: jsonStr } = await getSetting(MATERIAL_FALLBACK_SETTING_KEY);
        if (jsonStr) {
            const parsed = JSON.parse(jsonStr);
            return Array.isArray(parsed) ? parsed : [];
        }
    } catch {
        // Ignore malformed fallback JSON
    }

    return [];
}

export async function createMaterialDonation(entry) {
    const payload = {
        tanggal: entry.tanggal || new Date().toISOString().split('T')[0],
        nama_donatur: entry.nama_donatur.trim(),
        blok: entry.blok || 'Umum',
        jenis_bahan: entry.jenis_bahan || 'Lainnya',
        jumlah: toNumber(entry.jumlah, 0),
        satuan: entry.satuan || 'Unit',
        keterangan: entry.keterangan?.trim() || '',
        link_bukti: entry.link_bukti?.trim() || '',
    };

    if (supabase) {
        try {
            const { data, error } = await supabase
                .from('mush_material_donations')
                .insert([payload])
                .select()
                .single();
            if (!error && data) return { data, error: null };
        } catch {
            // Fall through to settings JSON fallback
        }

        const existing = await getMaterialDonations();
        const item = { id: `mat-${Date.now()}`, ...payload, created_at: new Date().toISOString() };
        const updated = [item, ...existing];
        const { error: setErr } = await updateSetting(MATERIAL_FALLBACK_SETTING_KEY, JSON.stringify(updated));
        return { data: item, error: setErr };
    }

    return { data: null, error: new Error('Supabase tidak terkonfigurasi') };
}

/**
 * Parse structured metadata from mush_donations rows for 2027+ entries.
 * Supports both extended columns (tahun, bulan, jenis_pemasukan, blok_kategori)
 * and standard existing columns (tanggal_bayar, keterangan, mush_donors).
 */
function normalizeLiveDonation(row) {
    const dateStr = (row.tanggal_bayar || row.created_at || '').slice(0, 10);
    const parsedDate = dateStr ? new Date(dateStr) : new Date();
    const year = row.tahun || parsedDate.getFullYear();
    const month = row.bulan || (parsedDate.getMonth() + 1);
    const nama = row.mush_donors?.nama || row.nama_donatur || 'Donatur';
    const blok = row.blok_kategori || row.mush_donors?.blok_rumah || 'Donatur Luar / Lembaga';

    let jenisPemasukan = row.jenis_pemasukan || '';
    if (!jenisPemasukan && row.keterangan) {
        if (row.keterangan.startsWith('[Iuran Wajib Warga]')) jenisPemasukan = 'Iuran Wajib Warga';
        else if (row.keterangan.startsWith('[Infak & Kotak Amal]')) jenisPemasukan = 'Infak & Kotak Amal';
        else if (row.keterangan.startsWith('[Donasi Luar / Lainnya]')) jenisPemasukan = 'Donasi Luar / Lainnya';
    }
    if (!jenisPemasukan) {
        const isResident = VERIFIED_RESIDENTS.some((r) => r.nama.toLowerCase() === nama.toLowerCase());
        jenisPemasukan = isResident ? 'Iuran Wajib Warga' : 'Donasi Luar / Lainnya';
    }

    const cleanNote = (row.keterangan || '')
        .replace(/^\[(Iuran Wajib Warga|Infak & Kotak Amal|Donasi Luar \/ Lainnya)\]\s*/i, '')
        .trim();

    return {
        id: row.id,
        tanggal: dateStr,
        year,
        month,
        monthName: MONTHS_ID[month - 1] || '-',
        nama,
        blok,
        jenisPemasukan,
        nominal: toNumber(row.nominal, 0),
        metode: row.metode_bayar || 'Transfer',
        nomorReferensi: row.nomor_referensi || '-',
        catatan: cleanNote,
        isLive: true,
    };
}

function normalizeLiveExpense(row) {
    const dateStr = (row.tanggal || row.created_at || '').slice(0, 10);
    const parsedDate = dateStr ? new Date(dateStr) : new Date();
    return {
        id: row.id,
        year: parsedDate.getFullYear(),
        month: parsedDate.getMonth() + 1,
        bulanLabel: MONTHS_ID[parsedDate.getMonth()] || null,
        tanggal: dateStr,
        keterangan: row.keterangan || row.item_kategori || 'Pengeluaran',
        kategori: row.item_kategori || 'lainnya',
        masuk: 0,
        keluar: toNumber(row.nominal, 0),
        catatan: row.item_kategori ? `Kategori: ${row.item_kategori}` : null,
        linkBukti: row.bukti_url || null,
        isLive: true,
    };
}

/**
 * Load unified Musholla dataset merging locked verified spreadsheet data (2023-2026+)
 * with live Supabase records (2026+/2027+ additions, expenses, materials, settings).
 */
export async function loadUnifiedMushollaData() {
    const [settings, donationsRes, expensesRes, materialDonations] = await Promise.all([
        getMushollaSettings(),
        getDonations(),
        getConstructionCosts(),
        getMaterialDonations(),
    ]);

    const liveDonations = (donationsRes.data || []).map(normalizeLiveDonation);
    const liveExpenses = (expensesRes.data || []).map(normalizeLiveExpense);

    // Filter live donations & expenses by year >= 2027 (or explicitly added after spreadsheet cut-off)
    const liveDonations2027Plus = liveDonations.filter((d) => d.year >= 2027);
    const liveExpenses2027Plus = liveExpenses.filter((e) => e.year >= 2027);

    // Clone Iuran By Year and merge live 2027+ resident contributions
    const iuranByYear = JSON.parse(JSON.stringify(VERIFIED_IURAN_BY_YEAR));
    liveDonations2027Plus.forEach((d) => {
        if (d.jenisPemasukan === 'Iuran Wajib Warga') {
            const matchedResident = VERIFIED_RESIDENTS.find(
                (r) => r.nama.toLowerCase() === d.nama.toLowerCase()
            );
            if (matchedResident && iuranByYear[2027]?.residents[matchedResident.nama]) {
                const slot = iuranByYear[2027].residents[matchedResident.nama][d.month - 1];
                if (slot) {
                    slot.amount += d.nominal;
                    slot.date = d.tanggal || slot.date;
                }
            }
        }
    });

    // Yearly summaries merged with live 2027+ totals
    const liveMasuk2027 = liveDonations2027Plus.reduce((s, d) => s + d.nominal, 0);
    const liveKeluar2027 = liveExpenses2027Plus.reduce((s, e) => s + e.keluar, 0);

    const yearlySummaries = VERIFIED_YEARLY_SUMMARIES.map((row) => {
        if (row.year === 2027) {
            const pemasukan = row.pemasukan + liveMasuk2027;
            const pengeluaran = row.pengeluaran + liveKeluar2027;
            return {
                ...row,
                pemasukan,
                pengeluaran,
                saldoBersih: pemasukan - pengeluaran,
            };
        }
        return { ...row };
    });

    // Pembukuan merged with live 2027+
    const pembukuanByYear = {
        ...VERIFIED_PEMBUKUAN,
        2027: {
            year: 2027,
            totalMasuk: liveMasuk2027,
            totalKeluar: liveKeluar2027,
            saldoTahun: liveMasuk2027 - liveKeluar2027,
            auditNote: liveDonations2027Plus.length === 0 && liveExpenses2027Plus.length === 0
                ? 'Belum ada transaksi tercatat di tahun 2027+.'
                : null,
            entries: [
                ...liveDonations2027Plus.map((d) => ({
                    id: `live-in-${d.id}`,
                    year: 2027,
                    bulanLabel: d.monthName,
                    tanggal: d.tanggal,
                    keterangan: `${d.nama} (${d.jenisPemasukan})`,
                    masuk: d.nominal,
                    keluar: 0,
                    catatan: d.catatan || d.metode,
                    linkBukti: null,
                })),
                ...liveExpenses2027Plus,
            ].sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '')),
        },
    };

    // Per-resident multi-year summary
    const residentSummaries = VERIFIED_RESIDENTS.map((res) => {
        const y2023 = (iuranByYear[2023]?.residents[res.nama] || []).reduce((s, e) => s + e.amount, 0);
        const y2024 = (iuranByYear[2024]?.residents[res.nama] || []).reduce((s, e) => s + e.amount, 0);
        const y2025 = (iuranByYear[2025]?.residents[res.nama] || []).reduce((s, e) => s + e.amount, 0);
        const y2026 = (iuranByYear[2026]?.residents[res.nama] || []).reduce((s, e) => s + e.amount, 0);
        const y2027 = (iuranByYear[2027]?.residents[res.nama] || []).reduce((s, e) => s + e.amount, 0);
        return {
            ...res,
            y2023,
            y2024,
            y2025,
            y2026,
            y2027,
            totalAllTime: y2023 + y2024 + y2025 + y2026 + y2027,
        };
    });

    // Source breakdown updated with 2027+ live donations, unifying all resident blocks as Warga Jl. TMMD 124
    const residentBlockCategories = ['Warga Blok A', 'Warga Blok B', 'Warga GG. Sakinah & Kaplingan'];
    const wargaSrc = {
        kategori: 'Warga Jl. TMMD 124',
        y2023: residentSummaries.reduce((s, r) => s + r.y2023, 0),
        y2024: residentSummaries.reduce((s, r) => s + r.y2024, 0),
        y2025: residentSummaries.reduce((s, r) => s + r.y2025, 0),
        y2026: residentSummaries.reduce((s, r) => s + r.y2026, 0),
        y2027: residentSummaries.reduce((s, r) => s + r.y2027, 0),
        total: residentSummaries.reduce((s, r) => s + r.totalAllTime, 0),
        persentase: 0,
    };

    const otherSources = VERIFIED_SOURCE_BREAKDOWN
        .filter((src) => !residentBlockCategories.includes(src.kategori))
        .map((src) => {
            let extra2027 = 0;
            if (src.kategori === 'Bantuan AMCF / Donasi Luar') {
                extra2027 = liveDonations2027Plus
                    .filter((d) => d.jenisPemasukan === 'Donasi Luar / Lainnya')
                    .reduce((s, d) => s + d.nominal, 0);
            } else if (src.kategori === 'Kotak Amal Musholla') {
                extra2027 = liveDonations2027Plus
                    .filter((d) => d.jenisPemasukan === 'Infak & Kotak Amal')
                    .reduce((s, d) => s + d.nominal, 0);
            }
            const total = src.y2023 + src.y2024 + src.y2025 + src.y2026 + extra2027;
            return { ...src, y2027: extra2027, total };
        });

    const sourceBreakdown = [wargaSrc, ...otherSources];

    const grandSourceTotal = sourceBreakdown.reduce((s, x) => s + x.total, 0);
    sourceBreakdown.forEach((s) => {
        s.persentase = grandSourceTotal > 0 ? s.total / grandSourceTotal : 0;
    });

    // Material donations summary (Sumbangan Barang & Bahan)
    const materialSummary = MATERIAL_CATEGORIES.map((cat) => {
        const items = materialDonations.filter((m) => m.jenis_bahan === cat);
        const totalJumlah = items.reduce((s, m) => s + toNumber(m.jumlah, 0), 0);
        const satuanSet = [...new Set(items.map((m) => m.satuan).filter(Boolean))];
        return {
            jenisBahan: cat,
            totalJumlah,
            satuan: satuanSet.length > 0 ? satuanSet.join(', ') : '—',
            frekuensi: items.length,
        };
    });

    const totalPemasukanAllTime = yearlySummaries.reduce((s, y) => s + y.pemasukan, 0);
    const totalPengeluaranAllTime = yearlySummaries.reduce((s, y) => s + y.pengeluaran, 0);
    const saldoKasAllTime = totalPemasukanAllTime - totalPengeluaranAllTime;

    return {
        settings,
        residents: residentSummaries,
        yearlySummaries,
        sourceBreakdown,
        specialProjects: VERIFIED_SPECIAL_PROJECTS,
        tukangPayments: VERIFIED_TUKANG_PAYMENTS,
        jendelaPintu: VERIFIED_JENDELA_PINTU,
        rekapPembangunan: VERIFIED_REKAP_PEMBANGUNAN,
        pembukuanByYear,
        iuranByYear,
        donations2027Plus: liveDonations2027Plus,
        expenses2027Plus: liveExpenses2027Plus,
        materialDonations,
        materialSummary,
        kpisAllTime: {
            totalPemasukan: totalPemasukanAllTime,
            totalPengeluaran: totalPengeluaranAllTime,
            saldoKas: saldoKasAllTime,
            totalIuranWarga: residentSummaries.reduce((s, r) => s + r.totalAllTime, 0),
            activeDonorsCount: residentSummaries.filter((r) => r.totalAllTime > 0).length,
            totalWarga: residentSummaries.length,
        },
    };
}

/**
 * Filter dashboard metrics & donor list matching Dashboard Utama logic:
 * filterYear: 'All-Time' | '2023' | '2024' | '2025' | '2026' | '2027+'
 * filterMonth: 'all' | 1..12
 * filterBlok: 'all' | 'Blok A' | 'Blok B' | 'GG. Sakinah'
 * searchQuery: string
 */
export function computeFilteredDashboard(data, { filterYear = 'All-Time', filterMonth = 'all', filterBlok = 'all', searchQuery = '' }) {
    const yearNum = filterYear === 'All-Time' ? null : filterYear === '2027+' ? 2027 : Number(filterYear);
    const monthNum = filterMonth === 'all' ? null : Number(filterMonth);

    // 1. Filtered Pemasukan & Pengeluaran for KPI cards
    let totalPemasukan = 0;
    let totalPengeluaran = 0;

    if (!yearNum && !monthNum) {
        totalPemasukan = data.kpisAllTime.totalPemasukan;
        totalPengeluaran = data.kpisAllTime.totalPengeluaran;
    } else if (yearNum && !monthNum) {
        const yRow = data.yearlySummaries.find((y) => y.year === yearNum);
        totalPemasukan = yRow ? yRow.pemasukan : 0;
        totalPengeluaran = yRow ? yRow.pengeluaran : 0;
    } else {
        // Month-level filter across one year or all years from Pembukuan
        const targetYears = yearNum ? [yearNum] : [2023, 2024, 2025, 2026, 2027];
        targetYears.forEach((yr) => {
            const pb = data.pembukuanByYear[yr];
            if (!pb) return;
            pb.entries.forEach((e) => {
                if (!e.tanggal) return;
                const m = new Date(e.tanggal).getMonth() + 1;
                if (m === monthNum) {
                    totalPemasukan += e.masuk || 0;
                    totalPengeluaran += e.keluar || 0;
                }
            });
        });
    }

    // 2. Resident contribution table filtered by year, month, blok, search
    const q = searchQuery.trim().toLowerCase();
    const filteredResidents = data.residents
        .filter((res) => (filterBlok === 'all' ? true : res.blok === filterBlok))
        .filter((res) => (!q ? true : res.nama.toLowerCase().includes(q) || res.blok.toLowerCase().includes(q)))
        .map((res) => {
            const getYearVal = (yr) => {
                const entries = data.iuranByYear[yr]?.residents[res.nama] || [];
                if (!monthNum) return entries.reduce((s, e) => s + e.amount, 0);
                return entries
                    .filter((e) => e.month === monthNum)
                    .reduce((s, e) => s + e.amount, 0);
            };
            const f2023 = getYearVal(2023);
            const f2024 = getYearVal(2024);
            const f2025 = getYearVal(2025);
            const f2026 = getYearVal(2026);
            const f2027 = getYearVal(2027);

            const totalPeriode = yearNum === 2023 ? f2023
                : yearNum === 2024 ? f2024
                    : yearNum === 2025 ? f2025
                        : yearNum === 2026 ? f2026
                            : yearNum === 2027 ? f2027
                                : f2023 + f2024 + f2025 + f2026 + f2027;

            return {
                ...res,
                y2023: f2023,
                y2024: f2024,
                y2025: f2025,
                y2026: f2026,
                y2027: f2027,
                totalPeriode,
            };
        });

    const activeDonors = filteredResidents
        .filter((r) => r.totalPeriode > 0)
        .sort((a, b) => b.totalPeriode - a.totalPeriode);

    const totalIuranAktif = activeDonors.reduce((s, r) => s + r.totalPeriode, 0);

    // 3. Unified Warga Jl. TMMD 124 yearly contribution totals (no block boundaries)
    const wargaYearlyTotals = [
        { year: '2023', total: filteredResidents.reduce((s, r) => s + r.y2023, 0) },
        { year: '2024', total: filteredResidents.reduce((s, r) => s + r.y2024, 0) },
        { year: '2025', total: filteredResidents.reduce((s, r) => s + r.y2025, 0) },
        { year: '2026', total: filteredResidents.reduce((s, r) => s + r.y2026, 0) },
        { year: '2027+', total: filteredResidents.reduce((s, r) => s + r.y2027, 0) },
    ];

    return {
        saldoKas: totalPemasukan - totalPengeluaran,
        totalPemasukan,
        totalPengeluaran,
        totalIuranAktif,
        activeDonorCount: activeDonors.length,
        totalWargaCount: filteredResidents.length,
        activeDonors,
        allFilteredResidents: filteredResidents,
        wargaYearlyTotals,
    };
}

/**
 * Build Invoice & Kuitansi data matching spreadsheet sheet "Invoice & Kuitansi".
 */
export function buildResidentReceiptData(data, residentName, periode = 'All-Time (2023–2027+)', docType = 'BUKTI PEMBAYARAN (KUITANSI)') {
    const resident = data.residents.find((r) => r.nama === residentName) || data.residents[0];
    if (!resident) return null;

    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const docNumber = `INV/MSH/${ym}/${resident.docIndex}`;
    const targetPerBulan = toNumber(data.settings.target_iuran_bulanan, 50000);

    const rows = [
        { no: 1, yearKey: '2023', label: 'Iuran Kas Warga Tahun 2023', nominal: resident.y2023 },
        { no: 2, yearKey: '2024', label: 'Iuran Kas Warga Tahun 2024', nominal: resident.y2024 },
        { no: 3, yearKey: '2025', label: 'Iuran Kas Warga Tahun 2025', nominal: resident.y2025 },
        { no: 4, yearKey: '2026', label: 'Iuran Kas Warga Tahun 2026', nominal: resident.y2026 },
        { no: 5, yearKey: '2027+', label: 'Iuran Kas Warga Tahun 2027+', nominal: resident.y2027 },
    ].map((item) => ({
        ...item,
        status: item.nominal > 0 ? 'Lunas / Tercatat' : 'Belum Ada',
    }));

    const filteredRows = periode === 'All-Time (2023–2027+)'
        ? rows
        : rows.filter((r) => r.yearKey === periode);

    const totalKontribusi = filteredRows.reduce((s, r) => s + r.nominal, 0);
    const estimasiTarget = periode === 'All-Time (2023–2027+)' ? targetPerBulan * 58 : targetPerBulan * 12;

    return {
        docNumber,
        docType,
        tanggalDokumen: now.toISOString().split('T')[0],
        resident,
        periode,
        targetPerBulan,
        rows: filteredRows,
        totalKontribusi,
        estimasiTarget,
        selisihTarget: totalKontribusi - estimasiTarget,
        bendaharaName: data.settings.bendahara_name || DEFAULT_MUSHOLLA_SETTINGS.bendahara_name,
        rekeningMusholla: data.settings.rekening_musholla || DEFAULT_MUSHOLLA_SETTINGS.rekening_musholla,
        sekretariat: data.settings.sekretariat || DEFAULT_MUSHOLLA_SETTINGS.sekretariat,
    };
}
