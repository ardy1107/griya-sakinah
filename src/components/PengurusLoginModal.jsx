import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ShieldCheck,
    KeyRound,
    Eye,
    EyeOff,
    AlertCircle,
    Loader2,
    X,
    Delete
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
    supabase as angsuranSupabase,
    isSupabaseConfigured as isAngsuranConfigured
} from '../modules/angsuran/lib/supabase';
import { setSignedSSOSession } from '../shared/utils/hashUtils';
import './PengurusLoginModal.css';

const PIN_LENGTH = 6;

const normalizeRole = (role) => {
    if (role === 'superadmin') return 'super_admin';
    return role;
};

const getRedirectByRole = (role) => {
    switch (role) {
        case 'admin_angsuran':
        case 'developer':
        case 'admin':
            return '/angsuran/admin/dashboard';
        case 'admin_internet':
            return '/internet/admin';
        case 'admin_musholla':
            return '/musholla/admin';
        case 'super_admin':
        case 'superadmin':
        default:
            return '/admin/dashboard';
    }
};

/**
 * Shared Pengurus Login Panel used both inside LandingPage modal and /admin page.
 * Supports:
 * 1. Admin Portal (Pak Ardy & admin akun portal_users) via username/password
 * 2. Pengurus Angsuran (Ibu Devi) via 6-digit PIN (server-side verify_pin RPC)
 */
