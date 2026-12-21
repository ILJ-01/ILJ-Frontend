/**
 * People Management Pod (PRJ-011): onboarding, Pod allocation suggestions and PM tickets.
 */
export const PEOPLE_MANAGEMENT_PROJECT_CODE = "PRJ-011";
export const PEOPLE_MANAGEMENT_PROJECT_ID = "07a9510b-0845-4adc-a964-cf115e1dff22";

export const PM_ACTIVITY_TYPES = ["Calls", "Messages", "Other"];

export const PM_ASSIGNEE_STATUSES = ["Pending", "Done - Approval Pending", "Changes Required", "Done & Approved"];

/** Five feedback parameters for People Management tickets (stored as criterion_1..5). */
export const PM_FEEDBACK_CRITERIA = [
    { key: "criterion_1", label: "Communication & Courtesy", question: "How clearly and politely did the volunteer communicate?" },
    { key: "criterion_2", label: "Timeliness", question: "Was the activity completed within the expected time?" },
    { key: "criterion_3", label: "Completeness", question: "Were all the people / items in the ticket covered?" },
    { key: "criterion_4", label: "Accuracy of Information", question: "Was the information gathered and shared accurate and well recorded?" },
    { key: "criterion_5", label: "Ownership & Follow-up", question: "Did the volunteer take ownership and follow up where needed?" },
];

export const TIME_COMMITMENT_OPTIONS = [
    "Less than 2 hours / week",
    "2–4 hours / week",
    "4–6 hours / week",
    "6–10 hours / week",
    "More than 10 hours / week",
    "Only on weekends",
    "Event-based / as needed",
];

export const ALIGNMENT_OPTIONS = ["Yes", "Partially", "No"];

/**
 * Preference → Pod mapping (mirrors public.pod_codes_for_preference in the database).
 */
export function podCodeForPreference(pref) {
    const p = String(pref || "").trim().toLowerCase();
    if (!p) return null;
    if (p.startsWith("public speaking") || p.startsWith("marketing") || p.startsWith("graphic design") || p.startsWith("photography")) return "PRJ-001";
    if (p.startsWith("research") || p.startsWith("content writing")) return "PRJ-004";
    if (p.startsWith("it & technical")) return "PRJ-006";
    if (p.startsWith("event planning") || p.startsWith("event management")) return "PRJ-013";
    if (p.startsWith("pathshala") || p.startsWith("inhouse pathshala") || p.startsWith("in-house pathshala") || p.includes("home schooling") || p.includes("homeschooling")) return "PRJ-014";
    return null;
}

/**
 * Suggested Pods for a volunteer from preferences 1→3. The first preference's Pod is primary.
 * Returns { projectIds: string[], primaryProjectId: string|null }.
 */
export function suggestPodsForVolunteer(volunteer, projects = []) {
    const byCode = Object.fromEntries(projects.map((p) => [p.project_code, p]));
    const prefs = [volunteer?.volunteering_preference1, volunteer?.volunteering_preference2, volunteer?.volunteering_preference3];
    const ids = [];
    prefs.forEach((pref) => {
        const code = podCodeForPreference(pref);
        const proj = code && byCode[code];
        if (proj && !ids.includes(proj.id)) ids.push(proj.id);
    });
    return { projectIds: ids, primaryProjectId: ids[0] || null };
}

/** People Management ticket stage (created / assigned / pending / completed). */
export function pmTicketStage(ticket, assignees = []) {
    if (ticket.status === "Closed" || ticket.status === "Closed & Forwarded") return "completed";
    if (assignees.length > 0 && assignees.every((a) => a.status === "Done & Approved")) return "completed";
    if (assignees.some((a) => a.status === "Done - Approval Pending")) return "pending";
    if (assignees.length > 0) return "assigned";
    return "created";
}

export const pmFeedbackAvg = (fb) => {
    const vals = PM_FEEDBACK_CRITERIA.map((c) => Number(fb?.[c.key]) || 0).filter((n) => n > 0);
    if (!vals.length) return null;
    return Number((vals.reduce((s, n) => s + n, 0) / vals.length).toFixed(1));
};

export const pmActivityLabel = (t) => (t.activity_type === "Other" && t.activity_other ? t.activity_other : t.activity_type);
