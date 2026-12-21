import { supabase } from "@/lib/supabase";
import { BLOG_KNOWLEDGE_PROJECT_CODE } from "@/lib/blogPodUtils";
import { DIGITAL_JINSHASAN_PROJECT_CODE } from "@/lib/digitalJinshasanUtils";
import { JAINIFIC_PROJECT_CODE } from "@/lib/podVolunteerFilter";
import { PEOPLE_MANAGEMENT_PROJECT_CODE, pmTicketStage, pmActivityLabel } from "@/lib/peopleManagement";

/**
 * Cross-Pod ticket aggregation used by the admin Tickets Dashboard and the Pod Head
 * dashboard (ticket summary + volunteer Active/Inactive status).
 *
 * Normalised ticket stages:
 *  - created   : raised but nobody assigned yet
 *  - assigned  : assigned, work in progress (incl. changes requested)
 *  - pending   : work submitted, awaiting review / approval
 *  - completed : approved / closed / project completed
 */

export const TICKET_STAGES = [
    { key: "created", label: "Created", hint: "Raised, not yet assigned", color: "bg-gray-100 text-gray-700 border-gray-200" },
    { key: "assigned", label: "Assigned", hint: "Assigned, work in progress", color: "bg-blue-50 text-blue-700 border-blue-200" },
    { key: "pending", label: "Pending", hint: "Submitted, awaiting review/approval", color: "bg-amber-50 text-amber-800 border-amber-200" },
    { key: "completed", label: "Completed", hint: "Approved / closed", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
];

export const TICKET_STAGE_BY_KEY = Object.fromEntries(TICKET_STAGES.map((s) => [s.key, s]));

/** Pods whose ticket workflow exists today (others will be added as their requirements arrive). */
export const POD_TICKET_SOURCES = {
    [BLOG_KNOWLEDGE_PROJECT_CODE]: "bk",
    [DIGITAL_JINSHASAN_PROJECT_CODE]: "dj",
    [JAINIFIC_PROJECT_CODE]: "jainific",
    [PEOPLE_MANAGEMENT_PROJECT_CODE]: "pm",
};

/** Volunteers inactive in a Pod after this many days without a ticket assignment. */
export const INACTIVE_AFTER_DAYS = 90;

const latest = (...dates) => {
    const ts = dates.filter(Boolean).map((d) => new Date(d).getTime()).filter((n) => !Number.isNaN(n));
    return ts.length ? new Date(Math.max(...ts)).toISOString() : null;
};

function bkStage(t) {
    if (t.status === "Done & Approved" || t.status === "Closed & Forwarded") return "completed";
    if (t.status === "Done - Approval Pending") return "pending";
    if (!t.preparer_id) return "created";
    return "assigned"; // Pending / Changes Required with a preparer
}

function djStage(ticket, acts) {
    if (ticket.status === "Closed & Forwarded" || ticket.status === "Project Completed") return "completed";
    const required = acts.filter((a) => a.requirement_status === "Required");
    if (required.length > 0 && required.every((a) => a.workflow_status === "Done & Approved")) return "completed";
    if (ticket.status === "Ready for Final Check") return "pending";
    if (acts.some((a) => a.workflow_status === "Done - Approval Pending")) return "pending";
    if (acts.some((a) => a.preparer_id && a.requirement_status !== "Not Required")) return "assigned";
    return "created";
}

function jainificStage(t) {
    if (t.status === "completed") return "completed";
    if (!t.assignee_id) return "created";
    return "assigned";
}

/**
 * Fetches tickets across all Pods (optionally one Pod by project code).
 * Returns { tickets, assignments } where
 *  - tickets: normalised list (see fields below)
 *  - assignments: [{ volunteer_id, project_code, at }] — every ticket/activity a volunteer was
 *    assigned to, with the most recent activity timestamp (used for Active/Inactive).
 */
export async function fetchPodTickets({ projectCode = null } = {}) {
    const want = (code) => !projectCode || projectCode === code;

    const [bkRes, djtRes, djaRes, jnRes, projRes, pmtRes, pmaRes] = await Promise.all([
        want(BLOG_KNOWLEDGE_PROJECT_CODE)
            ? supabase.from("blog_knowledge_tickets").select("id, ticket_code, title, status, preparer_id, reviewer_id, submission_deadline, created_at, updated_at, submitted_at, approved_at, closed_at")
            : Promise.resolve({ data: [] }),
        want(DIGITAL_JINSHASAN_PROJECT_CODE)
            ? supabase.from("digital_jinshasan_tickets").select("id, ticket_code, title, status, created_at, updated_at, closed_at, completed_at")
            : Promise.resolve({ data: [] }),
        want(DIGITAL_JINSHASAN_PROJECT_CODE)
            ? supabase.from("digital_jinshasan_activities").select("id, ticket_id, activity_name, requirement_status, workflow_status, preparer_id, reviewer_id, submission_deadline, created_at, updated_at, submitted_at, approved_at")
            : Promise.resolve({ data: [] }),
        want(JAINIFIC_PROJECT_CODE)
            ? supabase.from("tasks").select("id, title, status, assignee_id, deadline, created_at, project:project_id(project_code)")
            : Promise.resolve({ data: [] }),
        supabase.from("projects").select("id, project_code, title"),
        want(PEOPLE_MANAGEMENT_PROJECT_CODE)
            ? supabase.from("pm_tickets").select("id, ticket_code, title, activity_type, activity_other, status, deadline, created_at, updated_at, closed_at")
            : Promise.resolve({ data: [] }),
        want(PEOPLE_MANAGEMENT_PROJECT_CODE)
            ? supabase.from("pm_ticket_assignees").select("id, ticket_id, volunteer_id, status, done_at, approved_at, created_at, updated_at")
            : Promise.resolve({ data: [] }),
    ]);

    for (const r of [bkRes, djtRes, djaRes, jnRes, projRes, pmtRes, pmaRes]) {
        if (r.error) throw r.error;
    }

    const projectByCode = Object.fromEntries((projRes.data || []).map((p) => [p.project_code, p]));
    const podName = (code) => projectByCode[code]?.title?.trim() || code;

    const tickets = [];
    const assignments = [];

    (bkRes.data || []).forEach((t) => {
        const at = latest(t.created_at, t.updated_at, t.submitted_at, t.approved_at);
        tickets.push({
            id: `bk-${t.id}`,
            source: "bk",
            pod_code: BLOG_KNOWLEDGE_PROJECT_CODE,
            pod_name: podName(BLOG_KNOWLEDGE_PROJECT_CODE),
            code: t.ticket_code,
            title: t.title,
            status_raw: t.status,
            stage: bkStage(t),
            assignee_ids: [t.preparer_id, t.reviewer_id].filter(Boolean),
            deadline: t.submission_deadline,
            created_at: t.created_at,
            last_activity_at: at,
        });
        [t.preparer_id, t.reviewer_id].filter(Boolean).forEach((vid) =>
            assignments.push({ volunteer_id: vid, project_code: BLOG_KNOWLEDGE_PROJECT_CODE, at })
        );
    });

    const actsByTicket = {};
    (djaRes.data || []).forEach((a) => {
        (actsByTicket[a.ticket_id] = actsByTicket[a.ticket_id] || []).push(a);
    });
    (djtRes.data || []).forEach((t) => {
        const acts = actsByTicket[t.id] || [];
        const assigneeIds = [...new Set(acts.flatMap((a) => [a.preparer_id, a.reviewer_id]).filter(Boolean))];
        const deadlines = acts.map((a) => a.submission_deadline).filter(Boolean).sort();
        tickets.push({
            id: `dj-${t.id}`,
            source: "dj",
            pod_code: DIGITAL_JINSHASAN_PROJECT_CODE,
            pod_name: podName(DIGITAL_JINSHASAN_PROJECT_CODE),
            code: t.ticket_code,
            title: t.title,
            status_raw: t.status,
            stage: djStage(t, acts),
            assignee_ids: assigneeIds,
            deadline: deadlines[0] || null,
            created_at: t.created_at,
            last_activity_at: latest(t.created_at, t.updated_at, ...acts.map((a) => a.updated_at)),
            activities: acts.length,
        });
        acts.forEach((a) => {
            const at = latest(a.created_at, a.updated_at, a.submitted_at, a.approved_at);
            [a.preparer_id, a.reviewer_id].filter(Boolean).forEach((vid) =>
                assignments.push({ volunteer_id: vid, project_code: DIGITAL_JINSHASAN_PROJECT_CODE, at })
            );
        });
    });

    (jnRes.data || [])
        .filter((t) => t.project?.project_code === JAINIFIC_PROJECT_CODE)
        .forEach((t) => {
            tickets.push({
                id: `jn-${t.id}`,
                source: "jainific",
                pod_code: JAINIFIC_PROJECT_CODE,
                pod_name: podName(JAINIFIC_PROJECT_CODE),
                code: null,
                title: t.title,
                status_raw: t.status,
                stage: jainificStage(t),
                assignee_ids: [t.assignee_id].filter(Boolean),
                deadline: t.deadline,
                created_at: t.created_at,
                last_activity_at: t.created_at,
            });
            if (t.assignee_id) {
                assignments.push({ volunteer_id: t.assignee_id, project_code: JAINIFIC_PROJECT_CODE, at: t.created_at });
            }
        });

    const pmAssigneesByTicket = {};
    (pmaRes.data || []).forEach((a) => {
        (pmAssigneesByTicket[a.ticket_id] = pmAssigneesByTicket[a.ticket_id] || []).push(a);
    });
    (pmtRes.data || []).forEach((t) => {
        const assignees = pmAssigneesByTicket[t.id] || [];
        tickets.push({
            id: `pm-${t.id}`,
            source: "pm",
            pod_code: PEOPLE_MANAGEMENT_PROJECT_CODE,
            pod_name: podName(PEOPLE_MANAGEMENT_PROJECT_CODE),
            code: t.ticket_code,
            title: `${t.title}${t.activity_type ? ` (${pmActivityLabel(t)})` : ""}`,
            status_raw: t.status,
            stage: pmTicketStage(t, assignees),
            assignee_ids: assignees.map((a) => a.volunteer_id),
            deadline: t.deadline,
            created_at: t.created_at,
            last_activity_at: latest(t.created_at, t.updated_at, ...assignees.map((a) => a.updated_at)),
        });
        assignees.forEach((a) =>
            assignments.push({
                volunteer_id: a.volunteer_id,
                project_code: PEOPLE_MANAGEMENT_PROJECT_CODE,
                at: latest(a.created_at, a.updated_at, a.done_at, a.approved_at),
            })
        );
    });

    tickets.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { tickets, assignments };
}

/** Counts per stage + total. */
export function summariseTickets(tickets = []) {
    const out = { total: tickets.length, created: 0, assigned: 0, pending: 0, completed: 0 };
    tickets.forEach((t) => {
        out[t.stage] = (out[t.stage] || 0) + 1;
    });
    return out;
}

/**
 * Pod volunteer status:
 *  - Active      : ticket assignment in this Pod within the last 90 days, or marked
 *                  "Connected" by the Pod Head within the last 90 days
 *  - New Joinee  : never assigned in this Pod and not yet connected
 *  - Inactive    : everything else (no assignment for 90+ days)
 */
export function computePodVolunteerStatus({ lastAssignmentAt, connectedAt, now = Date.now() }) {
    const cutoff = now - INACTIVE_AFTER_DAYS * 24 * 60 * 60 * 1000;
    const recent = (d) => d && new Date(d).getTime() >= cutoff;
    if (recent(lastAssignmentAt) || recent(connectedAt)) return "Active";
    if (!lastAssignmentAt && !connectedAt) return "New Joinee";
    return "Inactive";
}

export const POD_VOLUNTEER_STATUS_STYLES = {
    Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Inactive: "bg-gray-100 text-gray-600 border-gray-200",
    "New Joinee": "bg-blue-50 text-blue-700 border-blue-200",
};
