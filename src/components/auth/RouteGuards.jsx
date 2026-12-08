import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { isAuthorizedAdmin, verifyAdminAccess } from '@/lib/security';
import LoadingSpinner from '@/components/LoadingSpinner';

const FullPageLoader = () => (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-gray-50">
        <LoadingSpinner />
    </div>
);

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
    const [asyncAuthState, setAsyncAuthState] = useState({ key: null, authorized: false });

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

    const session = sessionState.session;
    const syncAuthorized = isAuthorizedAdmin(session, user, { allowProjectManager });
    const sessionEmail = (session?.user?.email || '').trim().toLowerCase();
    const needsAsyncCheck = Boolean(
        !authLoading &&
        sessionState.checked &&
        session &&
        !syncAuthorized &&
        !user &&
        sessionEmail !== 'admin@ilovejinshasan.org'
    );
    const checkKey = needsAsyncCheck
        ? `${session.user.id}:${allowProjectManager ? 'pm' : 'admin'}`
        : null;

    useEffect(() => {
        if (!needsAsyncCheck || !checkKey) return;

        let isMounted = true;
        verifyAdminAccess(supabase, session, null, { allowProjectManager })
            .then((allowed) => {
                if (isMounted) {
                    setAsyncAuthState({ key: checkKey, authorized: allowed });
                }
            })
            .catch(() => {
                if (isMounted) {
                    setAsyncAuthState({ key: checkKey, authorized: false });
                }
            });

        return () => {
            isMounted = false;
        };
    }, [needsAsyncCheck, checkKey, session, allowProjectManager]);

    if (authLoading || !sessionState.checked) {
        return <FullPageLoader />;
    }

    if (!session) {
        return <Navigate to="/admin" replace />;
    }

    if (syncAuthorized) {
        return children;
    }

    if (needsAsyncCheck) {
        if (asyncAuthState.key !== checkKey) {
            return <FullPageLoader />;
        }
        if (asyncAuthState.authorized) {
            return children;
        }
        return <Navigate to="/admin" replace />;
    }

    return <Navigate to={user ? '/dashboard' : '/admin'} replace />;
}
