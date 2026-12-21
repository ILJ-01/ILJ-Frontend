import { supabase } from "@/lib/supabase";
import {
  PEOPLE_MANAGEMENT_PROJECT_ID,
  PM_FEEDBACK_CRITERIA,
  pmFeedbackAvg,
  pmActivityLabel,
} from "@/lib/peopleManagement";
import {
  BLOG_KNOWLEDGE_PROJECT_ID,
  FEEDBACK_CRITERIA as BK_FEEDBACK_CRITERIA,
} from "@/lib/blogPodUtils";
import {
  DIGITAL_JINSHASAN_PROJECT_ID,
  getFeedbackAverage as getDjFeedbackAvg,
} from "@/lib/digitalJinshasanUtils";

function sanitizeSpreadsheetCell(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) return `'${str}`;
  return str;
}

/**
 * Fetch all cross-pod contributions, timesheets, tasks, and ratings.
 * Pass `volunteerId` to scope queries efficiently for an individual profile view.
 */
export async function fetchCrossPodEvaluationData({ volunteerId = null } = {}) {
  const projQuery = supabase
    .from("projects")
    .select("id, project_code, title, status")
    .neq("status", "archived")
    .order("title", { ascending: true });

  const pvQuery = volunteerId
    ? supabase
        .from("project_volunteers")
        .select("project_id, volunteer_id, status")
        .eq("volunteer_id", volunteerId)
    : supabase
        .from("project_volunteers")
        .select("project_id, volunteer_id, status");

  const tsQuery = volunteerId
    ? supabase
        .from("timesheets")
        .select(
          "id, volunteer_id, project_id, role, hours, work_mode, description, status, date_worked"
        )
        .eq("volunteer_id", volunteerId)
        .order("date_worked", { ascending: false })
    : supabase
        .from("timesheets")
        .select(
          "id, volunteer_id, project_id, role, hours, work_mode, description, status, date_worked"
        )
        .order("date_worked", { ascending: false });

  const tasksQuery = volunteerId
    ? supabase
        .from("tasks")
        .select(
          "id, title, project_id, assignee_id, status, rating, feedback_comments, created_at"
        )
        .eq("assignee_id", volunteerId)
    : supabase
        .from("tasks")
        .select(
          "id, title, project_id, assignee_id, status, rating, feedback_comments, created_at"
        );

  const bkTicketsQuery = volunteerId
    ? supabase
        .from("blog_knowledge_tickets")
        .select("id, ticket_code, title, content_type, preparer_id, status, approved_at, created_at")
        .eq("preparer_id", volunteerId)
    : supabase
        .from("blog_knowledge_tickets")
        .select("id, ticket_code, title, content_type, preparer_id, status, approved_at, created_at");

  const bkFbQuery = volunteerId
    ? supabase
        .from("blog_knowledge_feedback")
        .select("*")
        .eq("volunteer_id", volunteerId)
    : supabase.from("blog_knowledge_feedback").select("*");

  const djTicketsQuery = supabase
    .from("digital_jinshasan_tickets")
    .select("id, ticket_code, title, status, created_at");

  const djActsQuery = volunteerId
    ? supabase
        .from("digital_jinshasan_activities")
        .select(
          "id, ticket_id, activity_key, activity_name, requirement_status, preparer_id, workflow_status, approved_at, created_at"
        )
        .eq("requirement_status", "Required")
        .eq("preparer_id", volunteerId)
    : supabase
        .from("digital_jinshasan_activities")
        .select(
          "id, ticket_id, activity_key, activity_name, requirement_status, preparer_id, workflow_status, approved_at, created_at"
        )
        .eq("requirement_status", "Required");

  const djFbQuery = volunteerId
    ? supabase
        .from("digital_jinshasan_feedback")
        .select("*")
        .eq("volunteer_id", volunteerId)
    : supabase.from("digital_jinshasan_feedback").select("*");

  const pmAssigneesQuery = volunteerId
    ? supabase
        .from("pm_ticket_assignees")
        .select("id, ticket_id, volunteer_id, status, ticket:ticket_id(ticket_code, title, activity_type, activity_other)")
        .eq("volunteer_id", volunteerId)
    : supabase
        .from("pm_ticket_assignees")
        .select("id, ticket_id, volunteer_id, status, ticket:ticket_id(ticket_code, title, activity_type, activity_other)");

  const pmFbQuery = volunteerId
    ? supabase.from("pm_ticket_feedback").select("*").eq("volunteer_id", volunteerId)
    : supabase.from("pm_ticket_feedback").select("*");

  const stcQuery = volunteerId
    ? supabase
        .from("spiritual_task_assignments")
        .select("volunteer_id, status")
        .eq("volunteer_id", volunteerId)
        .eq("status", "completed")
    : supabase
        .from("spiritual_task_assignments")
        .select("volunteer_id, status")
        .eq("status", "completed");

  const volQuery = volunteerId
    ? supabase
        .from("volunteers")
        .select("id, ilj_id, first_name, last_name, email, designation, rank, activity_status")
        .eq("id", volunteerId)
    : supabase
        .from("volunteers")
        .select("id, ilj_id, first_name, last_name, email, designation, rank, activity_status")
        .order("first_name", { ascending: true });

  const [
    volRes,
    projRes,
    pvRes,
    tsRes,
    tasksRes,
    bkTicketsRes,
    bkFbRes,
    djTicketsRes,
    djActsRes,
    djFbRes,
    stcRes,
    pmAssigneesRes,
    pmFbRes,
  ] = await Promise.all([
    volQuery,
    projQuery,
    pvQuery,
    tsQuery,
    tasksQuery,
    bkTicketsQuery,
    bkFbQuery,
    djTicketsQuery,
    djActsQuery,
    djFbQuery,
    stcQuery,
    pmAssigneesQuery,
    pmFbQuery,
  ]);

  return {
    volunteers: volRes.data || [],
    projects: projRes.data || [],
    projectVolunteers: pvRes.data || [],
    timesheets: tsRes.data || [],
    tasks: tasksRes.data || [],
    bkTickets: bkTicketsRes.data || [],
    bkFeedbacks: bkFbRes.data || [],
    djTickets: djTicketsRes.data || [],
    djActivities: djActsRes.data || [],
    djFeedbacks: djFbRes.data || [],
    stcAssignments: stcRes.data || [],
    pmAssignees: pmAssigneesRes.data || [],
    pmFeedbacks: pmFbRes.data || [],
  };
}

