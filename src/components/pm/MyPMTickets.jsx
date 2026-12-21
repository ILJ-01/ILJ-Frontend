import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { pmActivityLabel, pmFeedbackAvg, PM_FEEDBACK_CRITERIA } from "@/lib/peopleManagement";
import { CheckCircle2, Clock, Star, Users, Loader2 } from "lucide-react";

const STYLES = {
    Pending: "bg-blue-50 text-blue-700 border-blue-200",
    "Done - Approval Pending": "bg-amber-50 text-amber-800 border-amber-200",
    "Changes Required": "bg-red-50 text-red-700 border-red-200",
    "Done & Approved": "bg-emerald-50 text-emerald-700 border-emerald-200",
};

/**
 * Volunteer side of People Management tickets: see assigned activities and click Mark as Done.
 */
export default function MyPMTickets({ userId }) {
    const [loading, setLoading] = useState(true);
    const [rows, setRows] = useState([]);
    const [feedback, setFeedback] = useState({});
    const [busy, setBusy] = useState(null);

    const load = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        const [aRes, fRes] = await Promise.all([
            supabase.from("pm_ticket_assignees").select("*, ticket:ticket_id(*)").eq("volunteer_id", userId).order("created_at", { ascending: false }),
            supabase.from("pm_ticket_feedback").select("*").eq("volunteer_id", userId),
        ]);
        setRows((aRes.data || []).filter((r) => r.ticket));
        setFeedback(Object.fromEntries((fRes.data || []).map((f) => [f.assignee_id, f])));
        setLoading(false);
    }, [userId]);

    useEffect(() => {
        load();
    }, [load]);

    const markDone = async (row) => {
        setBusy(row.id);
        try {
            const { error } = await supabase
                .from("pm_ticket_assignees")
                .update({ status: "Done - Approval Pending", done_at: new Date().toISOString() })
                .eq("id", row.id);
            if (error) throw error;
            setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, status: "Done - Approval Pending" } : r)));
        } catch (err) {
            alert(getSafeErrorMessage(err, "Failed to mark as done."));
        } finally {
            setBusy(null);
        }
    };

    if (loading) return <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-[#ae2b2b]" /></div>;
    if (!rows.length) return null;

    return (
        <div className="space-y-3">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Users className="h-5 w-5 text-[#ae2b2b]" /> People Management Tickets
            </h3>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 divide-y divide-gray-100">
                {rows.map((r) => {
                    const t = r.ticket;
                    const fb = feedback[r.id];
                    const overdue = t.deadline && r.status !== "Done & Approved" && new Date(t.deadline) < new Date();
                    return (
                        <div key={r.id} className="p-5 flex flex-col md:flex-row gap-4 md:items-start justify-between">
                            <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                    <span className="text-xs font-mono font-bold text-[#ae2b2b] bg-[#ae2b2b]/10 px-2 py-0.5 rounded">{t.ticket_code}</span>
                                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-gray-100 text-gray-600">{pmActivityLabel(t)}</span>
                                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${STYLES[r.status]}`}>{r.status}</span>
                                </div>
                                <h4 className="text-base font-bold text-gray-900">{t.title}</h4>
                                {t.details && <p className="text-sm text-gray-600 mt-1 whitespace-pre-line">{t.details}</p>}
                                {t.deadline && (
                                    <p className={`text-xs mt-2 flex items-center gap-1 ${overdue ? "text-red-600 font-semibold" : "text-gray-500"}`}>
                                        <Clock className="h-3 w-3" /> Due {new Date(t.deadline).toLocaleDateString("en-GB")}
                                    </p>
                                )}
                                {r.status === "Changes Required" && r.change_notes && (
                                    <p className="text-sm mt-2 p-2 rounded-lg bg-red-50 border border-red-100 text-red-700">Changes requested: {r.change_notes}</p>
                                )}
                                {fb && (
                                    <div className="mt-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
                                        <p className="text-sm font-semibold text-gray-800 flex items-center gap-1">
                                            <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {pmFeedbackAvg(fb)} / 5
                                        </p>
                                        <p className="text-[11px] text-gray-500 mt-1">
                                            {PM_FEEDBACK_CRITERIA.map((c) => `${c.label}: ${fb[c.key]}`).join(" · ")}
                                        </p>
                                        {fb.additional_feedback && <p className="text-sm italic text-gray-700 mt-1">“{fb.additional_feedback}”</p>}
                                    </div>
                                )}
                            </div>
                            <div className="shrink-0">
                                {(r.status === "Pending" || r.status === "Changes Required") && (
                                    <button
                                        onClick={() => markDone(r)}
                                        disabled={busy === r.id}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50"
                                    >
                                        <CheckCircle2 className="h-4 w-4" /> {r.status === "Changes Required" ? "Resubmit as Done" : "Mark as Done"}
                                    </button>
                                )}
                                {r.status === "Done - Approval Pending" && <span className="text-sm text-amber-700 font-medium">Waiting for Pod Head approval</span>}
                                {r.status === "Done & Approved" && (
                                    <span className="flex items-center text-green-600 font-medium text-sm"><CheckCircle2 className="h-5 w-5 mr-1" /> Approved</span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
