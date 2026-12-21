import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import {
    Search, Loader2, MessageSquare,
    Trash2, CheckCircle, FileSpreadsheet,
    Send, ShieldCheck, MessageSquareQuote,
    Copy, Check, ExternalLink, Lock, Unlock, MessageCircle,
    Tag, Settings2, Plus, X, Star
} from "lucide-react";
import * as XLSX from 'xlsx';
import { useAuth } from "@/context/AuthContext";
import { getSafeErrorMessage, verifyAdminAccess } from "@/lib/security";
import {
    getQuestionThreadUrl,
    generateWhatsAppLink,
    isCategoryLive
} from "@/lib/questionUtils";

const UNCATEGORISED = "__uncategorised__";

const emptyCategoryForm = {
    name: "",
    description: "",
    active_from: "",
    active_until: "",
};

/**
 * Single Q&A platform (Life & Jainism Questions) with admin-managed categories.
 * The legacy Reflect Questions system was migrated into `questions` (category "Reflect").
 */
export default function AdminQuestions() {
    const navigate = useNavigate();
    const { user, loading: authLoading } = useAuth();
    const [authorized, setAuthorized] = useState(false);
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);

    // Categories
    const [categories, setCategories] = useState([]);
    const [categoryFilter, setCategoryFilter] = useState("all");
    const [showCategoryManager, setShowCategoryManager] = useState(false);
    const [categoryForm, setCategoryForm] = useState(emptyCategoryForm);
    const [savingCategory, setSavingCategory] = useState(false);

    // Admin Reply State
    const [replyingId, setReplyingId] = useState(null);
    const [replyText, setReplyText] = useState("");
    const [closeAfterReply, setCloseAfterReply] = useState(false);
    const [isSavingReply, setIsSavingReply] = useState(false);

    // Questions Filter & Search State
    const [questionFilter, setQuestionFilter] = useState("all"); // 'all', 'pending', 'answered', 'closed'
    const [searchQuery, setSearchQuery] = useState("");
    const [copiedId, setCopiedId] = useState(null);
    useEffect(() => {
        if (authLoading) return;

        let isMounted = true;
        const verifyAdmin = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!isMounted) return;

            if (!session) {
                navigate('/admin', { replace: true });
                return;
            }
            const isAuthorized = await verifyAdminAccess(supabase, session, user);
            if (!isMounted) return;
            if (!isAuthorized) {
                navigate(user ? '/dashboard' : '/admin', { replace: true });
                return;
            }
            setAuthorized(true);
        };
        verifyAdmin();

        return () => {
            isMounted = false;
        };
    }, [authLoading, user, navigate]);

    useEffect(() => {
        if (!authorized) return;
        fetchCategories();
        fetchData();
    }, [authorized]);

    const fetchCategories = async () => {
        const { data: cats, error } = await supabase
            .from('question_categories')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true });
        if (error) {
            console.error("Error fetching categories:", getSafeErrorMessage(error));
            return;
        }
        setCategories(cats || []);
    };

    const fetchData = async () => {
        setLoading(true);
        try {
            const { data: result, error } = await supabase
                .from('questions')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setData(result || []);
        } catch (err) {
            console.error("Error fetching data:", getSafeErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm("Are you sure you want to delete this question?")) return;
        try {
            const { error } = await supabase.from('questions').delete().eq('id', id);
            if (error) throw error;
            setData(prev => prev.filter(item => item.id !== id));
        } catch (err) {
            console.error("Delete error:", getSafeErrorMessage(err));
            alert("Failed to delete.");
        }
    };

    const handleChangeCategory = async (questionId, category) => {
        const value = category || null;
        const { error } = await supabase.from('questions').update({ category: value }).eq('id', questionId);
        if (error) {
            alert(getSafeErrorMessage(error, "Failed to update category."));
            return;
        }
        setData(prev => prev.map(q => q.id === questionId ? { ...q, category: value } : q));
    };

    // ---- Category management ----
    const handleAddCategory = async (e) => {
        e.preventDefault();
        const name = categoryForm.name.trim();
        if (!name) return alert("Please enter a category name.");
        if (categoryForm.active_from && categoryForm.active_until && categoryForm.active_until < categoryForm.active_from) {
            return alert("'Active until' must be on or after 'Active from'.");
        }
        setSavingCategory(true);
        try {
            const { error } = await supabase.from('question_categories').insert({
                name,
                description: categoryForm.description.trim() || null,
                active_from: categoryForm.active_from || null,
                active_until: categoryForm.active_until || null,
                sort_order: categories.length,
            });
            if (error) throw error;
            setCategoryForm(emptyCategoryForm);
            fetchCategories();
        } catch (err) {
            alert(getSafeErrorMessage(err, "Failed to add category (the name may already exist)."));
        } finally {
            setSavingCategory(false);
        }
    };

    const updateCategory = async (id, patch) => {
        const { error } = await supabase.from('question_categories').update(patch).eq('id', id);
        if (error) {
            alert(getSafeErrorMessage(error, "Failed to update category."));
            return false;
        }
        setCategories(prev => prev.map(c => c.id === id ? { ...c, ...patch } : c));
        return true;
    };

    const handleSetDefault = async (cat) => {
        // Only one default at a time
        const turningOn = !cat.is_default;
        if (turningOn) {
            const others = categories.filter(c => c.is_default && c.id !== cat.id);
            for (const o of others) {
                await updateCategory(o.id, { is_default: false });
            }
        }
        await updateCategory(cat.id, { is_default: turningOn });
    };

    const handleDeleteCategory = async (cat) => {
        const used = data.filter(q => q.category === cat.name).length;
        const msg = used > 0
            ? `Delete category "${cat.name}"? ${used} question(s) keep the label "${cat.name}" but it will no longer be selectable on the form.`
            : `Delete category "${cat.name}"?`;
        if (!confirm(msg)) return;
        const { error } = await supabase.from('question_categories').delete().eq('id', cat.id);
        if (error) {
            alert(getSafeErrorMessage(error, "Failed to delete category."));
            return;
        }
        setCategories(prev => prev.filter(c => c.id !== cat.id));
    };

    const handleSaveReply = async (questionId) => {
        if (!replyText.trim()) {
            alert("Please type a reply before saving.");
            return;
        }

        setIsSavingReply(true);
        const repliedAtIso = new Date().toISOString();

        try {
            const { data: res, error } = await supabase.rpc('admin_reply_question', {
                p_question_id: questionId,
                p_reply: replyText.trim(),
                p_admin_name: 'ILJ Mentor',
                p_close: closeAfterReply
            });

            if (error) {
                // Fallback direct table update if RPC unavailable
                const item = data.find(d => d.id === questionId);
                const newMsg = {
                    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
                    sender: 'admin',
                    sender_name: 'ILJ Mentor',
                    text: replyText.trim(),
                    created_at: repliedAtIso
                };
                const updatedConv = [...(item?.conversation || []), newMsg];
                const nextStatus = closeAfterReply ? 'closed' : 'answered';

                const { error: fallbackError } = await supabase
                    .from('questions')
                    .update({
                        admin_reply: replyText.trim(),
                        replied_at: repliedAtIso,
                        status: nextStatus,
                        conversation: updatedConv
                    })
                    .eq('id', questionId);

                if (fallbackError) throw fallbackError;

                setData(prev => prev.map(q => q.id === questionId ? {
                    ...q,
                    admin_reply: replyText.trim(),
                    replied_at: repliedAtIso,
                    status: nextStatus,
                    conversation: updatedConv
                } : q));
            } else if (res && res.success) {
                setData(prev => prev.map(q => q.id === questionId ? {
                    ...q,
                    admin_reply: replyText.trim(),
                    replied_at: res.replied_at || repliedAtIso,
                    status: res.status,
                    conversation: res.conversation
                } : q));
            }
            setReplyingId(null);
            setReplyText("");
            setCloseAfterReply(false);
            alert("Reply saved & published successfully!");
        } catch (err) {
            console.error("Error saving reply:", getSafeErrorMessage(err));
            alert("Failed to save reply: " + getSafeErrorMessage(err, "Unknown error"));
        } finally {
            setIsSavingReply(false);
        }
    };

    const handleToggleStatus = async (questionId, newStatus) => {
        try {
            const { error } = await supabase.rpc('toggle_question_status', {
                p_question_id: questionId,
                p_status: newStatus
            });

            if (error) {
                const { error: fallbackErr } = await supabase
                    .from('questions')
                    .update({ status: newStatus })
                    .eq('id', questionId);
                if (fallbackErr) throw fallbackErr;
            }

            setData(prev => prev.map(q => q.id === questionId ? { ...q, status: newStatus } : q));
        } catch (err) {
            console.error("Error updating status:", getSafeErrorMessage(err));
            alert("Failed to update status.");
        }
    };

    const handleExport = () => {
        const exportData = filteredQuestions.map(item => ({
            Ticket_No: item.ticket_no ? `ILJ-Q${item.ticket_no}` : 'N/A',
            Category: item.category || 'Uncategorised',
            Name: item.name,
            Phone: item.phone_no,
            Email: item.email || 'N/A',
            Gender: item.gender || 'N/A',
            Age: item.age || 'N/A',
            Address: item.address || 'N/A',
            Question: item.question,
            Status: item.status || 'pending',
            Admin_Reply: item.admin_reply || 'Pending',
            Messages_Count: Array.isArray(item.conversation) ? item.conversation.length : 1,
            Thread_URL: getQuestionThreadUrl(item.access_token || item.id),
            Replied_At: item.replied_at ? new Date(item.replied_at).toLocaleString() : 'N/A',
            Created_At: new Date(item.created_at).toLocaleString()
        }));

        const ws = XLSX.utils.json_to_sheet(exportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Questions");
        const suffix = categoryFilter === 'all' ? 'all' : (categoryFilter === UNCATEGORISED ? 'uncategorised' : categoryFilter.replace(/[^a-z0-9]/gi, '_'));
        XLSX.writeFile(wb, `questions_${suffix}_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    // Category counts (includes legacy labels no longer in the categories table)
    const categoryCounts = useMemo(() => {
        const counts = {};
        data.forEach(q => {
            const key = q.category || UNCATEGORISED;
            counts[key] = (counts[key] || 0) + 1;
        });
        return counts;
    }, [data]);

    const categoryPills = useMemo(() => {
        const names = categories.map(c => c.name);
        Object.keys(categoryCounts).forEach(k => {
            if (k !== UNCATEGORISED && !names.includes(k)) names.push(k);
        });
        return names;
    }, [categories, categoryCounts]);

    const categoryScoped = data.filter(item => {
        if (categoryFilter === 'all') return true;
        if (categoryFilter === UNCATEGORISED) return !item.category;
        return item.category === categoryFilter;
    });

    const filteredQuestions = categoryScoped.filter(item => {
        if (questionFilter !== 'all') {
            const itemStatus = item.status || 'pending';
            if (itemStatus !== questionFilter) return false;
        }
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            const matchName = item.name?.toLowerCase().includes(q);
            const matchPhone = item.phone_no?.includes(q);
            const matchTicket = String(item.ticket_no || '').includes(q);
            const matchQuestion = item.question?.toLowerCase().includes(q);
            if (!matchName && !matchPhone && !matchTicket && !matchQuestion) return false;
        }
        return true;
    });

    const pendingQuestionsCount = categoryScoped.filter(d => (d.status || 'pending') === 'pending').length;
    const answeredQuestionsCount = categoryScoped.filter(d => d.status === 'answered').length;
    const closedQuestionsCount = categoryScoped.filter(d => d.status === 'closed').length;

    if (authLoading || !authorized) return <div className="p-10 text-center">Loading...</div>;

    const pillClass = (active) => `px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${active
        ? 'bg-[#ae2b2b] text-white border-[#ae2b2b]'
        : 'bg-white text-gray-600 border-gray-200 hover:border-[#ae2b2b]/40 hover:text-[#ae2b2b]'}`;

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 font-serif">Q&amp;A — Questions</h1>
                    <p className="text-gray-500">
                        One common platform for all questions. Use categories (e.g. Reflect, Jainific) to sort and filter by programme or session.
                    </p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={() => setShowCategoryManager(v => !v)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold transition cursor-pointer ${showCategoryManager ? 'bg-[#ae2b2b] text-white border-[#ae2b2b]' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}
                    >
                        <Settings2 className="h-4 w-4" /> Manage Categories
                    </button>
                    <button
                        onClick={handleExport}
                        disabled={loading || filteredQuestions.length === 0}
                        className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition cursor-pointer text-sm font-semibold disabled:opacity-50"
                    >
                        <FileSpreadsheet className="h-4 w-4" /> Export
                    </button>
                </div>
            </div>

            {/* Category Manager */}
            {showCategoryManager && (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-5">
                    <div>
                        <h3 className="font-bold text-gray-900 flex items-center gap-2"><Tag className="h-4 w-4 text-[#ae2b2b]" /> Question Categories</h3>
                        <p className="text-xs text-gray-500 mt-1">
                            Active categories appear as a "Purpose / Session" dropdown on the public question form. Set an optional date window so a category is only offered for a defined period.
                            Mark one as <strong>Default</strong> to pre-select it on the form while it is live (e.g. during a workshop). You can also share a direct link like <code className="bg-gray-100 px-1 rounded">/ask-question?category=Reflect</code>.
                        </p>
                    </div>

                    <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
                        {categories.length === 0 && (
                            <p className="p-4 text-sm text-gray-500">No categories yet. Add one below.</p>
                        )}
                        {categories.map(cat => {
                            const live = isCategoryLive(cat);
                            return (
                                <div key={cat.id} className="p-3 flex flex-col lg:flex-row lg:items-center gap-3">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-semibold text-gray-900">{cat.name}</span>
                                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${live ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-gray-100 text-gray-500'}`}>
                                                {live ? 'Live on form' : 'Hidden'}
                                            </span>
                                            {cat.is_default && (
                                                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                                                    <Star className="h-3 w-3" /> Default
                                                </span>
                                            )}
                                            <span className="text-xs text-gray-400">{categoryCounts[cat.name] || 0} question(s)</span>
                                        </div>
                                        {cat.description && <p className="text-xs text-gray-500 mt-0.5">{cat.description}</p>}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                        <label className="flex items-center gap-1 text-gray-600">
                                            From
                                            <input
                                                type="date"
                                                value={cat.active_from || ""}
                                                onChange={(e) => updateCategory(cat.id, { active_from: e.target.value || null })}
                                                className="border border-gray-200 rounded px-1.5 py-1"
                                            />
                                        </label>
                                        <label className="flex items-center gap-1 text-gray-600">
                                            Until
                                            <input
                                                type="date"
                                                value={cat.active_until || ""}
                                                onChange={(e) => updateCategory(cat.id, { active_until: e.target.value || null })}
                                                className="border border-gray-200 rounded px-1.5 py-1"
                                            />
                                        </label>
                                        <button
                                            onClick={() => updateCategory(cat.id, { is_active: !cat.is_active })}
                                            className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${cat.is_active ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-600 border-gray-200'}`}
                                        >
                                            {cat.is_active ? 'Active' : 'Inactive'}
                                        </button>
                                        <button
                                            onClick={() => handleSetDefault(cat)}
                                            className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${cat.is_default ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-600 border-gray-200'}`}
                                        >
                                            {cat.is_default ? 'Default ✓' : 'Make Default'}
                                        </button>
                                        <button
                                            onClick={() => handleDeleteCategory(cat)}
                                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                            title="Delete category"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <form onSubmit={handleAddCategory} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
                        <div className="md:col-span-1">
                            <label className="block text-xs font-semibold text-gray-600 mb-1">Name *</label>
                            <input
                                value={categoryForm.name}
                                onChange={(e) => setCategoryForm(f => ({ ...f, name: e.target.value }))}
                                placeholder="e.g. Reconnect"
                                className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="block text-xs font-semibold text-gray-600 mb-1">Description</label>
                            <input
                                value={categoryForm.description}
                                onChange={(e) => setCategoryForm(f => ({ ...f, description: e.target.value }))}
                                placeholder="Optional helper text"
                                className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2 md:col-span-1">
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">From</label>
                                <input type="date" value={categoryForm.active_from} onChange={(e) => setCategoryForm(f => ({ ...f, active_from: e.target.value }))} className="w-full border border-gray-200 rounded-lg px-1.5 py-1.5 text-xs" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Until</label>
                                <input type="date" value={categoryForm.active_until} onChange={(e) => setCategoryForm(f => ({ ...f, active_until: e.target.value }))} className="w-full border border-gray-200 rounded-lg px-1.5 py-1.5 text-xs" />
                            </div>
                        </div>
                        <button
                            type="submit"
                            disabled={savingCategory}
                            className="flex items-center justify-center gap-1.5 bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white rounded-lg px-3 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50"
                        >
                            <Plus className="h-4 w-4" /> Add Category
                        </button>
                    </form>
                </div>
            )}

            {/* Category Filter */}
            <div className="flex flex-wrap gap-2">
                <button onClick={() => setCategoryFilter('all')} className={pillClass(categoryFilter === 'all')}>
                    All Categories <span className="opacity-70">({data.length})</span>
                </button>
                {categoryPills.map(name => (
                    <button key={name} onClick={() => setCategoryFilter(name)} className={pillClass(categoryFilter === name)}>
                        {name} <span className="opacity-70">({categoryCounts[name] || 0})</span>
                    </button>
                ))}
                {categoryCounts[UNCATEGORISED] > 0 && (
                    <button onClick={() => setCategoryFilter(UNCATEGORISED)} className={pillClass(categoryFilter === UNCATEGORISED)}>
                        Uncategorised <span className="opacity-70">({categoryCounts[UNCATEGORISED]})</span>
                    </button>
                )}
            </div>

            {/* Filters & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
                {/* Status Filters */}
                <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        onClick={() => setQuestionFilter("all")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            questionFilter === "all"
                                ? "bg-gray-900 text-white"
                                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                    >
                        All ({categoryScoped.length})
                    </button>
                    <button
                        onClick={() => setQuestionFilter("pending")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                            questionFilter === "pending"
                                ? "bg-amber-600 text-white"
                                : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                        }`}
                    >
                        <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                        Pending ({pendingQuestionsCount})
                    </button>
                    <button
                        onClick={() => setQuestionFilter("answered")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            questionFilter === "answered"
                                ? "bg-emerald-600 text-white"
                                : "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                        }`}
                    >
                        Answered ({answeredQuestionsCount})
                    </button>
                    <button
                        onClick={() => setQuestionFilter("closed")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            questionFilter === "closed"
                                ? "bg-gray-600 text-white"
                                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                    >
                        Closed ({closedQuestionsCount})
                    </button>
                </div>
                </div>

                {/* Search Input */}
                <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Search name, phone, doubt..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20"
                    />
                </div>
            </div>

            {/* Content List */}
            {loading ? (
                <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-[#ae2b2b]" />
                </div>
            ) : filteredQuestions.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                    <div className="mx-auto h-12 w-12 text-gray-400 mb-3 flex items-center justify-center">
                        <MessageSquare className="h-8 w-8" />
                    </div>
                    <h3 className="text-lg font-medium text-gray-900">No records found</h3>
                    <p className="text-gray-500">
                        {searchQuery || questionFilter !== 'all' || categoryFilter !== 'all'
                            ? "No questions match your search or filter."
                            : "Wait for new submissions."}
                    </p>
                </div>
            ) : (
                <div className="grid gap-4">
                    {filteredQuestions.map((item) => (
                        <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition">
                            <div className="flex flex-col md:flex-row gap-4 justify-between items-start">
                                <div className="space-y-3 flex-1 w-full">

                                    {/* Top Header Tags */}
                                    <div className="flex flex-wrap items-center gap-2">
                                        {/* Ticket Number Tag */}
                                        <span className="text-xs font-mono font-bold uppercase tracking-wide px-2.5 py-1 bg-[#ae2b2b]/10 text-[#ae2b2b] rounded-md border border-[#ae2b2b]/20">
                                            #{item.ticket_no ? `ILJ-Q${item.ticket_no}` : 'TICKET'}
                                        </span>

                                        {/* Status Badge */}
                                        {item.status === 'closed' ? (
                                            <span className="text-xs font-bold px-2.5 py-1 bg-gray-100 text-gray-700 rounded-md border border-gray-200 flex items-center gap-1">
                                                <Lock className="h-3 w-3" /> Closed
                                            </span>
                                        ) : item.status === 'answered' ? (
                                            <span className="text-xs font-bold px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-md border border-emerald-100 flex items-center gap-1">
                                                <CheckCircle className="h-3 w-3" /> Answered
                                            </span>
                                        ) : (
                                            <span className="text-xs font-bold px-2.5 py-1 bg-amber-50 text-amber-800 rounded-md border border-amber-200 flex items-center gap-1.5">
                                                <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                                                Pending Reply
                                            </span>
                                        )}

                                        {item.gender && (
                                            <span className="text-xs font-medium px-2 py-0.5 bg-gray-100 text-gray-700 rounded">
                                                {item.gender}
                                            </span>
                                        )}

                                        {/* Category (editable) */}
                                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-100">
                                            <Tag className="h-3 w-3" />
                                            <select
                                                value={item.category || ""}
                                                onChange={(e) => handleChangeCategory(item.id, e.target.value)}
                                                className="bg-transparent outline-none cursor-pointer"
                                                title="Change category"
                                            >
                                                <option value="">Uncategorised</option>
                                                {categoryPills.map(name => (
                                                    <option key={name} value={name}>{name}</option>
                                                ))}
                                            </select>
                                        </span>
                                        <span className="text-xs text-gray-400">• {new Date(item.created_at).toLocaleString()}</span>
                                    </div>

                                    {/* Main Content Area */}
                                        <div className="space-y-4 w-full">
                                            {/* Submitter & WhatsApp Action Strip */}
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/80 p-3.5 rounded-xl border border-gray-100">
                                                <div className="text-xs text-gray-700 flex flex-wrap gap-x-4 gap-y-1 font-medium">
                                                    <span><strong>Name:</strong> {item.name}</span>
                                                    <span>
                                                        <strong>Phone:</strong>{" "}
                                                        <a href={`tel:${item.phone_no}`} className="text-blue-600 hover:underline">
                                                            {item.phone_no}
                                                        </a>
                                                    </span>
                                                    {item.email && <span><strong>Email:</strong> {item.email}</span>}
                                                    {item.age && <span><strong>Age:</strong> {item.age}</span>}
                                                    {item.gender && <span><strong>Gender:</strong> {item.gender}</span>}
                                                    {item.address && <span><strong>Location:</strong> {item.address}</span>}
                                                </div>

                                                {/* Action Buttons: WhatsApp + Copy Link + View Thread */}
                                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                    {/* Dynamic WhatsApp Button */}
                                                    <a
                                                        href={generateWhatsAppLink(
                                                            item.phone_no,
                                                            item.name,
                                                            getQuestionThreadUrl(item.access_token || item.id)
                                                        )}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                                                        title="Open WhatsApp with answer notification and link"
                                                    >
                                                        <MessageCircle className="h-3.5 w-3.5" />
                                                        <span>Notify via WhatsApp</span>
                                                    </a>

                                                    {/* Copy Link Button */}
                                                    <button
                                                        onClick={() => {
                                                            const url = getQuestionThreadUrl(item.access_token || item.id);
                                                            navigator.clipboard.writeText(url);
                                                            setCopiedId(item.id);
                                                            setTimeout(() => setCopiedId(null), 2500);
                                                        }}
                                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer shadow-xs ${
                                                            copiedId === item.id
                                                                ? "bg-emerald-50 border-emerald-300 text-emerald-700 font-bold"
                                                                : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
                                                        }`}
                                                        title="Copy private question link"
                                                    >
                                                        {copiedId === item.id ? (
                                                            <>
                                                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                                <span>Copied!</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Copy className="h-3.5 w-3.5 text-gray-400" />
                                                                <span>Copy Link</span>
                                                            </>
                                                        )}
                                                    </button>

                                                    {/* Open User Thread View */}
                                                    <a
                                                        href={getQuestionThreadUrl(item.access_token || item.id)}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 hover:text-gray-900 transition"
                                                        title="Open user thread view in new tab"
                                                    >
                                                        <ExternalLink className="h-3.5 w-3.5" />
                                                    </a>
                                                </div>
                                            </div>

                                            {/* Chronological Conversation Thread */}
                                            <div className="space-y-3">
                                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                                                    <MessageSquare className="h-3.5 w-3.5 text-[#ae2b2b]" /> Conversation Thread ({Array.isArray(item.conversation) ? item.conversation.length : 1} message{Array.isArray(item.conversation) && item.conversation.length === 1 ? '' : 's'}):
                                                </span>

                                                {Array.isArray(item.conversation) && item.conversation.length > 0 ? (
                                                    <div className="space-y-2.5 pl-2 border-l-2 border-gray-200">
                                                        {item.conversation.map((msg, mIdx) => {
                                                            const isUser = msg.sender === 'user';
                                                            return (
                                                                <div
                                                                    key={msg.id || mIdx}
                                                                    className={`p-3.5 rounded-xl text-sm leading-relaxed ${
                                                                        isUser
                                                                            ? "bg-amber-50/60 border border-amber-200/70 text-gray-900"
                                                                            : "bg-red-50/40 border border-[#ae2b2b]/20 text-gray-900"
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center justify-between gap-2 mb-1">
                                                                        <span className={`text-xs font-bold ${isUser ? "text-amber-900" : "text-[#ae2b2b]"}`}>
                                                                            {isUser ? `👤 ${msg.sender_name || item.name || 'User'}` : `🛡️ ILJ Mentor`}
                                                                        </span>
                                                                        {msg.created_at && (
                                                                            <span className="text-[11px] text-gray-400">
                                                                                {new Date(msg.created_at).toLocaleString()}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <p className="whitespace-pre-line font-medium text-xs sm:text-sm">
                                                                        {msg.text}
                                                                    </p>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                    /* Fallback for legacy records */
                                                    <div className="space-y-2.5">
                                                        <div className="bg-amber-50/40 p-4 rounded-xl border border-amber-100/80">
                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900/70 block mb-1">
                                                                Question / Doubt:
                                                            </span>
                                                            <p className="text-gray-900 font-serif text-sm sm:text-base leading-relaxed whitespace-pre-line">
                                                                "{item.question}"
                                                            </p>
                                                        </div>

                                                        {item.admin_reply && (
                                                            <div className="bg-gradient-to-br from-[#ae2b2b]/5 to-[#ae2b2b]/10 border-l-4 border-[#ae2b2b] p-4 rounded-r-xl space-y-1">
                                                                <span className="text-xs font-bold text-[#ae2b2b] flex items-center gap-1.5">
                                                                    <ShieldCheck className="h-4 w-4" /> Official Reply / Guidance:
                                                                </span>
                                                                <p className="text-gray-900 font-medium text-sm whitespace-pre-line">
                                                                    {item.admin_reply}
                                                                </p>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Reply / Action Controls */}
                                            {replyingId === item.id ? (
                                                <div className="space-y-3 bg-red-50/30 p-4 rounded-xl border border-[#ae2b2b]/20 animate-in fade-in">
                                                    <label className="block text-xs font-bold text-[#ae2b2b] uppercase tracking-wider">
                                                        Write Reply / Guidance:
                                                    </label>
                                                    <textarea
                                                        rows="4"
                                                        placeholder="Type reply here... (This will appear on the user's thread link)"
                                                        value={replyText}
                                                        onChange={(e) => setReplyText(e.target.value)}
                                                        className="w-full p-3 border border-gray-300 rounded-xl bg-white focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b] outline-none text-sm font-medium"
                                                    />

                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="checkbox"
                                                            id={`closeAfterReply-${item.id}`}
                                                            checked={closeAfterReply}
                                                            onChange={(e) => setCloseAfterReply(e.target.checked)}
                                                            className="h-4 w-4 text-[#ae2b2b] rounded focus:ring-[#ae2b2b]"
                                                        />
                                                        <label htmlFor={`closeAfterReply-${item.id}`} className="text-xs text-gray-700 font-medium cursor-pointer">
                                                            Close conversation after sending this reply
                                                        </label>
                                                    </div>

                                                    <div className="flex flex-wrap gap-2 pt-1">
                                                        <button
                                                            onClick={() => handleSaveReply(item.id)}
                                                            disabled={isSavingReply}
                                                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Send className="h-3.5 w-3.5" /> Save & Publish Reply
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                setReplyingId(null);
                                                                setReplyText("");
                                                                setCloseAfterReply(false);
                                                            }}
                                                            className="px-4 py-2 rounded-xl border border-gray-300 bg-white text-gray-700 font-semibold text-xs hover:bg-gray-50 transition-colors cursor-pointer"
                                                        >
                                                            Cancel
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                                    <button
                                                        onClick={() => {
                                                            setReplyingId(item.id);
                                                            setReplyText("");
                                                            setCloseAfterReply(false);
                                                        }}
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#ae2b2b]/10 text-[#ae2b2b] hover:bg-[#ae2b2b] hover:text-white font-bold text-xs transition-all cursor-pointer border border-[#ae2b2b]/20"
                                                    >
                                                        <MessageSquareQuote className="h-3.5 w-3.5" />
                                                        <span>{item.admin_reply ? "Reply / Add Follow-up" : "Reply to Question"}</span>
                                                    </button>

                                                    {item.status === 'closed' ? (
                                                        <button
                                                            onClick={() => handleToggleStatus(item.id, 'answered')}
                                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 hover:text-gray-900 text-xs font-semibold transition cursor-pointer"
                                                            title="Re-open conversation"
                                                        >
                                                            <Unlock className="h-3.5 w-3.5 text-gray-400" />
                                                            <span>Re-open Thread</span>
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => {
                                                                if (confirm("Are you sure you want to close this conversation? The user won't be able to submit more follow-ups unless re-opened.")) {
                                                                    handleToggleStatus(item.id, 'closed');
                                                                }
                                                            }}
                                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 hover:text-red-700 text-xs font-semibold transition cursor-pointer"
                                                            title="Close conversation"
                                                        >
                                                            <Lock className="h-3.5 w-3.5 text-gray-400" />
                                                            <span>Close Conversation</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                </div>

                                <button
                                    onClick={() => handleDelete(item.id)}
                                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer shrink-0"
                                    title="Delete"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
