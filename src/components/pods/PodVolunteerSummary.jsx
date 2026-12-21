import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import {
    fetchPodTickets,
    computePodVolunteerStatus,
    POD_VOLUNTEER_STATUS_STYLES,
    INACTIVE_AFTER_DAYS,
    POD_TICKET_SOURCES,
} from "@/lib/podTickets";
import VolunteerRemarks from "@/components/pods/VolunteerRemarks";
import { Loader2, Search, UserCheck, MessageSquareText, Sparkles, RefreshCw } from "lucide-react";

const STATUS_ORDER = ["New Joinee", "Active", "Inactive"];

/**
 * Pod Head "Volunteer Summary": every volunteer in the Pod categorised as
 * Active / Inactive / New Joinee (linked to ticket assignments in the last 90 days),
 * with internal remarks and a "Connected with Volunteer" action for New Joinees.
 */
export default function PodVolunteerSummary({ project, user, canManage = true }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [members, setMembers] = useState([]);
    const [lastAssignment, setLastAssignment] = useState({});
    const [remarkCounts, setRemarkCounts] = useState({});
    const [latestRemark, setLatestRemark] = useState({});
    const [statusFilter, setStatusFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [remarksFor, setRemarksFor] = useState(null);
    const [connecting, setConnecting] = useState(null);
    const [primaryPodOf, setPrimaryPodOf] = useState({});

    const hasTickets = !!POD_TICKET_SOURCES[project?.project_code];

    const load = useCallback(async () => {
        if (!project?.id) return;
        setLoading(true);
        setError("");
        try {
            const [pvRes, ticketRes] = await Promise.all([
                supabase
                    .from("project_volunteers")
                    .select("id, volunteer_id, assigned_at, source, connected_at, engagement_status, status, is_primary, volunteer:volunteer_id(id, ilj_id, first_name, last_name, mobile_number, email, activity_status, volunteering_preference1, volunteering_preference2, volunteering_preference3)")
                    .eq("project_id", project.id),
                hasTickets ? fetchPodTickets({ projectCode: project.project_code }) : Promise.resolve({ assignments: [] }),
            ]);
            if (pvRes.error) throw pvRes.error;

            const list = (pvRes.data || []).filter((m) => m.volunteer && m.volunteer.activity_status !== "Suspended");
            setMembers(list);

            const last = {};
            (ticketRes.assignments || []).forEach((a) => {
                if (!a.at) return;
                if (!last[a.volunteer_id] || new Date(a.at) > new Date(last[a.volunteer_id])) last[a.volunteer_id] = a.at;
            });
            setLastAssignment(last);

            const ids = list.map((m) => m.volunteer_id);
            if (ids.length) {
                const { data: primaries } = await supabase
                    .from("project_volunteers")
                    .select("volunteer_id, project:project_id(title)")
                    .eq("is_primary", true)
                    .in("volunteer_id", ids);
                const pmap = {};
                (primaries || []).forEach((r) => (pmap[r.volunteer_id] = r.project?.title?.trim()));
                setPrimaryPodOf(pmap);

                const { data: remarks, error: rErr } = await supabase
                    .from("volunteer_remarks")
                    .select("volunteer_id, remark, created_at, created_by_name")
                    .in("volunteer_id", ids)
                    .order("created_at", { ascending: false });
                if (!rErr) {
                    const counts = {};
                    const latest = {};
                    (remarks || []).forEach((r) => {
                        counts[r.volunteer_id] = (counts[r.volunteer_id] || 0) + 1;
                        if (!latest[r.volunteer_id]) latest[r.volunteer_id] = r;
                    });
                    setRemarkCounts(counts);
                    setLatestRemark(latest);
                }
            }
        } catch (err) {
            console.error("Volunteer summary error:", getSafeErrorMessage(err));
            setError(getSafeErrorMessage(err, "Unable to load Pod volunteers."));
        } finally {
            setLoading(false);
        }
    }, [project?.id, project?.project_code, hasTickets]);

    useEffect(() => {
        load();
    }, [load]);

    const rows = useMemo(
        () =>
            members.map((m) => {
                const v = m.volunteer;
                const status = computePodVolunteerStatus({
                    lastAssignmentAt: lastAssignment[m.volunteer_id],
                    connectedAt: m.connected_at,
                });
                return {
                    ...m,
                    name: `${v.first_name || ""} ${v.last_name || ""}`.trim(),
                    prefs: [v.volunteering_preference1, v.volunteering_preference2, v.volunteering_preference3].filter(Boolean),
                    lastAssignmentAt: lastAssignment[m.volunteer_id] || null,
                    podStatus: status,
                };
            }),
        [members, lastAssignment]
    );

    const counts = useMemo(() => {
        const c = { Active: 0, Inactive: 0, "New Joinee": 0 };
        rows.forEach((r) => (c[r.podStatus] += 1));
        return c;
    }, [rows]);

    const visible = rows
        .filter((r) => statusFilter === "all" || r.podStatus === statusFilter)
        .filter((r) => {
            const q = search.trim().toLowerCase();
            if (!q) return true;
            return [r.name, r.volunteer.ilj_id, r.volunteer.mobile_number, r.volunteer.email, ...r.prefs]
                .some((f) => String(f || "").toLowerCase().includes(q));
        })
        .sort((a, b) => STATUS_ORDER.indexOf(a.podStatus) - STATUS_ORDER.indexOf(b.podStatus) || a.name.localeCompare(b.name));

    const handleConnect = async (row) => {
        setConnecting(row.id);
        try {
            const now = new Date().toISOString();
            const { error: err } = await supabase
                .from("project_volunteers")
                .update({ connected_at: now, connected_by: user?.id || null, engagement_status: "active" })
                .eq("id", row.id);
            if (err) throw err;
            setMembers((prev) => prev.map((m) => (m.id === row.id ? { ...m, connected_at: now, engagement_status: "active" } : m)));
        } catch (err) {
            alert(getSafeErrorMessage(err, "Failed to mark as connected."));
        } finally {
            setConnecting(null);
        }
    };

    const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <UserCheck className="h-5 w-5 text-[#ae2b2b]" /> Volunteer Summary
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                        <strong>Active</strong>: assigned a ticket in this Pod in the last {INACTIVE_AFTER_DAYS / 30} months (or connected recently).{" "}
                        <strong>Inactive</strong>: no assignment for {INACTIVE_AFTER_DAYS / 30}+ months.{" "}
                        <strong>New Joinee</strong>: not yet connected or assigned — use <em>Connected with Volunteer</em> once you've spoken to them.
                        {!hasTickets && " This Pod has no ticket workflow yet, so status is based on the Connected date."}
                    </p>
                </div>
                <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50">
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
                </button>
            </div>

            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[["all", "All Volunteers", rows.length], ["Active", "Active", counts.Active], ["Inactive", "Inactive", counts.Inactive], ["New Joinee", "New Joinees", counts["New Joinee"]]].map(([key, label, value]) => (
                    <button
                        key={key}
                        onClick={() => setStatusFilter(key)}
                        className={`text-left rounded-xl border bg-white p-4 transition ${statusFilter === key ? "ring-2 ring-[#ae2b2b]/40 border-[#ae2b2b]/40" : "border-gray-200 hover:border-gray-300"}`}
                    >
                        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{label}</p>
                        <p className="text-2xl font-bold text-gray-900">{value}</p>
                    </button>
                ))}
            </div>

            <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, ILJ ID, phone, preference..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20"
                />
            </div>

            {loading ? (
                <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-[#ae2b2b]" /></div>
            ) : visible.length === 0 ? (
                <div className="text-center py-10 bg-white rounded-xl border border-dashed border-gray-300 text-sm text-gray-500">No volunteers in this view.</div>
            ) : (
                <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500 text-left">
                                <th className="px-4 py-2.5">Volunteer</th>
                                <th className="px-4 py-2.5">Status</th>
                                <th className="px-4 py-2.5">Joined Pod</th>
                                <th className="px-4 py-2.5">Last Ticket Assignment</th>
                                <th className="px-4 py-2.5">Remarks</th>
                                <th className="px-4 py-2.5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {visible.map((r) => (
                                <tr key={r.id} className="align-top">
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-gray-900">{r.name}</p>
                                        <p className="text-xs text-gray-500">
                                            {r.volunteer.ilj_id}
                                            {r.volunteer.mobile_number ? ` · ${r.volunteer.mobile_number}` : ""}
                                        </p>
                                        {r.prefs.length > 0 && <p className="text-[11px] text-gray-400 mt-0.5">{r.prefs.join(" · ")}</p>}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${POD_VOLUNTEER_STATUS_STYLES[r.podStatus]}`}>{r.podStatus}</span>
                                        {r.is_primary ? (
                                            <p className="text-[11px] text-amber-700 mt-1">★ 1st preference Pod</p>
                                        ) : primaryPodOf[r.volunteer_id] ? (
                                            <p className="text-[11px] text-gray-500 mt-1">Primary Pod: {primaryPodOf[r.volunteer_id]}</p>
                                        ) : null}
                                        {r.connected_at && r.is_primary && <p className="text-[11px] text-gray-400">Connected {fmt(r.connected_at)}</p>}
                                    </td>
                                    <td className="px-4 py-3 text-xs text-gray-600">
                                        {fmt(r.assigned_at)}
                                        {r.source === "auto" && (
                                            <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-100" title="Auto-allocated from registration preferences">
                                                <Sparkles className="h-3 w-3" /> Auto
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-xs text-gray-600">{fmt(r.lastAssignmentAt)}</td>
                                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[220px]">
                                        {latestRemark[r.volunteer_id] ? (
                                            <p className="line-clamp-2" title={latestRemark[r.volunteer_id].remark}>“{latestRemark[r.volunteer_id].remark}”</p>
                                        ) : (
                                            <span className="text-gray-400">—</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-right whitespace-nowrap">
                                        {canManage && r.podStatus === "New Joinee" && (
                                            <button
                                                onClick={() => handleConnect(r)}
                                                disabled={connecting === r.id}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 mr-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                                            >
                                                <UserCheck className="h-3.5 w-3.5" /> {connecting === r.id ? "Saving..." : "Connected with Volunteer"}
                                            </button>
                                        )}
                                        <button
                                            onClick={() => setRemarksFor({ id: r.volunteer_id, name: r.name })}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                                        >
                                            <MessageSquareText className="h-3.5 w-3.5" /> Remarks{remarkCounts[r.volunteer_id] ? ` (${remarkCounts[r.volunteer_id]})` : ""}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {remarksFor && (
                <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={() => setRemarksFor(null)}>
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
                        <VolunteerRemarks
                            volunteerId={remarksFor.id}
                            volunteerName={remarksFor.name}
                            projectId={project.id}
                            projectTitle={project.title}
                            user={user}
                            canAdd={canManage}
                            onChange={load}
                            onClose={() => setRemarksFor(null)}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
