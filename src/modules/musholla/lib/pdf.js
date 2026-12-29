import jsPDF from 'jspdf';
import { formatRupiah, terbilangRupiah, formatDate } from './utils';

/**
 * Generate PDF receipt for donation
 * @param {Object} donation - Donation data
 * @param {Object} donor - Donor data
 * @returns {jsPDF} PDF document
 */
export function generateReceiptPDF(donation, donor) {
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a5' // Smaller format for receipt
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;
    let y = margin;

    // Helper function to center text
    const centerText = (text, yPos) => {
        const textWidth = doc.getTextWidth(text);
        doc.text(text, (pageWidth - textWidth) / 2, yPos);
    };

    // Header Background
    doc.setFillColor(5, 150, 105); // Islamic Green
    doc.rect(0, 0, pageWidth, 45, 'F');

    // Header Text
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    centerText('🕌', y + 5);

    y += 15;
    doc.setFontSize(16);
    centerText('MUSHOLLA AS-SAKINAH', y);

    y += 7;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    centerText('KWITANSI DONASI', y);

    y += 7;
    doc.setFontSize(9);
    centerText('Griya Sakinah, Bandung', y);

    // Reset text color
    doc.setTextColor(31, 41, 55);
    y = 55;

    // Reference Number Box
    doc.setFillColor(240, 253, 244); // Light green
    doc.setDrawColor(5, 150, 105);
    doc.roundedRect(margin, y, pageWidth - margin * 2, 18, 3, 3, 'FD');

    y += 7;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    centerText('No. Referensi', y);

    y += 7;
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    centerText(donation.nomor_referensi || '-', y);

    y += 15;

    // Date
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Tanggal: ${formatDate(donation.tanggal_bayar)}`, margin, y);

    y += 12;

    // Divider
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    // Donor Info Section
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Telah terima dari:', margin, y);
    y += 7;

    doc.setFont('helvetica', 'normal');
    const leftCol = margin;
    const rightCol = margin + 30;

    doc.text('Nama', leftCol, y);
    doc.text(`: ${donor.nama || '-'}`, rightCol, y);
    y += 6;

    doc.text('Alamat', leftCol, y);
    doc.text(`: ${donor.blok_rumah || 'Umum'}`, rightCol, y);
    y += 6;

    if (donor.no_telp) {
        doc.text('No. Telp', leftCol, y);
        doc.text(`: ${donor.no_telp}`, rightCol, y);
        y += 6;
    }

    y += 8;

    // Donation Info Section
    doc.setFont('helvetica', 'bold');
    doc.text('Berupa sumbangan:', margin, y);
    y += 7;

    doc.setFont('helvetica', 'normal');

    const kategoriLabel = {
        'tunai': 'Uang Tunai',
        'material': 'Material Bangunan',
        'wakaf': 'Wakaf Khusus'
    }[donation.kategori_pembayaran] || donation.kategori_pembayaran;

    doc.text('Kategori', leftCol, y);
    doc.text(`: ${kategoriLabel}`, rightCol, y);
    y += 6;

    doc.text('Nominal', leftCol, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`: ${formatRupiah(donation.nominal)}`, rightCol, y);
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Terbilang', leftCol, y);

    // Word wrap for terbilang
    const terbilang = terbilangRupiah(donation.nominal);
    const splitTerbilang = doc.splitTextToSize(`: ${terbilang}`, pageWidth - rightCol - margin);
    doc.text(splitTerbilang, rightCol, y);
    y += splitTerbilang.length * 5 + 3;

    if (donation.keterangan) {
        doc.setFontSize(10);
        doc.text('Keterangan', leftCol, y);
        const splitKet = doc.splitTextToSize(`: ${donation.keterangan}`, pageWidth - rightCol - margin);
        doc.text(splitKet, rightCol, y);
        y += splitKet.length * 5 + 3;
    }

    y += 8;

    // Purpose
    doc.setFillColor(254, 243, 199); // Gold/yellow background
    doc.roundedRect(margin, y, pageWidth - margin * 2, 12, 2, 2, 'F');
    y += 8;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(146, 64, 14); // Dark gold text
    centerText('Untuk: Pembangunan Musholla As-Sakinah', y);

    doc.setTextColor(31, 41, 55);
    y += 18;

    // Signature Section
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const signatureX = pageWidth - margin - 50;
    doc.text(`Bandung, ${formatDate(donation.tanggal_bayar)}`, signatureX, y);
    y += 25;
    doc.line(signatureX, y, signatureX + 50, y);
    y += 5;
    doc.text('Bendahara', signatureX + 15, y);

    // Footer
    y = pageHeight - 20;
    doc.setFillColor(5, 150, 105);
    doc.rect(0, y - 5, pageWidth, 25, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    centerText('🙏 Jazakumullahu Khairan Katsira 🙏', y + 3);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    centerText('Semoga menjadi amal jariyah yang diterima Allah SWT', y + 10);

    return doc;
}

/**
 * Download receipt as PDF
 * @param {Object} donation - Donation data
 * @param {Object} donor - Donor data
 */
export function downloadReceiptPDF(donation, donor) {
    const doc = generateReceiptPDF(donation, donor);
    const filename = `Kwitansi_${donation.nomor_referensi}.pdf`;
    doc.save(filename);
    return filename;
}

/**
 * Get receipt as blob URL for preview or WhatsApp
 * @param {Object} donation - Donation data
 * @param {Object} donor - Donor data
 * @returns {string} Blob URL
 */
export function getReceiptBlobUrl(donation, donor) {
    const doc = generateReceiptPDF(donation, donor);
    const blob = doc.output('blob');
    return URL.createObjectURL(blob);
}

/**
 * Generate A4 Invoice / Kuitansi PDF matching spreadsheet "Invoice & Kuitansi".
 */
export function generateMushollaStatementPDF(receipt) {
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 16;

    // Header banner (Emerald Dark Green)
    doc.setFillColor(6, 78, 59);
    doc.rect(margin, 14, pageWidth - margin * 2, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('MUSHOLLA AS-SAKINAH', pageWidth / 2, 23, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(receipt.sekretariat || 'Komplek Warga Blok A, Blok B & GG. Sakinah — Laporan Keuangan Transparan', pageWidth / 2, 29, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(209, 250, 229);
    doc.text(receipt.docType, pageWidth / 2, 36.5, { align: 'center' });

    // Metadata box
    let y = 48;
    doc.setTextColor(31, 41, 55);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.text('No. Dokumen', margin, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`: ${receipt.docNumber}`, margin + 32, y);
    doc.setFont('helvetica', 'normal');
    doc.text('Tanggal', pageWidth - margin - 52, y);
    doc.text(`: ${formatDate(receipt.tanggalDokumen)}`, pageWidth - margin - 34, y);

    y += 6.5;
    doc.text('Nama Warga', margin, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`: ${receipt.resident.nama}`, margin + 32, y);
    doc.setFont('helvetica', 'normal');
    doc.text('Blok', pageWidth - margin - 52, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`: ${receipt.resident.blok}${receipt.resident.noRumah ? ` (${receipt.resident.noRumah})` : ''}`, pageWidth - margin - 34, y);

    y += 6.5;
    doc.setFont('helvetica', 'normal');
    doc.text('Periode Laporan', margin, y);
    doc.text(`: ${receipt.periode}`, margin + 32, y);
    doc.text('Target / Bulan', pageWidth - margin - 52, y);
    doc.text(`: ${formatRupiah(receipt.targetPerBulan)}`, pageWidth - margin - 26, y);

    // Table
    y += 8;
    doc.setFillColor(6, 78, 59);
    doc.rect(margin, y, pageWidth - margin * 2, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('No', margin + 4, y + 5.7);
    doc.text('Tahun / Keterangan Iuran', margin + 16, y + 5.7);
    doc.text('Status', margin + 108, y + 5.7);
    doc.text('Nominal Tercatat', pageWidth - margin - 4, y + 5.7, { align: 'right' });
    y += 8.5;

    receipt.rows.forEach((row, idx) => {
        doc.setFillColor(idx % 2 === 0 ? 255 : 243, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 246);
        doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
        doc.setDrawColor(209, 213, 219);
        doc.line(margin, y + 8, pageWidth - margin, y + 8);

        doc.setTextColor(31, 41, 55);
        doc.setFont('helvetica', 'normal');
        doc.text(String(row.no), margin + 4, y + 5.5);
        doc.text(row.label, margin + 16, y + 5.5);
        doc.setTextColor(row.nominal > 0 ? 5 : 107, row.nominal > 0 ? 150 : 114, row.nominal > 0 ? 105 : 128);
        doc.text(row.status, margin + 108, y + 5.5);
        doc.setTextColor(31, 41, 55);
        doc.setFont('helvetica', 'bold');
        doc.text(formatRupiah(row.nominal), pageWidth - margin - 4, y + 5.5, { align: 'right' });
        y += 8;
    });

    // Totals
    doc.setFillColor(236, 253, 245);
    doc.rect(margin, y, pageWidth - margin * 2, 9, 'F');
    doc.setTextColor(6, 78, 59);
    doc.setFont('helvetica', 'bold');
    doc.text('TOTAL KONTRIBUSI TERCATAT', margin + 4, y + 6);
    doc.text(formatRupiah(receipt.totalKontribusi), pageWidth - margin - 4, y + 6, { align: 'right' });
    y += 9;

    doc.setFillColor(249, 250, 251);
    doc.rect(margin, y, pageWidth - margin * 2, 8.5, 'F');
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'normal');
    doc.text('Estimasi Target Iuran Periode Ini', margin + 4, y + 5.7);
    doc.text(formatRupiah(receipt.estimasiTarget), pageWidth - margin - 4, y + 5.7, { align: 'right' });
    y += 14;

    // Transfer info
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(16, 185, 129);
    doc.roundedRect(margin, y, pageWidth - margin * 2, 16, 2, 2, 'FD');
    doc.setTextColor(6, 78, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Keterangan & Informasi Transfer:', margin + 4, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(31, 41, 55);
    const infoLines = doc.splitTextToSize(
        `Pembayaran dapat ditransfer ke: ${receipt.rekeningMusholla}. Terima kasih atas infaq & partisipasi Bapak/Ibu.`,
        pageWidth - margin * 2 - 8
    );
    doc.text(infoLines, margin + 4, y + 10.5);
    y += 28;

    // Signatures
    doc.setFontSize(9.5);
    doc.text('Penyetor / Warga,', margin + 15, y);
    doc.text('Mengetahui, Bendahara DKM', pageWidth - margin - 55, y);
    y += 22;
    doc.setFont('helvetica', 'bold');
    doc.text(receipt.resident.nama, margin + 15, y);
    doc.text(receipt.bendaharaName, pageWidth - margin - 55, y);

    y += 12;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text('Dokumen ini dihasilkan otomatis dari Sistem Kas Musholla As-Sakinah', pageWidth / 2, y, { align: 'center' });

    return doc;
}

export function downloadMushollaStatementPDF(receipt) {
    const doc = generateMushollaStatementPDF(receipt);
    const safeName = receipt.resident.nama.replace(/[^a-z0-9]+/gi, '_');
    const filename = `${receipt.docNumber.replace(/\//g, '-')}_${safeName}.pdf`;
    doc.save(filename);
    return filename;
}

