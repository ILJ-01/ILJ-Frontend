import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { getSafeErrorMessage, sanitizePostgrestToken } from '@/lib/security';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const logout = useCallback(() => {
        setUser(null);
        localStorage.removeItem('ilj_user');
        supabase.auth.signOut().catch(() => {});
    }, []);

    useEffect(() => {
        let isMounted = true;

        const initAuth = async () => {
            const storedUser = localStorage.getItem('ilj_user');
            if (!storedUser) {
                if (isMounted) setLoading(false);
                return;
            }

            try {
                const parsedUser = JSON.parse(storedUser);
                if (!parsedUser || typeof parsedUser !== 'object' || !parsedUser.id) {
                    localStorage.removeItem('ilj_user');
                    if (isMounted) setLoading(false);
                    return;
                }

                if (parsedUser.activity_status === 'Suspended') {
                    logout();
                    if (isMounted) setLoading(false);
                    return;
                }

                // Require a confirmed Supabase Auth session before granting authenticated UI state
                const { data: { session }, error } = await supabase.auth.getSession();
                if (!isMounted) return;

                if (error || !session || !session.user) {
                    logout();
                    setLoading(false);
                    return;
                }

                // Ensure the active JWT user matches the cached volunteer profile when non-admin
                const sessionEmail = (session.user.email || '').trim().toLowerCase();
                const storedEmail = (parsedUser.email || '').trim().toLowerCase();
                if (storedEmail && sessionEmail && storedEmail !== sessionEmail && sessionEmail !== 'admin@ilovejinshasan.org') {
                    logout();
                    setLoading(false);
                    return;
                }

                setUser(parsedUser);
            } catch {
                localStorage.removeItem('ilj_user');
                setUser(null);
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        initAuth();

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === 'SIGNED_OUT' && isMounted) {
                setUser(null);
                localStorage.removeItem('ilj_user');
            }
        });

        return () => {
            isMounted = false;
            subscription?.unsubscribe();
        };
    }, [logout]);

    const login = async (iljId, password) => {
        try {
            const trimmedIljId = (iljId || '').trim();
            // Verify credentials against volunteers table via RPC
            const { data, error } = await supabase.rpc('login_volunteer', {
                p_ilj_id: trimmedIljId.toUpperCase(),
                p_password: password
            });

            if (error || !data || !data.success) {
                return {
                    success: false,
                    error: getSafeErrorMessage(data?.error, 'Invalid ILJ ID or password')
                };
            }

            const userData = data.user;

            // Establish authenticated session with Supabase Auth
            let authResult = await supabase.auth.signInWithPassword({
                email: userData.email,
                password: password
            });

            // If auth sign in fails (e.g. auth user not synced or password out of sync), force sync and retry
            if (authResult.error) {
                const { data: syncData, error: syncError } = await supabase.rpc('force_sync_auth_password', {
                    p_ilj_id: trimmedIljId.toUpperCase(),
                    p_password: password
                });

                if (syncError || !syncData?.success) {
                    console.error('Auth sync failed:', getSafeErrorMessage(syncError || syncData?.error));
                    return {
                        success: false,
                        error: getSafeErrorMessage(authResult.error, 'Authentication session setup failed')
                    };
                }

                // Retry sign in after successful sync
                authResult = await supabase.auth.signInWithPassword({
                    email: userData.email,
                    password: password
                });

                if (authResult.error) {
                    console.error('Auth sign in retry failed:', getSafeErrorMessage(authResult.error));
                    return {
                        success: false,
                        error: getSafeErrorMessage(authResult.error, 'Authentication session retry failed')
                    };
                }
            }

            const upperIljId = (userData.ilj_id || '').trim().toUpperCase();
            const isCPOrVCP = ['ILJ-001', 'ILJ-002', 'ILJ-007'].includes(upperIljId);

            // Check if user is a manager or team leader and add admin flag
            const isManager = (userData.managed_projects && userData.managed_projects.length > 0) || isCPOrVCP;
            const isTeamLeader = userData.team_leader_for && userData.team_leader_for.trim() !== '';

            // Check if user is a Kalyan Mitra
            const fullName = `${userData.first_name} ${userData.last_name}`.trim();
            const { count: kmCount } = await supabase
                .from('volunteers')
                .select('*', { count: 'exact', head: true })
                .ilike('kalyan_mitra', `%${fullName}%`);

            const isKalyanMitra = kmCount > 0;

            const isITAdmin = Boolean(userData.is_it_admin);
            const isOnboardingTeam = Boolean(userData.is_onboarding_team);
            const isPodTeam = Boolean(userData.is_pod_team);

            const userWithProjects = {
                ...userData,
                managed_projects: userData.managed_projects || [],
                isAdmin: isManager || isTeamLeader || isITAdmin,
                isManager,
                isTeamLeader,
                isKalyanMitra,
                isITAdmin,
                isOnboardingTeam,
                isPodTeam,
                isCPOrVCP
            };

            setUser(userWithProjects);
            localStorage.setItem('ilj_user', JSON.stringify(userWithProjects));

            return { success: true, user: userWithProjects };
        } catch (error) {
            console.error('Login error:', getSafeErrorMessage(error));
            return { success: false, error: 'An error occurred during login' };
        }
    };

    const updatePassword = async (iljId, email, newPassword) => {
        try {
            const trimmedIljId = (iljId || '').trim();
            const trimmedEmail = (email || '').trim();
            const { data, error } = await supabase
                .rpc('reset_volunteer_password', {
                    p_ilj_id: trimmedIljId,
                    p_email: trimmedEmail,
                    p_new_password: newPassword
                });

            if (error) {
                console.error('Password reset RPC error:', getSafeErrorMessage(error));
                return { success: false, error: 'Failed to request password reset. Please try again.' };
            }

            if (!data.success) {
                return {
                    success: false,
                    error: getSafeErrorMessage(data.error, 'Failed to reset password. Please try again.')
                };
            }

            return { success: true, message: 'Password updated successfully' };
        } catch (error) {
            console.error('Password reset error:', getSafeErrorMessage(error));
            return { success: false, error: 'An error occurred' };
        }
    };

    // Function to refresh user data (especially managed projects)
    const refreshUser = useCallback(async () => {
        let currentUser = user;
        if (!currentUser) {
            try {
                const raw = localStorage.getItem('ilj_user');
                currentUser = raw ? JSON.parse(raw) : null;
            } catch {
                localStorage.removeItem('ilj_user');
                return;
            }
        }
        if (!currentUser?.id) return;
        if (currentUser.email === 'admin@ilovejinshasan.org') return;

        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session || !session.user) {
                logout();
                return;
            }

            // Fetch the updated volunteer profile
            const { data: updatedUserData, error: userError } = await supabase
                .from('volunteers')
                .select('*')
                .eq('id', currentUser.id)
                .single();

            if (userError) {
                console.error('Error fetching updated user profile:', getSafeErrorMessage(userError));
            }

            if (updatedUserData?.activity_status === 'Suspended') {
                logout();
                return;
            }

            const mergedUser = updatedUserData || currentUser;

            // Fetch Projects Managed by User (where user is manager OR sub-head)
            const safeUserId = sanitizePostgrestToken(String(currentUser.id));
            let projects = null;
            if (safeUserId) {
                const { data: projData, error: projectError } = await supabase
                    .from('projects')
                    .select('*')
                    .or(`manager_id.eq.${safeUserId},sub_head_ids.cs.{${safeUserId}}`);

                if (projectError) {
                    console.error('Error fetching managed projects:', getSafeErrorMessage(projectError));
                } else {
                    projects = projData;
                }
            }

            const upperIljId = (mergedUser.ilj_id || '').trim().toUpperCase();
            const isCPOrVCP = ['ILJ-001', 'ILJ-002', 'ILJ-007'].includes(upperIljId);

            // Check admin status
            const isManager = (projects && projects.length > 0) || isCPOrVCP;
            const isTeamLeader = mergedUser.team_leader_for && mergedUser.team_leader_for.trim() !== '';

            // Count if user is kalyan mitra
            const fullName = `${mergedUser.first_name || ''} ${mergedUser.last_name || ''}`.trim();
            const { count: kmCount } = await supabase
                .from('volunteers')
                .select('*', { count: 'exact', head: true })
                .ilike('kalyan_mitra', `%${fullName}%`);

            const isKalyanMitra = kmCount > 0;

            const isITAdmin = Boolean(mergedUser.is_it_admin);
            const isOnboardingTeam = Boolean(mergedUser.is_onboarding_team);
            const isPodTeam = Boolean(mergedUser.is_pod_team);

            // Merge: Current details + Managed Projects + Admin flags
            const updatedUser = {
                ...mergedUser,
                managed_projects: projects || currentUser.managed_projects || [],
                isAdmin: isManager || isTeamLeader || isITAdmin,
                isManager,
                isTeamLeader,
                isKalyanMitra,
                isITAdmin,
                isOnboardingTeam,
                isPodTeam,
                isCPOrVCP
            };

            setUser(updatedUser);
            localStorage.setItem('ilj_user', JSON.stringify(updatedUser));

        } catch (error) {
            console.error('Error refreshing user context:', getSafeErrorMessage(error));
        }
    }, [user, logout]);

    // Refresh on mount to ensure permissions are up to date
    useEffect(() => {
        if (!loading && user?.id) {
            refreshUser();
        }
    }, [loading, user?.id]);

    return (
        <AuthContext.Provider value={{
            user,
            loading,
            login,
            logout,
            updatePassword,
            refreshUser,
            isLoggedIn: !!user,
            isAdmin: user?.isAdmin || false,
            isManager: user?.isManager || false,
            isTeamLeader: user?.isTeamLeader || false,
            isKalyanMitra: user?.isKalyanMitra || false,
            isITAdmin: user?.isITAdmin || false,
            isOnboardingTeam: user?.isOnboardingTeam || false,
            isPodTeam: user?.isPodTeam || false,
            isCPOrVCP: user?.isCPOrVCP || false
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
