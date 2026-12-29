import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAdminAuth } from '../contexts/AdminAuthContext';
import { PengurusLoginForm } from '../../components/PengurusLoginModal';
import './AdminLogin.css';

const AdminLogin = () => {
    const { login } = useAdminAuth();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const initialTab = searchParams.get('tab') === 'angsuran' ? 'angsuran' : 'portal';

    useEffect(() => {
        const savedTheme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
    }, []);

    const handleSuccess = (_user, targetRoute) => {
        navigate(targetRoute);
    };

    return (
        <div className="admin-login-page">
            <main className="admin-login-shell">
                <div className="admin-login-brand">
                    <img
                        src="/logo-griya-sakinah.png"
                        alt="Griya Sakinah"
                        width="44"
                        height="44"
                        className="admin-login-logo"
                    />
                    <div>
                        <span className="admin-login-place">Griya Sakinah Samarinda</span>
                        <p className="admin-login-note">Portal Administrasi &amp; Angsuran</p>
                    </div>
                </div>

                <div className="admin-login-card">
                    <PengurusLoginForm
                        initialTab={initialTab}
                        onPortalAuth={login}
                        onSuccess={handleSuccess}
                    />
                </div>

                <div className="admin-login-back">
                    <Link to="/" className="admin-back-link">
                        <ArrowLeft size={16} aria-hidden="true" />
                        <span>Kembali ke Beranda Griya Sakinah</span>
                    </Link>
                </div>
            </main>
        </div>
    );
};

export default AdminLogin;
