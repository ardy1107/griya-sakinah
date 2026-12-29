import { createContext, useContext, useState, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { hashPassword, setSignedSSOSession, getVerifiedSSOSession, clearSSOSession } from '../../shared/utils/hashUtils';

const AdminAuthContext = createContext(null);

// Role hierarchy and permissions
export const ROLES = {
    SUPER_ADMIN: 'super_admin',
    ADMIN_ANGSURAN: 'admin_angsuran',
    ADMIN_INTERNET: 'admin_internet',
    ADMIN_MUSHOLLA: 'admin_musholla',
    ADMIN_ARISAN: 'admin_arisan',
    ADMIN_TAKJIL: 'admin_takjil',
    ADMIN_PEDULI: 'admin_peduli',
    USER: 'user'
};

// Role permissions mapping
export const ROLE_PERMISSIONS = {
    [ROLES.SUPER_ADMIN]: {
        label: 'Super Admin',
        modules: ['angsuran', 'internet', 'musholla', 'donasi_santri', 'komunitas', 'arisan', 'takjil', 'peduli', 'direktori', 'settings', 'users'],
        canCreateUsers: true,
        canCreateAdmins: true
    },
    [ROLES.ADMIN_ANGSURAN]: {
        label: 'Admin Angsuran',
        modules: ['angsuran'],
        canCreateUsers: false,
        canCreateAdmins: false
    },
    [ROLES.ADMIN_INTERNET]: {
        label: 'Admin Internet',
        modules: ['internet'],
        canCreateUsers: false,
        canCreateAdmins: false
    },
    [ROLES.ADMIN_MUSHOLLA]: {
        label: 'Admin Musholla',
        modules: ['musholla', 'donasi_santri'],
        canCreateUsers: false,
        canCreateAdmins: false
    },
    [ROLES.ADMIN_ARISAN]: {
        label: 'Admin Arisan',
        modules: ['arisan', 'komunitas'],
        canCreateUsers: false,
        canCreateAdmins: false
    },
    [ROLES.ADMIN_TAKJIL]: {
        label: 'Admin Takjil',
        modules: ['takjil', 'komunitas'],
        canCreateUsers: false,
        canCreateAdmins: false
    },
    [ROLES.ADMIN_PEDULI]: {
        label: 'Admin Peduli',
        modules: ['peduli', 'komunitas'],
        canCreateUsers: false,
        canCreateAdmins: false
    }
};

// Normalize legacy role names (e.g. 'superadmin' -> 'super_admin')
const normalizeRole = (role) => {
    if (role === 'superadmin') return ROLES.SUPER_ADMIN;
    return role;
};

// Session storage key
const SESSION_KEY = 'griya_admin_session';

// Get session from sessionStorage
const getSession = () => {
    const session = sessionStorage.getItem(SESSION_KEY);
    if (!session) return null;
    try {
        const parsed = JSON.parse(session);
        return {
            ...parsed,
            role: normalizeRole(parsed.role)
        };
    } catch {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
    }
};

// Set session to sessionStorage
const setSession = async (user) => {
    const sessionData = {
        ...user,
        password: undefined // Don't store password in session
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));

    // SSO: If SuperAdmin, set signed session for other modules
    if (user.role === ROLES.SUPER_ADMIN) {
        await setSignedSSOSession(user);
    }
};

// Clear session
const clearSession = () => {
    sessionStorage.removeItem(SESSION_KEY);
    clearSSOSession();
};

export const useAdminAuth = () => {
    const context = useContext(AdminAuthContext);
    if (!context) {
        throw new Error('useAdminAuth must be used within an AdminAuthProvider');
    }
    return context;
};