/**
 * Compute per-volunteer cross-pod evaluation summaries.
 */
export function computeVolunteerEvaluationSummaries({
  volunteers = [],
  projects = [],
  projectVolunteers = [],
  timesheets = [],
  tasks = [],
  bkTickets = [],
  bkFeedbacks = [],
  djTickets = [],
  djActivities = [],
  djFeedbacks = [],
  stcAssignments = [],
  pmAssignees = [],
  pmFeedbacks = [],
}) {
  const projectsMap = Object.fromEntries(projects.map((p) => [p.id, p]));
  const bkTicketsMap = Object.fromEntries(bkTickets.map((t) => [t.id, t]));
  const djTicketsMap = Object.fromEntries(djTickets.map((t) => [t.id, t]));

  const stcCounts = {};
  stcAssignments.forEach((s) => {
    if (s.status === "completed") {
      stcCounts[s.volunteer_id] = (stcCounts[s.volunteer_id] || 0) + 1;
    }
  });

  return volunteers.map((vol) => {
    const volId = vol.id;
    const name = `${vol.first_name || ""} ${vol.last_name || ""}`.trim();
    const podMap = new Map();

    const ensurePod = (projectId, fallbackCode = "", fallbackTitle = "") => {
      const key = projectId || fallbackTitle || "general";
      if (!podMap.has(key)) {
        const proj = projectsMap[projectId];
        podMap.set(key, {
          projectId: projectId || key,
          projectCode: proj?.project_code || fallbackCode || "",
          projectTitle: proj?.title || fallbackTitle || "General / Other",
          approvedHours: 0,
          loggedHours: 0,
          completedItemsCount: 0,
          totalItemsCount: 0,
          ratings: [],
        });
      }
      return podMap.get(key);
    };

    // 1. Project memberships
    projectVolunteers
      .filter((pv) => pv.volunteer_id === volId)
      .forEach((pv) => {
        if (pv.project_id) ensurePod(pv.project_id);
      });

    // 2. Timesheets
    const volTimesheets = timesheets.filter((ts) => ts.volunteer_id === volId);
    let totalApprovedHours = 0;
    let totalLoggedHours = 0;
    volTimesheets.forEach((ts) => {
      const hrs = Number(ts.hours) || 0;
      totalLoggedHours += hrs;
      const pod = ensurePod(ts.project_id, "", "General / Other");
      pod.loggedHours += hrs;
      if (ts.status === "approved") {
        totalApprovedHours += hrs;
        pod.approvedHours += hrs;
      }
    });

    const activityRatings = [];

    // 3. Tasks across all pods
    const volTasks = tasks.filter((t) => t.assignee_id === volId);
    let completedTasksCount = 0;
    volTasks.forEach((task) => {
      const pod = ensurePod(task.project_id, "", "General Task");
      pod.totalItemsCount += 1;
      if (task.status === "completed") {
        completedTasksCount += 1;
        pod.completedItemsCount += 1;
      }
      if (task.rating !== null && task.rating !== undefined && Number(task.rating) > 0) {
        const score = Number(task.rating);
        pod.ratings.push(score);
        activityRatings.push({
          id: `task-${task.id}`,
          sourcePod: pod.projectTitle,
          itemCode: pod.projectCode || "TASK",
          title: task.title,
          activityName: "Pod Task",
          rating: score,
          criteriaBreakdown: [],
          feedbackText: task.feedback_comments || "",
          date: task.created_at,
        });
      }
    });

    // 4. Blog & Knowledge Pod tickets & 5-star ratings
    const volBkTickets = bkTickets.filter((t) => t.preparer_id === volId);
    let completedBkCount = 0;
    volBkTickets.forEach((t) => {
      const pod = ensurePod(
        BLOG_KNOWLEDGE_PROJECT_ID,
        "PRJ-004",
        "Knowledge and Blogs"
      );
      pod.totalItemsCount += 1;
      const isDone =
        t.status === "Done & Approved" || t.status === "Closed & Forwarded";
      if (isDone) {
        completedBkCount += 1;
        pod.completedItemsCount += 1;
      }
    });

    bkFeedbacks
      .filter((fb) => fb.volunteer_id === volId)
      .forEach((fb) => {
        const pod = ensurePod(
          BLOG_KNOWLEDGE_PROJECT_ID,
          "PRJ-004",
          "Knowledge and Blogs"
        );
        const ticket = bkTicketsMap[fb.ticket_id];
        const avg = Number(
          (
            (Number(fb.quality_of_work || 0) +
              Number(fb.understanding_creativity || 0) +
              Number(fb.timeliness || 0) +
              Number(fb.ownership_responsibility || 0) +
              Number(fb.responsiveness_revisions || 0)) /
            5
          ).toFixed(1)
        );
        pod.ratings.push(avg);
        activityRatings.push({
          id: `bk-${fb.id}`,
          sourcePod: "Blog & Knowledge",
          itemCode: ticket?.ticket_code || "BK",
          title: ticket?.title || "Blog & Knowledge Ticket",
          activityName: ticket?.content_type || "Content",
          rating: avg,
          criteriaBreakdown: BK_FEEDBACK_CRITERIA.map((c) => ({
            key: c.key,
            label: c.label,
            score: fb[c.key],
          })),
          feedbackText: fb.additional_feedback || "",
          date: fb.created_at,
        });
      });

    // 5. Digital Jinshasan Pod activities & 5-star ratings
    const volDjActs = djActivities.filter((a) => a.preparer_id === volId);
    let completedDjCount = 0;
    volDjActs.forEach((act) => {
      const pod = ensurePod(
        DIGITAL_JINSHASAN_PROJECT_ID,
        "PRJ-001",
        "Digital Jinshasan"
      );
      pod.totalItemsCount += 1;
      if (act.workflow_status === "Done & Approved") {
        completedDjCount += 1;
        pod.completedItemsCount += 1;
      }
    });

    djFeedbacks
      .filter((fb) => fb.volunteer_id === volId)
      .forEach((fb) => {
        const pod = ensurePod(
          DIGITAL_JINSHASAN_PROJECT_ID,
          "PRJ-001",
          "Digital Jinshasan"
        );
        const ticket = djTicketsMap[fb.ticket_id];
        const avg = getDjFeedbackAvg(fb);
        if (avg !== null) {
          pod.ratings.push(avg);
          activityRatings.push({
            id: `dj-${fb.id}`,
            sourcePod: "Digital Jinshasan",
            itemCode: ticket?.ticket_code || "DJ",
            title: ticket?.title || "Digital Jinshasan Project",
            activityName:
              (Array.isArray(fb.criteria_breakdown) &&
                volDjActs.find((a) => a.id === fb.activity_id)?.activity_name) ||
              fb.activity_key,
            rating: avg,
            criteriaBreakdown: Array.isArray(fb.criteria_breakdown)
              ? fb.criteria_breakdown
              : [],
            feedbackText: fb.additional_feedback || "",
            date: fb.created_at,
          });
        }
      });

    // 6. People Management Pod tickets & 5-star ratings
    const volPmAssignees = pmAssignees.filter((a) => a.volunteer_id === volId);
    let completedPmCount = 0;
    volPmAssignees.forEach((a) => {
      const pod = ensurePod(PEOPLE_MANAGEMENT_PROJECT_ID, "PRJ-011", "People Management");
      pod.totalItemsCount += 1;
      if (a.status === "Done & Approved") {
        completedPmCount += 1;
        pod.completedItemsCount += 1;
      }
    });

    pmFeedbacks
      .filter((fb) => fb.volunteer_id === volId)
      .forEach((fb) => {
        const avg = pmFeedbackAvg(fb);
        if (avg === null) return;
        const pod = ensurePod(PEOPLE_MANAGEMENT_PROJECT_ID, "PRJ-011", "People Management");
        const assignment = volPmAssignees.find((a) => a.id === fb.assignee_id);
        const ticket = assignment?.ticket;
        pod.ratings.push(avg);
        activityRatings.push({
          id: `pm-${fb.id}`,
          sourcePod: "People Management",
          itemCode: ticket?.ticket_code || "PM",
          title: ticket?.title || "People Management Ticket",
          activityName: ticket ? pmActivityLabel(ticket) : "Activity",
          rating: avg,
          criteriaBreakdown: PM_FEEDBACK_CRITERIA.map((c) => ({ key: c.key, label: c.label, score: fb[c.key] })),
          feedbackText: fb.additional_feedback || "",
          date: fb.created_at,
        });
      });

    const podContributions = Array.from(podMap.values())
      .map((p) => ({
        ...p,
        approvedHours: Number(p.approvedHours.toFixed(1)),
        loggedHours: Number(p.loggedHours.toFixed(1)),
        avgRating:
          p.ratings.length > 0
            ? Number(
                (
                  p.ratings.reduce((sum, r) => sum + r, 0) / p.ratings.length
                ).toFixed(1)
              )
            : null,
      }))
      .sort(
        (a, b) =>
          b.approvedHours - a.approvedHours ||
          b.completedItemsCount - a.completedItemsCount ||
          a.projectTitle.localeCompare(b.projectTitle)
      );

    activityRatings.sort(
      (a, b) => new Date(b.date || 0) - new Date(a.date || 0)
    );

    const overallAvgRating =
      activityRatings.length > 0
        ? Number(
            (
              activityRatings.reduce((sum, r) => sum + r.rating, 0) /
              activityRatings.length
            ).toFixed(1)
          )
        : null;

    return {
      id: volId,
      ilj_id: vol.ilj_id || "—",
      name,
      email: vol.email || "",
      designation: vol.designation || "",
      rank: vol.rank || "Volunteer",
      activity_status: vol.activity_status || "Active",
      totalProjectsCount: podContributions.length,
      podContributions,
      totalApprovedHours: Number(totalApprovedHours.toFixed(1)),
      totalLoggedHours: Number(totalLoggedHours.toFixed(1)),
      completedActivitiesCount:
        completedTasksCount + completedBkCount + completedDjCount + completedPmCount,
      completedStcCount: stcCounts[volId] || 0,
      overallAvgRating,
      totalReviewsCount: activityRatings.length,
      activityRatings,
      historicalTimesheets: volTimesheets.map((ts) => ({
        ...ts,
        projectTitle: projectsMap[ts.project_id]?.title || "General / Other",
      })),
    };
  });
}

