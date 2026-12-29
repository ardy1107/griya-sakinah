/**
 * Monitoring & Analytics Helpers for Angsuran Module
 * Shared across Dashboard & PaymentMonitoring for 2025, 2026, 2027, and future years.
 */

export const MONTHS_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const MONTHS_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

export const ALL_STATUS_FILTERS = [
    'Lunas',
    'Kurang Bayar',
    'Belum Bayar',
    'Konfirmasi Ibu Devi',
    'No Respon',
    'Menunggu Pelunasan',
    'Belum Mulai / Lainnya'
];

export const EDITABLE_FOLLOWUP_STATUSES = [
    'Belum Bayar',
    'Konfirmasi Ibu Devi',
    'No Respon',
    'Menunggu Pelunasan',
    'Belum Mulai / Lainnya'
];

export const STATUS_COLORS = {
    Lunas: '#10b981',
    'Kurang Bayar': '#f59e0b',
    'Konfirmasi Ibu Devi': '#0ea5e9',
    'No Respon': '#ef4444',
    'Belum Bayar': '#f97316',
    'Menunggu Pelunasan': '#64748b',
    'Belum Mulai / Lainnya': '#94a3b8'
};

/**
 * Derive Blok group ("Blok A", "Blok B", or "Lainnya") from blockNumber.
 */
export const getUnitBlockGroup = (blockNumber = '') => {
    const clean = String(blockNumber).trim().toUpperCase();
    if (clean.startsWith('A')) return 'Blok A';
    if (clean.startsWith('B')) return 'Blok B';
    return 'Lainnya';
};

/**
 * Natural block sort: A-1, A-2, ..., A-18, B-1, B-2, ...
 */
export const compareBlockNumber = (a = '', b = '') => {
    const parse = (val) => {
        const match = String(val).trim().match(/^([A-Za-z]+)-?(\d+)/);
        if (match) return { letter: match[1].toUpperCase(), num: parseInt(match[2], 10) };
        return { letter: String(val), num: 0 };
    };
    const pa = parse(a);
    const pb = parse(b);
    if (pa.letter !== pb.letter) return pa.letter.localeCompare(pb.letter);
    return pa.num - pb.num;
};

/**
 * Parse payment period reliably from paymentMonthKey ("YYYY-MM-DD", "YYYY-MM", "M-YYYY")
 * or fallback to paymentDate / createdAt.
 */
export const parsePaymentPeriod = (payment) => {
    if (!payment) return null;
    const key = payment.paymentMonthKey;

    if (typeof key === 'string' && key.includes('-')) {
        const parts = key.split('-').map((p) => parseInt(p, 10));
        if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
            // "YYYY-MM-DD" or "YYYY-MM"
            if (parts[0] >= 1900) {
                return {
                    year: parts[0],
                    monthIndex: Math.min(11, Math.max(0, parts[1] - 1))
                };
            }
            // Legacy 0-indexed "M-YYYY"
            if (parts[1] >= 1900) {
                return {
                    year: parts[1],
                    monthIndex: Math.min(11, Math.max(0, parts[0]))
                };
            }
        }
    }

    const fallbackDate = payment.paymentDate || payment.createdAt;
    if (fallbackDate) {
        const d = new Date(fallbackDate);
        if (!Number.isNaN(d.getTime())) {
            return { year: d.getFullYear(), monthIndex: d.getMonth() };
        }
    }

    return null;
};

/**
 * Collect sorted list of available years (2025, 2026, 2027, currentYear, nextYear, plus data years).
 */
export const getAvailableYears = (payments = [], monthlyStatuses = []) => {
    const currentYear = new Date().getFullYear();
    const yearSet = new Set([2025, 2026, 2027, currentYear, currentYear + 1]);

    payments.forEach((p) => {
        const period = parsePaymentPeriod(p);
        if (period?.year) yearSet.add(period.year);
    });

    monthlyStatuses.forEach((s) => {
        if (s?.year) yearSet.add(Number(s.year));
    });

    return Array.from(yearSet).sort((a, b) => b - a);
};

/**
 * Build normalized monitoring rows for requested year(s) and month(s).
 */
