import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { LayoutGrid, Loader2 } from "lucide-react";
import { getPodRole, setPodRole, syncPodTeamFlag } from "@/lib/podRoles";

/**
 * Per-volunteer "Pod Management Hub" access in the admin volunteer profile.
 * For every Pod, set:
 *  - Member   → project_volunteers row (Pod team member)
 *  - Role     → None / Pod Head (projects.manager_id) / Co-Head (projects.sub_head_ids)
 * A Pod can have one Pod Head and any number of Co-Heads; a volunteer can be in any number of Pods.
 * Pod Heads / Co-Heads get the Pod Management Hub automatically (based on these fields).
 */
export default function VolunteerPodAccess({ volunteer, projects, onProjectsChange, onVolunteerChange }) {
    const [memberships, setMemberships] = useState({}); // project_id -> project_volunteers row id
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(null);

    const load = useCallback(async () => {
        if (!volunteer?.id) return;
        setLoading(true);
        const { data, error } = await supabase
            .from("project_volunteers")
            .select("id, project_id")
            .eq("volunteer_id", volunteer.id);
        if (!error) {
            const map = {};
            (data || []).forEach((r) => (map[r.project_id] = r.id));
            setMemberships(map);
        }
        setLoading(false);
    }, [volunteer?.id]);

    useEffect(() => {
        load();
    }, [load]);

    const activePods = projects.filter((p) => p.status !== "archived");

    const toggleMember = async (project) => {
        setBusy(`m-${project.id}`);
        try {
            if (memberships[project.id]) {
                const { error } = await supabase.from("project_volunteers").delete().eq("id", memberships[project.id]);
                if (error) throw error;
                setMemberships((prev) => {
                    const next = { ...prev };
                    delete next[project.id];
                    return next;
                });
            } else {
                const { data, error } = await supabase
                    .from("project_volunteers")
                    .insert({ project_id: project.id, volunteer_id: volunteer.id, status: "approved", engagement_status: "pending", source: "manual" })
                    .select("id")
                    .single();
                if (error) throw error;
                setMemberships((prev) => ({ ...prev, [project.id]: data.id }));
            }
        } catch (err) {
            alert(getSafeErrorMessage(err, "Failed to update Pod membership."));
        } finally {
            setBusy(null);
        }
    };

    const changeRole = async (project, role) => {
        setBusy(`r-${project.id}`);
        try {
            const patch = await setPodRole(project, volunteer.id, role);
            const nextProjects = projects.map((p) => (p.id === project.id ? { ...p, ...patch } : p));
            onProjectsChange?.(nextProjects);
            const flag = await syncPodTeamFlag(volunteer.id, nextProjects);
            onVolunteerChange?.({ ...volunteer, is_pod_team: flag });
            // A Pod Head is also a member of their Pod
            if (role !== "none" && !memberships[project.id]) await toggleMember(project);
        } catch (err) {
            alert(getSafeErrorMessage(err, "Failed to update Pod role."));
        } finally {
            setBusy(null);
        }
    };

    const memberCount = Object.keys(memberships).length;
    const headCount = activePods.filter((p) => getPodRole(p, volunteer.id) !== "none").length;

    return (
        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider flex items-center gap-2">
                    <LayoutGrid className="h-4 w-4 text-green-600" /> Pod Management Hub
                </h4>
                <span className="text-xs text-gray-500">
                    Member of <strong>{memberCount}</strong> Pod(s) · Heads <strong>{headCount}</strong>
                </span>
            </div>
            {loading ? (
                <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-[#ae2b2b]" /></div>
            ) : (
                <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-72 overflow-y-auto">
                    {activePods.map((project) => {
                        const role = getPodRole(project, volunteer.id);
                        const isMember = !!memberships[project.id];
                        return (
                            <div key={project.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                                <label className="flex items-center gap-2 flex-1 min-w-[180px] cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={isMember}
                                        disabled={busy === `m-${project.id}`}
                                        onChange={() => toggleMember(project)}
                                        className="w-4 h-4 rounded border-gray-300 text-[#ae2b2b] focus:ring-[#ae2b2b]"
                                    />
                                    <span className="text-sm font-medium text-gray-800">
                                        {project.title?.trim()} <span className="text-xs text-gray-400 font-mono">({project.project_code})</span>
                                    </span>
                                </label>
                                <select
                                    value={role}
                                    disabled={busy === `r-${project.id}`}
                                    onChange={(e) => changeRole(project, e.target.value)}
                                    className={`text-xs border rounded-lg px-2 py-1.5 ${role === "none" ? "border-gray-200 text-gray-500" : "border-green-300 bg-green-50 text-green-800 font-semibold"}`}
                                >
                                    <option value="none">No head role</option>
                                    <option value="head">Pod Head</option>
                                    <option value="cohead">Co-Head</option>
                                </select>
                            </div>
                        );
                    })}
                </div>
            )}
            <p className="text-[11px] text-gray-400 mt-2">
                Tick a Pod to add this volunteer as a member. Pod Heads and Co-Heads get the Pod Management Hub (Volunteer Summary, Tickets, Approvals) for that Pod. A Pod has one Pod Head and can have several Co-Heads.
            </p>
        </div>
    );
}