export async function exportVolunteerEvaluationsToExcel(summaries = []) {
  const XLSX = await import("xlsx");

  const summaryRows = summaries.map((s) => ({
    "ILJ ID": sanitizeSpreadsheetCell(s.ilj_id),
    "Volunteer Name": sanitizeSpreadsheetCell(s.name),
    Rank: sanitizeSpreadsheetCell(s.rank),
    Designation: sanitizeSpreadsheetCell(s.designation),
    "Total ILJ Pods": s.totalProjectsCount,
    "Completed Activities / Tasks": s.completedActivitiesCount,
    "STC Completed": s.completedStcCount,
    "Overall Avg Star Rating (/5)": s.overallAvgRating ?? "",
    "Total Reviews": s.totalReviewsCount,
    "Total Approved Hours": s.totalApprovedHours,
    "Total Logged Hours": s.totalLoggedHours,
    "Pod-wise Contributions": sanitizeSpreadsheetCell(
      s.podContributions
        .map(
          (p) =>
            `${p.projectTitle}: ${p.approvedHours}h, ${p.completedItemsCount}/${p.totalItemsCount} items${
              p.avgRating !== null ? `, ${p.avgRating}/5` : ""
            }`
        )
        .join(" | ")
    ),
  }));

  const ratingRows = [];
  summaries.forEach((s) => {
    s.activityRatings.forEach((r) => {
      ratingRows.push({
        "ILJ ID": sanitizeSpreadsheetCell(s.ilj_id),
        "Volunteer Name": sanitizeSpreadsheetCell(s.name),
        Pod: sanitizeSpreadsheetCell(r.sourcePod),
        "Ticket / Ref": sanitizeSpreadsheetCell(r.itemCode),
        "Project / Title": sanitizeSpreadsheetCell(r.title),
        Activity: sanitizeSpreadsheetCell(r.activityName),
        "Rating (/5)": r.rating,
        "Criteria Scores": sanitizeSpreadsheetCell(
          (r.criteriaBreakdown || [])
            .map((c) => `${c.label}: ${c.score}/5`)
            .join(", ")
        ),
        Feedback: sanitizeSpreadsheetCell(r.feedbackText),
        Date: r.date ? new Date(r.date).toLocaleDateString("en-IN") : "",
      });
    });
  });

  const wb = XLSX.utils.book_new();
  const sWs = XLSX.utils.json_to_sheet(summaryRows);
  sWs["!cols"] = [
    { wch: 12 },
    { wch: 24 },
    { wch: 20 },
    { wch: 18 },
    { wch: 15 },
    { wch: 24 },
    { wch: 14 },
    { wch: 24 },
    { wch: 14 },
    { wch: 20 },
    { wch: 18 },
    { wch: 52 },
  ];
  XLSX.utils.book_append_sheet(wb, sWs, "Overall Summary");

  const rWs = XLSX.utils.json_to_sheet(ratingRows);
  rWs["!cols"] = [
    { wch: 12 },
    { wch: 24 },
    { wch: 22 },
    { wch: 14 },
    { wch: 28 },
    { wch: 22 },
    { wch: 12 },
    { wch: 46 },
    { wch: 36 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, rWs, "Activity Ratings");

  const stamp = new Date().toISOString().split("T")[0];
  XLSX.writeFile(wb, `ILJ_Volunteer_Evaluation_${stamp}.xlsx`);
}