export const buildMonitoringRecords = ({
    units = [],
    payments = [],
    monthlyStatuses = [],
    years = [],
    monthFilter = 'all'
}) => {
    const now = new Date();
    const nowYear = now.getFullYear();
    const nowMonth = now.getMonth();

    // Index payments by `${unitId}|${year}|${monthIndex}`
    const paymentIndex = new Map();
    payments.forEach((p) => {
        if (p.category && p.category !== 'pokok') return;
        const period = parsePaymentPeriod(p);
        if (!period) return;
        const key = `${p.unitId}|${period.year}|${period.monthIndex}`;
        const existing = paymentIndex.get(key) || [];
        existing.push(p);
        paymentIndex.set(key, existing);
    });

    // Index tambahan (addon) payments in the same period so notes/amount stay transparent
    const addonIndex = new Map();
    payments.forEach((p) => {
        if (p.category !== 'tambahan') return;
        const period = parsePaymentPeriod(p);
        if (!period) return;
        const key = `${p.unitId}|${period.year}|${period.monthIndex}`;
        addonIndex.set(key, (addonIndex.get(key) || 0) + Number(p.amount || 0));
    });

    // Index manual follow-up statuses by `${unitId}|${year}|${monthIndex}`
    const statusIndex = new Map();
    monthlyStatuses.forEach((s) => {
        const key = `${s.unitId}|${Number(s.year)}|${Number(s.month) - 1}`;
        statusIndex.set(key, s);
    });

    const sortedUnits = [...units].sort((a, b) =>
        compareBlockNumber(a.blockNumber, b.blockNumber)
    );

    const targetMonths =
        monthFilter === 'all'
            ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
            : [Number(monthFilter)];

    const rows = [];

    years.forEach((year) => {
        targetMonths.forEach((monthIndex) => {
            sortedUnits.forEach((unit) => {
                const key = `${unit.id}|${year}|${monthIndex}`;
                const unitPayments = paymentIndex.get(key) || [];
                const addonTotal = addonIndex.get(key) || 0;
                const manualStatus = statusIndex.get(key);

                const standardAmount = Number(unit.monthlyPayment || 0);
                const paidAmount = unitPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
                const primaryPayment = unitPayments[0] || null;
                const blockGroup = getUnitBlockGroup(unit.blockNumber);
                const blockClean = String(unit.blockNumber || '').replace(/[^A-Za-z0-9]/g, '');
                const txId = `TRX-${year}-${String(monthIndex + 1).padStart(2, '0')}-${blockClean}`;

                let derivedStatus;
                if (paidAmount > 0) {
                    const isExplicitShortfall = unitPayments.some((p) => p.status === 'kurang_bayar');
                    if (isExplicitShortfall || (standardAmount > 0 && paidAmount < standardAmount)) {
                        derivedStatus = 'Kurang Bayar';
                    } else {
                        derivedStatus = 'Lunas';
                    }
                } else if (manualStatus?.status) {
                    derivedStatus = manualStatus.status;
                } else if (unit.status === 'pending_lunas') {
                    derivedStatus = 'Menunggu Pelunasan';
                } else if (unit.status === 'lunas' || standardAmount === 0) {
                    derivedStatus = 'Belum Mulai / Lainnya';
                } else if (year > nowYear || (year === nowYear && monthIndex > nowMonth)) {
                    derivedStatus = 'Belum Mulai / Lainnya';
                } else {
                    derivedStatus = 'Belum Bayar';
                }

                const shortfallAmount =
                    derivedStatus === 'Kurang Bayar'
                        ? Math.max(0, standardAmount - paidAmount)
                        : derivedStatus === 'Belum Bayar' ||
                            derivedStatus === 'No Respon' ||
                            derivedStatus === 'Konfirmasi Ibu Devi'
                            ? standardAmount
                            : 0;

                const installmentNos = unitPayments
                    .map((p) => p.installmentNo)
                    .filter((n) => n !== null && n !== undefined);

                const installmentLabel =
                    installmentNos.length > 0
                        ? `Ke-${installmentNos.join(' & ')}`
                        : '-';

                const notes =
                    primaryPayment?.notes ||
                    manualStatus?.notes ||
                    (derivedStatus === 'Lunas' ? `Angsuran ${installmentLabel}` : derivedStatus);

                rows.push({
                    id: key,
                    txId,
                    unitId: unit.id,
                    unit,
                    year,
                    monthIndex,
                    monthName: MONTHS_ID[monthIndex],
                    monthShort: MONTHS_SHORT[monthIndex],
                    blockGroup,
                    blockNumber: unit.blockNumber,
                    residentName: unit.residentName,
                    phone: unit.phone,
                    dueDay: unit.dueDay,
                    standardAmount,
                    paidAmount,
                    addonTotal,
                    shortfallAmount,
                    paymentDate: primaryPayment ? (primaryPayment.paymentDate || primaryPayment.createdAt) : null,
                    installmentLabel,
                    status: derivedStatus,
                    notes: String(notes).replace(/\s*\[TRX-[^\]]+\]$/, ''),
                    primaryPayment,
                    allPayments: unitPayments
                });
            });
        });
    });

    return rows;
};

/**
 * Filter rows and aggregate KPIs + 4 Dashboard charts in one place.
 */
