// Block Selector Page - Warm Architectural Theme with Server-First PIN Verification
import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
    Wifi,
    ArrowRight,
    ArrowLeft,
    Lock,
    X,
    ShieldCheck,
    AlertCircle,
    Sun,
    Moon,
    KeyRound
} from 'lucide-react'
import { supabase } from '../config/supabase'
import { useTheme } from '../context/ThemeContext'
import './BlockSelector.css'

const PIN_UNLOCKED_KEY = (blockId) => `griya_internet_unlocked_${blockId}`

function markBlockUnlocked(blockId) {
    sessionStorage.setItem(PIN_UNLOCKED_KEY(blockId), 'true')
}

function isBlockUnlocked(blockId) {
    return sessionStorage.getItem(PIN_UNLOCKED_KEY(blockId)) === 'true'
}

const BLOCKS = [
    {
        id: 'A',
        label: 'Blok A',
        subtitle: 'Transparansi iuran & kas internet warga Blok A',
        path: '/blok-a/internet'
    },
    {
        id: 'B',
        label: 'Blok B',
        subtitle: 'Transparansi iuran & kas internet warga Blok B',
        path: '/blok-b/internet'
    }
]

export default function BlockSelector() {
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const { theme, toggleTheme } = useTheme()
    const isDark = theme === 'dark'

    const [showPinModal, setShowPinModal] = useState(false)
    const [selectedBlock, setSelectedBlock] = useState(null)
    const [pin, setPin] = useState(['', '', '', ''])
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const [showSuccess, setShowSuccess] = useState(false)
    const inputRefs = useRef([])
    const autoOpenedRef = useRef(false)

    // Auto-open PIN modal when redirected from guarded /blok-a or /blok-b route
    useEffect(() => {
        if (autoOpenedRef.current) return
        const requested = String(searchParams.get('block') || '').toUpperCase()
        const target = BLOCKS.find((b) => b.id === requested)
        if (target) {
            autoOpenedRef.current = true
            setSelectedBlock(target)
            setPin(['', '', '', ''])
            setError('')
            setShowPinModal(true)
            setTimeout(() => inputRefs.current[0]?.focus(), 100)
        }
    }, [searchParams])

    // Close modal with Escape
    useEffect(() => {
        if (!showPinModal || loading) return undefined
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setShowPinModal(false)
            }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [showPinModal, loading])

    const handleBlockClick = (block) => {
        if (isBlockUnlocked(block.id)) {
            navigate(block.path)
            return
        }

        setSelectedBlock(block)
        setPin(['', '', '', ''])
        setError('')
        setShowSuccess(false)
        setShowPinModal(true)
        setTimeout(() => inputRefs.current[0]?.focus(), 100)
    }

    const verifyPin = async (blockId, pinCode) => {
        if (!supabase) return false

        // Prefer server-side hashed RPC verification (sql/internet_pin_security_hardening.sql)
        try {
            const { data: rpcResult, error: rpcError } = await supabase.rpc('verify_internet_pin', {
                input_block: blockId,
                input_pin: pinCode
            })

            if (!rpcError && rpcResult && typeof rpcResult.valid === 'boolean') {
                return rpcResult.valid
            }
        } catch {
            // RPC not installed yet, fall back to table lookup below
        }

        // Legacy fallback while migration sql/internet_pin_security_hardening.sql has not been executed
        try {
            const key = `pin_blok_${blockId.toLowerCase()}`
            const { data, error: queryError } = await supabase
                .from('internet_settings')
                .select('value')
                .eq('key', key)
                .single()

            if (!queryError && data) {
                return data.value === pinCode
            }
        } catch {
            return false
        }

        return false
    }

    const verifyAndNavigate = async (pinCode) => {
        if (!selectedBlock) return
        if (pinCode.length < 4) {
            setError('Masukkan 4 digit kode akses')
            return
        }

        setLoading(true)
        setError('')

        try {
            const isValid = await verifyPin(selectedBlock.id, pinCode)
            if (isValid) {
                markBlockUnlocked(selectedBlock.id)
                setShowSuccess(true)
                setTimeout(() => {
                    navigate(selectedBlock.path)
                }, 650)
            } else {
                setError('Kode akses salah')
                setPin(['', '', '', ''])
                setTimeout(() => inputRefs.current[0]?.focus(), 100)
            }
        } catch {
            setError('Gagal verifikasi. Coba lagi.')
        } finally {
            setLoading(false)
        }
    }

    const handlePinSubmit = () => verifyAndNavigate(pin.join(''))

    const handlePinInput = (index, value) => {
        if (value && !/^\d$/.test(value)) return

        const newPin = [...pin]
        newPin[index] = value
        setPin(newPin)
        setError('')

        if (value && index < 3) {
            inputRefs.current[index + 1]?.focus()
        }

        if (value && index === 3 && newPin.every((d) => d !== '')) {
            setTimeout(() => {
                verifyAndNavigate(newPin.join(''))
            }, 120)
        }
    }

    const handleKeyDown = (index, e) => {
        if (e.key === 'Backspace' && !pin[index] && index > 0) {
            inputRefs.current[index - 1]?.focus()
        }
        if (e.key === 'Enter') {
            handlePinSubmit()
        }
    }

    const handlePaste = (e) => {
        e.preventDefault()
        const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4)
        if (!pasted) return
        const newPin = ['', '', '', '']
        pasted.split('').forEach((char, i) => {
            newPin[i] = char
        })
        setPin(newPin)
        if (pasted.length === 4) {
            setTimeout(() => verifyAndNavigate(pasted), 120)
        } else {
            inputRefs.current[pasted.length]?.focus()
        }
    }

    return (
        <div className="gs-inet-selector">
            <header className="gs-inet-topbar">
                <div className="gs-inet-topbar-inner">
                    <Link to="/" className="gs-inet-back">
                        <ArrowLeft size={16} aria-hidden="true" />
                        <span>Portal Griya Sakinah</span>
                    </Link>

                    <button
                        type="button"
                        className="gs-inet-theme-btn"
                        onClick={toggleTheme}
                        aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                    >
                        {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
                        <span>{isDark ? 'Terang' : 'Gelap'}</span>
                    </button>
                </div>
            </header>

            <main className="gs-inet-body">
                <div className="gs-inet-header">
                    <div className="gs-inet-emblem">
                        <Wifi size={26} aria-hidden="true" />
                    </div>
                    <span className="gs-inet-kicker">Transparansi Koneksi Warga</span>
                    <h1 className="gs-inet-title">Internet Sakinah</h1>
                    <p className="gs-inet-subtitle">
                        Pilih blok perumahan Anda untuk melihat status iuran, laporan kas, dan riwayat pembayaran internet.
                    </p>
                </div>

                <div className="gs-inet-grid">
                    {BLOCKS.map((block) => {
                        const unlocked = isBlockUnlocked(block.id)
                        return (
                            <button
                                key={block.id}
                                type="button"
                                className={`gs-inet-card is-${block.id.toLowerCase()}`}
                                onClick={() => handleBlockClick(block)}
                                disabled={loading}
                            >
                                <div className="gs-inet-card-top">
                                    <div className="gs-inet-badge" aria-hidden="true">{block.id}</div>
                                    {unlocked && (
                                        <span className="gs-inet-unlocked">
                                            <ShieldCheck size={13} aria-hidden="true" />
                                            <span>Terbuka</span>
                                        </span>
                                    )}
                                </div>

                                <div className="gs-inet-card-info">
                                    <h2>{block.label}</h2>
                                    <p>{block.subtitle}</p>
                                </div>

                                <div className="gs-inet-card-cta">
                                    <span className="gs-inet-card-cta-left">
                                        <Lock size={14} aria-hidden="true" />
                                        <span>{unlocked ? 'Buka Dashboard' : 'Masukkan Kode Akses'}</span>
                                    </span>
                                    <ArrowRight size={16} aria-hidden="true" />
                                </div>
                            </button>
                        )
                    })}
                </div>

                <div className="gs-inet-footer">
                    <button
                        type="button"
                        className="gs-inet-admin-btn"
                        onClick={() => navigate('/admin')}
                    >
                        <KeyRound size={15} aria-hidden="true" />
                        <span>Login Pengurus</span>
                    </button>
                </div>
            </main>

            {showPinModal && (
                <div
                    className="gs-pin-overlay"
                    onClick={() => !loading && setShowPinModal(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="pin-modal-heading"
                >
                    <div className="gs-pin-modal" onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            className="gs-pin-close"
                            onClick={() => setShowPinModal(false)}
                            disabled={loading}
                            aria-label="Tutup dialog kode akses"
                        >
                            <X size={18} aria-hidden="true" />
                        </button>

                        {showSuccess ? (
                            <div className="gs-pin-success">
                                <div className="gs-pin-success-icon">
                                    <ShieldCheck size={34} aria-hidden="true" />
                                </div>
                                <h3>Akses Diberikan</h3>
                                <p>Membuka Dashboard {selectedBlock?.label}...</p>
                            </div>
                        ) : (
                            <>
                                <div className="gs-pin-header">
                                    <div className="gs-pin-badge">
                                        <Lock size={20} aria-hidden="true" />
                                    </div>
                                    <h3 id="pin-modal-heading">Kode Akses {selectedBlock?.label}</h3>
                                    <p>Masukkan 4 digit kode akses warga untuk melanjutkan.</p>
                                </div>

                                <div className="gs-pin-inputs" onPaste={handlePaste}>
                                    {pin.map((digit, i) => (
                                        <input
                                            key={i}
                                            ref={(el) => {
                                                inputRefs.current[i] = el
                                            }}
                                            type="tel"
                                            inputMode="numeric"
                                            maxLength={1}
                                            aria-label={`Digit kode akses ${i + 1}`}
                                            className={`gs-pin-box ${error ? 'is-error' : ''}`}
                                            value={digit}
                                            onChange={(e) => handlePinInput(i, e.target.value)}
                                            onKeyDown={(e) => handleKeyDown(i, e)}
                                            disabled={loading}
                                            autoComplete="off"
                                        />
                                    ))}
                                </div>

                                {error && (
                                    <div className="gs-pin-error" role="alert">
                                        <AlertCircle size={15} aria-hidden="true" />
                                        <span>{error}</span>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    className="gs-pin-submit"
                                    onClick={handlePinSubmit}
                                    disabled={loading || pin.some((d) => !d)}
                                >
                                    {loading ? (
                                        <span>Memverifikasi...</span>
                                    ) : (
                                        <>
                                            <ShieldCheck size={16} aria-hidden="true" />
                                            <span>Verifikasi Kode</span>
                                        </>
                                    )}
                                </button>

                                <p className="gs-pin-hint">
                                    Hubungi pengurus blok jika belum memiliki kode akses.
                                </p>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
