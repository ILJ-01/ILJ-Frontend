import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { MessageSquareHeart, Loader2, FileSpreadsheet, Star, Trash2, Search, Award } from "lucide-react";
import * as XLSX from "xlsx";

/**
 * Common "Feedbacks" tab.
 * Feedback (project_feedback) is grouped by programme, then by session. Session-wise
 * feedback forms store the session as a "[Session: ...]" prefix in `comments`, so new
 * sessions/programmes appear here automatically.
 */

const NO_SESSION = "__general__";
const SESSION_RE = /^\[Session:\s*([^\]]+)\]\s*([\s\S]*)$/;

const parseFeedback = (row) => {
    const m = row.comments?.match(SESSION_RE);
    return {
        ...row,
        session: m ? m[1].trim() : null,
        body: m ? m[2] : row.comments || "",
    };
};

const avg = (rows) => {
    const rated = rows.filter((r) => Number(r.rating) > 0);
    if (!rated.length) return null;
    return rated.reduce((s, r) => s + Number(r.rating), 0) / rated.length;
};

const Stars = ({ value }) => (
    <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} className={`h-3.5 w-3.5 ${i <= Math.round(value) ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`} />
        ))}
    </div>
);

export default function AdminFeedbacks() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [rows, setRows] = useState([]);
    const [projects, setProjects] = useState({});
    const [events, setEvents] = useState({});
    const [activeProgramme, setActiveProgramme] = useState("all");
    const [activeSession, setActiveSession] = useState("all");
    const [ratingFilter, setRatingFilter] = useState(0);
    const [search, setSearch] = useState("");

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                const [fRes, pRes, eRes] = await Promise.all([
                    supabase.from("project_feedback").select("*").order("created_at", { ascending: false }),
                    supabase.from("projects").select("id, title, project_code"),
                    supabase.from("events").select("id, title"),
                ]);
                if (fRes.error) throw fRes.error;
                const pMap = {};
                (pRes.data || []).forEach((p) => (pMap[p.id] = p));
                const eMap = {};
                (eRes.data || []).forEach((e) => (eMap[e.id] = e.title));
                setProjects(pMap);
                setEvents(eMap);
                setRows((fRes.data || []).map(parseFeedback));
            } catch (err) {
                console.error("Error loading feedback:", getSafeErrorMessage(err));
                setError(getSafeErrorMessage(err, "Unable to load feedback."));
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const programmeName = (projectId) => projects[projectId]?.title?.trim() || "Unknown Programme";

    // Programme → sessions structure
    const programmes = useMemo(() => {
        const map = {};
        rows.forEach((r) => {
            const key = r.project_id || "unknown";
            if (!map[key]) map[key] = { key, rows: [], sessions: {} };
            map[key].rows.push(r);
            const sKey = r.session || NO_SESSION;
            if (!map[key].sessions[sKey]) map[key].sessions[sKey] = [];
            map[key].sessions[sKey].push(r);
        });
        return Object.values(map).sort((a, b) => b.rows.length - a.rows.length);
    }, [rows]);

    const currentProgramme = programmes.find((p) => p.key === activeProgramme) || null;
    const programmeRows = currentProgramme ? currentProgramme.rows : rows;
    const sessionRows =
        currentProgramme && activeSession !== "all"
            ? currentProgramme.sessions[activeSession] || []
            : programmeRows;

    const visible = sessionRows.filter((r) => {
        if (ratingFilter && Number(r.rating) !== ratingFilter) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return [r.name, r.city, r.body, r.session, r.mobile, r.email].some((f) => String(f || "").toLowerCase().includes(q));
    });

    const selectProgramme = (key) => {
        setActiveProgramme(key);
        setActiveSession("all");
    };

    const toggleFeatured = async (row) => {
        const next = !row.is_featured;
        const { error: err } = await supabase.from("project_feedback").update({ is_featured: next }).eq("id", row.id);
        if (err) return alert(getSafeErrorMessage(err, "Failed to update."));
        setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, is_featured: next } : r)));
    };

    const handleDelete = async (row) => {
        if (!confirm("Delete this feedback? This cannot be undone.")) return;
        const { error: err } = await supabase.from("project_feedback").delete().eq("id", row.id);
        if (err) return alert(getSafeErrorMessage(err, "Failed to delete."));
        setRows((prev) => prev.filter((r) => r.id !== row.id));
    };

    const handleExport = () => {
        if (!visible.length) return;
        const ws = XLSX.utils.json_to_sheet(
            visible.map((r) => ({
                Programme: programmeName(r.project_id),
                Session: r.session || (r.event_id ? events[r.event_id] || "" : "General"),
                Rating: r.rating,
                Feedback: r.body,
                Name: r.is_anonymous ? "Anonymous" : r.name || "",
                Mobile: r.is_anonymous ? "" : r.mobile || "",
                Email: r.is_anonymous ? "" : r.email || "",
                Age: r.is_anonymous ? "" : r.age || "",
                City: r.is_anonymous ? "" : r.city || "",
                Featured: r.is_featured ? "Yes" : "No",
                Created_At: new Date(r.created_at).toLocaleString(),
            }))
        );
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Feedback");
        const label = currentProgramme ? programmeName(currentProgramme.key) : "all";
        XLSX.writeFile(wb, `feedback_${label.replace(/[^a-z0-9]/gi, "_")}_${new Date().toISOString().split("T")[0]}.xlsx`);
    };

    const pillClass = (active, small = false) =>
        `${small ? "px-2.5 py-1" : "px-3 py-1.5"} rounded-full text-xs font-semibold border transition-colors cursor-pointer ${active
            ? "bg-[#ae2b2b] text-white border-[#ae2b2b]"
            : "bg-white text-gray-600 border-gray-200 hover:border-[#ae2b2b]/40 hover:text-[#ae2b2b]"
        }`;

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-[#ae2b2b]" />
            </div>
        );
    }

    const summaryAvg = avg(sessionRows);
    const sessionEntries = currentProgramme
        ? Object.entries(currentProgramme.sessions).sort((a, b) => {
            if (a[0] === NO_SESSION) return 1;
            if (b[0] === NO_SESSION) return -1;
            return b[1].length - a[1].length;
        })
        : [];

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900 font-serif flex items-center gap-2">
                        <MessageSquareHeart className="h-6 w-6 text-[#ae2b2b]" /> Feedbacks
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">
                        Feedback for every programme, with session-wise breakdown (e.g. Overcoming Fear, Reflect sessions, Jainific).
                    </p>
                </div>
                <button
                    onClick={handleExport}
                    disabled={!visible.length}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-semibold disabled:opacity-50"
                >
                    <FileSpreadsheet className="h-4 w-4" /> Export
                </button>
            </div>

            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

            {/* Programmes */}
            <div className="flex flex-wrap gap-2">
                <button onClick={() => selectProgramme("all")} className={pillClass(activeProgramme === "all")}>
                    All Programmes <span className="opacity-70">({rows.length})</span>
                </button>
                {programmes.map((p) => (
                    <button key={p.key} onClick={() => selectProgramme(p.key)} className={pillClass(activeProgramme === p.key)}>
                        {programmeName(p.key)} <span className="opacity-70">({p.rows.length})</span>
                    </button>
                ))}
            </div>

            {/* Sessions within the selected programme */}
            {currentProgramme && sessionEntries.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">Session-wise</p>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => setActiveSession("all")} className={pillClass(activeSession === "all", true)}>
                            All Sessions ({currentProgramme.rows.length})
                        </button>
                        {sessionEntries.map(([s, list]) => {
                            const a = avg(list);
                            return (
                                <button key={s} onClick={() => setActiveSession(s)} className={pillClass(activeSession === s, true)}>
                                    {s === NO_SESSION ? "General / No session" : s} ({list.length}
                                    {a ? ` · ${a.toFixed(1)}★` : ""})
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-gray-200 p-4">
                    <p className="text-xs text-gray-500 font-semibold uppercase">Responses</p>
                    <p className="text-2xl font-bold text-gray-900">{sessionRows.length}</p>
                </div>
                <div className="bg-white rounded-xl border border-gray-200 p-4">
                    <p className="text-xs text-gray-500 font-semibold uppercase">Average Rating</p>
                    <div className="flex items-center gap-2">
                        <p className="text-2xl font-bold text-gray-900">{summaryAvg ? summaryAvg.toFixed(2) : "—"}</p>
                        {summaryAvg && <Stars value={summaryAvg} />}
                    </div>
                </div>
                <div className="bg-white rounded-xl border border-gray-200 p-4 col-span-2">
                    <p className="text-xs text-gray-500 font-semibold uppercase mb-1">Filter by rating</p>
                    <div className="flex flex-wrap gap-1.5">
                        {[0, 5, 4, 3, 2, 1].map((n) => {
                            const count = n ? sessionRows.filter((r) => Number(r.rating) === n).length : sessionRows.length;
                            return (
                                <button key={n} onClick={() => setRatingFilter(n)} className={pillClass(ratingFilter === n, true)}>
                                    {n ? `${n}★` : "All"} ({count})
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, city, feedback..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20"
                />
            </div>

            {visible.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                    <MessageSquareHeart className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-medium text-gray-900">No feedback found</h3>
                </div>
            ) : (
                <div className="grid gap-3 md:grid-cols-2">
                    {visible.map((r) => (
                        <div key={r.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col gap-2">
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <Stars value={Number(r.rating) || 0} />
                                    {!currentProgramme && (
                                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 bg-gray-100 text-gray-600 rounded">
                                            {programmeName(r.project_id)}
                                        </span>
                                    )}
                                    {(r.session || r.event_id) && (
                                        <span className="text-[10px] font-semibold px-2 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-100">
                                            {r.session || events[r.event_id]}
                                        </span>
                                    )}
                                    {r.is_featured && (
                                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-amber-50 text-amber-800 rounded border border-amber-200">
                                            Featured
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        onClick={() => toggleFeatured(r)}
                                        title={r.is_featured ? "Remove from featured testimonials" : "Feature on the programme page"}
                                        className={`p-1.5 rounded-lg ${r.is_featured ? "text-amber-600 bg-amber-50" : "text-gray-400 hover:text-amber-600 hover:bg-amber-50"}`}
                                    >
                                        <Award className="h-4 w-4" />
                                    </button>
                                    <button
                                        onClick={() => handleDelete(r)}
                                        title="Delete"
                                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                            {r.body && <p className="text-sm text-gray-700 italic leading-relaxed whitespace-pre-line">"{r.body}"</p>}
                            <p className="text-xs text-gray-500">
                                {r.is_anonymous ? "Anonymous" : [r.name, r.age ? `${r.age} yrs` : null, r.city].filter(Boolean).join(" · ") || "—"}
                                <span className="text-gray-400"> • {new Date(r.created_at).toLocaleString()}</span>
                            </p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