export const PengurusLoginForm = ({
    initialTab = 'portal',
    onSuccess,
    onClose,
    onPortalAuth,
    isModal = false
}) => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState(initialTab); // 'portal' | 'angsuran'

    // Portal credentials state (Pak Ardy / Admin)
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    // Angsuran PIN state (Ibu Devi)
    const [pin, setPin] = useState('');

    // Shared UI feedback state
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const usernameRef = useRef(null);
    const pinInputRef = useRef(null);

    useEffect(() => {
        setActiveTab(initialTab);
        setError('');
    }, [initialTab]);

    useEffect(() => {
        setError('');
        const timer = setTimeout(() => {
            if (activeTab === 'portal' && usernameRef.current) {
                usernameRef.current.focus();
            } else if (activeTab === 'angsuran' && pinInputRef.current) {
                pinInputRef.current.focus();
            }
        }, 60);
        return () => clearTimeout(timer);
    }, [activeTab]);

    // Auto-submit when 6-digit PIN is filled
    useEffect(() => {
        if (activeTab === 'angsuran' && pin.length === PIN_LENGTH && !isLoading) {
            submitPinLogin(pin);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pin, activeTab]);

    const finishLogin = (sessionUser, targetRoute) => {
        if (onSuccess) {
            onSuccess(sessionUser, targetRoute);
        } else {
            navigate(targetRoute);
        }
    };

    const handlePortalSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (!username.trim() || !password) {
            setError('Username dan password wajib diisi.');
            return;
        }

        if (!isSupabaseConfigured()) {
            setError('Layanan database belum tersedia. Periksa koneksi Anda.');
            return;
        }

        setIsLoading(true);
        try {
            if (onPortalAuth) {
                const result = await onPortalAuth(username.trim(), password);
                if (!result.success) {
                    setError(result.error || 'Username atau password tidak cocok.');
                    setIsLoading(false);
                    return;
                }
                const normalizedRole = normalizeRole(result.admin?.role);
                const targetRoute = getRedirectByRole(normalizedRole);
                finishLogin(result.admin, targetRoute);
                return;
            }

            const { data, error: queryError } = await supabase
                .from('portal_users')
                .select('*')
                .ilike('username', username.trim())
                .eq('password', password)
                .eq('is_active', true)
                .maybeSingle();

            if (queryError) {
                setError('Gagal terhubung ke server autentikasi. Coba beberapa saat lagi.');
                setIsLoading(false);
                return;
            }

            if (!data) {
                setError('Username atau password tidak cocok.');
                setIsLoading(false);
                return;
            }

            await supabase
                .from('portal_users')
                .update({ last_login: new Date().toISOString() })
                .eq('id', data.id);

            const normalizedRole = normalizeRole(data.role);
            const userData = {
                id: data.id,
                username: data.username,
                name: data.full_name || data.username,
                email: data.email,
                role: normalizedRole,
                moduleAccess: data.module_access || []
            };

            sessionStorage.setItem('griya_admin_session', JSON.stringify(userData));

            if (normalizedRole === 'super_admin') {
                await setSignedSSOSession(userData);
            }

            const targetRoute = getRedirectByRole(normalizedRole);
            finishLogin(userData, targetRoute);
        } catch {
            setError('Koneksi bermasalah. Silakan coba lagi.');
        } finally {
            setIsLoading(false);
        }
    };

    const submitPinLogin = async (currentPin) => {
        if (currentPin.length !== PIN_LENGTH) {
            setError('Masukkan 6 digit PIN Anda.');
            return;
        }

        if (!isAngsuranConfigured()) {
            setError('Layanan database angsuran belum tersedia.');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const { data, error: rpcError } = await angsuranSupabase.rpc('verify_pin', {
                input_pin: currentPin
            });

            if (rpcError) {
                setError('Gagal memverifikasi PIN. Periksa koneksi Anda.');
                setPin('');
                setIsLoading(false);
                return;
            }

            if (!data?.success || !data?.user) {
                setError(data?.error || 'PIN angsuran salah. Silakan coba lagi.');
                setPin('');
                setIsLoading(false);
                return;
            }

            const sessionUser = {
                id: data.user.id,
                username: data.user.username || data.user.name,
                name: data.user.name,
                role: data.user.role,
                moduleAccess: ['angsuran']
            };

            sessionStorage.setItem('griya_admin_session', JSON.stringify(sessionUser));
            sessionStorage.setItem('portal_user', JSON.stringify(sessionUser));

            finishLogin(sessionUser, '/angsuran/admin/dashboard');
        } catch {
            setError('Koneksi bermasalah. Silakan coba lagi.');
            setPin('');
        } finally {
            setIsLoading(false);
        }
    };

    const handlePinDigit = (digit) => {
        if (isLoading || pin.length >= PIN_LENGTH) return;
        setError('');
        setPin((prev) => prev + digit);
    };

    const handlePinBackspace = () => {
        if (isLoading || pin.length === 0) return;
        setError('');
        setPin((prev) => prev.slice(0, -1));
    };

    return (
        <div className="pengurus-login-panel">
            <div className="pengurus-login-head">
                <div>
                    <span className="pengurus-login-kicker">Akses Pengurus Griya Sakinah</span>
                    <h2 id="pengurus-login-title" className="pengurus-login-title">
                        Masuk ke Dashboard
                    </h2>
                </div>
                {isModal && onClose && (
                    <button
                        type="button"
                        className="pengurus-close-btn"
                        onClick={onClose}
                        aria-label="Tutup dialog login"
                    >
                        <X size={20} aria-hidden="true" />
                    </button>
                )}
            </div>

            <div className="pengurus-role-tabs" role="tablist" aria-label="Pilih jalur login pengurus">
                <button
                    type="button"
                    role="tab"
                    id="tab-portal"
                    aria-selected={activeTab === 'portal'}
                    aria-controls="panel-portal"
                    className={`pengurus-role-tab ${activeTab === 'portal' ? 'is-active' : ''}`}
                    onClick={() => setActiveTab('portal')}
                >
                    <ShieldCheck size={18} aria-hidden="true" />
                    <span>Admin Portal (Pak Ardy)</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    id="tab-angsuran"
                    aria-selected={activeTab === 'angsuran'}
                    aria-controls="panel-angsuran"
                    className={`pengurus-role-tab ${activeTab === 'angsuran' ? 'is-active' : ''}`}
                    onClick={() => setActiveTab('angsuran')}
                >
                    <KeyRound size={18} aria-hidden="true" />
                    <span>Angsuran (Ibu Devi)</span>
                </button>
            </div>

            {error && (
                <div className="pengurus-error-box" role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}

            {activeTab === 'portal' ? (
                <form
                    id="panel-portal"
                    role="tabpanel"
                    aria-labelledby="tab-portal"
                    onSubmit={handlePortalSubmit}
                    className="pengurus-form"
                >
                    <p className="pengurus-helper-text">
                        Masuk dengan akun pengurus portal. Akun Super Admin menuju dashboard utama, akun Admin Angsuran langsung menuju dashboard angsuran.
                    </p>

                    <div className="pengurus-field">
                        <label htmlFor="pengurus-username">Username</label>
                        <input
                            ref={usernameRef}
                            id="pengurus-username"
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="Contoh: Ardy"
                            autoComplete="username"
                            disabled={isLoading}
                        />
                    </div>

                    <div className="pengurus-field">
                        <label htmlFor="pengurus-password">Password</label>
                        <div className="pengurus-password-wrap">
                            <input
                                id="pengurus-password"
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Masukkan password"
                                autoComplete="current-password"
                                disabled={isLoading}
                            />
                            <button
                                type="button"
                                className="pengurus-eye-btn"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                            >
                                {showPassword ? (
                                    <EyeOff size={18} aria-hidden="true" />
                                ) : (
                                    <Eye size={18} aria-hidden="true" />
                                )}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        className="pengurus-submit-btn"
                        disabled={isLoading}
                    >
                        {isLoading ? (
                            <>
                                <Loader2 size={18} className="pengurus-spinner" aria-hidden="true" />
                                <span>Memverifikasi akun...</span>
                            </>
                        ) : (
                            <span>Masuk ke Portal Admin</span>
                        )}
                    </button>
                </form>
            ) : (
                <div
                    id="panel-angsuran"
                    role="tabpanel"
                    aria-labelledby="tab-angsuran"
                    className="pengurus-pin-panel"
                >
                    <p className="pengurus-helper-text">
                        Masukkan 6 digit PIN pengurus angsuran untuk langsung membuka dashboard angsuran.
                    </p>

                    <div className="pengurus-field">
                        <label htmlFor="pengurus-pin-input" className="pengurus-pin-label">
                            PIN 6 Digit
                        </label>
                        <div className="pengurus-pin-dots" aria-hidden="true">
                            {Array.from({ length: PIN_LENGTH }).map((_, idx) => (
                                <span
                                    key={idx}
                                    className={`pengurus-pin-dot ${idx < pin.length ? 'is-filled' : ''}`}
                                />
                            ))}
                        </div>
                        <input
                            ref={pinInputRef}
                            id="pengurus-pin-input"
                            type="password"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={PIN_LENGTH}
                            value={pin}
                            onChange={(e) => {
                                const cleaned = e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH);
                                setError('');
                                setPin(cleaned);
                            }}
                            placeholder="Ketik 6 digit PIN atau gunakan tombol di bawah"
                            className="pengurus-pin-text-input"
                            disabled={isLoading}
                        />
                    </div>

                    <div className="pengurus-numpad" aria-label="Papan angka PIN">
                        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                            <button
                                key={digit}
                                type="button"
                                className="pengurus-num-btn"
                                onClick={() => handlePinDigit(digit)}
                                disabled={isLoading || pin.length >= PIN_LENGTH}
                            >
                                {digit}
                            </button>
                        ))}
                        <button
                            type="button"
                            className="pengurus-num-btn pengurus-num-muted"
                            onClick={() => {
                                setPin('');
                                setError('');
                            }}
                            disabled={isLoading || pin.length === 0}
                        >
                            Ulangi
                        </button>
                        <button
                            type="button"
                            className="pengurus-num-btn"
                            onClick={() => handlePinDigit('0')}
                            disabled={isLoading || pin.length >= PIN_LENGTH}
                        >
                            0
                        </button>
                        <button
                            type="button"
                            className="pengurus-num-btn pengurus-num-muted"
                            onClick={handlePinBackspace}
                            disabled={isLoading || pin.length === 0}
                            aria-label="Hapus satu digit PIN"
                        >
                            <Delete size={18} aria-hidden="true" />
                        </button>
                    </div>

                    {isLoading && (
                        <div className="pengurus-pin-loading" role="status">
                            <Loader2 size={18} className="pengurus-spinner" aria-hidden="true" />
                            <span>Memeriksa PIN angsuran...</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

/**
 * Accessible modal wrapper for PengurusLoginForm
 */
const PengurusLoginModal = ({ isOpen, initialTab = 'portal', onClose }) => {
    const navigate = useNavigate();

    useEffect(() => {
        if (!isOpen) return undefined;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = previousOverflow;
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const handleSuccess = (_user, targetRoute) => {
        onClose();
        navigate(targetRoute);
    };

    return (
        <div
            className="pengurus-modal-backdrop"
            role="presentation"
            onClick={onClose}
        >
            <div
                className="pengurus-modal-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="pengurus-login-title"
                onClick={(e) => e.stopPropagation()}
            >
                <PengurusLoginForm
                    initialTab={initialTab}
                    onSuccess={handleSuccess}
                    onClose={onClose}
                    isModal
                />
            </div>
        </div>
    );
};

export default PengurusLoginModal;
