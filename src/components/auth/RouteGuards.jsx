import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import LoadingSpinner from '@/components/LoadingSpinner';

const FullPageLoader = () => (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-gray-50">
        <LoadingSpinner />
    </div>
);

/**
 * Checks whether the current Supabase Auth session + volunteer context
 * is authorized for admin portal routes.
 */
export function isAuthorizedAdmin(session, user, { allowProjectManager = false } = {}) {
    if (!session || !session.user) {
        return false;
    }

    const email = (session.user.email || '').trim().toLowerCase();
    const isAdminEmail = email === 'admin@ilovejinshasan.org';
    const hasAdminMetadata = session.user.app_metadata?.role === 'admin';
    const isPrivilegedVolunteer = Boolean(user?.isCPOrVCP || user?.isITAdmin);
    const isManagerAllowed = allowProjectManager && Boolean(user?.isManager);

    return isAdminEmail || hasAdminMetadata || isPrivilegedVolunteer || isManagerAllowed;
}

/**
 * Protects volunteer dashboard routes — requires an authenticated volunteer session.
 */
export function ProtectedRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) {
        return <FullPageLoader />;
    }

    if (!user) {
        return <Navigate to="/" replace />;
    }

    return children;
}

/**
 * Protects role-gated dashboard hubs — requires login plus a passing `allow(user)` check.
 */
export function RoleRoute({ children, allow, redirectTo = '/dashboard/assigned-projects' }) {
    const { user, loading } = useAuth();

    if (loading) {
        return <FullPageLoader />;
    }

    if (!user) {
        return <Navigate to="/" replace />;
    }

    if (typeof allow === 'function' && !allow(user)) {
        return <Navigate to={redirectTo} replace />;
    }

    return children;
}

/**
 * Protects `/admin/*` routes — requires an active Supabase Auth session AND admin authorization,
 * blocking ordinary volunteers who hold a regular volunteer Auth JWT.
 */
export function AdminRoute({ children, allowProjectManager = false }) {
    const { user, loading: authLoading } = useAuth();
    const [sessionState, setSessionState] = useState({ checked: false, session: null });

    useEffect(() => {
        let isMounted = true;

        supabase.auth
            .getSession()
            .then(({ data: { session } }) => {
                if (isMounted) {
                    setSessionState({ checked: true, session: session || null });
                }
            })
            .catch(() => {
                if (isMounted) {
                    setSessionState({ checked: true, session: null });
                }
            });

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            if (isMounted) {
                setSessionState({ checked: true, session: session || null });
            }
        });

        return () => {
            isMounted = false;
            subscription?.unsubscribe();
        };
    }, []);

    if (authLoading || !sessionState.checked) {
        return <FullPageLoader />;
    }

    if (!sessionState.session) {
        return <Navigate to="/admin" replace />;
    }

    if (!isAuthorizedAdmin(sessionState.session, user, { allowProjectManager })) {
        return <Navigate to={user ? '/dashboard' : '/admin'} replace />;
    }

    return children;
}
