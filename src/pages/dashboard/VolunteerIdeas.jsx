import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import {
    Lightbulb, Send, Loader2, Briefcase, Plus, X, CheckCircle2
} from "lucide-react";

const STATUS_MAP = {
    pending: { label: 'Pending Review', style: 'bg-amber-50 text-amber-700 border-amber-200' },
    reviewed: { label: 'Reviewed', style: 'bg-blue-50 text-blue-700 border-blue-200' },
    approved: { label: 'Approved', style: 'bg-green-50 text-green-700 border-green-200' },
    implemented: { label: 'Implemented', style: 'bg-purple-50 text-purple-700 border-purple-200' },
    rejected: { label: 'Not Taken Forward', style: 'bg-gray-100 text-gray-600 border-gray-200' }
};

const IDEA_PROMPTS = [
    'A new event or workshop format',
    'Ways to reach more youth',
    'Improving how volunteers work together',
    'Content ideas for Digital Jinshasan',
];

export default function VolunteerIdeas() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [projects, setProjects] = useState([]);
    const [myIdeas, setMyIdeas] = useState([]);

    // Idea forms
    const [ideaForm, setIdeaForm] = useState({ title: '', description: '', project_id: '' });
    const [submittingIdea, setSubmittingIdea] = useState(false);
    const [showIdeaForm, setShowIdeaForm] = useState(false);
    const [successMsg, setSuccessMsg] = useState('');

    useEffect(() => {
        if (user?.id) fetchIdeasData();
    }, [user]);

    const fetchIdeasData = async () => {
        try {
            setLoading(true);

            // Fetch projects for idea form
            let projectsQuery = supabase.from('projects').select('id, title');
            if (!user?.isITAdmin) {
                projectsQuery = projectsQuery.neq('status', 'archived');
            }
            const { data: projectData } = await projectsQuery.order('title');
            setProjects(projectData || []);

            // Fetch my ideas
            const { data: ideasData } = await supabase
                .from('ideas')
                .select('*, project:projects(title)')
                .eq('submitted_by', user.id)
                .order('created_at', { ascending: false });
            setMyIdeas(ideasData || []);

        } catch (error) {
            console.error("Ideas Load Error:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmitIdea = async (e) => {
        e.preventDefault();
        if (!ideaForm.title.trim() || !ideaForm.description.trim()) {
            alert('Please fill in the title and description.');
            return;
        }

        setSubmittingIdea(true);
        try {
            const { data, error } = await supabase
                .from('ideas')
                .insert({
                    title: ideaForm.title.trim(),
                    description: ideaForm.description.trim(),
                    project_id: ideaForm.project_id || null,
                    submitted_by: user.id
                })
                .select('*, project:projects(title)')
                .single();

            if (error) throw error;

            setMyIdeas(prev => [data, ...prev]);
            setIdeaForm({ title: '', description: '', project_id: '' });
            setShowIdeaForm(false);
            setSuccessMsg('Thank you! Your idea has been shared with the leadership team.');
            setTimeout(() => setSuccessMsg(''), 5000);
        } catch (err) {
            console.error('Idea Submit Error:', err);
            alert('Failed to submit idea. Please try again.');
        } finally {
            setSubmittingIdea(false);
        }
    };

    if (loading) return (
        <div className="flex justify-center items-center h-96">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#ae2b2b]"></div>
        </div>
    );

    const counts = myIdeas.reduce((acc, i) => {
        const k = i.status || 'pending';
        acc[k] = (acc[k] || 0) + 1;
        return acc;
    }, {});

    const openForm = (prefill = '') => {
        setShowIdeaForm(true);
        if (prefill) setIdeaForm(prev => ({ ...prev, title: prev.title || prefill }));
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="h-11 w-11 rounded-xl bg-[#ae2b2b]/10 text-[#ae2b2b] flex items-center justify-center shrink-0">
                        <Lightbulb className="h-6 w-6" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold font-serif text-gray-900">Share an Idea</h2>
                        <p className="text-gray-500 text-sm mt-0.5">Have a great idea? Share it with the leadership team — your ideas help shape our community.</p>
                    </div>
                </div>
                {!showIdeaForm && (
                    <button
                        onClick={() => openForm()}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                        <Plus className="h-4 w-4" /> New Idea
                    </button>
                )}
            </div>

            {successMsg && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" /> {successMsg}
                </div>
            )}

            {/* Idea Form */}
            {showIdeaForm && (
                <form onSubmit={handleSubmitIdea} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-5 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-gray-900">New Idea</h3>
                        <button type="button" onClick={() => setShowIdeaForm(false)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100" title="Cancel">
                            <X className="h-5 w-5" />
                        </button>
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1.5">Idea Title <span className="text-[#ae2b2b]">*</span></label>
                        <input
                            type="text"
                            className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b] outline-none"
                            placeholder="Give your idea a clear title..."
                            value={ideaForm.title}
                            onChange={(e) => setIdeaForm(prev => ({ ...prev, title: e.target.value }))}
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1.5">Description <span className="text-[#ae2b2b]">*</span></label>
                        <textarea
                            className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b] outline-none resize-none"
                            rows={5}
                            placeholder="What problem does it solve, and how could it be implemented?"
                            value={ideaForm.description}
                            onChange={(e) => setIdeaForm(prev => ({ ...prev, description: e.target.value }))}
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1.5">Related Pod <span className="text-gray-400 font-normal">(optional)</span></label>
                        <select
                            className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b] outline-none bg-white"
                            value={ideaForm.project_id}
                            onChange={(e) => setIdeaForm(prev => ({ ...prev, project_id: e.target.value }))}
                        >
                            <option value="">Not related to any Pod</option>
                            {projects.map(p => (
                                <option key={p.id} value={p.id}>{p.title}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowIdeaForm(false)} className="px-4 py-2.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submittingIdea}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white rounded-lg font-semibold text-sm shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {submittingIdea ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting...</> : <><Send className="h-4 w-4" /> Submit Idea</>}
                        </button>
                    </div>
                </form>
            )}

            {/* My Ideas */}
            {myIdeas.length > 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200">
                    <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-bold text-gray-900">Your Ideas <span className="text-gray-400 font-normal">({myIdeas.length})</span></h3>
                        <div className="flex flex-wrap gap-1.5">
                            {Object.entries(counts).map(([k, n]) => (
                                <span key={k} className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${(STATUS_MAP[k] || STATUS_MAP.pending).style}`}>
                                    {(STATUS_MAP[k] || STATUS_MAP.pending).label}: {n}
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="divide-y divide-gray-100">
                        {myIdeas.map(idea => {
                            const st = STATUS_MAP[idea.status] || STATUS_MAP.pending;
                            return (
                                <div key={idea.id} className="p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <h4 className="font-semibold text-gray-900">{idea.title}</h4>
                                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${st.style}`}>{st.label}</span>
                                    </div>
                                    <p className="text-gray-600 text-sm whitespace-pre-wrap mt-1.5">{idea.description}</p>
                                    {idea.admin_notes && (
                                        <p className="mt-2 text-sm p-2.5 rounded-lg bg-gray-50 border border-gray-100 text-gray-700">
                                            <span className="font-semibold">Leadership note:</span> {idea.admin_notes}
                                        </p>
                                    )}
                                    <div className="flex items-center gap-3 mt-3 flex-wrap text-xs text-gray-500">
                                        {idea.project && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-gray-700">
                                                <Briefcase className="h-3 w-3" /> {idea.project.title}
                                            </span>
                                        )}
                                        <span>Submitted {new Date(idea.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                !showIdeaForm && (
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 text-center py-12 px-6">
                        <div className="h-14 w-14 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center mx-auto mb-4">
                            <Lightbulb className="h-7 w-7" />
                        </div>
                        <h4 className="text-lg font-bold text-gray-900">No ideas shared yet</h4>
                        <p className="text-gray-500 text-sm max-w-md mx-auto mt-1">
                            Big or small, every idea counts. Not sure where to start? Pick one of these:
                        </p>
                        <div className="flex flex-wrap justify-center gap-2 mt-4">
                            {IDEA_PROMPTS.map(t => (
                                <button
                                    key={t}
                                    onClick={() => openForm(t)}
                                    className="px-3 py-1.5 rounded-full border border-gray-200 text-sm text-gray-700 hover:border-[#ae2b2b]/40 hover:text-[#ae2b2b] hover:bg-[#ae2b2b]/5 transition-colors"
                                >
                                    {t}
                                </button>
                            ))}
                        </div>
                        <button
                            onClick={() => openForm()}
                            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold shadow-sm"
                        >
                            <Plus className="h-4 w-4" /> Share your first idea
                        </button>
                    </div>
                )
            )}
        </div>
    );
}
