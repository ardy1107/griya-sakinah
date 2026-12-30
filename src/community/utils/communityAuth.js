/**
 * Community Admin Auth Helper
 * Uses verified Portal Admin / Superadmin SSO session (no hardcoded passwords).
 */
import { getVerifiedSSOSession } from '../../shared/utils/hashUtils';

const ADMIN_SESSION_KEY = 'griya_admin_session';

const normalizeRole = (role) => (role === 'superadmin' ? 'super_admin' : role);

/**
 * Returns authenticated admin user if authorized for the given community module, or null.
 */
export async function getAuthorizedCommunityAdmin(requiredModule = 'komunitas') {
    // 1. Check unified /admin session (sessionStorage)
    try {
        const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            const role = normalizeRole(parsed?.role);
            if (role === 'super_admin') return { ...parsed, role };

            const allowedByRole = {
                admin_takjil: ['takjil', 'komunitas'],
                admin_arisan: ['arisan', 'komunitas'],
                admin_peduli: ['peduli', 'komunitas'],
                admin_musholla: ['takjil']
            };
            const roleModules = allowedByRole[role] || [];
            const customModules = Array.isArray(parsed?.moduleAccess) ? parsed.moduleAccess : [];
            if (roleModules.includes(requiredModule) || customModules.includes(requiredModule)) {
                return { ...parsed, role };
            }
        }
    } catch {
        // Ignore malformed session
    }

    // 2. Check signed Superadmin SSO session (localStorage, HMAC verified)
    const ssoUser = await getVerifiedSSOSession();
    if (ssoUser) {
        return { ...ssoUser, role: 'super_admin' };
    }

    return null;
}
