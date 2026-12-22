import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Activity, Check, CheckCircle2, Trophy, Award, RotateCcw, Search, Sparkles, Flame, CalendarDays } from 'lucide-react';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const fmt = (d) =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—';

/** Circular progress ring */
function ProgressRing({ pct }) {
    const r = 30;
    const c = 2 * Math.PI * r;
    return (
        <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 72 72" className="h-20 w-20 -rotate-90">
                <circle cx="36" cy="36" r={r} fill="none" stroke="#f1f1f1" strokeWidth="7" />
                <circle
                    cx="36" cy="36" r={r} fill="none" stroke="#16a34a" strokeWidth="7" strokeLinecap="round"
                    strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100}
                    style={{ transition: 'stroke-dashoffset 600ms ease' }}
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold text-gray-900 leading-none">{pct}%</span>
                <span className="text-[10px] text-gray-500 mt-0.5">done</span>
            </div>
        </div>
    );
}

function TaskCard({ assignment, onComplete, onUndo, busy }) {
    const [expanded, setExpanded] = useState(false);
    const done = assignment.status === 'completed';
    const desc = assignment.task?.description || '';
    const long = desc.length > 150;

    return (
        <div
            className={`group relative flex flex-col rounded-xl border p-4 transition-all ${done
                ? 'bg-emerald-50/40 border-emerald-100'
                : 'bg-white border-gray-200 hover:border-[#ae2b2b]/30 hover:shadow-md'
                }`}
        >
            <div className="flex items-start gap-3">
                <button
                    type="button"
                    onClick={() => (done ? onUndo(assignment.id) : onComplete(assignment.id))}
                    disabled={busy}
                    title={done ? 'Undo' : 'Mark as done'}
                    className={`mt-0.5 h-6 w-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${done
                        ? 'bg-emerald-500 border-emerald-500 text-white'
                        : 'border-gray-300 text-transparent hover:border-emerald-500 hover:text-emerald-500'
                        } ${busy ? 'opacity-50' : ''}`}
                >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </button>
                <div className="min-w-0 flex-1">
                    <h4 className={`font-semibold leading-snug ${done ? 'text-gray-500 line-through decoration-gray-300' : 'text-gray-900'}`}>
                        {assignment.task?.title}
                    </h4>
                    {desc && (
                        <p className={`text-sm text-gray-600 mt-1 leading-relaxed ${!expanded && long ? 'line-clamp-2' : ''}`}>
                            {desc}
                        </p>
                    )}
                    {long && (
                        <button type="button" onClick={() => setExpanded((v) => !v)} className="text-xs font-medium text-[#ae2b2b] mt-1 hover:underline">
                            {expanded ? 'Show less' : 'Read more'}
                        </button>
                    )}
                </div>
            </div>

            <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between gap-2 text-xs">
                <span className="text-gray-400 flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {done ? <>Done {fmt(assignment.completed_at)}</> : <>Assigned {fmt(assignment.task?.created_at)}</>}
                </span>
                {done ? (
                    <button type="button" onClick={() => onUndo(assignment.id)} className="inline-flex items-center gap-1 text-gray-400 hover:text-[#ae2b2b]">
                        <RotateCcw className="h-3.5 w-3.5" /> Undo
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={() => onComplete(assignment.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-600 hover:text-white transition-colors disabled:opacity-50"
                    >
                        <Check className="h-3.5 w-3.5" /> {busy ? 'Saving…' : 'Mark as done'}
                    </button>
                )}
            </div>
        </div>
    );
}

export default function VolunteerSTC() {
    const { user } = useAuth();
    const [assignments, setAssignments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [view, setView] = useState('pending');
    const [busyId, setBusyId] = useState(null);
    const [search, setSearch] = useState('');
    const [toast, setToast] = useState(null); // { id, title }
    const toastTimer = useRef(null);

    useEffect(() => {
        if (user?.id) fetchAssignments();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    const fetchAssignments = async () => {
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from('spiritual_task_assignments')
                .select(`
                    id, status, completed_at, created_at,
                    task:spiritual_tasks(title, description, created_at)
                `)
                .eq('volunteer_id', user.id)
                .order('created_at', { ascending: false });

            if (error) throw error;
            setAssignments(data || []);
        } catch (err) {
            console.error('Error fetching STC assignments:', err);
        } finally {
            setLoading(false);
        }
    };

    const setStatus = async (assignmentId, status) => {
        const completed_at = status === 'completed' ? new Date().toISOString() : null;
        const { error } = await supabase
            .from('spiritual_task_assignments')
            .update({ status, completed_at })
            .eq('id', assignmentId);
        if (error) throw error;
        setAssignments(prev => prev.map(a => (a.id === assignmentId ? { ...a, status, completed_at } : a)));
    };

    const markAsCompleted = async (assignmentId) => {
        setBusyId(assignmentId);
        try {
            await setStatus(assignmentId, 'completed');
            const a = assignments.find(x => x.id === assignmentId);
            setToast({ id: assignmentId, title: a?.task?.title || 'Task' });
            clearTimeout(toastTimer.current);
            toastTimer.current = setTimeout(() => setToast(null), 5000);
        } catch (err) {
            alert(`Could not update the task: ${err.message}`);
        } finally {
            setBusyId(null);
        }
    };

    const markAsPending = async (assignmentId) => {
        setBusyId(assignmentId);
        try {
            await setStatus(assignmentId, 'pending');
            setToast(null);
        } catch (err) {
            alert(`Could not update the task: ${err.message}`);
        } finally {
            setBusyId(null);
        }
    };

    const completedCount = assignments.filter(a => a.status === 'completed').length;
    const pendingCount = assignments.filter(a => a.status === 'pending').length;
    const total = assignments.length;
    const pct = total ? Math.round((completedCount / total) * 100) : 0;

    const doneThisWeek = assignments.filter(
        a => a.status === 'completed' && a.completed_at && Date.now() - new Date(a.completed_at).getTime() < WEEK_MS
    ).length;

    const groups = useMemo(() => {
        const q = search.trim().toLowerCase();
        const list = assignments
            .filter(a => view === 'all' || a.status === view)
            .filter(a => !q || `${a.task?.title || ''} ${a.task?.description || ''}`.toLowerCase().includes(q));
        const isNew = (a) => {
            const d = a.task?.created_at || a.created_at;
            return d && Date.now() - new Date(d).getTime() < WEEK_MS;
        };
        return [
            { key: 'new', title: 'New this week', icon: CalendarDays, items: list.filter(isNew) },
            { key: 'earlier', title: view === 'completed' ? 'Earlier' : 'Earlier tasks', icon: CalendarDays, items: list.filter(a => !isNew(a)) },
        ].filter(g => g.items.length > 0);
    }, [assignments, view, search]);

    if (loading) {
        return (
            <div className="flex justify-center items-center h-64">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#ae2b2b]"></div>
            </div>
        );
    }

    const stat = (Icon, label, value, tone) => (
        <div className="flex items-center gap-2.5">
            <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${tone}`}>
                <Icon className="h-4.5 w-4.5" />
            </div>
            <div>
                <p className="text-lg font-bold text-gray-900 leading-none">{value}</p>
                <p className="text-[11px] text-gray-500 mt-0.5">{label}</p>
            </div>
        </div>
    );

    return (
        <div className="space-y-6 max-w-6xl">
            {/* Header */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="h-1 bg-gradient-to-r from-[#ae2b2b] via-amber-400 to-emerald-500" />
                <div className="p-5 md:p-6 flex flex-col lg:flex-row lg:items-center gap-6">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="h-11 w-11 rounded-xl bg-[#ae2b2b]/10 text-[#ae2b2b] flex items-center justify-center shrink-0">
                            <Activity className="h-6 w-6" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold font-serif text-gray-900">Spiritual Tasks</h2>
                            <p className="text-gray-500 text-sm mt-0.5">
                                Small daily practices for inner growth. Each completed task adds 1 point to your STC score.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-6 flex-wrap">
                        {stat(Trophy, 'STC score', completedCount, 'bg-amber-50 text-amber-600')}
                        {stat(Flame, 'Done this week', doneThisWeek, 'bg-orange-50 text-orange-500')}
                        {stat(CalendarDays, 'Pending', pendingCount, 'bg-gray-100 text-gray-500')}
                        <ProgressRing pct={pct} />
                    </div>
                </div>
            </div>

            {total === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 text-center py-16">
                    <Award className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-600 font-medium">No spiritual tasks assigned yet.</p>
                    <p className="text-gray-400 text-sm mt-1">New tasks from the team will appear here.</p>
                </div>
            ) : (
                <>
                    {/* Toolbar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="inline-flex bg-white border border-gray-200 p-1 rounded-xl shadow-sm w-fit">
                            {[['pending', 'To do', pendingCount], ['completed', 'Completed', completedCount], ['all', 'All', total]].map(([id, label, n]) => (
                                <button
                                    key={id}
                                    onClick={() => setView(id)}
                                    className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${view === id ? 'bg-[#ae2b2b] text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
                                >
                                    {label}
                                    <span className={`ml-1.5 text-xs ${view === id ? 'text-white/80' : 'text-gray-400'}`}>{n}</span>
                                </button>
                            ))}
                        </div>
                        <div className="relative sm:w-72">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search tasks…"
                                className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b]"
                            />
                        </div>
                    </div>

                    {/* Grouped card grid */}
                    {groups.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-gray-200 text-center py-14">
                            <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto mb-3" />
                            <p className="text-gray-700 font-medium">
                                {search ? 'No tasks match your search.' : view === 'pending' ? 'All caught up — no pending tasks. Anumodana! 🙏' : 'No completed tasks yet — start with one from “To do”.'}
                            </p>
                        </div>
                    ) : (
                        groups.map(g => (
                            <section key={g.key} className="space-y-3">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                                    <g.icon className={`h-3.5 w-3.5 ${g.key === 'new' ? 'text-amber-500' : 'text-gray-400'}`} />
                                    {g.title} <span className="text-gray-400 font-medium normal-case tracking-normal">· {g.items.length}</span>
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {g.items.map(a => (
                                        <TaskCard
                                            key={a.id}
                                            assignment={a}
                                            busy={busyId === a.id}
                                            onComplete={markAsCompleted}
                                            onUndo={markAsPending}
                                        />
                                    ))}
                                </div>
                            </section>
                        ))
                    )}
                </>
            )}

            {/* Completion toast with Undo */}
            {toast && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-gray-900 text-white shadow-xl text-sm animate-in fade-in slide-in-from-bottom-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span className="max-w-[260px] truncate">“{toast.title}” done · +1 STC</span>
                    <button onClick={() => markAsPending(toast.id)} className="font-semibold text-amber-300 hover:text-amber-200">
                        Undo
                    </button>
                </div>
            )}
        </div>
    );
}
