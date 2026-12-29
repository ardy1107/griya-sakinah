import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    LayoutDashboard, Users, BookOpen, Hammer, Receipt,
    Sun, Moon, Home, RefreshCw, ShieldCheck
} from 'lucide-react';
import { LoadingSpinner } from '../components/ui';
import { getProgressGallery } from '../lib/supabase';
import { loadUnifiedMushollaData, computeFilteredDashboard } from '../lib/mushollaDataService';
import PublicOverviewTab from '../components/PublicOverviewTab';
import IuranMatrixTab from '../components/IuranMatrixTab';
import PembukuanTab from '../components/PembukuanTab';
import ProyekBarangTab from '../components/ProyekBarangTab';
import InvoiceKuitansiTab from '../components/InvoiceKuitansiTab';

const TABS = [
    { id: 'overview', label: 'Dashboard Utama', icon: LayoutDashboard },
    { id: 'iuran', label: 'Iuran Warga (2023–2027)', icon: Users },
    { id: 'pembukuan', label: 'Pembukuan Kas', icon: BookOpen },
    { id: 'proyek', label: 'Proyek & Barang', icon: Hammer },
    { id: 'kuitansi', label: 'Invoice & Kuitansi', icon: Receipt },
];

export default function PublicDashboard() {
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [galleryPhotos, setGalleryPhotos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [darkMode, setDarkMode] = useState(true);
    const [activeTab, setActiveTab] = useState('overview');
    const [pembukuanInitialYear, setPembukuanInitialYear] = useState(2025);
    const [receiptResident, setReceiptResident] = useState('Pak Fitra');

    const [filters, setFilters] = useState({
        filterYear: 'All-Time',
        filterMonth: 'all',
        filterBlok: 'all',
        searchQuery: '',
    });

    // Secret triple-click admin access on header emblem
    const [clickCount, setClickCount] = useState(0);
    const [lastClickTime, setLastClickTime] = useState(0);

    useEffect(() => {
        loadAll();
    }, []);

    async function loadAll() {
        setLoading(true);
        try {
            const [unified, galleryRes] = await Promise.all([
                loadUnifiedMushollaData(),
                getProgressGallery(),
            ]);
            setData(unified);
            setGalleryPhotos(galleryRes.data || []);
        } catch (error) {
            console.error('Error loading musholla public dashboard:', error);
        } finally {
            setLoading(false);
        }
    }

    function handleEmblemClick() {
        const now = Date.now();
        if (now - lastClickTime < 500) {
            const next = clickCount + 1;
            setClickCount(next);
            if (next >= 3) {
                navigate('/musholla/admin');
                setClickCount(0);
            }
        } else {
            setClickCount(1);
        }
        setLastClickTime(now);
    }

    function handleNavigateTab(tabId, opts = {}) {
        if (opts.pembukuanYear) {
            setPembukuanInitialYear(opts.pembukuanYear);
        }
        setActiveTab(tabId);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function handleOpenReceiptForResident(nama) {
        setReceiptResident(nama);
        setActiveTab('kuitansi');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    const filtered = useMemo(() => {
        if (!data) return null;
        return computeFilteredDashboard(data, filters);
    }, [data, filters]);

    const theme = {
        pageBg: darkMode
            ? 'linear-gradient(160deg, #071310 0%, #0b1917 50%, #0f172a 100%)'
            : 'linear-gradient(160deg, #f0fdf4 0%, #ecfdf5 45%, #f8fafc 100%)',
        cardBg: darkMode ? 'rgba(17, 24, 39, 0.85)' : '#ffffff',
        cardBorder: darkMode ? 'rgba(255, 255, 255, 0.1)' : '#d1fae5',
        rowBorder: darkMode ? 'rgba(255, 255, 255, 0.07)' : '#e5e7eb',
        gridStroke: darkMode ? 'rgba(255, 255, 255, 0.08)' : '#e5e7eb',
        textPrimary: darkMode ? '#f9fafb' : '#111827',
        textSecondary: darkMode ? '#e5e7eb' : '#374151',
        textMuted: darkMode ? '#9ca3af' : '#6b7280',
        emerald: darkMode ? '#34D399' : '#059669',
        rose: darkMode ? '#FB7185' : '#E11D48',
        inputStyle: {
            width: '100%',
            minHeight: '42px',
            padding: '0 12px',
            borderRadius: '10px',
            border: `1px solid ${darkMode ? 'rgba(255,255,255,0.14)' : '#d1d5db'}`,
            background: darkMode ? '#0f172a' : '#ffffff',
            color: darkMode ? '#f9fafb' : '#111827',
            fontSize: '13px',
            fontWeight: 500,
            outline: 'none',
        },
    };

    if (loading || !data || !filtered) {
        return (
            <div style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: theme.pageBg
            }}>
                <LoadingSpinner size="lg" />
            </div>
        );
    }

    return (
        <div style={{ minHeight: '100vh', background: theme.pageBg, color: theme.textPrimary, transition: 'background 0.25s ease' }}>
            {/* Top Emerald Header Banner matching spreadsheet header */}
            <header style={{
                background: 'linear-gradient(135deg, #064E3B 0%, #065F46 65%, #047857 100%)',
                borderBottom: '2px solid rgba(251, 191, 36, 0.35)',
                color: '#ffffff',
                padding: '16px 20px',
            }}>
                <div style={{ maxWidth: '1360px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <button
                                type="button"
                                onClick={handleEmblemClick}
                                title="Musholla As-Sakinah"
                                style={{
                                    width: '44px',
                                    height: '44px',
                                    borderRadius: '12px',
                                    background: 'rgba(255,255,255,0.12)',
                                    border: '1px solid rgba(251, 191, 36, 0.45)',
                                    color: '#FDE68A',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    fontSize: '20px',
                                    flexShrink: 0
                                }}
                            >
                                🕌
                            </button>
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    <h1 style={{ fontSize: '1.15rem', fontWeight: 900, letterSpacing: '0.02em', margin: 0 }}>
                                        DASHBOARD KEUANGAN ALL-TIME — MUSHOLLA AS-SAKINAH (2023–2027+)
                                    </h1>
                                </div>
                                <p style={{ fontSize: '12px', color: '#d1fae5', marginTop: '2px' }}>
                                    Laporan Transparansi Kas Umum, Rekap Iuran Warga Lintas Tahun, &amp; Dana Pembangunan Terintegrasi (Tampilan Publik)
                                </p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '6px 10px',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.2)',
                                border: '1px solid rgba(110, 231, 183, 0.4)',
                                fontSize: '11px',
                                fontWeight: 700,
                                color: '#a7f3d0'
                            }}>
                                <ShieldCheck size={13} /> Data Terverifikasi
                            </span>

                            <button
                                type="button"
                                onClick={loadAll}
                                title="Muat ulang data terbaru"
                                style={{
                                    minHeight: '38px',
                                    padding: '0 10px',
                                    borderRadius: '10px',
                                    border: '1px solid rgba(255,255,255,0.2)',
                                    background: 'rgba(255,255,255,0.1)',
                                    color: '#ffffff',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    fontSize: '12px',
                                    fontWeight: 600
                                }}
                            >
                                <RefreshCw size={14} /> Refresh
                            </button>

                            <button
                                type="button"
                                onClick={() => setDarkMode(!darkMode)}
                                title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
                                style={{
                                    minHeight: '38px',
                                    width: '38px',
                                    borderRadius: '10px',
                                    border: '1px solid rgba(255,255,255,0.2)',
                                    background: 'rgba(255,255,255,0.1)',
                                    color: '#FDE68A',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}
                            >
                                {darkMode ? <Sun size={16} /> : <Moon size={16} />}
                            </button>

                            <Link
                                to="/"
                                style={{
                                    minHeight: '38px',
                                    padding: '0 12px',
                                    borderRadius: '10px',
                                    border: '1px solid rgba(255,255,255,0.2)',
                                    background: 'rgba(255,255,255,0.12)',
                                    color: '#ffffff',
                                    textDecoration: 'none',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px'
                                }}
                            >
                                <Home size={14} /> Portal
                            </Link>
                        </div>
                    </div>

                    {/* Tab Navigation Bar */}
                    <nav style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }} aria-label="Menu Transparansi Kas Musholla">
                        {TABS.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    style={{
                                        minHeight: '42px',
                                        padding: '0 14px',
                                        borderRadius: '10px',
                                        border: isActive ? '1px solid #FBBF24' : '1px solid rgba(255,255,255,0.16)',
                                        background: isActive ? '#ffffff' : 'rgba(255,255,255,0.08)',
                                        color: isActive ? '#064E3B' : '#ecfdf5',
                                        fontWeight: 700,
                                        fontSize: '13px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '7px',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    <Icon size={15} />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </nav>
                </div>
            </header>

            {/* Main Content */}
            <main style={{ maxWidth: '1360px', margin: '0 auto', padding: '20px 16px 48px' }}>
                {activeTab === 'overview' && (
                    <PublicOverviewTab
                        data={data}
                        filtered={filtered}
                        filters={filters}
                        setFilters={setFilters}
                        theme={theme}
                        darkMode={darkMode}
                        galleryPhotos={galleryPhotos}
                        onNavigateTab={handleNavigateTab}
                        onOpenReceiptForResident={handleOpenReceiptForResident}
                    />
                )}

                {activeTab === 'iuran' && (
                    <IuranMatrixTab
                        data={data}
                        theme={theme}
                        darkMode={darkMode}
                        onOpenReceiptForResident={handleOpenReceiptForResident}
                    />
                )}

                {activeTab === 'pembukuan' && (
                    <PembukuanTab
                        key={pembukuanInitialYear}
                        data={data}
                        initialYear={pembukuanInitialYear}
                        theme={theme}
                        darkMode={darkMode}
                    />
                )}

                {activeTab === 'proyek' && (
                    <ProyekBarangTab
                        data={data}
                        theme={theme}
                        darkMode={darkMode}
                    />
                )}

                {activeTab === 'kuitansi' && (
                    <InvoiceKuitansiTab
                        key={receiptResident}
                        data={data}
                        initialResident={receiptResident}
                        theme={theme}
                        darkMode={darkMode}
                    />
                )}
            </main>

            {/* Footer */}
            <footer style={{
                borderTop: `1px solid ${theme.rowBorder}`,
                padding: '18px 16px',
                textAlign: 'center',
                fontSize: '12px',
                color: theme.textMuted
            }}>
                <p>Musholla As-Sakinah • {data.settings.sekretariat}</p>
            </footer>
        </div>
    );
}
