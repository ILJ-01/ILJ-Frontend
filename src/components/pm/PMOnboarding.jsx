import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { formatWhatsAppPhone } from "@/lib/questionUtils";
import {
    suggestPodsForVolunteer,
    TIME_COMMITMENT_OPTIONS,
    ALIGNMENT_OPTIONS,
} from "@/lib/peopleManagement";
import { Loader2, Search, UserPlus, CheckCircle2, X, MessageCircle, Star, RefreshCw } from "lucide-react";

const VOL_FIELDS =
    "id, ilj_id, first_name, last_name, email, mobile_number, city, created_at, onboarding_status, onboarded_at, onboarding_time_commitment, onboarding_alignment, onboarding_notes, time_commitment, availability_days, participation_mode, volunteering_preference1, volunteering_preference2, volunteering_preference3, activity_status, assigned_pod";

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

/**
 * People Management → Volunteer Onboarding.
 * New registrations appear under "Onboarding Pending". "Onboarded" captures time commitment,
 * preference alignment and notes, and links the volunteer to Pods (first preference = primary,
 * shown to that Pod Head as New Joinee; other Pods see them as Active).
 */
export default function PMOnboarding({ onChanged }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [volunteers, setVolunteers] = useState([]);
    const [projects, setProjects] = useState([]);
    const [view, setView] = useState("pending");
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [vRes, pRes] = await Promise.all([
                supabase.from("volunteers").select(VOL_FIELDS).neq("activity_status", "Suspended").order("created_at", { ascending: false }),
                supabase.from("projects").select("id, project_code, title, status, manager_id, sub_head_ids").neq("status", "archived").order("title"),
            ]);
            if (vRes.error) throw vRes.error;
            setVolunteers(vRes.data || []);
            setProjects(pRes.data || []);
        } catch (err) {
            setError(getSafeErrorMessage(err, "Unable to load volunteers."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const pending = volunteers.filter((v) => v.onboarding_status !== "onboarded");
    const onboarded = volunteers
        .filter((v) => v.onboarding_status === "onboarded")
        .sort((a, b) => new Date(b.onboarded_at || 0) - new Date(a.onboarded_at || 0));

    const list = (view === "pending" ? pending : onboarded).filter((v) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return [v.first_name, v.last_name, v.ilj_id, v.mobile_number, v.email, v.city, v.volunteering_preference1]
            .some((f) => String(f || "").toLowerCase().includes(q));
    });

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <UserPlus className="h-5 w-5 text-[#ae2b2b]" /> Volunteer Onboarding
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                        Every new registration lands here as <strong>Onboarding Pending</strong>. After speaking with the volunteer, click <strong>Onboarded</strong> —
                        they will be linked to their Pods (first preference Pod sees them as <em>New Joinee</em>, other Pods as <em>Active</em>).
                    </p>
                </div>
                <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50">
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
                </button>
            </div>

            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

            <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-1 bg-white border border-gray-200 p-1 rounded-xl">
                    {[["pending", `Onboarding Pending (${pending.length})`], ["onboarded", `Onboarded (${onboarded.length})`]].map(([id, label]) => (
                        <button
                            key={id}
                            onClick={() => setView(id)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${view === id ? "bg-[#ae2b2b] text-white" : "text-gray-600 hover:bg-gray-100"}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search name, ILJ ID, phone, city, preference..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20"
                    />
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-[#ae2b2b]" /></div>
            ) : list.length === 0 ? (
                <div className="text-center py-10 bg-white rounded-xl border border-dashed border-gray-300 text-sm text-gray-500">
                    {view === "pending" ? "No volunteers waiting for onboarding." : "No onboarded volunteers yet."}
                </div>
            ) : (
                <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
                    {list.map((v) => {
                        const name = `${v.first_name || ""} ${v.last_name || ""}`.trim();
                        const prefs = [v.volunteering_preference1, v.volunteering_preference2, v.volunteering_preference3].filter(Boolean);
                        const wa = formatWhatsAppPhone(v.mobile_number);
                        return (
                            <div key={v.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-semibold text-gray-900">
                                        {name} <span className="text-xs font-normal text-gray-500">{v.ilj_id}</span>
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        {v.mobile_number || "—"}{v.city ? ` · ${v.city}` : ""} · Registered {fmt(v.created_at)}
                                    </p>
                                    {prefs.length > 0 && (
                                        <p className="text-[11px] text-gray-500 mt-1">
                                            {prefs.map((p, i) => (
                                                <span key={i} className={`inline-block mr-1.5 mb-1 px-1.5 py-0.5 rounded border ${i === 0 ? "border-[#ae2b2b]/30 bg-[#ae2b2b]/5 text-[#ae2b2b] font-semibold" : "border-gray-200 bg-gray-50"}`}>
                                                    {i === 0 && <Star className="inline h-3 w-3 mr-0.5 -mt-0.5" />}{p}
                                                </span>
                                            ))}
                                        </p>
                                    )}
                                    {view === "onboarded" && (
                                        <p className="text-[11px] text-gray-500">
                                            Onboarded {fmt(v.onboarded_at)}
                                            {v.onboarding_time_commitment ? ` · ${v.onboarding_time_commitment}` : ""}
                                            {v.onboarding_alignment ? ` · Aligned: ${v.onboarding_alignment}` : ""}
                                            {v.assigned_pod ? ` · Pods: ${v.assigned_pod}` : ""}
                                        </p>
                                    )}
                                </div>
                                <div className="flex gap-2 shrink-0">
                                    {wa && (
                                        <a
                                            href={`https://wa.me/${wa}?text=${encodeURIComponent(`Jai Jinendra ${v.first_name || ""} ji,\n\nWelcome to Team I ❤️ Jinshasan! This is the People Management team — we'd love to understand how you would like to contribute.`)}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                                        >
                                            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                                        </a>
                                    )}
                                    <button
                                        onClick={() => setSelected(v)}
                                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold ${view === "pending" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}
                                    >
                                        <CheckCircle2 className="h-3.5 w-3.5" /> {view === "pending" ? "Onboarded" : "Edit onboarding"}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {selected && (
                <OnboardModal
                    volunteer={selected}
                    projects={projects}
                    onClose={() => setSelected(null)}
                    onDone={() => {
                        setSelected(null);
                        load();
                        onChanged?.();
                    }}
                />
            )}
        </div>
    );
}

function OnboardModal({ volunteer, projects, onClose, onDone }) {
    const suggestion = useMemo(() => suggestPodsForVolunteer(volunteer, projects), [volunteer, projects]);
    const [timeChoice, setTimeChoice] = useState(
        TIME_COMMITMENT_OPTIONS.includes(volunteer.onboarding_time_commitment) ? volunteer.onboarding_time_commitment : volunteer.onboarding_time_commitment ? "__other" : ""
    );
    const [timeOther, setTimeOther] = useState(TIME_COMMITMENT_OPTIONS.includes(volunteer.onboarding_time_commitment) ? "" : volunteer.onboarding_time_commitment || "");
    const [alignment, setAlignment] = useState(volunteer.onboarding_alignment || "");
    const [notes, setNotes] = useState(volunteer.onboarding_notes || "");
    const [podIds, setPodIds] = useState(suggestion.projectIds);
    const [primaryId, setPrimaryId] = useState(suggestion.primaryProjectId);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const name = `${volunteer.first_name || ""} ${volunteer.last_name || ""}`.trim();
    const prefs = [volunteer.volunteering_preference1, volunteer.volunteering_preference2, volunteer.volunteering_preference3].filter(Boolean);

    const togglePod = (id) => {
        setPodIds((prev) => {
            const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
            if (!next.includes(primaryId)) setPrimaryId(next[0] || null);
            if (!primaryId && next.length) setPrimaryId(next[0]);
            return next;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const time = timeChoice === "__other" ? timeOther.trim() : timeChoice;
        if (!time) return setError("Please enter how much time the volunteer is willing to contribute.");
        if (!alignment) return setError("Please choose whether the area of work is aligned with their preferences.");
        if (!podIds.length) return setError("Please select at least one Pod.");
        setSaving(true);
        setError("");
        try {
            const { data, error: err } = await supabase.rpc("onboard_volunteer", {
                p_volunteer_id: volunteer.id,
                p_time_commitment: time,
                p_alignment: alignment,
                p_notes: notes,
                p_project_ids: podIds,
                p_primary_project_id: primaryId,
            });
            if (err) throw err;
            if (!data?.success) throw new Error(data?.error || "Onboarding failed");
            onDone();
        } catch (err) {
            setError(getSafeErrorMessage(err, "Failed to save onboarding."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
            <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <div>
                        <h3 className="font-bold text-gray-900">Onboard {name}</h3>
                        <p className="text-xs text-gray-500">{volunteer.ilj_id} · Registered {fmt(volunteer.created_at)}</p>
                    </div>
                    <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"><X className="h-4 w-4" /></button>
                </div>
                <div className="p-5 space-y-5">
                    {prefs.length > 0 && (
                        <div className="text-xs text-gray-600 bg-gray-50 rounded-lg p-3 border border-gray-100">
                            <strong>Selected preferences:</strong> {prefs.join(" → ")}
                            {volunteer.time_commitment && <span className="block mt-1"><strong>Time given at registration:</strong> {volunteer.time_commitment}</span>}
                            {volunteer.availability_days && <span className="block"><strong>Availability:</strong> {volunteer.availability_days}{volunteer.participation_mode ? ` · ${volunteer.participation_mode}` : ""}</span>}
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1">1. How much time is the volunteer willing to contribute? *</label>
                        <select value={timeChoice} onChange={(e) => setTimeChoice(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                            <option value="">Select...</option>
                            {TIME_COMMITMENT_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                            <option value="__other">Other (type below)</option>
                        </select>
                        {timeChoice === "__other" && (
                            <input value={timeOther} onChange={(e) => setTimeOther(e.target.value)} placeholder="e.g. 3 hours on Sundays" className="mt-2 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                        )}
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1">2. Is the area of work aligned with their selected preferences? *</label>
                        <div className="flex gap-2">
                            {ALIGNMENT_OPTIONS.map((o) => (
                                <button
                                    type="button"
                                    key={o}
                                    onClick={() => setAlignment(o)}
                                    className={`px-4 py-1.5 rounded-lg border text-sm font-medium ${alignment === o ? "bg-[#ae2b2b] text-white border-[#ae2b2b]" : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"}`}
                                >
                                    {o}
                                </button>
                            ))}
                        </div>
                        {alignment && alignment !== "Yes" && (
                            <p className="text-[11px] text-amber-700 mt-1">Adjust the Pods below to match what you agreed with the volunteer.</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1">3. Additional Information</label>
                        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any relevant remarks from the onboarding conversation..." className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1">Pods *</label>
                        <p className="text-[11px] text-gray-500 mb-2">
                            Pre-selected from preferences. ★ = primary (first preference) Pod — that Pod Head sees them as <em>New Joinee</em> until they click "Connected with Volunteer".
                        </p>
                        <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-56 overflow-y-auto">
                            {projects.map((p) => {
                                const checked = podIds.includes(p.id);
                                return (
                                    <div key={p.id} className="flex items-center gap-2 px-3 py-2">
                                        <input type="checkbox" checked={checked} onChange={() => togglePod(p.id)} className="w-4 h-4 rounded border-gray-300 text-[#ae2b2b]" />
                                        <span className="text-sm text-gray-800 flex-1">{p.title?.trim()} <span className="text-xs text-gray-400 font-mono">({p.project_code})</span></span>
                                        {checked && (
                                            <button
                                                type="button"
                                                onClick={() => setPrimaryId(p.id)}
                                                className={`text-[11px] px-2 py-0.5 rounded border ${primaryId === p.id ? "bg-amber-50 border-amber-300 text-amber-800 font-semibold" : "border-gray-200 text-gray-500 hover:bg-gray-50"}`}
                                            >
                                                {primaryId === p.id ? "★ Primary" : "Make primary"}
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {error && <p className="text-sm text-red-600">{error}</p>}

                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                        <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
                            <CheckCircle2 className="h-4 w-4" /> {saving ? "Saving..." : "Mark as Onboarded"}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
