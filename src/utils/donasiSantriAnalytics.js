/**
 * Analytics, Audit Engine, and Spreadsheet Parser/Exporter
 * for Donasi Santri Musholla As-Sakinah.
 * Reproduces all formulas across:
 *   - Transaksi 2027
 *   - Transportasi Harian 2027
 *   - Rekap & Analitik 2027
 *   - HELPER DATA
 *   - Dashboard HP 2027 & DASHBOARD LAPTOP 2027
 */

export const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const DAY_NAMES_ID = [
    'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
];

export const QUARTER_LABELS = [
    'Q1 (Jan-Mar)',
    'Q2 (Apr-Jun)',
    'Q3 (Jul-Sep)',
    'Q4 (Okt-Des)'
];

export const TRANSACTION_TYPES = [
    'Donasi Masuk',
    'Pengeluaran',
    'Pengeluaran Transport',
    'Pengeluaran Lainnya'
];

export const PAYMENT_METHODS = ['Transfer', 'Cash'];

export const DEFAULT_SHEET_URL =
    'https://docs.google.com/spreadsheets/d/1bqJxDsSlHvlxoNkUNAMX5lv-DthNVso96OSt7MHNJP8/edit?usp=sharing';

export const DEFAULT_WHATSAPP_NUMBER = '6285247515122';

export const DEFAULT_SETTINGS = {
    tahun: 2027,
    min_donation: 15000,
    transport_rate: 15000,
    sheet_url: DEFAULT_SHEET_URL,
    qris_image_url: '',
    whatsapp_number: DEFAULT_WHATSAPP_NUMBER,
    last_synced_at: null
};

export function normalizeWhatsappNumber(phone) {
    const digits = String(phone || DEFAULT_WHATSAPP_NUMBER).replace(/\D/g, '');
    if (!digits) return DEFAULT_WHATSAPP_NUMBER;
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    if (digits.startsWith('8')) return `62${digits}`;
    return digits;
}

export function buildDonationWhatsAppMessage({ nama, nominal, metode, catatan, tahun = 2027 }) {
    const lines = [
        `Assalamu'alaikum Pak Ardy, saya ingin konfirmasi Donasi Santri Musholla As-Sakinah (${tahun}):`,
        `• Nama Donatur: ${String(nama || '-').trim()}`,
        `• Nominal: ${formatRupiah(nominal)}`,
        `• Metode Bayar: ${metode || 'QRIS'}`
    ];
    if (catatan && String(catatan).trim()) {
        lines.push(`• Catatan: ${String(catatan).trim()}`);
    }
    lines.push('');
    if (metode === 'QRIS') {
        lines.push('Berikut saya lampirkan screenshot bukti pembayaran QRIS. Jazakumullahu khairan.');
    } else {
        lines.push('Mohon info waktu/tempat penyerahan donasi tunainya. Jazakumullahu khairan.');
    }
    return lines.join('\n');
}

