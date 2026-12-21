import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import {
    fetchPodTickets,
    summariseTickets,
    TICKET_STAGES,
    TICKET_STAGE_BY_KEY,
    POD_TICKET_SOURCES,
} from "@/lib/podTickets";
import { Loader2, RefreshCw, Search, Ticket, Plus, Clock } from "lucide-react";

/**
 * Ticket summary (Total / Created / Assigned / Pending / Completed) + ticket list.
 * - projectCode: restrict to one Pod (Pod Head dashboard); omit for all Pods (admin).
 * - onCreateTicket: optional; shows a "Create Ticket" button.
 * - refreshKey: change to force a reload (e.g. after creating a ticket).
 */
export default function PodTicketsPanel({ projectCode = null, onCreateTicket, refreshKey = 0, title = "Ticket Summary" }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [tickets, setTickets] = useState([]);
    const [names, setNames] = useState({});
    const [stageFilter, setStageFilter] = useState("all");
    const [podFilter, setPodFilter] = useState("all");
    const [search, setSearch] = useState("");

    const hasWorkflow = !projectCode || !!POD_TICKET_SOURCES[projectCode];

    const load = useCallback(async () => {
        if (!hasWorkflow) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setError("");
        try {
            const { tickets: list } = await fetchPodTickets({ projectCode });
            setTickets(list);
            const ids = [...new Set(list.flatMap((t) => t.assignee_ids))];
            if (ids.length) {
                const { data } = await supabase.from("volunteers").select("id, first_name, last_name").in("id", ids);
                const map = {};
                (data || []).forEach((v) => (map[v.id] = `${v.first_name || ""} ${v.last_name || ""}`.trim()));
                setNames(map);
            }
        } catch (err) {
            console.error("Tickets load error:", getSafeErrorMessage(err));
            setError(getSafeErrorMessage(err, "Unable to load tickets."));
        } finally {
            setLoading(false);
        }
    }, [projectCode, hasWorkflow]);

    useEffect(() => {
        load();
    }, [load, refreshKey]);

    const podScoped = podFilter === "all" ? tickets : tickets.filter((t) => t.pod_code === podFilter);
    const summary = summariseTickets(podScoped);

    const pods = useMemo(() => {
        const map = {};
        tickets.forEach((t) => {
            if (!map[t.pod_code]) map[t.pod_code] = { code: t.pod_code, name: t.pod_name, list: [] };
            map[t.pod_code].list.push(t);
        });
        return Object.values(map).sort((a, b) => b.list.length - a.list.length);
    }, [tickets]);

    const visible = podScoped.filter((t) => {
        if (stageFilter !== "all" && t.stage !== stageFilter) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return [t.title, t.code, t.status_raw, t.pod_name, ...t.assignee_ids.map((id) => names[id])]
            .some((f) => String(f || "").toLowerCase().includes(q));
    });

    const card = (key, label, value, hint, color) => (
        <button
            key={key}
            onClick={() => setStageFilter(key)}
            className={`text-left rounded-xl border p-4 transition ${stageFilter === key ? "ring-2 ring-[#ae2b2b]/40 border-[#ae2b2b]/40" : "border-gray-200 hover:border-gray-300"} bg-white`}
        >
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{label}</p>
            <p className={`text-2xl font-bold ${color || "text-gray-900"}`}>{value}</p>
            {hint && <p className="text-[11px] text-gray-400 mt-0.5">{hint}</p>}
        </button>
    );

    if (!hasWorkflow) {
        return (
            <div className="bg-white rounded-xl border border-dashed border-gray-300 p-8 text-center space-y-2">
                <Ticket className="h-10 w-10 text-gray-300 mx-auto" />
                <h3 className="font-semibold text-gray-900">Ticket workflow coming soon for this Pod</h3>
                <p className="text-sm text-gray-500">
                    Pod-specific ticket workflows currently exist for Digital Jinshasan, Blog &amp; Knowledge and Jainific.
                    This Pod's workflow will be added once its requirements are shared.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <Ticket className="h-5 w-5 text-[#ae2b2b]" /> {title}
                </h3>
                <div className="flex items-center gap-2">
                    <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50">
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
                    </button>
                    {onCreateTicket && (
                        <button onClick={onCreateTicket} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold shadow-sm">
                            <Plus className="h-4 w-4" /> Create Ticket
                        </button>
                    )}
                </div>
            </div>

            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {card("all", "Total Raised", summary.total, "All tickets")}
                {TICKET_STAGES.map((s) =>
                    card(s.key, s.label, summary[s.key] || 0, s.hint,
                        s.key === "completed" ? "text-emerald-700" : s.key === "pending" ? "text-amber-700" : s.key === "assigned" ? "text-blue-700" : "text-gray-900")
                )}
            </div>

            {/* Pod-wise breakdown (all-Pods view) */}
            {!projectCode && pods.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500 text-left">
                                <th className="px-4 py-2.5">Pod</th>
                                <th className="px-4 py-2.5 text-right">Total</th>
                                {TICKET_STAGES.map((s) => <th key={s.key} className="px-4 py-2.5 text-right">{s.label}</th>)}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {pods.map((p) => {
                                const s = summariseTickets(p.list);
                                const active = podFilter === p.code;
                                return (
                                    <tr
                                        key={p.code}
                                        onClick={() => setPodFilter(active ? "all" : p.code)}
                                        className={`cursor-pointer ${active ? "bg-[#ae2b2b]/5" : "hover:bg-gray-50"}`}
                                    >
                                        <td className="px-4 py-2.5 font-semibold text-gray-900">{p.name}</td>
                                        <td className="px-4 py-2.5 text-right font-semibold">{s.total}</td>
                                        {TICKET_STAGES.map((st) => <td key={st.key} className="px-4 py-2.5 text-right">{s[st.key] || 0}</td>)}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {podFilter !== "all" && (
                        <button onClick={() => setPodFilter("all")} className="m-3 text-xs font-semibold text-[#ae2b2b] hover:underline">
                            Show all Pods
                        </button>
                    )}
                </div>
            )}

            <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search ticket, code, volunteer..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20"
                />
            </div>

            {loading ? (
                <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-[#ae2b2b]" /></div>
            ) : visible.length === 0 ? (
                <div className="text-center py-10 bg-white rounded-xl border border-dashed border-gray-300 text-sm text-gray-500">No tickets found.</div>
            ) : (
                <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
                    {visible.map((t) => {
                        const stage = TICKET_STAGE_BY_KEY[t.stage];
                        const overdue = t.deadline && t.stage !== "completed" && new Date(t.deadline) < new Date();
                        return (
                            <div key={t.id} className="p-4 flex flex-col md:flex-row md:items-center gap-2 justify-between">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {t.code && <span className="text-xs font-mono font-bold text-[#ae2b2b] bg-[#ae2b2b]/10 px-2 py-0.5 rounded">{t.code}</span>}
                                        {!projectCode && <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-gray-100 text-gray-600">{t.pod_name}</span>}
                                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${stage.color}`}>{stage.label}</span>
                                        {t.status_raw && <span className="text-[11px] text-gray-400">{t.status_raw}</span>}
                                    </div>
                                    <p className="font-semibold text-gray-900 mt-1 truncate">{t.title}</p>
                                    <p className="text-xs text-gray-500">
                                        {t.assignee_ids.length ? t.assignee_ids.map((id) => names[id] || "Volunteer").join(", ") : "Unassigned"}
                                        {t.activities ? ` · ${t.activities} activities` : ""}
                                    </p>
                                </div>
                                <div className="text-xs text-gray-500 shrink-0 md:text-right">
                                    <p>Raised {new Date(t.created_at).toLocaleDateString("en-GB")}</p>
                                    {t.deadline && (
                                        <p className={`flex md:justify-end items-center gap-1 ${overdue ? "text-red-600 font-semibold" : ""}`}>
                                            <Clock className="h-3 w-3" /> Due {new Date(t.deadline).toLocaleDateString("en-GB")}{overdue ? " (overdue)" : ""}
                                        </p>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