export const computeMonitoringAnalytics = ({
    units = [],
    payments = [],
    monthlyStatuses = [],
    yearFilter = 'all',
    monthFilter = 'all',
    blockFilter = 'all',
    statusFilter = 'all',
    searchTerm = ''
}) => {
    const availableYears = getAvailableYears(payments, monthlyStatuses);
    const activeYears = yearFilter === 'all'
        ? availableYears.filter((y) => y <= new Date().getFullYear() + 1)
        : [Number(yearFilter)];

    // Build rows across active year(s) for KPI + table
    const scopedRows = buildMonitoringRecords({
        units,
        payments,
        monthlyStatuses,
        years: activeYears,
        monthFilter
    });

    // Apply block & status & search filters
    const query = searchTerm.trim().toLowerCase();
    const applyBlockStatusSearch = (row) => {
        if (blockFilter !== 'all' && row.blockGroup !== blockFilter) return false;
        if (statusFilter !== 'all' && row.status !== statusFilter) return false;
        if (query) {
            const hay = `${row.blockNumber} ${row.residentName} ${row.txId} ${row.notes}`.toLowerCase();
            if (!hay.includes(query)) return false;
        }
        return true;
    };

    const filteredRows = scopedRows.filter(applyBlockStatusSearch);

    // 4 KPI Cards
    const totalIncome = filteredRows.reduce((sum, r) => sum + r.paidAmount, 0);
    const lunasCount = filteredRows.filter((r) => r.status === 'Lunas').length;
    const noResponOrUnpaidCount = filteredRows.filter(
        (r) => r.status === 'No Respon' || r.status === 'Belum Bayar'
    ).length;
    const confirmOrShortfallCount = filteredRows.filter(
        (r) => r.status === 'Konfirmasi Ibu Devi' || r.status === 'Kurang Bayar'
    ).length;

    // Cross-Year Monthly Trend (compare baseYear vs prevYear across Jan..Des, respecting Block & Status filters)
    const targetYear = yearFilter === 'all' ? new Date().getFullYear() : Number(yearFilter);
    const prevYear = targetYear - 1;
    const compareYears = [prevYear, targetYear];

    const trendRows = buildMonitoringRecords({
        units,
        payments,
        monthlyStatuses,
        years: compareYears,
        monthFilter: 'all'
    }).filter((row) => {
        if (blockFilter !== 'all' && row.blockGroup !== blockFilter) return false;
        if (statusFilter !== 'all' && row.status !== statusFilter) return false;
        return true;
    });

    const monthlyTrend = MONTHS_SHORT.map((short, idx) => {
        const prevTotal = trendRows
            .filter((r) => r.year === prevYear && r.monthIndex === idx)
            .reduce((sum, r) => sum + r.paidAmount, 0);
        const currTotal = trendRows
            .filter((r) => r.year === targetYear && r.monthIndex === idx)
            .reduce((sum, r) => sum + r.paidAmount, 0);
        return {
            month: short,
            [String(prevYear)]: prevTotal,
            [String(targetYear)]: currTotal
        };
    });

    // Block Comparison (Blok A vs Blok B)
    const blockAIncome = filteredRows
        .filter((r) => r.blockGroup === 'Blok A')
        .reduce((sum, r) => sum + r.paidAmount, 0);
    const blockBIncome = filteredRows
        .filter((r) => r.blockGroup === 'Blok B')
        .reduce((sum, r) => sum + r.paidAmount, 0);

    const blockComparison = [
        { name: 'Blok A', total: blockAIncome },
        { name: 'Blok B', total: blockBIncome }
    ];

    // Status Composition (Pie / Donut)
    const statusMap = new Map();
    filteredRows.forEach((r) => {
        statusMap.set(r.status, (statusMap.get(r.status) || 0) + 1);
    });
    const statusComposition = ALL_STATUS_FILTERS
        .map((name) => ({
            name,
            value: statusMap.get(name) || 0,
            color: STATUS_COLORS[name] || '#64748b'
        }))
        .filter((item) => item.value > 0);

    // Yearly & Block Summary (all available years that have payments or are <= currentYear + 1)
    const allYearRows = buildMonitoringRecords({
        units,
        payments,
        monthlyStatuses,
        years: availableYears.slice().sort((a, b) => a - b),
        monthFilter
    }).filter((row) => {
        if (blockFilter !== 'all' && row.blockGroup !== blockFilter) return false;
        if (statusFilter !== 'all' && row.status !== statusFilter) return false;
        return true;
    });

    const yearlyByBlock = availableYears
        .slice()
        .sort((a, b) => a - b)
        .map((yr) => {
            const yrRows = allYearRows.filter((r) => r.year === yr);
            return {
                year: String(yr),
                blokA: yrRows.filter((r) => r.blockGroup === 'Blok A').reduce((s, r) => s + r.paidAmount, 0),
                blokB: yrRows.filter((r) => r.blockGroup === 'Blok B').reduce((s, r) => s + r.paidAmount, 0)
            };
        });

    return {
        availableYears,
        compareYears,
        filteredRows,
        kpis: {
            totalIncome,
            lunasCount,
            noResponOrUnpaidCount,
            confirmOrShortfallCount
        },
        charts: {
            monthlyTrend,
            blockComparison,
            statusComposition,
            yearlyByBlock
        }
    };
};
