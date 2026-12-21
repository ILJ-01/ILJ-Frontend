import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { getPodRole, setPodRole, syncPodTeamFlag } from "@/lib/podRoles";
import { X, LayoutGrid } from "lucide-react";

/**
 * Assign several volunteers to several Pods at once (as members, optionally as Co-Heads).
 */
export default function BulkAssignPodsModal({ open, onClose, volunteers = [], projects = [], onProjectsChange, onDone }) {
    const [selectedPods, setSelectedPods] = useState([]);
    const [asCoHead, setAsCoHead] = useState(false);
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState("");

    if (!open) return null;

    const activePods = projects.filter((p) => p.status !== "archived");
    const togglePod = (id) => setSelectedPods((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

    const handleApply = async () => {
        if (!selectedPods.length || !volunteers.length) return;
        setSaving(true);
        setResult("");
        try {
            const rows = [];
            selectedPods.forEach((pid) =>
                volunteers.forEach((v) =>
                    rows.push({ project_id: pid, volunteer_id: v.id, status: "approved", engagement_status: "pending", source: "manual" })
                )
            );
            const { error } = await supabase
                .from("project_volunteers")
                .upsert(rows, { onConflict: "project_id,volunteer_id", ignoreDuplicates: true });
            if (error) throw error;

            let nextProjects = projects;
            if (asCoHead) {
                for (const pid of selectedPods) {
                    for (const v of volunteers) {
                        const proj = nextProjects.find((p) => p.id === pid);
                        if (getPodRole(proj, v.id) !== "none") continue; // keep existing head role
                        const patch = await setPodRole(proj, v.id, "cohead");
                        nextProjects = nextProjects.map((p) => (p.id === pid ? { ...p, ...patch } : p));
                    }
                }
                for (const v of volunteers) await syncPodTeamFlag(v.id, nextProjects);
                onProjectsChange?.(nextProjects);
            }
            setResult(`Added ${volunteers.length} volunteer(s) to ${selectedPods.length} Pod(s)${asCoHead ? " as Co-Heads" : ""}.`);
            onDone?.();
        } catch (err) {
            setResult(getSafeErrorMessage(err, "Failed to assign Pods."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <h3 className="font-bold text-gray-900 flex items-center gap-2">
                        <LayoutGrid className="h-5 w-5 text-[#ae2b2b]" /> Assign {volunteers.length} volunteer(s) to Pods
                    </h3>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"><X className="h-4 w-4" /></button>
                </div>
                <div className="p-5 space-y-4">
                    <p className="text-xs text-gray-500 line-clamp-3">
                        {volunteers.map((v) => `${v.first_name || ""} ${v.last_name || ""}`.trim()).join(", ")}
                    </p>
                    <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-64 overflow-y-auto">
                        {activePods.map((p) => (
                            <label key={p.id} className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-gray-50">
                                <input
                                    type="checkbox"
                                    checked={selectedPods.includes(p.id)}
                                    onChange={() => togglePod(p.id)}
                                    className="w-4 h-4 rounded border-gray-300 text-[#ae2b2b] focus:ring-[#ae2b2b]"
                                />
                                <span className="text-sm text-gray-800">{p.title?.trim()} <span className="text-xs text-gray-400 font-mono">({p.project_code})</span></span>
                            </label>
                        ))}
                    </div>
                    <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                        <input type="checkbox" checked={asCoHead} onChange={(e) => setAsCoHead(e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-[#ae2b2b]" />
                        Also make them <strong>Co-Heads</strong> of the selected Pods (gives Pod Management Hub access)
                    </label>
                    {result && <p className="text-sm p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-gray-700">{result}</p>}
                    <div className="flex justify-end gap-2">
                        <button onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">Close</button>
                        <button
                            onClick={handleApply}
                            disabled={saving || !selectedPods.length}
                            className="px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold disabled:opacity-50"
                        >
                            {saving ? "Assigning..." : `Assign to ${selectedPods.length || ""} Pod(s)`}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
