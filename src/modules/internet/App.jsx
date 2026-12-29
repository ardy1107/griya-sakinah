// Internet Module App - Sub-module of GRIYA SAKINAH
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth.jsx'
import { ToastProvider } from './components/Toast'
import { ThemeProvider } from './context/ThemeContext'
import { BlockProvider } from './context/BlockContext'
import DashboardBlokA from './pages/DashboardBlokA'
import DashboardBlokB from './pages/DashboardBlokB'
import BlockSelector from './pages/BlockSelector'
import AdminPanel from './pages/AdminPanel'
import CekStatus from './pages/CekStatus'
import Agreement from './pages/Agreement'
import './index.css'

const hasBlockAccess = (blockId, isAdminUser) => {
  if (isAdminUser) return true
  if (sessionStorage.getItem(`griya_internet_unlocked_${blockId}`) === 'true') return true
  try {
    const adminSession = JSON.parse(sessionStorage.getItem('griya_admin_session') || 'null')
    if (adminSession?.role) return true
  } catch {
    // Ignore malformed session data
  }
  return false
}

// Helper to get default redirect based on current path
function DefaultRedirect() {
  const location = useLocation()
  const match = location.pathname.match(/\/blok-([ab])\/internet/i)
  if (match) {
    return <Navigate to={`/blok-${match[1].toLowerCase()}/internet`} replace />
  }
  return <Navigate to="/internet" replace />
}

// Smart Dashboard Router - enforces block PIN guard on direct /blok-a & /blok-b URLs
function SmartDashboard() {
  const location = useLocation()
  const { user } = useAuth()
  const match = location.pathname.match(/\/blok-([ab])\/internet/i)

  if (match) {
    const block = match[1].toUpperCase()
    if (!hasBlockAccess(block, Boolean(user))) {
      return <Navigate to={`/internet?block=${block}`} replace />
    }
    if (block === 'A') return <DashboardBlokA />
    if (block === 'B') return <DashboardBlokB />
  }

  return <BlockSelector />
}

function InternetApp() {
  return (
    <ThemeProvider>
      <BlockProvider>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              {/* Public Routes - Smart routing per block */}
              <Route index element={<SmartDashboard />} />
              <Route path="cek-status" element={<CekStatus />} />
              <Route path="peraturan" element={<Agreement />} />

              {/* Admin Routes */}
              <Route path="admin/login" element={<Navigate to="/admin" replace />} />
              <Route path="login" element={<Navigate to="/admin" replace />} />
              <Route path="admin" element={<AdminPanel />} />
              <Route path="admin/*" element={<AdminPanel />} />

              {/* Catch-all - redirect to correct internet home */}
              <Route path="*" element={<DefaultRedirect />} />
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </BlockProvider>
    </ThemeProvider>
  )
}

export default InternetApp
