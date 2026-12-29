import { jsPDF } from 'jspdf';
import { MONTHS_ID, getUnitBlockGroup } from './monitoringHelpers';

const formatRupiah = (num) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(Number(num || 0));
};

/**
 * Generate Official Kwitansi PDF (matches Google Sheet Invoice & Kwitansi layout)
 */
export const generateKwitansi = (payment, unit, options = {}) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    const payDateRaw = payment.paymentDate || payment.createdAt || new Date().toISOString();
    const payDateObj = new Date(payDateRaw);
    const payDateStr = Number.isNaN(payDateObj.getTime())
        ? '-'
        : payDateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    const periodLabel = payment.paymentMonthDisplay || options.periodLabel || '-';
    const blockGroup = getUnitBlockGroup(unit.blockNumber);
    const blockClean = String(unit.blockNumber || '').replace(/[^A-Za-z0-9-]/g, '');
    const yearStr = payDateObj.getFullYear() || new Date().getFullYear();
    const monthStr = String((payDateObj.getMonth() || 0) + 1).padStart(2, '0');
    const receiptNo = options.txId
        ? options.txId.replace(/^TRX-/, 'KWT-')
        : `KWT-${yearStr}-${monthStr}-${blockClean}`;

    const standardAmount = Number(unit.monthlyPayment || payment.amount || 0);
    const paidAmount = Number(payment.amount || 0);
    const shortfall = Math.max(0, standardAmount - paidAmount);
    const isShortfall = shortfall > 0 && standardAmount > 0;

    // Header Band (Deep Emerald)
    doc.setFillColor(6, 95, 70);
    doc.rect(0, 0, pageWidth, 40, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('PERUMAHAN GRIYA SAKINAH', 18, 17);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Pengelola Griya Sakinah | Kontak: Pak Ardy / Ibu Devi', 18, 25);

    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('KWITANSI RESMI', pageWidth - 18, 17, { align: 'right' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`No. Dok: ${receiptNo}`, pageWidth - 18, 25, { align: 'right' });

    // Gold Accent Rule
    doc.setFillColor(217, 119, 6);
    doc.rect(0, 40, pageWidth, 2.5, 'F');

    // Info Columns
    let y = 55;
    doc.setTextColor(24, 28, 26);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('INFORMASI WARGA & PERIODE', 18, y);
    doc.text('DETAIL UNIT & STATUS', 112, y);

    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.text(`Nama Warga   : ${unit.residentName}`, 18, y);
    doc.text(`Unit / Blok    : ${unit.blockNumber} (${blockGroup})`, 112, y);

    y += 7;
    doc.text(`Periode      : ${periodLabel}`, 18, y);
    doc.text(`Angsuran Ke    : ${payment.installmentNo ? `Ke-${payment.installmentNo}` : '-'}`, 112, y);

    y += 7;
    doc.text(`Tanggal Bayar: ${payDateStr}`, 18, y);
    doc.text(`Status         : ${isShortfall ? 'Kurang Bayar' : 'Lunas'}`, 112, y);

    // Table Header
    y += 14;
    doc.setFillColor(242, 237, 228);
    doc.rect(18, y - 6, pageWidth - 36, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.text('Deskripsi Pembayaran', 22, y);
    doc.text('Tagihan Standar', 105, y);
    doc.text('Sudah Dibayar', 143, y);
    doc.text('Sisa', pageWidth - 22, y, { align: 'right' });

    // Table Row
    y += 10;
    doc.setFont('helvetica', 'normal');
    const categoryText = payment.category === 'pokok' ? 'Angsuran Pokok' : 'Bangunan Tambahan';
    const descText = `${categoryText}${payment.installmentNo ? ` Ke-${payment.installmentNo}` : ''}`;
    doc.text(descText, 22, y);
    doc.text(formatRupiah(standardAmount), 105, y);
    doc.setTextColor(6, 95, 70);
    doc.text(formatRupiah(paidAmount), 143, y);
    doc.setTextColor(isShortfall ? 185 : 24, isShortfall ? 28 : 28, isShortfall ? 28 : 26);
    doc.text(formatRupiah(shortfall), pageWidth - 22, y, { align: 'right' });

    // Total Highlight
    y += 14;
    doc.setFillColor(236, 253, 245);
    doc.rect(18, y - 7, pageWidth - 36, 12, 'F');
    doc.setTextColor(6, 95, 70);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('TOTAL DITERIMA', 22, y);
    doc.text(formatRupiah(paidAmount), pageWidth - 22, y, { align: 'right' });

    // Notes
    if (payment.notes) {
        y += 14;
        doc.setTextColor(74, 82, 77);
        doc.setFontSize(9.5);
        doc.setFont('helvetica', 'italic');
        doc.text(`Catatan: ${String(payment.notes).replace(/\s*\[TRX-[^\]]+\]$/, '')}`, 18, y);
    }

    // Payment Method & Signature Block
    y += 22;
    doc.setTextColor(24, 28, 26);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('METODE PEMBAYARAN', 18, y);
    doc.text(`Griya Sakinah, ${payDateStr}`, 130, y);

    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.text('Tunai ke Pak Ardy / Transfer Ibu Devi', 18, y);
    doc.text('Pengelola Griya Sakinah,', 130, y);

    y += 22;
    doc.setFont('helvetica', 'bold');
    doc.text('Ibu Devi', 130, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Bendahara / Penanggung Jawab', 130, y);

    // Footer
    doc.setTextColor(120, 120, 120);
    doc.setFontSize(8.5);
    doc.text('Dokumen ini dibuat otomatis oleh Sistem Monitoring Angsuran Griya Sakinah.', pageWidth / 2, 275, { align: 'center' });

    doc.save(`Kwitansi_${blockClean}_${receiptNo}.pdf`);
    return receiptNo;
};

/**
 * Generate Official Invoice PDF for Unpaid / Shortfall Units
 */
export const generateInvoice = ({
    unit,
    year,
    monthIndex,
    standardAmount,
    paidAmount = 0,
    statusLabel = 'Belum Bayar',
    notes = ''
}) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    const monthName = MONTHS_ID[monthIndex] || '';
    const monthNum = String(Number(monthIndex) + 1).padStart(2, '0');
    const blockGroup = getUnitBlockGroup(unit.blockNumber);
    const blockClean = String(unit.blockNumber || '').replace(/[^A-Za-z0-9-]/g, '');
    const invoiceNo = `INV-${year}-${monthNum}-${blockClean}`;

    const std = Number(standardAmount || unit.monthlyPayment || 0);
    const paid = Number(paidAmount || 0);
    const remaining = Math.max(0, std - paid);
    const printedAt = new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

    // Header Band (Slate Navy)
    doc.setFillColor(27, 54, 93);
    doc.rect(0, 0, pageWidth, 40, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('PERUMAHAN GRIYA SAKINAH', 18, 17);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Pengelola Griya Sakinah | Kontak: Pak Ardy / Ibu Devi', 18, 25);

    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('INVOICE TAGIHAN', pageWidth - 18, 17, { align: 'right' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`No. Dok: ${invoiceNo}`, pageWidth - 18, 25, { align: 'right' });

    // Gold Rule
    doc.setFillColor(217, 119, 6);
    doc.rect(0, 40, pageWidth, 2.5, 'F');

    let y = 55;
    doc.setTextColor(24, 28, 26);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('TAGIHAN KEPADA WARGA', 18, y);
    doc.text('DETAIL TAGIHAN', 112, y);

    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.text(`Nama Warga  : ${unit.residentName}`, 18, y);
    doc.text(`Unit / Blok   : ${unit.blockNumber} (${blockGroup})`, 112, y);

    y += 7;
    doc.text(`Periode     : ${monthName} ${year}`, 18, y);
    doc.text(`Jatuh Tempo   : Tanggal ${unit.dueDay || 10} setiap bulan`, 112, y);

    y += 7;
    doc.text(`Tanggal Cetak: ${printedAt}`, 18, y);
    doc.text(`Status        : ${statusLabel}`, 112, y);

    // Table Header
    y += 14;
    doc.setFillColor(242, 237, 228);
    doc.rect(18, y - 6, pageWidth - 36, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.text('Deskripsi Tagihan', 22, y);
    doc.text('Tagihan Standar', 105, y);
    doc.text('Sudah Dibayar', 143, y);
    doc.text('Sisa Tagihan', pageWidth - 22, y, { align: 'right' });

    // Row
    y += 10;
    doc.setFont('helvetica', 'normal');
    doc.text(`Angsuran Rumah ${monthName} ${year}`, 22, y);
    doc.text(formatRupiah(std), 105, y);
    doc.text(formatRupiah(paid), 143, y);
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text(formatRupiah(remaining), pageWidth - 22, y, { align: 'right' });

    // Total Highlight
    y += 14;
    doc.setFillColor(254, 243, 199);
    doc.rect(18, y - 7, pageWidth - 36, 12, 'F');
    doc.setTextColor(146, 64, 14);
    doc.setFontSize(12);
    doc.text('TOTAL YANG HARUS DIBAYAR', 22, y);
    doc.text(formatRupiah(remaining), pageWidth - 22, y, { align: 'right' });

    if (notes) {
        y += 14;
        doc.setTextColor(74, 82, 77);
        doc.setFontSize(9.5);
        doc.setFont('helvetica', 'italic');
        doc.text(`Keterangan: ${notes}`, 18, y);
    }

    y += 22;
    doc.setTextColor(24, 28, 26);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('INFORMASI PEMBAYARAN', 18, y);
    doc.text(`Griya Sakinah, ${printedAt}`, 130, y);

    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.text('Pembayaran: Tunai ke Pak Ardy / Transfer Ibu Devi', 18, y);
    doc.text('Pengelola Griya Sakinah,', 130, y);

    y += 22;
    doc.setFont('helvetica', 'bold');
    doc.text('Ibu Devi', 130, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Bendahara / Penanggung Jawab', 130, y);

    doc.setTextColor(120, 120, 120);
    doc.setFontSize(8.5);
    doc.text('Mohon konfirmasi bukti transfer kepada Ibu Devi atau Pak Ardy setelah pembayaran.', pageWidth / 2, 275, { align: 'center' });

    doc.save(`Invoice_${blockClean}_${invoiceNo}.pdf`);
    return invoiceNo;
};

export const generateWhatsAppLink = (phone, message) => {
    let cleanPhone = String(phone || '').replace(/\D/g, '');
    if (cleanPhone.startsWith('0')) {
        cleanPhone = '62' + cleanPhone.substring(1);
    }

    const encodedMessage = encodeURIComponent(message);
    return `https://wa.me/${cleanPhone}?text=${encodedMessage}`;
};

export const getPaymentConfirmationMessage = (unit, payment) => {
    const payDateRaw = payment.paymentDate || payment.createdAt || new Date().toISOString();
    const date = new Date(payDateRaw).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

    return `Halo Bapak/Ibu ${unit.residentName},

Pembayaran Anda telah kami terima:
Blok: ${unit.blockNumber}
Nominal: ${formatRupiah(payment.amount)}
Tanggal: ${date}
Status: LUNAS

Jazakumullah khairan atas kepercayaan Anda.
- Pengelola Griya Sakinah`;
};

export const getReminderMessage = (unit, overdueAmount) => {
    const amount = Number(overdueAmount || unit.monthlyPayment || 0);
    const amountLine = amount > 0 ? `\nTagihan: ${formatRupiah(amount)}` : '';

    return `Assalamualaikum Bapak/Ibu ${unit.residentName},

Ini adalah pengingat pembayaran angsuran rumah untuk Blok ${unit.blockNumber} (jatuh tempo tanggal ${unit.dueDay || 10} setiap bulan).${amountLine}

Mohon konfirmasi jika sudah melakukan pembayaran kepada Ibu Devi atau Pak Ardy.

Jazakumullah khairan.
- Pengelola Griya Sakinah`;
};

export default {
    generateKwitansi,
    generateInvoice,
    generateWhatsAppLink,
    getPaymentConfirmationMessage,
    getReminderMessage
};