export const AdminAuthProvider = ({ children }) => {
    const [admin, setAdmin] = useState(null);
    const [loading, setLoading] = useState(true);
    const [users, setUsers] = useState([]);

    useEffect(() => {
        // Check for existing session
        const session = getSession();
        if (session) {
            setAdmin(session);
        }
        setLoading(false);
    }, []);

    // Login - Now uses Supabase
    const login = async (username, password) => {
        if (!isSupabaseConfigured()) {
            return { success: false, error: 'Database tidak tersedia. Hubungi administrator.' };
        }

        try {
            // Note: Currently passwords are in plaintext in the database
            const { data, error } = await supabase
                .from('portal_users')
                .select('*')
                .ilike('username', username.trim())
                .eq('password', password)
                .eq('is_active', true)
                .maybeSingle();

            if (error) {
                console.error('Login query error:', error);
                return { success: false, error: 'Koneksi database bermasalah. Hubungi administrator.' };
            }

            if (!data) {
                return { success: false, error: 'Username atau password salah' };
            }

            // Update last_login (non-blocking if RLS restricts updates)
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

            await setSession(userData);
            setAdmin(userData);

            return { success: true, admin: userData };
        } catch (err) {
            console.error('Login error:', err);
            return { success: false, error: 'Koneksi bermasalah. Coba lagi.' };
        }
    };

    const logout = () => {
        clearSession();
        setAdmin(null);
    };

    // Check if admin has access to a module
    const hasModuleAccess = (module) => {
        if (!admin) return false;
        const permissions = ROLE_PERMISSIONS[admin.role];
        return permissions?.modules.includes(module) || false;
    };

    // Check if admin can create users
    const canCreateUsers = () => {
        if (!admin) return false;
        return ROLE_PERMISSIONS[admin.role]?.canCreateUsers || false;
    };

    // Check if admin can create other admins
    const canCreateAdmins = () => {
        if (!admin) return false;
        return ROLE_PERMISSIONS[admin.role]?.canCreateAdmins || false;
    };

    // CRUD operations for users - Now uses Supabase
    const createUser = async (userData) => {
        if (!isSupabaseConfigured()) {
            return { success: false, error: 'Database tidak tersedia' };
        }

        try {
            const roleModules = ROLE_PERMISSIONS[userData.role]?.modules || [];
            // Note: Passwords are in plaintext in DB
            const { data, error } = await supabase
                .from('portal_users')
                .insert([{
                    username: userData.username.trim(),
                    password: userData.password,
                    full_name: userData.name,
                    email: userData.email || null,
                    role: userData.role,
                    is_active: true,
                    module_access: userData.moduleAccess?.length ? userData.moduleAccess : roleModules,
                    created_by: admin?.id || null
                }])
                .select()
                .single();

            if (error) {
                console.error('Create user error:', error);
                return { success: false, error: 'Gagal membuat user: ' + error.message };
            }

            // Refresh users list
            await fetchUsers();

            return { success: true, user: data };
        } catch (err) {
            console.error('Create user error:', err);
            return { success: false, error: 'Koneksi bermasalah' };
        }
    };

    const updateUser = async (userId, updates) => {
        if (!isSupabaseConfigured()) {
            return { success: false, error: 'Database tidak tersedia' };
        }

        try {
            const updateData = {};
            if (updates.username) updateData.username = updates.username;
            if (updates.password) updateData.password = updates.password;
            if (updates.name) updateData.full_name = updates.name;
            if (updates.email) updateData.email = updates.email;
            if (updates.role) updateData.role = updates.role;
            if (updates.moduleAccess) updateData.module_access = updates.moduleAccess;
            if (typeof updates.is_active !== 'undefined') updateData.is_active = updates.is_active;

            const { data, error } = await supabase
                .from('portal_users')
                .update(updateData)
                .eq('id', userId)
                .select()
                .single();

            if (error) {
                console.error('Update user error:', error);
                return { success: false, error: 'Gagal update user: ' + error.message };
            }

            // Refresh users list
            await fetchUsers();

            return { success: true, user: data };
        } catch (err) {
            console.error('Update user error:', err);
            return { success: false, error: 'Koneksi bermasalah' };
        }
    };

    const deleteUser = async (userId) => {
        if (!isSupabaseConfigured()) {
            return { success: false, error: 'Database tidak tersedia' };
        }

        try {
            const { error } = await supabase
                .from('portal_users')
                .delete()
                .eq('id', userId);

            if (error) {
                console.error('Delete user error:', error);
                return { success: false, error: 'Gagal hapus user: ' + error.message };
            }

            // Refresh users list
            await fetchUsers();

            return { success: true };
        } catch (err) {
            console.error('Delete user error:', err);
            return { success: false, error: 'Koneksi bermasalah' };
        }
    };

    const fetchUsers = async () => {
        if (!isSupabaseConfigured()) {
            return [];
        }

        try {
            const { data, error } = await supabase
                .from('portal_users')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Fetch users error:', error);
                return [];
            }

            // Map to legacy format
            const mappedUsers = data.map(u => ({
                id: u.id,
                username: u.username,
                name: u.full_name || u.username,
                email: u.email,
                role: normalizeRole(u.role),
                moduleAccess: u.module_access || [],
                isActive: u.is_active,
                createdAt: u.created_at,
                lastLogin: u.last_login
            }));

            setUsers(mappedUsers);
            return mappedUsers;
        } catch (err) {
            console.error('Fetch users error:', err);
            return [];
        }
    };

    const getUsers = () => {
        // Trigger async fetch
        fetchUsers();
        return users;
    };

    const value = {
        admin,
        users,
        loading,
        login,
        logout,
        hasModuleAccess,
        canCreateUsers,
        canCreateAdmins,
        createUser,
        updateUser,
        deleteUser,
        getUsers,
        fetchUsers,
        isAuthenticated: !!admin,
        isSuperAdmin: admin?.role === ROLES.SUPER_ADMIN,
        ROLES,
        ROLE_PERMISSIONS
    };

    return (
        <AdminAuthContext.Provider value={value}>
            {children}
        </AdminAuthContext.Provider>
    );
};

export default AdminAuthContext;
