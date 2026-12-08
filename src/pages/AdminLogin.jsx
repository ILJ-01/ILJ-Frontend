import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, User, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getSafeErrorMessage } from '@/lib/security';
import { isAuthorizedAdmin } from '@/components/auth/RouteGuards';

const AdminLogin = () => {
    const [credentials, setCredentials] = useState({ email: '', password: '' });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleChange = (e) => {
        setCredentials({ ...credentials, [e.target.name]: e.target.value });
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: (credentials.email || '').trim(),
                password: credentials.password,
            });

            if (error) {
                setError(getSafeErrorMessage(error, 'Invalid email or password.'));
            } else if (data.user) {
                // Verify user is authorized for the admin portal before entering
                let authorized = isAuthorizedAdmin(data.session || { user: data.user }, null);

                if (!authorized) {
                    const { data: volunteer } = await supabase
                        .from('volunteers')
                        .select('ilj_id, is_it_admin')
                        .eq('id', data.user.id)
                        .maybeSingle();

                    const upperIljId = (volunteer?.ilj_id || '').trim().toUpperCase();
                    const isCPOrVCP = ['ILJ-001', 'ILJ-002', 'ILJ-007'].includes(upperIljId);
                    authorized = Boolean(volunteer?.is_it_admin || isCPOrVCP);
                }

                if (!authorized) {
                    await supabase.auth.signOut();
                    setError('Unauthorized: Admin access is required.');
                    return;
                }

                navigate('/admin/dashboard');
            }
        } catch (err) {
            setError(getSafeErrorMessage(err, 'An unexpected error occurred.'));
            console.error('Admin login error:', getSafeErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-gray-50 px-4">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
                <div className="text-center mb-8">
                    <h2 className="text-3xl font-bold text-gray-800">Admin Portal</h2>
                    <p className="text-gray-500 mt-2">Please log in to manage volunteers</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                        <div className="relative">
                            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <User className="h-5 w-5 text-gray-400" />
                            </span>
                            <input
                                type="email"
                                name="email"
                                value={credentials.email}
                                onChange={handleChange}
                                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-400 focus:border-transparent transition-all"
                                placeholder="admin@ilovejinshasan.org"
                                required
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                        <div className="relative">
                            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Lock className="h-5 w-5 text-gray-400" />
                            </span>
                            <input
                                type="password"
                                name="password"
                                value={credentials.password}
                                onChange={handleChange}
                                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-400 focus:border-transparent transition-all"
                                placeholder=""
                                required
                            />
                        </div>
                    </div>

                    {error && (
                        <div className="p-3 bg-red-50 border border-red-100 text-red-600 text-sm rounded-lg text-center font-medium">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-[#ae2b2b] hover:bg-[#8b1e1e] text-white font-semibold py-3 rounded-lg transition-colors duration-200 shadow-md hover:shadow-lg focus:ring-2 focus:ring-offset-2 focus:ring-[#ae2b2b] flex justify-center items-center"
                    >
                        {loading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Access Dashboard'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default AdminLogin;
