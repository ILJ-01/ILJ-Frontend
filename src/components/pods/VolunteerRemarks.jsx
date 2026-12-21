import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { MessageSquareText, Trash2, X, Send, Loader2, Lock } from "lucide-react";

/**
 * Internal remarks against a volunteer (Admins / CP / VCP / Pod Heads only — RLS enforced).
 * Shows remarks from every Pod so the full picture is visible wherever the volunteer appears.
 */
export default function VolunteerRemarks({ volunteerId, volunteerName, projectId = null, projectTitle = "", user, canAdd = true, onChange, onClose }) {
    const [loading, setLoading] = useState(true);
    const [remarks, setRemarks] = useState([]);
    const [projects, setProjects] = useState({});
    const [text, setText] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        if (!volunteerId) return;
        setLoading(true);
        setError("");
        const [rRes, pRes] = await Promise.all([
            supabase.from("volunteer_remarks").select("*").eq("volunteer_id", volunteerId).order("created_at", { ascending: false }),
            supabase.from("projects").select("id, title"),
        ]);
        if (rRes.error) setError(getSafeErrorMessage(rRes.error, "Unable to load remarks."));
        setRemarks(rRes.data || []);
        const map = {};
        (pRes.data || []).forEach((p) => (map[p.id] = p.title?.trim()));
        setProjects(map);
        setLoading(false);
    }, [volunteerId]);

    useEffect(() => {
        load();
    }, [load]);

    const authorName = () => {
        if (user?.first_name) return `${user.first_name} ${user.last_name || ""}`.trim();
        return "Admin";
    };

    const handleAdd = async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        setSaving(true);
        try {
            const { error: err } = await supabase.from("volunteer_remarks").insert({
                volunteer_id: volunteerId,
                project_id: projectId,
                remark: text.trim(),
                created_by: user?.id || null,
                created_by_name: authorName(),
            });
            if (err) throw err;
            setText("");
            await load();
            onChange?.();
        } catch (err) {
            alert(getSafeErrorMessage(err, "Failed to save remark."));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm("Delete this remark?")) return;
        const { error: err } = await supabase.from("volunteer_remarks").delete().eq("id", id);
        if (err) return alert(getSafeErrorMessage(err, "Failed to delete remark."));
        setRemarks((prev) => prev.filter((r) => r.id !== id));
        onChange?.();
    };

    return (
        <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
                <div>
                    <h3 className="font-bold text-gray-900 flex items-center gap-2">
                        <MessageSquareText className="h-5 w-5 text-[#ae2b2b]" /> Remarks{volunteerName ? ` — ${volunteerName}` : ""}
                    </h3>
                    <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5">
                        <Lock className="h-3 w-3" /> Internal — visible to Admins, CP/VCP and Pod Heads only.
                    </p>
                </div>
                {onClose && (
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"><X className="h-4 w-4" /></button>
                )}
            </div>

            {canAdd && (
                <form onSubmit={handleAdd} className="space-y-2">
                    <textarea
                        rows={3}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder={`Add a remark${projectTitle ? ` (${projectTitle})` : ""}...`}
                        className="w-full p-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b]"
                    />
                    <button
                        type="submit"
                        disabled={saving || !text.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold disabled:opacity-50"
                    >
                        <Send className="h-4 w-4" /> {saving ? "Saving..." : "Add Remark"}
                    </button>
                </form>
            )}

            {error && <p className="text-xs text-red-600">{error}</p>}

            {loading ? (
                <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-[#ae2b2b]" /></div>
            ) : remarks.length === 0 ? (
                <p className="text-sm text-gray-500">No remarks yet.</p>
            ) : (
                <ul className="space-y-2">
                    {remarks.map((r) => (
                        <li key={r.id} className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                            <div className="flex items-start justify-between gap-2">
                                <p className="text-sm text-gray-800 whitespace-pre-line">{r.remark}</p>
                                {(r.created_by === user?.id || !user?.id || user?.isCPOrVCP || user?.isITAdmin) && (
                                    <button onClick={() => handleDelete(r.id)} className="p-1 text-gray-400 hover:text-red-600 shrink-0" title="Delete remark">
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                            <p className="text-[11px] text-gray-500 mt-1">
                                {r.created_by_name || "—"}
                                {r.project_id && projects[r.project_id] ? ` · ${projects[r.project_id]}` : ""}
                                {" · "}
                                {new Date(r.created_at).toLocaleString()}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
