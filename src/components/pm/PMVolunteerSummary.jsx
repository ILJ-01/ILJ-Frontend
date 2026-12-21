import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { fetchPodTickets, computePodVolunteerStatus, POD_VOLUNTEER_STATUS_STYLES, INACTIVE_AFTER_DAYS } from "@/lib/podTickets";
import VolunteerRemarks from "@/components/pods/VolunteerRemarks";
import { Loader2, Search, Users, MessageSquareText, RefreshCw, Download } from "lucide-react";
import * as XLSX from "xlsx";

/**
 * People Management → Volunteer Summary: every onboarded volunteer (and anyone already in a Pod)
 * with an overall status across Pods.
 *  - Active  : Active in at least one Pod → list of those Pods
 *  - New Joinee : only waiting on their primary Pod Head to connect
 *  - Inactive : no Pod activity for 3+ months → reason = latest remark (add one with "Reason")
 */
export default function PMVolunteerSummary({ user }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [rows, setRows] = useState([]);
    const [statusFilter, setStatusFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [remarksFor, setRemarksFor] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [vRes, pvRes, pRes, ticketData] = await Promise.all([
                supabase.from("volunteers").select("id, ilj_id, first_name, last_name, mobile_number, onboarding_status, onboarded_at, activity_status").neq("activity_status", "Suspended"),
                supabase.from("project_volunteers").select("project_id, volunteer_id, connected_at, is_primary, assigned_at"),
                supabase.from("projects").select("id, project_code, title, status"),
                fetchPodTickets(),
            ]);
            if (vRes.error) throw vRes.error;
            if (pvRes.error) throw pvRes.error;

            const projects = Object.fromEntries((pRes.data || []).map((p) => [p.id, p]));
            const lastByVolPod = {};
            (ticketData.assignments || []).forEach((a) => {
                const k = `${a.volunteer_id}|${a.project_code}`;
                if (a.at && (!lastByVolPod[k] || new Date(a.at) > new Date(lastByVolPod[k]))) lastByVolPod[k] = a.at;
            });

            const membershipsByVol = {};
            (pvRes.data || []).forEach((m) => {
                (membershipsByVol[m.volunteer_id] = membershipsByVol[m.volunteer_id] || []).push(m);
            });

            const included = (vRes.data || []).filter((v) => v.onboarding_status === "onboarded" || membershipsByVol[v.id]);
            const ids = included.map((v) => v.id);

            const latestRemark = {};
            if (ids.length) {
                const { data: remarks } = await supabase
                    .from("volunteer_remarks")
                    .select("volunteer_id, remark, created_at, created_by_name")
                    .in("volunteer_id", ids)
                    .order("created_at", { ascending: false });
                (remarks || []).forEach((r) => {
                    if (!latestRemark[r.volunteer_id]) latestRemark[r.volunteer_id] = r;
                });
            }

            setRows(
                included.map((v) => {
                    const pods = (membershipsByVol[v.id] || [])
                        .filter((m) => projects[m.project_id] && projects[m.project_id].status !== "archived")
                        .map((m) => {
                            const proj = projects[m.project_id];
                            const status = computePodVolunteerStatus({
                                lastAssignmentAt: lastByVolPod[`${v.id}|${proj.project_code}`],
                                connectedAt: m.connected_at,
                            });
                            return { name: proj.title?.trim(), status, primary: m.is_primary };
                        });
                    const overall = pods.some((p) => p.status === "Active")
                        ? "Active"
                        : pods.some((p) => p.status === "New Joinee")
                            ? "New Joinee"
                            : "Inactive";
                    return {
                        ...v,
                        name: `${v.first_name || ""} ${v.last_name || ""}`.trim(),
                        pods,
                        overall,
                        remark: latestRemark[v.id] || null,
                    };
                })
            );
        } catch (err) {
            setError(getSafeErrorMessage(err, "Unable to load volunteer summary."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const counts = useMemo(() => {
        const c = { Active: 0, Inactive: 0, "New Joinee": 0 };
        rows.forEach((r) => (c[r.overall] += 1));
        return c;
    }, [rows]);

    const visible = rows
        .filter((r) => statusFilter === "all" || r.overall === statusFilter)
        .filter((r) => {
            const q = search.trim().toLowerCase();
            if (!q) return true;
            return [r.name, r.ilj_id, r.mobile_number, ...r.pods.map((p) => p.name), r.remark?.remark].some((f) => String(f || "").toLowerCase().includes(q));
        })
        .sort((a, b) => a.name.localeCompare(b.name));

    const exportExcel = () => {
        const ws = XLSX.utils.json_to_sheet(
            visible.map((r) => ({
                "ILJ ID": r.ilj_id,
                Name: r.name,
                Mobile: r.mobile_number,
                Status: r.overall,
                "Active Pods": r.pods.filter((p) => p.status === "Active").map((p) => p.name).join(", "),
                "All Pods": r.pods.map((p) => `${p.name} (${p.status}${p.primary ? ", primary" : ""})`).join("; "),
                "Latest Remark / Inactive Reason": r.remark?.remark || "",
                Onboarded: r.onboarded_at ? new Date(r.onboarded_at).toLocaleDateString("en-GB") : "",
            }))
        );
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Volunteer Summary");
        XLSX.writeFile(wb, `people_management_volunteer_summary_${new Date().toISOString().split("T")[0]}.xlsx`);
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Users className="h-5 w-5 text-[#ae2b2b]" /> Volunteer Summary (all Pods)
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                        Overall status of every onboarded volunteer. <strong>Active</strong> lists the Pods they are active in;{" "}
                        <strong>Inactive</strong> (no Pod activity for {INACTIVE_AFTER_DAYS / 30}+ months) shows the latest remark as the reason.
                    </p>
                </div>
                <div className="flex gap-2">
                    <button onClick={exportExcel} disabled={!visible.length} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-50">
                        <Download className="h-4 w-4" /> Export
                    </button>
                    <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50">
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
                    </button>
                </div>
            </div>

            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[["all", "All Volunteers", rows.length], ["Active", "Active", counts.Active], ["Inactive", "Inactive", counts.Inactive], ["New Joinee", "Awaiting Pod Head", counts["New Joinee"]]].map(([key, label, value]) => (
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
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, ILJ ID, Pod, remark..." className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20" />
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
                                <th className="px-4 py-2.5">Pods / Reason</th>
                                <th className="px-4 py-2.5 text-right">Remarks</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {visible.map((r) => (
                                <tr key={r.id} className="align-top">
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-gray-900">{r.name}</p>
                                        <p className="text-xs text-gray-500">{r.ilj_id}{r.mobile_number ? ` · ${r.mobile_number}` : ""}</p>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${POD_VOLUNTEER_STATUS_STYLES[r.overall]}`}>{r.overall}</span>
                                    </td>
                                    <td className="px-4 py-3 text-xs">
                                        {r.overall === "Inactive" ? (
                                            r.remark ? (
                                                <p className="text-gray-700">“{r.remark.remark}” <span className="text-gray-400">— {r.remark.created_by_name || "—"}</span></p>
                                            ) : (
                                                <span className="text-amber-700">No reason recorded yet</span>
                                            )
                                        ) : (
                                            <div className="flex flex-wrap gap-1">
                                                {r.pods
                                                    .filter((p) => r.overall !== "Active" || p.status === "Active")
                                                    .map((p) => (
                                                        <span key={p.name} className={`px-1.5 py-0.5 rounded border ${POD_VOLUNTEER_STATUS_STYLES[p.status]}`}>
                                                            {p.primary ? "★ " : ""}{p.name}{r.overall !== "Active" ? ` (${p.status})` : ""}
                                                        </span>
                                                    ))}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <button
                                            onClick={() => setRemarksFor({ id: r.id, name: r.name })}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                                        >
                                            <MessageSquareText className="h-3.5 w-3.5" /> {r.overall === "Inactive" ? "Reason / Remarks" : "Remarks"}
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
                            projectTitle="People Management"
                            user={user}
                            onChange={load}
                            onClose={() => setRemarksFor(null)}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