export function buildDonationWhatsAppUrl(phone, payload) {
    const waNumber = normalizeWhatsappNumber(phone);
    const message = buildDonationWhatsAppMessage(payload);
    return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

export function formatRupiah(amount) {
    const num = Number(amount) || 0;
    const prefix = num < 0 ? '-Rp' : 'Rp';
    return `${prefix}${new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(num)))}`;
}

export function formatDateId(isoDate) {
    if (!isoDate) return '-';
    const parts = String(isoDate).slice(0, 10).split('-');
    if (parts.length !== 3) return String(isoDate);
    const [y, m, d] = parts.map(Number);
    if (!y || !m || !d) return String(isoDate);
    return `${d} ${MONTH_NAMES_ID[m - 1]?.slice(0, 3) || m} ${y}`;
}

export function getMonthLabelFromDate(isoDate) {
    if (!isoDate) return '';
    const parts = String(isoDate).slice(0, 10).split('-');
    if (parts.length !== 3) return '';
    const year = Number(parts[0]);
    const monthIdx = Number(parts[1]) - 1;
    if (!year || monthIdx < 0 || monthIdx > 11) return '';
    return `${MONTH_NAMES_ID[monthIdx]} ${year}`;
}

export function getDayNameFromDate(isoDate) {
    if (!isoDate) return '';
    const parts = String(isoDate).slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return '';
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return DAY_NAMES_ID[dt.getUTCDay()] || '';
}

export function getQuarterFromMonthIndex(monthIdx) {
    if (monthIdx < 0 || monthIdx > 11) return '';
    return QUARTER_LABELS[Math.floor(monthIdx / 3)];
}

export function getMonthIndexFromLabel(bulanLabel, fallbackDate) {
    if (bulanLabel) {
        const lower = String(bulanLabel).toLowerCase();
        const found = MONTH_NAMES_ID.findIndex((m) => lower.includes(m.toLowerCase()));
        if (found !== -1) return found;
    }
    if (fallbackDate) {
        const parts = String(fallbackDate).slice(0, 10).split('-');
        if (parts.length === 3) {
            const idx = Number(parts[1]) - 1;
            if (idx >= 0 && idx <= 11) return idx;
        }
    }
    return -1;
}

export function isExpenseType(jenis) {
    return typeof jenis === 'string' && jenis.startsWith('Pengeluaran');
}

/**
 * Generate full calendar days (365 or 366 days) for a given year.
 */
export function generateCalendarDaysForYear(year) {
    const y = Number(year) || 2027;
    const days = [];
    const start = Date.UTC(y, 0, 1);
    const end = Date.UTC(y + 1, 0, 1);
    for (let ms = start; ms < end; ms += 86400000) {
        const d = new Date(ms);
        const yyyy = d.getUTCFullYear();
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(d.getUTCDate()).padStart(2, '0');
        const iso = `${yyyy}-${mm}-${dd}`;
        days.push({
            id: `daily-${iso}`,
            tahun: y,
            tanggal: iso,
            hari: DAY_NAMES_ID[d.getUTCDay()],
            bulan_label: `${MONTH_NAMES_ID[d.getUTCMonth()]} ${yyyy}`,
            hadir: false,
            tarif: 0,
            catatan: ''
        });
    }
    return days;
}

/**
 * Evaluate audit check ("Status Cek") for a single transaction row.
 */
export function evaluateTransactionAudit(tx, settings = DEFAULT_SETTINGS) {
    const minDonation = Number(settings?.min_donation ?? 15000);
    const transportRate = Number(settings?.transport_rate ?? 15000);

    const jenis = tx?.jenis_transaksi || '';
    const nominal = Number(tx?.nominal);
    const hasNominal = tx?.nominal !== '' && tx?.nominal !== null && tx?.nominal !== undefined && !Number.isNaN(nominal) && nominal > 0;
    const hasDate = Boolean(tx?.tanggal);
    const hasName = Boolean(String(tx?.nama_donatur_keperluan || '').trim());
    const jmlSantri = Number(tx?.jml_santri) || 0;
    const jmlHari = Number(tx?.jml_hari) || 0;

    if (!jenis) {
        return {
            statusCek: 'Periksa: Jenis',
            isValid: false,
            issues: ['Jenis transaksi kosong']
        };
    }

    const issues = [];
    if (!hasDate) issues.push('Tanpa tanggal');
    if (!hasName) issues.push('Tanpa nama/keperluan');

    if (jenis === 'Donasi Masuk') {
        if (!hasNominal || nominal < minDonation) {
            return {
                statusCek: `Periksa: Min ${formatRupiah(minDonation)}`,
                isValid: false,
                issues: [...issues, `Nominal di bawah ${formatRupiah(minDonation)}`]
            };
        }
        if (issues.length > 0) {
            return {
                statusCek: `Periksa: ${issues.join(', ')}`,
                isValid: false,
                issues
            };
        }
        return { statusCek: 'OK (Sesuai)', isValid: true, issues: [] };
    }

    if (jenis === 'Pengeluaran' || jenis === 'Pengeluaran Transport') {
        const expected = jmlSantri * jmlHari * transportRate;
        if (!(jmlSantri > 0 && jmlHari > 0 && hasNominal && nominal === expected)) {
            return {
                statusCek: `Periksa: Tarif ${formatRupiah(transportRate)}/hr`,
                isValid: false,
                issues: [...issues, `Nominal tidak sesuai (${jmlSantri}×${jmlHari}×${formatRupiah(transportRate)})`]
            };
        }
        if (issues.length > 0) {
            return {
                statusCek: `Periksa: ${issues.join(', ')}`,
                isValid: false,
                issues
            };
        }
        return { statusCek: 'OK (Sesuai)', isValid: true, issues: [] };
    }

    if (jenis === 'Pengeluaran Lainnya') {
        if (!hasNominal) {
            return {
                statusCek: 'Periksa: Nominal Kosong',
                isValid: false,
                issues: [...issues, 'Nominal belum diisi']
            };
        }
        if (issues.length > 0) {
            return {
                statusCek: `Periksa: ${issues.join(', ')}`,
                isValid: false,
                issues
            };
        }
        return { statusCek: 'OK (Sesuai)', isValid: true, issues: [] };
    }

    return {
        statusCek: 'Periksa: Jenis',
        isValid: false,
        issues: ['Jenis transaksi tidak dikenali']
    };
}

/**
 * Filter transactions and daily transport records based on interactive Global Filter state.
 */
export function applyGlobalFilters(transactions = [], dailyRecords = [], filters = {}) {
    const {
        bulan = 'SEMUA',
        triwulan = 'SEMUA',
        jenis = 'SEMUA',
        metode = 'SEMUA',
        kehadiran = 'SEMUA',
        search = ''
    } = filters;

    const searchLower = String(search || '').trim().toLowerCase();

    const filteredTransactions = transactions.filter((tx) => {
        const mIdx = getMonthIndexFromLabel(tx.bulan_label, tx.tanggal);
        const bulanText = mIdx >= 0 ? `${MONTH_NAMES_ID[mIdx]} ${tx.tahun || (tx.tanggal ? tx.tanggal.slice(0, 4) : '')}`.trim() : (tx.bulan_label || '');
        const qLabel = mIdx >= 0 ? getQuarterFromMonthIndex(mIdx) : '';

        if (bulan !== 'SEMUA' && bulanText !== bulan && tx.bulan_label !== bulan) return false;
        if (triwulan !== 'SEMUA' && qLabel !== triwulan) return false;
        if (jenis !== 'SEMUA') {
            if (jenis === 'Pengeluaran') {
                if (!isExpenseType(tx.jenis_transaksi)) return false;
            } else if (tx.jenis_transaksi !== jenis) {
                return false;
            }
        }
        if (metode !== 'SEMUA' && tx.metode_bayar !== metode) return false;
        if (searchLower) {
            const haystack = `${tx.nama_donatur_keperluan || ''} ${tx.keterangan || ''} ${tx.jenis_transaksi || ''} ${tx.metode_bayar || ''}`.toLowerCase();
            if (!haystack.includes(searchLower)) return false;
        }
        return true;
    });

    const filteredDaily = dailyRecords.filter((day) => {
        const mIdx = getMonthIndexFromLabel(day.bulan_label, day.tanggal);
        const qLabel = mIdx >= 0 ? getQuarterFromMonthIndex(mIdx) : '';

        if (bulan !== 'SEMUA' && day.bulan_label !== bulan) return false;
        if (triwulan !== 'SEMUA' && qLabel !== triwulan) return false;
        if (kehadiran !== 'SEMUA') {
            const statusText = day.hadir ? 'Hadir' : 'Tidak Hadir';
            if (statusText !== kehadiran) return false;
        }
        if (searchLower) {
            const haystack = `${day.tanggal || ''} ${day.hari || ''} ${day.bulan_label || ''} ${day.catatan || ''}`.toLowerCase();
            if (!haystack.includes(searchLower)) return false;
        }
        return true;
    });

    const filteredDonasiMasuk = filteredTransactions
        .filter((t) => t.jenis_transaksi === 'Donasi Masuk')
        .reduce((acc, t) => acc + (Number(t.nominal) || 0), 0);

    const filteredPengeluaranTx = filteredTransactions
        .filter((t) => isExpenseType(t.jenis_transaksi))
        .reduce((acc, t) => acc + (Number(t.nominal) || 0), 0);

    const filteredTransport = filteredDaily
        .filter((d) => d.hadir)
        .reduce((acc, d) => acc + (Number(d.tarif) || 0), 0);

    const filteredHadirCount = filteredDaily.filter((d) => d.hadir).length;

    return {
        filteredTransactions,
        filteredDaily,
        summary: {
            donasiMasuk: filteredDonasiMasuk,
            pengeluaranTx: filteredPengeluaranTx,
            pengeluaranTransport: filteredTransport,
            totalPengeluaran: filteredPengeluaranTx + filteredTransport,
            kehadiranCount: filteredHadirCount
        }
    };
}

/**
 * Compute full analytics matching all sheets in the Google Spreadsheet.
 */
export function computeDonasiSantriAnalytics(
    rawTransactions = [],
    rawDailyRecords = [],
    settings = DEFAULT_SETTINGS
) {
    const tahun = Number(settings?.tahun) || 2027;
    const minDonation = Number(settings?.min_donation ?? 15000);
    const transportRate = Number(settings?.transport_rate ?? 15000);

    // Enrich transactions with audit status
    const transactions = rawTransactions.map((tx) => {
        const bulan_label = tx.bulan_label || getMonthLabelFromDate(tx.tanggal) || '';
        const audit = evaluateTransactionAudit(tx, settings);
        return {
            ...tx,
            bulan_label,
            nominal: Number(tx.nominal) || 0,
            jml_santri: Number(tx.jml_santri) || 0,
            jml_hari: Number(tx.jml_hari) || 0,
            statusCek: audit.statusCek,
            isValid: audit.isValid,
            auditIssues: audit.issues
        };
    });

    const dailyRecords = rawDailyRecords.map((d) => {
        const tarif = d.hadir ? (Number(d.tarif) > 0 ? Number(d.tarif) : transportRate) : 0;
        return {
            ...d,
            hadir: Boolean(d.hadir),
            statusKehadiran: d.hadir ? 'Hadir' : 'Tidak Hadir',
            tarif
        };
    });

    // Monthly Breakdown (Jan - Dec)
    const monthly = MONTH_NAMES_ID.map((monthName, idx) => ({
        monthIndex: idx,
        shortMonth: monthName.slice(0, 3),
        bulan: `${monthName} ${tahun}`,
        triwulan: getQuarterFromMonthIndex(idx),
        uangMasuk: 0,
        uangKeluarTx: 0,
        transportHarian: 0,
        uangKeluar: 0,
        saldoBersih: 0,
        saldoKumulatif: 0,
        hariHadir: 0
    }));

    transactions.forEach((tx) => {
        const mIdx = getMonthIndexFromLabel(tx.bulan_label, tx.tanggal);
        if (mIdx < 0 || mIdx > 11) return;
        if (tx.jenis_transaksi === 'Donasi Masuk') {
            monthly[mIdx].uangMasuk += tx.nominal;
        } else if (isExpenseType(tx.jenis_transaksi)) {
            monthly[mIdx].uangKeluarTx += tx.nominal;
        }
    });

    dailyRecords.forEach((day) => {
        const mIdx = getMonthIndexFromLabel(day.bulan_label, day.tanggal);
        if (mIdx < 0 || mIdx > 11) return;
        if (day.hadir) {
            monthly[mIdx].hariHadir += 1;
            monthly[mIdx].transportHarian += day.tarif;
        }
    });

    let runningSaldo = 0;
    monthly.forEach((m) => {
        m.uangKeluar = m.uangKeluarTx + m.transportHarian;
        m.saldoBersih = m.uangMasuk - m.uangKeluar;
        runningSaldo += m.saldoBersih;
        m.saldoKumulatif = runningSaldo;
    });

    // Totals
    const totalUangMasuk = transactions
        .filter((t) => t.jenis_transaksi === 'Donasi Masuk')
        .reduce((sum, t) => sum + t.nominal, 0);

    const totalPengeluaranTx = transactions
        .filter((t) => isExpenseType(t.jenis_transaksi))
        .reduce((sum, t) => sum + t.nominal, 0);

    const totalTransportHarian = dailyRecords
        .filter((d) => d.hadir)
        .reduce((sum, d) => sum + d.tarif, 0);

    const totalUangKeluar = totalPengeluaranTx + totalTransportHarian;
    const saldoAkhirKas = totalUangMasuk - totalUangKeluar;

    const hariHadirTotal = dailyRecords.filter((d) => d.hadir).length;
    const totalHariTercatat = dailyRecords.length;
    const kehadiranPct = totalHariTercatat > 0 ? (hariHadirTotal / totalHariTercatat) * 100 : 0;

    const hariSantriTx = transactions
        .filter((t) => isExpenseType(t.jenis_transaksi))
        .reduce((sum, t) => sum + t.jml_santri * t.jml_hari, 0);

    const totalHariSantriTerbayar = hariSantriTx + hariHadirTotal;
    const totalPengeluaranSeharusnya = totalHariSantriTerbayar * transportRate;

    // Quarterly Analysis (Q1 - Q4)
    const quarterly = QUARTER_LABELS.map((qLabel) => {
        const monthsInQ = monthly.filter((m) => m.triwulan === qLabel);
        const uangMasuk = monthsInQ.reduce((s, m) => s + m.uangMasuk, 0);
        const uangKeluar = monthsInQ.reduce((s, m) => s + m.uangKeluar, 0);
        const saldoBersih = uangMasuk - uangKeluar;
        const hariHadir = monthsInQ.reduce((s, m) => s + m.hariHadir, 0);
        return {
            triwulan: qLabel,
            uangMasuk,
            uangKeluar,
            saldoBersih,
            hariHadir,
            kontribusiPct: totalUangMasuk > 0 ? (uangMasuk / totalUangMasuk) * 100 : 0,
            status: saldoBersih >= 0 ? 'Surplus' : 'Defisit'
        };
    });

    // Payment Method Distribution
    const transferTotal = transactions
        .filter((t) => t.jenis_transaksi === 'Donasi Masuk' && t.metode_bayar === 'Transfer')
        .reduce((s, t) => s + t.nominal, 0);
    const cashTotal = transactions
        .filter((t) => t.jenis_transaksi === 'Donasi Masuk' && t.metode_bayar === 'Cash')
        .reduce((s, t) => s + t.nominal, 0);
    const donasiMethodSum = transferTotal + cashTotal;

    const paymentMethods = [
        {
            metode: 'Transfer',
            total: transferTotal,
            persentase: donasiMethodSum > 0 ? (transferTotal / donasiMethodSum) * 100 : 0,
            keterangan: transferTotal > 0 ? 'Aktif' : 'Belum ada'
        },
        {
            metode: 'Cash',
            total: cashTotal,
            persentase: donasiMethodSum > 0 ? (cashTotal / donasiMethodSum) * 100 : 0,
            keterangan: cashTotal > 0 ? 'Aktif' : 'Belum ada'
        }
    ];

    // Donor Leaderboard (All donor names displayed)
    const donorMap = new Map();
    transactions
        .filter((t) => t.jenis_transaksi === 'Donasi Masuk' && String(t.nama_donatur_keperluan || '').trim() !== '')
        .forEach((t) => {
            const name = String(t.nama_donatur_keperluan).trim();
            const existing = donorMap.get(name) || {
                nama: name,
                totalSumbangan: 0,
                jumlahTransaksi: 0,
                lastTanggal: t.tanggal || ''
            };
            existing.totalSumbangan += t.nominal;
            existing.jumlahTransaksi += 1;
            if (t.tanggal && (!existing.lastTanggal || t.tanggal > existing.lastTanggal)) {
                existing.lastTanggal = t.tanggal;
            }
            donorMap.set(name, existing);
        });

    const donors = Array.from(donorMap.values()).sort(
        (a, b) => b.totalSumbangan - a.totalSumbangan || a.nama.localeCompare(b.nama, 'id')
    );

    // Data Quality Monitoring (HELPER DATA)
    const totalBarisTransaksi = transactions.length;
    const tanpaTanggal = transactions.filter((t) => !t.tanggal).length;
    const tanpaNominal = transactions.filter((t) => !(t.nominal > 0)).length;
    const tanpaNama = transactions.filter((t) => !String(t.nama_donatur_keperluan || '').trim()).length;
    const barisPerluDiperiksa = transactions.filter((t) => !t.isValid).length;
    const kelengkapanPct =
        totalBarisTransaksi === 0
            ? 100
            : Math.max(0, (1 - (tanpaTanggal + tanpaNominal + tanpaNama) / (totalBarisTransaksi * 3)) * 100);

    const dataQuality = {
        totalBarisTransaksi,
        tanpaTanggal,
        tanpaNominal,
        tanpaNama,
        barisPerluDiperiksa,
        kelengkapanPct,
        totalHariTercatat
    };

    // Automated Insights (HELPER DATA)
    const topIncomeMonth = monthly.reduce((best, cur) => (cur.uangMasuk > best.uangMasuk ? cur : best), monthly[0]);
    const topExpenseMonth = monthly.reduce((best, cur) => (cur.uangKeluar > best.uangKeluar ? cur : best), monthly[0]);
    const topQuarter = quarterly.reduce((best, cur) => (cur.uangMasuk > best.uangMasuk ? cur : best), quarterly[0]);
    const dominantMethod =
        donasiMethodSum === 0
            ? 'Belum ada donasi masuk'
            : transferTotal >= cashTotal
            ? `Transfer (${paymentMethods[0].persentase.toFixed(1)}%)`
            : `Cash (${paymentMethods[1].persentase.toFixed(1)}%)`;

    const insights = [
        {
            topic: 'Bulan Pemasukan Tertinggi',
            text:
                topIncomeMonth && topIncomeMonth.uangMasuk > 0
                    ? `${topIncomeMonth.bulan} (${formatRupiah(topIncomeMonth.uangMasuk)})`
                    : 'Belum ada pemasukan tercatat'
        },
        {
            topic: 'Bulan Pengeluaran Tertinggi',
            text:
                topExpenseMonth && topExpenseMonth.uangKeluar > 0
                    ? `${topExpenseMonth.bulan} (${formatRupiah(topExpenseMonth.uangKeluar)})`
                    : 'Belum ada pengeluaran tercatat'
        },
        {
            topic: 'Metode Bayar Dominan',
            text: dominantMethod
        },
        {
            topic: 'Triwulan Aktivitas Tertinggi',
            text:
                topQuarter && topQuarter.uangMasuk > 0
                    ? `${topQuarter.triwulan} (${formatRupiah(topQuarter.uangMasuk)})`
                    : 'Belum ada aktivitas kas'
        },
        {
            topic: 'Kehadiran Santri',
            text: `${hariHadirTotal} hari hadir dari ${totalHariTercatat} hari (${kehadiranPct.toFixed(1)}%)`
        },
        {
            topic: 'Status Audit & Validasi',
            text:
                barisPerluDiperiksa === 0
                    ? 'VALID 100% - Tidak ada baris bermasalah'
                    : `PERLU PERHATIAN - ${barisPerluDiperiksa} baris perlu diperiksa`
        }
    ];

    return {
        tahun,
        settings: { minDonation, transportRate },
        kpis: {
            totalUangMasuk,
            totalUangKeluar,
            totalPengeluaranTx,
            totalTransportHarian,
            saldoAkhirKas,
            statusKas: saldoAkhirKas >= 0 ? 'Surplus / Aman' : 'Defisit',
            jumlahTransaksi: totalBarisTransaksi,
            totalHariSantriTerbayar,
            totalPengeluaranSeharusnya,
            hariHadirTotal,
            totalHariTercatat,
            kehadiranPct,
            barisPerluDiperiksa
        },
        transactions,
        dailyRecords,
        monthly,
        quarterly,
        paymentMethods,
        donors,
        dataQuality,
        insights,
        monthOptions: ['SEMUA', ...monthly.map((m) => m.bulan)]
    };
}

/**
 * Convert Google Sheet share/edit URL to public XLSX export URL.
 */
export function extractGoogleSheetId(url) {
    const match = String(url || '').match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : null;
}

export function getGoogleSheetExportUrl(url) {
    const id = extractGoogleSheetId(url);
    if (!id) return null;
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`;
}

/**
 * Convert Excel serial number or JS Date / string into timezone-safe YYYY-MM-DD.
 */
export function parseSpreadsheetDate(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number' && val > 20000 && val < 90000) {
        const ms = Math.round((val - 25569) * 86400 * 1000);
        const dt = new Date(ms);
        const y = dt.getUTCFullYear();
        const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const d = String(dt.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
        // Use UTC+8 adjustment if near midnight UTC from Excel date parsing
        const shifted = new Date(val.getTime() + 12 * 3600 * 1000);
        const y = shifted.getUTCFullYear();
        const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
        const d = String(shifted.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    const slash = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (slash) {
        const [, dd, mm, yyyy] = slash;
        return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    }
    return null;
}

/**
 * Parse an XLSX ArrayBuffer (from Google Sheet export or file upload) using SheetJS.
 */
export function parseWorkbookBuffer(XLSX, arrayBuffer, fallbackYear = 2027) {
    const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: false });

    const transaksiSheetName =
        wb.SheetNames.find((n) => n.toLowerCase().includes('transaksi')) || wb.SheetNames[0];
    const transportSheetName =
        wb.SheetNames.find((n) => n.toLowerCase().includes('transport')) || null;
    const rekapSheetName =
        wb.SheetNames.find((n) => n.toLowerCase().includes('rekap')) || null;

    // Extract year from sheet names if present (e.g. "Transaksi 2027")
    const yearMatch = (transaksiSheetName || '').match(/20\d{2}/);
    const detectedYear = yearMatch ? Number(yearMatch[0]) : Number(fallbackYear) || 2027;

    // Extract parameters from Rekap & Analitik if present
    let detectedMinDonation = null;
    let detectedTransportRate = null;
    if (rekapSheetName) {
        const rekapRows = XLSX.utils.sheet_to_json(wb.Sheets[rekapSheetName], { header: 1, defval: '' });
        for (const row of rekapRows) {
            const label = String(row[6] || '').toLowerCase();
            if (label.includes('minimal iuran')) {
                const v = Number(row[7]);
                if (!Number.isNaN(v) && v > 0) detectedMinDonation = v;
            }
            if (label.includes('tarif transportasi')) {
                const v = Number(row[7]);
                if (!Number.isNaN(v) && v > 0) detectedTransportRate = v;
            }
        }
    }

    // Parse Transaksi sheet
    const parsedTransactions = [];
    if (transaksiSheetName) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[transaksiSheetName], {
            header: 1,
            defval: ''
        });
        for (let i = 1; i < rows.length; i++) {
            const r = rows[i];
            if (!r || r.every((cell) => cell === '' || cell === null || cell === undefined)) continue;

            const tanggal = parseSpreadsheetDate(r[0]);
            const bulanRaw = String(r[1] || '').trim();
            const jenisRaw = String(r[2] || '').trim();
            const namaRaw = String(r[3] || '').trim();
            const metodeRaw = String(r[4] || '').trim();
            const jmlSantri = Number(r[5]) || 0;
            const jmlHari = Number(r[6]) || 0;
            const nominal = Number(r[7]) || 0;
            const ketRaw = String(r[8] || '').trim();

            // Skip completely unpopulated rows except if at least one substantive field is filled
            const hasAnyContent =
                Boolean(tanggal) ||
                Boolean(namaRaw) ||
                nominal > 0 ||
                jmlSantri > 0 ||
                jmlHari > 0 ||
                Boolean(ketRaw) ||
                Boolean(jenisRaw);
            if (!hasAnyContent) continue;

            const jenis_transaksi = TRANSACTION_TYPES.includes(jenisRaw) ? jenisRaw : 'Donasi Masuk';
            const metode_bayar = PAYMENT_METHODS.includes(metodeRaw) ? metodeRaw : 'Transfer';
            const tahun = tanggal ? Number(tanggal.slice(0, 4)) : detectedYear;
            const bulan_label = bulanRaw || getMonthLabelFromDate(tanggal) || '';

            parsedTransactions.push({
                tahun,
                tanggal,
                bulan_label,
                jenis_transaksi,
                nama_donatur_keperluan: namaRaw,
                metode_bayar,
                jml_santri: jmlSantri,
                jml_hari: jmlHari,
                nominal,
                keterangan: ketRaw,
                external_key: `sheet-${detectedYear}-r${i + 1}`
            });
        }
    }

    // Parse Transportasi Harian sheet
    const parsedDaily = [];
    if (transportSheetName) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[transportSheetName], {
            header: 1,
            defval: ''
        });
        for (let i = 1; i < rows.length; i++) {
            const r = rows[i];
            if (!r || !r[0]) continue;
            const tanggal = parseSpreadsheetDate(r[0]);
            if (!tanggal) continue;
            const tahun = Number(tanggal.slice(0, 4));
            const hadirBool =
                r[3] === true ||
                String(r[3]).toUpperCase() === 'TRUE' ||
                String(r[4]).trim().toLowerCase() === 'hadir';
            const rate = detectedTransportRate || 15000;
            const tarifVal = Number(r[5]) || (hadirBool ? rate : 0);

            parsedDaily.push({
                tahun,
                tanggal,
                hari: String(r[1] || getDayNameFromDate(tanggal)),
                bulan_label: String(r[2] || getMonthLabelFromDate(tanggal)),
                hadir: hadirBool,
                tarif: hadirBool ? tarifVal : 0,
                catatan: String(r[6] || '').trim()
            });
        }
    }

    return {
        detectedYear,
        detectedMinDonation,
        detectedTransportRate,
        transactions: parsedTransactions,
        dailyRecords: parsedDaily
    };
}

/**
 * Export full dataset to a multi-sheet XLSX workbook matching the Google Sheet structure.
 */
export function buildExportWorkbook(XLSX, analytics) {
    const wb = XLSX.utils.book_new();
    const { tahun, kpis, transactions, dailyRecords, monthly, quarterly, paymentMethods, donors, dataQuality, insights, settings } = analytics;

    // 1. Ringkasan & KPI
    const kpiSheetData = [
        ['LAPORAN DONASI SANTRI MUSHOLLA AS-SAKINAH', `Tahun Anggaran ${tahun}`],
        ['Minimal Donasi', settings.minDonation, 'Tarif Transport/Santri/Hari', settings.transportRate],
        [],
        ['RINGKASAN EKSEKUTIF', 'NILAI'],
        ['Total Uang Masuk (Rp)', kpis.totalUangMasuk],
        ['Total Uang Keluar (Rp)', kpis.totalUangKeluar],
        ['Saldo Akhir Kas (Rp)', kpis.saldoAkhirKas],
        ['Status Kas', kpis.statusKas],
        ['Jumlah Transaksi', kpis.jumlahTransaksi],
        ['Hari-Santri Terbayar', kpis.totalHariSantriTerbayar],
        ['Kehadiran Santri', `${kpis.hariHadirTotal} / ${kpis.totalHariTercatat} hari (${kpis.kehadiranPct.toFixed(1)}%)`],
        ['Total Transportasi Harian (Rp)', kpis.totalTransportHarian],
        ['Baris Perlu Diperiksa (Audit)', kpis.barisPerluDiperiksa],
        [],
        ['INSIGHT OTOMATIS', 'HASIL'],
        ...insights.map((i) => [i.topic, i.text]),
        [],
        ['KUALITAS DATA', 'NILAI'],
        ['Total Baris Transaksi', dataQuality.totalBarisTransaksi],
        ['Transaksi Tanpa Tanggal', dataQuality.tanpaTanggal],
        ['Transaksi Tanpa Nominal', dataQuality.tanpaNominal],
        ['Transaksi Tanpa Nama/Keperluan', dataQuality.tanpaNama],
        ['Kelengkapan Data (%)', `${dataQuality.kelengkapanPct.toFixed(1)}%`]
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(kpiSheetData), `Ringkasan ${tahun}`);

    // 2. Transaksi
    const txRows = [
        ['Tanggal', 'Bulan', 'Jenis Transaksi', 'Nama Donatur / Keperluan', 'Metode Bayar', 'Jml Santri', 'Jml Hari', 'Nominal (Rp)', 'Keterangan', 'Status Cek'],
        ...transactions.map((t) => [
            t.tanggal || '',
            t.bulan_label || '',
            t.jenis_transaksi,
            t.nama_donatur_keperluan || '',
            t.metode_bayar,
            t.jml_santri || 0,
            t.jml_hari || 0,
            t.nominal || 0,
            t.keterangan || '',
            t.statusCek
        ])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(txRows), `Transaksi ${tahun}`);

    // 3. Transportasi Harian
    const dailyRows = [
        ['Tanggal', 'Hari', 'Bulan', 'Santri Hadir?', 'Status Kehadiran', 'Uang Transportasi (Rp)', 'Catatan'],
        ...dailyRecords.map((d) => [
            d.tanggal,
            d.hari,
            d.bulan_label,
            d.hadir,
            d.statusKehadiran,
            d.tarif || 0,
            d.catatan || ''
        ])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dailyRows), `Transportasi Harian ${tahun}`);

    // 4. Rekap & Analitik
    const rekapRows = [
        ['REKAPITULASI BULANAN'],
        ['Bulan', 'Triwulan', 'Uang Masuk (Rp)', 'Uang Keluar (Rp)', 'Saldo Bersih (Rp)', 'Saldo Kumulatif (Rp)', 'Hari Hadir', 'Transport Harian (Rp)'],
        ...monthly.map((m) => [
            m.bulan, m.triwulan, m.uangMasuk, m.uangKeluar, m.saldoBersih, m.saldoKumulatif, m.hariHadir, m.transportHarian
        ]),
        [],
        ['ANALISIS TRIWULAN'],
        ['Triwulan', 'Uang Masuk (Rp)', 'Uang Keluar (Rp)', 'Saldo Bersih (Rp)', 'Hari Hadir', 'Kontribusi (%)', 'Status'],
        ...quarterly.map((q) => [
            q.triwulan, q.uangMasuk, q.uangKeluar, q.saldoBersih, q.hariHadir, `${q.kontribusiPct.toFixed(1)}%`, q.status
        ]),
        [],
        ['METODE BAYAR', 'Total Donasi (Rp)', 'Persentase (%)', 'Keterangan'],
        ...paymentMethods.map((p) => [p.metode, p.total, `${p.persentase.toFixed(1)}%`, p.keterangan]),
        [],
        ['DAFTAR DONATUR', 'Total Sumbangan (Rp)', 'Jumlah Transaksi', 'Donasi Terakhir'],
        ...donors.map((d) => [d.nama, d.totalSumbangan, d.jumlahTransaksi, d.lastTanggal || '-'])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rekapRows), `Rekap & Analitik ${tahun}`);

    return wb;
}
