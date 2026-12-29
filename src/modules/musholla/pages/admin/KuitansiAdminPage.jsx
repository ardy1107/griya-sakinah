import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { LoadingSpinner } from '../../components/ui';
import { loadUnifiedMushollaData } from '../../lib/mushollaDataService';
import InvoiceKuitansiTab from '../../components/InvoiceKuitansiTab';

export default function KuitansiAdminPage() {
    const context = useOutletContext() || {};
    const darkMode = context.darkMode ?? true;
    const colors = context.colors || {
        text: darkMode ? '#ffffff' : '#1f2937',
        textSecondary: darkMode ? 'rgba(255,255,255,0.8)' : '#374151',
        textMuted: darkMode ? 'rgba(255,255,255,0.5)' : '#6b7280',
        cardBg: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.95)',
        cardBorder: darkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
    };

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadUnifiedMushollaData()
            .then(setData)
            .catch((err) => console.error('Error loading kuitansi data:', err))
            .finally(() => setLoading(false));
    }, []);

    const theme = {
        cardBg: colors.cardBg,
        cardBorder: colors.cardBorder,
        rowBorder: darkMode ? 'rgba(255,255,255,0.08)' : '#e5e7eb',
        textPrimary: colors.text,
        textSecondary: colors.textSecondary,
        textMuted: colors.textMuted,
        inputStyle: {
            width: '100%',
            minHeight: '42px',
            padding: '0 12px',
            borderRadius: '10px',
            border: `1px solid ${colors.cardBorder}`,
            background: darkMode ? 'rgba(15, 23, 42, 0.7)' : '#ffffff',
            color: colors.text,
            fontSize: '13px',
            fontWeight: 500,
            outline: 'none',
        },
    };

    if (loading || !data) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
                <LoadingSpinner size={42} />
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div>
                <h1 style={{ fontSize: '1.6rem', fontWeight: 900, color: colors.text }}>
                    Invoice &amp; Kuitansi Warga (Admin)
                </h1>
                <p style={{ color: colors.textMuted, fontSize: '13px' }}>
                    Buat, pratinjau, cetak, atau unduh PDF bukti pembayaran maupun tagihan iuran warga.
                </p>
            </div>
            <InvoiceKuitansiTab data={data} initialResident="Pak Fitra" theme={theme} darkMode={darkMode} />
        </div>
    );
}
