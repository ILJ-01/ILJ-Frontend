import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { formatWhatsAppPhone } from "@/lib/questionUtils";
import {
    PEOPLE_MANAGEMENT_PROJECT_ID,
    PM_ACTIVITY_TYPES,
    PM_FEEDBACK_CRITERIA,
    pmTicketStage,
    pmActivityLabel,
    pmFeedbackAvg,
} from "@/lib/peopleManagement";
import { TICKET_STAGE_BY_KEY } from "@/lib/podTickets";
import { Loader2, Plus, X, Star, CheckCircle2, RotateCcw, ArrowRight, ArrowUp, ArrowDown, Trash2, MessageCircle, Search, Ticket } from "lucide-react";

const ASSIGNEE_STYLES = {
    Pending: "bg-blue-50 text-blue-700 border-blue-200",
    "Done - Approval Pending": "bg-amber-50 text-amber-800 border-amber-200",
    "Changes Required": "bg-red-50 text-red-700 border-red-200",
    "Done & Approved": "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const fullName = (v) => `${v?.first_name || ""} ${v?.last_name || ""}`.trim() || "Volunteer";

/**
 * People Management ticket system (Pod Head / Admin side).
 */
export default function PMTickets({ user, onChanged }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [tickets, setTickets] = useState([]);
    const [assignees, setAssignees] = useState([]);
    const [feedback, setFeedback] = useState([]);
    const [volunteers, setVolunteers] = useState([]);
    const [pmTeamIds, setPmTeamIds] = useState([]);
    const [projects, setProjects] = useState([]);
    const [showCreate, setShowCreate] = useState(false);
    const [rating, setRating] = useState(null); // { ticket, assignee }
    const [search, setSearch] = useState("");
    const [stageFilter, setStageFilter] = useState("open");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [tRes, aRes, fRes, vRes, pvRes, pRes] = await Promise.all([
                supabase.from("pm_tickets").select("*").order("created_at", { ascending: false }),
                supabase.from("pm_ticket_assignees").select("*"),
                supabase.from("pm_ticket_feedback").select("*"),
                supabase.from("volunteers").select("id, ilj_id, first_name, last_name, mobile_number, onboarding_status, activity_status").neq("activity_status", "Suspended").order("first_name"),
                supabase.from("project_volunteers").select("volunteer_id").eq("project_id", PEOPLE_MANAGEMENT_PROJECT_ID),
                supabase.from("projects").select("id, project_code, title, manager_id, sub_head_ids, status").neq("status", "archived").order("title"),
            ]);
            for (const r of [tRes, aRes, fRes, vRes]) if (r.error) throw r.error;
            setTickets(tRes.data || []);
            setAssignees(aRes.data || []);
            setFeedback(fRes.data || []);
            setVolunteers(vRes.data || []);
            setProjects(pRes.data || []);
            const pm = (pRes.data || []).find((p) => p.id === PEOPLE_MANAGEMENT_PROJECT_ID);
            setPmTeamIds([...new Set([...(pvRes.data || []).map((m) => m.volunteer_id), pm?.manager_id, ...(pm?.sub_head_ids || [])].filter(Boolean))]);
        } catch (err) {
            setError(getSafeErrorMessage(err, "Unable to load People Management tickets."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const volMap = useMemo(() => Object.fromEntries(volunteers.map((v) => [v.id, v])), [volunteers]);
    const projMap = useMemo(() => Object.fromEntries(projects.map((p) => [p.id, p])), [projects]);
    const assigneesByTicket = useMemo(() => {
        const m = {};
        assignees.forEach((a) => (m[a.ticket_id] = m[a.ticket_id] || []).push(a));
        return m;
    }, [assignees]);
    const feedbackByAssignee = useMemo(() => Object.fromEntries(feedback.map((f) => [f.assignee_id, f])), [feedback]);

    const refreshAll = () => {
        load();
        onChanged?.();
    };

    const notify = async (volunteerId, message) => {
        await supabase.from("notifications").insert({ user_id: volunteerId, message, type: "pm_ticket" });
    };

    const requestChanges = async (ticket, a) => {
        const note = prompt("What needs to change? (shared with the volunteer)");
        if (note === null) return;
        const { error: err } = await supabase.from("pm_ticket_assignees").update({ status: "Changes Required", change_notes: note || null }).eq("id", a.id);
        if (err) return alert(getSafeErrorMessage(err, "Failed to request changes."));
        await notify(a.volunteer_id, `Changes requested on People Management ticket ${ticket.ticket_code}: ${note || "please review."}`);
        refreshAll();
    };

    const closeOrForward = async (ticket) => {
        const pods = Array.isArray(ticket.pods_linked) ? ticket.pods_linked : [];
        const nextIndex = (ticket.current_pod_index || 0) + 1;
        const next = pods[nextIndex];
        const notes = prompt(next ? `Handover notes for ${next.project_title} (optional):` : "Closing notes (optional):");
        if (notes === null) return;
        const patch = next
            ? { current_pod_index: nextIndex, handover_notes: notes || ticket.handover_notes, status: "Open" }
            : { status: "Closed", closed_at: new Date().toISOString(), handover_notes: notes || ticket.handover_notes };
        const { error: err } = await supabase.from("pm_tickets").update(patch).eq("id", ticket.id);
        if (err) return alert(getSafeErrorMessage(err, "Failed to update ticket."));
        if (next) {
            const proj = projMap[next.project_id];
            const heads = [proj?.manager_id, ...(proj?.sub_head_ids || [])].filter(Boolean);
            await Promise.all(heads.map((h) => notify(h, `People Management ticket ${ticket.ticket_code} "${ticket.title}" was forwarded to your Pod.`)));
        }
        refreshAll();
    };

    const deleteTicket = async (ticket) => {
        if (!confirm(`Delete ticket ${ticket.ticket_code}? This also removes its ratings.`)) return;
        const { error: err } = await supabase.from("pm_tickets").delete().eq("id", ticket.id);
        if (err) return alert(getSafeErrorMessage(err, "Failed to delete."));
        refreshAll();
    };

    const visible = tickets.filter((t) => {
        const stage = pmTicketStage(t, assigneesByTicket[t.id] || []);
        if (stageFilter === "open" && stage === "completed") return false;
        if (stageFilter === "completed" && stage !== "completed") return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return [t.ticket_code, t.title, t.details, pmActivityLabel(t), ...(assigneesByTicket[t.id] || []).map((a) => fullName(volMap[a.volunteer_id]))]
            .some((f) => String(f || "").toLowerCase().includes(q));
    });

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Ticket className="h-5 w-5 text-[#ae2b2b]" /> People Management Tickets
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                        Assign calls, messages or other volunteer activities. Volunteers click <strong>Mark as Done</strong> in <em>My Tickets</em>; you then
                        <strong> Approve &amp; Rate</strong> (5 parameters) — ratings flow into each volunteer's overall evaluation.
                    </p>
                </div>
                <button onClick={() => setShowCreate(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold shadow-sm">
                    <Plus className="h-4 w-4" /> Create Ticket
                </button>
            </div>

            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

            <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-1 bg-white border border-gray-200 p-1 rounded-xl">
                    {[["open", "Open"], ["completed", "Completed"], ["all", "All"]].map(([id, label]) => (
                        <button key={id} onClick={() => setStageFilter(id)} className={`px-3 py-1.5 rounded-lg text-sm font-medium ${stageFilter === id ? "bg-[#ae2b2b] text-white" : "text-gray-600 hover:bg-gray-100"}`}>
                            {label}
                        </button>
                    ))}
                </div>
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ticket, volunteer, activity..." className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20" />
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-[#ae2b2b]" /></div>
            ) : visible.length === 0 ? (
                <div className="text-center py-10 bg-white rounded-xl border border-dashed border-gray-300 text-sm text-gray-500">No tickets here yet.</div>
            ) : (
                <div className="space-y-3">
                    {visible.map((t) => {
                        const list = assigneesByTicket[t.id] || [];
                        const stage = TICKET_STAGE_BY_KEY[pmTicketStage(t, list)];
                        const pods = Array.isArray(t.pods_linked) ? t.pods_linked : [];
                        const allApproved = list.length > 0 && list.every((a) => a.status === "Done & Approved");
                        return (
                            <div key={t.id} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-xs font-mono font-bold text-[#ae2b2b] bg-[#ae2b2b]/10 px-2 py-0.5 rounded">{t.ticket_code}</span>
                                            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-gray-100 text-gray-600">{pmActivityLabel(t)}</span>
                                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${stage.color}`}>{stage.label}</span>
                                            {t.status !== "Open" && <span className="text-[11px] text-gray-400">{t.status}</span>}
                                        </div>
                                        <p className="font-semibold text-gray-900 mt-1">{t.title}</p>
                                        {t.details && <p className="text-sm text-gray-600 whitespace-pre-line mt-0.5">{t.details}</p>}
                                        <p className="text-[11px] text-gray-400 mt-1">
                                            Created {new Date(t.created_at).toLocaleDateString("en-GB")}{t.created_by_name ? ` by ${t.created_by_name}` : ""}
                                            {t.deadline ? ` · Due ${new Date(t.deadline).toLocaleDateString("en-GB")}` : ""}
                                        </p>
                                        {pods.length > 0 && (
                                            <p className="text-[11px] text-gray-500 mt-1 flex flex-wrap items-center gap-1">
                                                Pod sequence:
                                                {pods.map((p, i) => (
                                                    <span key={i} className={`px-1.5 py-0.5 rounded border ${i === (t.current_pod_index || 0) && t.status === "Open" ? "border-[#ae2b2b]/40 bg-[#ae2b2b]/5 text-[#ae2b2b] font-semibold" : "border-gray-200 bg-gray-50"}`}>
                                                        {i + 1}. {p.project_title}
                                                    </span>
                                                ))}
                                            </p>
                                        )}
                                        {t.handover_notes && <p className="text-[11px] text-gray-500 mt-1">Notes: {t.handover_notes}</p>}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {t.status === "Open" && allApproved && (
                                            <button onClick={() => closeOrForward(t)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-900 hover:bg-black text-white text-xs font-semibold">
                                                <ArrowRight className="h-3.5 w-3.5" /> {pods[(t.current_pod_index || 0) + 1] ? "Close & Forward" : "Close Ticket"}
                                            </button>
                                        )}
                                        <button onClick={() => deleteTicket(t)} className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50" title="Delete ticket">
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>

                                <div className="border border-gray-100 rounded-lg divide-y divide-gray-100">
                                    {list.map((a) => {
                                        const v = volMap[a.volunteer_id];
                                        const fb = feedbackByAssignee[a.id];
                                        const wa = formatWhatsAppPhone(v?.mobile_number);
                                        return (
                                            <div key={a.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium text-gray-900">
                                                        {fullName(v)} <span className="text-xs text-gray-400">{v?.ilj_id}</span>
                                                    </p>
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${ASSIGNEE_STYLES[a.status]}`}>{a.status}</span>
                                                        {fb && (
                                                            <span className="text-[11px] text-amber-700 flex items-center gap-0.5">
                                                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {pmFeedbackAvg(fb)}
                                                            </span>
                                                        )}
                                                        {a.change_notes && a.status === "Changes Required" && <span className="text-[11px] text-red-600">“{a.change_notes}”</span>}
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {wa && (
                                                        <a
                                                            href={`https://wa.me/${wa}?text=${encodeURIComponent(`Jai Jinendra ${v?.first_name || ""} ji,\n\nReminder about People Management ticket ${t.ticket_code}: ${t.title}.\n\nPlease check My Tickets on your ILJ dashboard.`)}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                                            title="Remind on WhatsApp"
                                                        >
                                                            <MessageCircle className="h-3.5 w-3.5" />
                                                        </a>
                                                    )}
                                                    {a.status === "Done - Approval Pending" && (
                                                        <>
                                                            <button onClick={() => setRating({ ticket: t, assignee: a })} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
                                                                <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Give Feedback
                                                            </button>
                                                            <button onClick={() => requestChanges(t, a)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50">
                                                                <RotateCcw className="h-3.5 w-3.5" /> Request Changes
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {showCreate && (
                <CreatePMTicketModal
                    user={user}
                    volunteers={volunteers}
                    pmTeamIds={pmTeamIds}
                    projects={projects}
                    onClose={() => setShowCreate(false)}
                    onCreated={() => {
                        setShowCreate(false);
                        refreshAll();
                    }}
                />
            )}

            {rating && (
                <RateModal
                    user={user}
                    ticket={rating.ticket}
                    assignee={rating.assignee}
                    volunteer={volMap[rating.assignee.volunteer_id]}
                    onClose={() => setRating(null)}
                    onDone={() => {
                        setRating(null);
                        refreshAll();
                    }}
                />
            )}
        </div>
    );
}

function CreatePMTicketModal({ user, volunteers, pmTeamIds, projects, onClose, onCreated }) {
    const [title, setTitle] = useState("");
    const [activityType, setActivityType] = useState("Calls");
    const [activityOther, setActivityOther] = useState("");
    const [details, setDetails] = useState("");
    const [deadline, setDeadline] = useState("");
    const [selectedIds, setSelectedIds] = useState([]);
    const [showOthers, setShowOthers] = useState(false);
    const [volSearch, setVolSearch] = useState("");
    const pmPod = projects.find((p) => p.id === PEOPLE_MANAGEMENT_PROJECT_ID);
    const [pods, setPods] = useState(pmPod ? [{ project_id: pmPod.id, project_title: pmPod.title?.trim(), sequence: 1 }] : []);
    const [podToAdd, setPodToAdd] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const team = volunteers.filter((v) => pmTeamIds.includes(v.id));
    const others = volunteers.filter((v) => !pmTeamIds.includes(v.id));
    const filterVol = (list) =>
        list.filter((v) => {
            const q = volSearch.trim().toLowerCase();
            return !q || [fullName(v), v.ilj_id, v.mobile_number].some((f) => String(f || "").toLowerCase().includes(q));
        });

    const toggleVol = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

    const movePod = (i, dir) =>
        setPods((prev) => {
            const next = [...prev];
            const j = i + dir;
            if (j < 0 || j >= next.length) return prev;
            [next[i], next[j]] = [next[j], next[i]];
            return next.map((p, k) => ({ ...p, sequence: k + 1 }));
        });

    const addPod = () => {
        const proj = projects.find((p) => p.id === podToAdd);
        if (!proj || pods.some((p) => p.project_id === proj.id)) return;
        setPods((prev) => [...prev, { project_id: proj.id, project_title: proj.title?.trim(), sequence: prev.length + 1 }]);
        setPodToAdd("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim()) return setError("Please enter a ticket title.");
        if (activityType === "Other" && !activityOther.trim()) return setError("Please describe the activity.");
        if (!selectedIds.length) return setError("Please select at least one volunteer.");
        setSaving(true);
        setError("");
        try {
            const { data: ticket, error: tErr } = await supabase
                .from("pm_tickets")
                .insert({
                    title: title.trim(),
                    activity_type: activityType,
                    activity_other: activityType === "Other" ? activityOther.trim() : null,
                    details: details.trim() || null,
                    deadline: deadline || null,
                    pods_linked: pods,
                    current_pod_index: 0,
                    created_by: user?.id || null,
                    created_by_name: user?.first_name ? `${user.first_name} ${user.last_name || ""}`.trim() : "Admin",
                })
                .select()
                .single();
            if (tErr) throw tErr;
            const { error: aErr } = await supabase
                .from("pm_ticket_assignees")
                .insert(selectedIds.map((vid) => ({ ticket_id: ticket.id, volunteer_id: vid })));
            if (aErr) throw aErr;
            await supabase.from("notifications").insert(
                selectedIds.map((vid) => ({
                    user_id: vid,
                    message: `New People Management ticket ${ticket.ticket_code}: ${ticket.title}. Check My Tickets.`,
                    type: "pm_ticket",
                }))
            );
            onCreated();
        } catch (err) {
            setError(getSafeErrorMessage(err, "Failed to create ticket."));
        } finally {
            setSaving(false);
        }
    };

    const volRow = (v) => (
        <label key={v.id} className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-gray-50">
            <input type="checkbox" checked={selectedIds.includes(v.id)} onChange={() => toggleVol(v.id)} className="w-4 h-4 rounded border-gray-300 text-[#ae2b2b]" />
            <span className="text-sm text-gray-800">{fullName(v)}</span>
            <span className="text-xs text-gray-400">{v.ilj_id}</span>
        </label>
    );

    return (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
            <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <h3 className="font-bold text-gray-900">New People Management Ticket</h3>
                    <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"><X className="h-4 w-4" /></button>
                </div>
                <div className="p-5 space-y-4">
                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">Title *</label>
                        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Welcome calls to December new joinees" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">Activity / Task *</label>
                            <div className="flex gap-1.5">
                                {PM_ACTIVITY_TYPES.map((t) => (
                                    <button type="button" key={t} onClick={() => setActivityType(t)} className={`px-3 py-1.5 rounded-lg border text-sm ${activityType === t ? "bg-[#ae2b2b] text-white border-[#ae2b2b]" : "bg-white border-gray-200 text-gray-700"}`}>
                                        {t}
                                    </button>
                                ))}
                            </div>
                            {activityType === "Other" && (
                                <input value={activityOther} onChange={(e) => setActivityOther(e.target.value)} placeholder="Describe the activity" className="mt-2 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                            )}
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">Deadline</label>
                            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">Additional Details</label>
                        <textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Instructions, list of people to call, script, etc." className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-bold uppercase tracking-wider text-gray-600">Select Volunteer(s) * <span className="normal-case font-normal text-gray-400">({selectedIds.length} selected)</span></label>
                            <button type="button" onClick={() => setShowOthers((v) => !v)} className="text-xs font-semibold text-[#ae2b2b] hover:underline">
                                {showOthers ? "Show PM team only" : "+ Others"}
                            </button>
                        </div>
                        <input value={volSearch} onChange={(e) => setVolSearch(e.target.value)} placeholder="Search volunteers..." className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm mb-2" />
                        <div className="border border-gray-200 rounded-lg max-h-48 overflow-y-auto">
                            <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 bg-gray-50">People Management team</p>
                            {filterVol(team).map(volRow)}
                            {team.length === 0 && <p className="px-3 py-2 text-xs text-gray-400">No People Management members yet — use "+ Others".</p>}
                            {showOthers && (
                                <>
                                    <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 bg-gray-50">Other volunteers</p>
                                    {filterVol(others).map(volRow)}
                                </>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">Pod Linkage (sequence)</label>
                        <div className="border border-gray-200 rounded-lg divide-y divide-gray-100">
                            {pods.map((p, i) => (
                                <div key={p.project_id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                                    <span className="text-xs font-bold text-gray-400 w-5">{i + 1}.</span>
                                    <span className="flex-1">{p.project_title}</span>
                                    <button type="button" onClick={() => movePod(i, -1)} className="p-1 text-gray-400 hover:text-gray-700"><ArrowUp className="h-3.5 w-3.5" /></button>
                                    <button type="button" onClick={() => movePod(i, 1)} className="p-1 text-gray-400 hover:text-gray-700"><ArrowDown className="h-3.5 w-3.5" /></button>
                                    <button type="button" onClick={() => setPods((prev) => prev.filter((_, k) => k !== i).map((x, k) => ({ ...x, sequence: k + 1 })))} className="p-1 text-gray-400 hover:text-red-600"><X className="h-3.5 w-3.5" /></button>
                                </div>
                            ))}
                            {pods.length === 0 && <p className="px-3 py-2 text-xs text-gray-400">No Pods linked.</p>}
                        </div>
                        <div className="flex gap-2 mt-2">
                            <select value={podToAdd} onChange={(e) => setPodToAdd(e.target.value)} className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm">
                                <option value="">Link another Pod...</option>
                                {projects.filter((p) => !pods.some((x) => x.project_id === p.id)).map((p) => (
                                    <option key={p.id} value={p.id}>{p.title?.trim()}</option>
                                ))}
                            </select>
                            <button type="button" onClick={addPod} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm hover:bg-gray-50">Add</button>
                        </div>
                    </div>

                    {error && <p className="text-sm text-red-600">{error}</p>}
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                        <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold disabled:opacity-50">
                            {saving ? "Creating..." : "Create Ticket"}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}

function RateModal({ user, ticket, assignee, volunteer, onClose, onDone }) {
    const [scores, setScores] = useState({});
    const [text, setText] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async () => {
        if (PM_FEEDBACK_CRITERIA.some((c) => !scores[c.key])) return setError("Please rate all five parameters.");
        setSaving(true);
        setError("");
        try {
            const { error: fErr } = await supabase.from("pm_ticket_feedback").insert({
                ticket_id: ticket.id,
                assignee_id: assignee.id,
                volunteer_id: assignee.volunteer_id,
                reviewer_id: user?.id || null,
                ...scores,
                additional_feedback: text.trim() || null,
            });
            if (fErr) throw fErr;
            const { error: aErr } = await supabase
                .from("pm_ticket_assignees")
                .update({ status: "Done & Approved", approved_at: new Date().toISOString(), change_notes: null })
                .eq("id", assignee.id);
            if (aErr) throw aErr;
            await supabase.from("notifications").insert({
                user_id: assignee.volunteer_id,
                message: `Your work on People Management ticket ${ticket.ticket_code} was approved. Thank you! Please log your hours in the Timesheet.`,
                type: "pm_ticket",
            });
            onDone();
        } catch (err) {
            setError(getSafeErrorMessage(err, "Failed to save feedback."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <div>
                        <h3 className="font-bold text-gray-900">Approve &amp; Give Feedback</h3>
                        <p className="text-xs text-gray-500">{fullName(volunteer)} · {ticket.ticket_code} — {ticket.title}</p>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"><X className="h-4 w-4" /></button>
                </div>
                <div className="p-5 space-y-4">
                    {PM_FEEDBACK_CRITERIA.map((c) => (
                        <div key={c.key}>
                            <p className="text-sm font-semibold text-gray-800">{c.label}</p>
                            <p className="text-xs text-gray-500 mb-1">{c.question}</p>
                            <div className="flex gap-1">
                                {[1, 2, 3, 4, 5].map((n) => (
                                    <button type="button" key={n} onClick={() => setScores((s) => ({ ...s, [c.key]: n }))} className="p-0.5">
                                        <Star className={`h-6 w-6 ${n <= (scores[c.key] || 0) ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} />
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                    <div>
                        <p className="text-sm font-semibold text-gray-800 mb-1">Written feedback (optional)</p>
                        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                    </div>
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    <div className="flex justify-end gap-2">
                        <button onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                        <button onClick={handleSubmit} disabled={saving} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
                            {saving ? "Saving..." : "Approve & Submit Rating"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
