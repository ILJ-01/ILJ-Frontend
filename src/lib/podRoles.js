import { supabase } from "@/lib/supabase";

/** Pod Head / Co-Head role helpers (projects.manager_id + projects.sub_head_ids). */
export const POD_ROLE_LABELS = { none: "—", head: "Pod Head", cohead: "Co-Head" };

export function getPodRole(project, volunteerId) {
    if (project.manager_id === volunteerId) return "head";
    if ((project.sub_head_ids || []).includes(volunteerId)) return "cohead";
    return "none";
}

/** Applies a role for one volunteer on one Pod. Returns the updated project fields. */
export async function setPodRole(project, volunteerId, role) {
    const subHeads = (project.sub_head_ids || []).filter((id) => id !== volunteerId);
    const patch = {};
    if (role === "head") {
        patch.manager_id = volunteerId;
        patch.sub_head_ids = subHeads;
    } else if (role === "cohead") {
        if (project.manager_id === volunteerId) patch.manager_id = null;
        patch.sub_head_ids = [...subHeads, volunteerId];
    } else {
        if (project.manager_id === volunteerId) patch.manager_id = null;
        patch.sub_head_ids = subHeads;
    }
    const { error } = await supabase.from("projects").update(patch).eq("id", project.id);
    if (error) throw error;
    return patch;
}

/** Keeps volunteers.is_pod_team in step with whether the volunteer heads any Pod. */
export async function syncPodTeamFlag(volunteerId, projects) {
    const headsAny = projects.some((p) => getPodRole(p, volunteerId) !== "none");
    await supabase.from("volunteers").update({ is_pod_team: headsAny }).eq("id", volunteerId);
    return headsAny;
}

