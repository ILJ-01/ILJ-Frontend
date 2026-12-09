import { formatWhatsAppPhone } from "@/lib/questionUtils";

export const DIGITAL_JINSHASAN_PROJECT_CODE = "PRJ-001";
export const DIGITAL_JINSHASAN_PROJECT_ID = "deed7a1e-10f7-4f6a-906a-aac54bb1f619";

export const REQUIREMENT_STATUSES = [
  "Required",
  "Not Required",
  "To Be Decided",
];

export const ACTIVITY_WORKFLOW_STATUSES = [
  "Not Assigned",
  "Pending",
  "Done - Approval Pending",
  "Changes Required",
  "Done & Approved",
];

export const TICKET_STATUSES = [
  "In Progress",
  "Ready for Final Check",
  "Closed & Forwarded",
  "Project Completed",
];

/**
 * Six activities covered by the Digital Jinshasan Pod Ticket Management System,
 * each with its own exact 5-star evaluation criteria.
 */
export const DIGITAL_JINSHASAN_ACTIVITIES = [
  {
    key: "voiceover",
    name: "Voiceover",
    criteria: [
      {
        key: "voice_clarity",
        label: "Voice Clarity",
        question: "Was the recording clear and understandable?",
      },
      {
        key: "pronunciation",
        label: "Pronunciation",
        question: "Were the words pronounced correctly?",
      },
      {
        key: "tone_expression",
        label: "Tone & Expression",
        question: "Was the delivery appropriate for the message?",
      },
      {
        key: "pace_fluency",
        label: "Pace & Fluency",
        question: "Was the speed and flow suitable?",
      },
      {
        key: "timely_delivery_ownership",
        label: "Timely Delivery & Ownership",
        question:
          "Was the recording submitted within the deadline without repeated reminders or follow-ups?",
      },
    ],
  },
  {
    key: "on_camera_performance",
    name: "On-camera Performance",
    criteria: [
      {
        key: "confidence",
        label: "Confidence",
        question: "How confidently did the volunteer present?",
      },
      {
        key: "expression",
        label: "Expression",
        question: "Were facial expressions and emotions conveyed effectively?",
      },
      {
        key: "delivery",
        label: "Delivery",
        question: "Was the script delivered naturally?",
      },
      {
        key: "clarity",
        label: "Clarity",
        question: "Was the message communicated clearly?",
      },
      {
        key: "timely_delivery_ownership",
        label: "Timely Delivery & Ownership",
        question:
          "Was the performance completed within the deadline without repeated reminders or follow-ups?",
      },
    ],
  },
  {
    key: "shooting_videography",
    name: "Shooting / Videography",
    criteria: [
      {
        key: "framing_composition",
        label: "Framing & Composition",
        question: "Were the shots framed effectively?",
      },
      {
        key: "camera_stability",
        label: "Camera Stability",
        question: "Were the shots stable?",
      },
      {
        key: "lighting",
        label: "Lighting",
        question: "Was the lighting appropriate?",
      },
      {
        key: "visual_quality",
        label: "Visual Quality",
        question: "Were the visuals clear and sharp?",
      },
      {
        key: "timely_delivery_ownership",
        label: "Timely Delivery & Ownership",
        question:
          "Was the footage captured and submitted within the deadline without repeated reminders or follow-ups?",
      },
    ],
  },
  {
    key: "photography",
    name: "Photography",
    criteria: [
      {
        key: "composition",
        label: "Composition",
        question: "Were the photographs well-composed?",
      },
      {
        key: "focus_clarity",
        label: "Focus & Clarity",
        question: "Were the images sharp and properly focused?",
      },
      {
        key: "lighting_exposure",
        label: "Lighting & Exposure",
        question: "Was the lighting appropriate?",
      },
      {
        key: "creativity_relevance",
        label: "Creativity & Relevance",
        question:
          "Did the photographs capture interesting perspectives and meet the project requirements?",
      },
      {
        key: "timely_delivery_ownership",
        label: "Timely Delivery & Ownership",
        question:
          "Were the photographs submitted within the deadline without repeated reminders or follow-ups?",
      },
    ],
  },
  {
    key: "ai_image_creation",
    name: "AI Image Creation",
    criteria: [
      {
        key: "prompt_understanding",
        label: "Prompt Understanding",
        question: "Were the instructions understood correctly?",
      },
      {
        key: "relevance",
        label: "Relevance",
        question: "Were the generated images relevant to the concept?",
      },
      {
        key: "visual_quality",
        label: "Visual Quality",
        question: "Were the images visually appealing?",
      },
      {
        key: "creativity_refinement",
        label: "Creativity & Refinement",
        question: "Were the visuals creative and refined with attention to detail?",
      },
      {
        key: "timely_delivery_ownership",
        label: "Timely Delivery & Ownership",
        question:
          "Were the images completed within the deadline without repeated reminders or follow-ups?",
      },
    ],
  },
  {
    key: "reel_video_editing",
    name: "Reel / Video Editing",
    criteria: [
      {
        key: "storytelling_flow",
        label: "Storytelling & Flow",
        question: "Did the editing communicate the intended message?",
      },
      {
        key: "pacing_transitions",
        label: "Pacing & Transitions",
        question: "Were the cuts and transitions smooth?",
      },
      {
        key: "audio_synchronisation",
        label: "Audio Synchronisation",
        question: "Were the audio elements properly synchronised?",
      },
      {
        key: "visual_presentation",
        label: "Visual Presentation",
        question: "Were text, graphics and effects presented effectively?",
      },
      {
        key: "timely_delivery_ownership",
        label: "Timely Delivery & Ownership",
        question:
          "Was the edited video submitted within the deadline without repeated reminders or follow-ups?",
      },
    ],
  },
];

export const ACTIVITY_BY_KEY = Object.fromEntries(
  DIGITAL_JINSHASAN_ACTIVITIES.map((a) => [a.key, a])
);

function getAppOrigin() {
  return typeof window !== "undefined" && window.location.origin
    ? window.location.origin
    : "https://www.ilovejinshasan.org";
}

export function getDigitalTicketUrl(ticketId) {
  return `${getAppOrigin()}/digital-jinshasan?ticket=${encodeURIComponent(ticketId)}`;
}

export function getActivityTimesheetUrl({ ticketCode, activityName }) {
  const params = new URLSearchParams({
    projectId: DIGITAL_JINSHASAN_PROJECT_ID,
  });
  if (ticketCode) params.set("ticket", ticketCode);
  if (activityName) params.set("activity", activityName);
  return `${getAppOrigin()}/dashboard/timesheet?${params.toString()}`;
}

function buildWaMeUrl(phone, message) {
  const cleanPhone = formatWhatsAppPhone(phone);
  if (!cleanPhone) return "";
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function formatDateShort(dateStr) {
  if (!dateStr) return "N/A";
  try {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(dateStr);
  }
}

export function isActivityOverdue(activity) {
  if (!activity || activity.requirement_status !== "Required") return false;
  if (
    activity.workflow_status === "Done & Approved" ||
    activity.workflow_status === "Not Assigned"
  ) {
    return false;
  }
  const now = new Date();
  if (
    activity.workflow_status === "Done - Approval Pending" &&
    activity.review_deadline
  ) {
    return new Date(activity.review_deadline) < now;
  }
  if (activity.submission_deadline) {
    return new Date(activity.submission_deadline) < now;
  }
  return false;
}

export function isActivityDeadlineUpcoming(activity) {
  if (!activity || activity.requirement_status !== "Required") return false;
  if (
    activity.workflow_status === "Done & Approved" ||
    activity.workflow_status === "Not Assigned"
  ) {
    return false;
  }
  const rawTarget =
    activity.workflow_status === "Done - Approval Pending" &&
    activity.review_deadline
      ? activity.review_deadline
      : activity.submission_deadline;
  if (!rawTarget) return false;
  const diffHours = (new Date(rawTarget) - new Date()) / (1000 * 60 * 60);
  return diffHours >= 0 && diffHours <= 48;
}

/**
 * Derive current overall status for a Digital Jinshasan ticket based on its activities.
 */
export function computeOverallTicketStatus(ticket, activities = []) {
  if (
    ticket?.status === "Closed & Forwarded" ||
    ticket?.status === "Project Completed"
  ) {
    return ticket.status;
  }
  const required = activities.filter(
    (a) => a.requirement_status === "Required"
  );
  const tbd = activities.filter(
    (a) => a.requirement_status === "To Be Decided"
  );
  if (
    required.length > 0 &&
    tbd.length === 0 &&
    required.every((a) => a.workflow_status === "Done & Approved")
  ) {
    return "Ready for Final Check";
  }
  return "In Progress";
}

export function getFeedbackAverage(feedback) {
  if (!feedback) return null;
  const total =
    Number(feedback.criterion_1 || 0) +
    Number(feedback.criterion_2 || 0) +
    Number(feedback.criterion_3 || 0) +
    Number(feedback.criterion_4 || 0) +
    Number(feedback.criterion_5 || 0);
  return Number((total / 5).toFixed(1));
}

/**
 * 1. New activity assignment -> Preparer
 */
export function generateActivityAssignedWhatsAppLink({
  phone,
  preparerName,
  ticketCode,
  title,
  topicDescription,
  activityName,
  reviewerName,
  deadline,
  instructions,
  docLink,
  ticketUrl,
}) {
  const greetingName = preparerName ? preparerName.trim() : "Volunteer";
  const overviewLine = topicDescription?.trim()
    ? `\nOverview: ${topicDescription.trim()}`
    : "";
  const instrLine = instructions?.trim()
    ? `\nInstructions: ${instructions.trim()}`
    : "";
  const message = `Jai Jinendra ${greetingName},

A Digital Jinshasan Pod activity has been assigned to you on I Love Jinshasan.

Ticket: ${ticketCode || ""} - ${title}
Activity: ${activityName}
Assigned Reviewer: ${reviewerName || "Pod Head"}
Submission Deadline: ${formatDateShort(deadline)}${overviewLine}${instrLine}${
    docLink ? `\nGoogle Drive Folder: ${docLink}` : ""
  }

View your activity on the dashboard:
${ticketUrl}

Warm regards,
I Love Jinshasan Team`;

  return buildWaMeUrl(phone, message);
}

/**
 * 2. Upcoming / overdue deadline reminder -> Preparer or Reviewer
 */
export function generateActivityDeadlineWhatsAppLink({
  phone,
  volunteerName,
  ticketCode,
  title,
  activityName,
  deadline,
  isOverdue,
  isReviewDeadline,
  docLink,
  ticketUrl,
}) {
  const greetingName = volunteerName ? volunteerName.trim() : "Volunteer";
  const kind = isReviewDeadline ? "review" : "submission";
  const statusLine = isOverdue
    ? `This is a reminder that the ${kind} deadline for the following Digital Jinshasan activity has passed (Overdue):`
    : `This is a reminder about an upcoming ${kind} deadline for your Digital Jinshasan activity:`;

  const message = `Jai Jinendra ${greetingName},

${statusLine}

Ticket: ${ticketCode || ""} - ${title}
Activity: ${activityName}
Deadline: ${formatDateShort(deadline)}${
    docLink ? `\nGoogle Drive Folder: ${docLink}` : ""
  }

Please check and update the activity here:
${ticketUrl}

Warm regards,
I Love Jinshasan Team`;

  return buildWaMeUrl(phone, message);
}

/**
 * 3. Work submitted for review -> Reviewer
 */
export function generateActivitySubmittedWhatsAppLink({
  phone,
  reviewerName,
  preparerName,
  ticketCode,
  title,
  activityName,
  reviewDeadline,
  docLink,
  ticketUrl,
}) {
  const greetingName = reviewerName ? reviewerName.trim() : "Reviewer";
  const message = `Jai Jinendra ${greetingName},

Work for "${activityName}" under "${title}" (${ticketCode || ""}) has been marked as done and is ready for your review.${
    reviewDeadline ? `\nReview Deadline: ${formatDateShort(reviewDeadline)}` : ""
  }${docLink ? `\nGoogle Drive Folder: ${docLink}` : ""}

Review the submission on your dashboard:
${ticketUrl}

Warm regards,
${preparerName || "Preparer"}`;

  return buildWaMeUrl(phone, message);
}

/**
 * 4. Changes requested -> Preparer (reviewer shares detailed feedback personally on WhatsApp)
 */
export function generateActivityChangesWhatsAppLink({
  phone,
  preparerName,
  reviewerName,
  ticketCode,
  title,
  activityName,
  docLink,
  ticketUrl,
}) {
  const greetingName = preparerName ? preparerName.trim() : "Volunteer";
  const message = `Jai Jinendra ${greetingName},

Changes have been requested for your "${activityName}" submission on "${title}" (${ticketCode || ""}).${
    docLink ? `\nGoogle Drive Folder: ${docLink}` : ""
  }

Please find the required changes below / let's discuss here on WhatsApp, and resubmit through the ticket once updated:
${ticketUrl}

Warm regards,
${reviewerName || "Reviewer"}`;

  return buildWaMeUrl(phone, message);
}

/**
 * 5. Activity approved -> Preparer (with direct ticket-specific timesheet link)
 */
export function generateActivityApprovedWhatsAppLink({
  phone,
  preparerName,
  ticketCode,
  title,
  activityName,
  timesheetUrl,
  ticketUrl,
}) {
  const greetingName = preparerName ? preparerName.trim() : "Volunteer";
  const message = `Jai Jinendra ${greetingName},

Your "${activityName}" work for "${title}" (${ticketCode || ""}) has been approved! Your preparation responsibility for this activity is complete.

Please log your hours in the ticket-specific timesheet using the link below:
${timesheetUrl}

View ticket details:
${ticketUrl}

Warm regards,
I Love Jinshasan Team`;

  return buildWaMeUrl(phone, message);
}

/**
 * 6. Digital Jinshasan Pod stage closed and forwarded -> Next Pod Head
 */
export function generateDjHandoverWhatsAppLink({
  phone,
  nextPodHeadName,
  nextPodTitle,
  ticketCode,
  title,
  docLink,
  ticketUrl,
}) {
  const greetingName = nextPodHeadName ? nextPodHeadName.trim() : "Pod Head";
  const message = `Jai Jinendra ${greetingName},

A Digital Jinshasan Pod ticket has passed Final Quality Check and been forwarded to ${
    nextPodTitle || "your pod"
  } for the next stage.

Ticket: ${ticketCode || ""} - ${title}${
    docLink ? `\nGoogle Drive Folder: ${docLink}` : ""
  }

View ticket details here:
${ticketUrl}

Warm regards,
I Love Jinshasan Team`;

  return buildWaMeUrl(phone, message);
}

function sanitizeSpreadsheetText(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function formatDateTimeForExcel(dateStr) {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(dateStr);
  }
}

/**
 * Export Digital Jinshasan tickets and per-activity details into a 2-sheet Excel workbook.
 */
export async function exportDigitalJinshasanTicketsToExcel({
  tickets,
  activitiesByTicket = {},
  feedbacksByActivity = {},
  volunteersMap = {},
}) {
  const XLSX = await import("xlsx");

  const getVolLabel = (id) => {
    const v = volunteersMap[id];
    if (!v) return "Unassigned";
    const name = `${v.first_name || ""} ${v.last_name || ""}`.trim();
    return v.ilj_id ? `${name} (${v.ilj_id})` : name || "Unassigned";
  };

  const overviewRows = [];
  const activityRows = [];

  tickets.forEach((ticket) => {
    const acts = activitiesByTicket[ticket.id] || [];
    const reqActs = acts.filter((a) => a.requirement_status === "Required");
    const approvedCount = reqActs.filter(
      (a) => a.workflow_status === "Done & Approved"
    ).length;
    const overdueCount = reqActs.filter(isActivityOverdue).length;
    const effectiveStatus = computeOverallTicketStatus(ticket, acts);
    const linkedPods = Array.isArray(ticket.pods_linked) ? ticket.pods_linked : [];
    const currentPod = linkedPods[ticket.current_pod_index || 0];
    const podsSequence = linkedPods
      .map(
        (pod, idx) =>
          `${idx + 1}. ${pod.project_title} (${pod.status || "pending"})`
      )
      .join(" -> ");

    overviewRows.push({
      "Ticket Code": sanitizeSpreadsheetText(ticket.ticket_code || ""),
      "Project / Reel Title": sanitizeSpreadsheetText(ticket.title || ""),
      "Topic Description": sanitizeSpreadsheetText(
        ticket.topic_description || ""
      ),
      "Source Ticket": sanitizeSpreadsheetText(ticket.source_ticket_code || ""),
      "Overall Status": sanitizeSpreadsheetText(effectiveStatus),
      "Required Activities": reqActs.length,
      "Approved Activities": approvedCount,
      "Overdue Activities": overdueCount,
      "Activities Breakdown": sanitizeSpreadsheetText(
        reqActs
          .map((a) => `${a.activity_name}: ${a.workflow_status}`)
          .join(" | ")
      ),
      "Google Drive Folder Link": sanitizeSpreadsheetText(ticket.doc_link || ""),
      "General Instructions": sanitizeSpreadsheetText(ticket.instructions || ""),
      "Current Pod": sanitizeSpreadsheetText(currentPod?.project_title || ""),
      "Linked Pods Sequence": sanitizeSpreadsheetText(podsSequence),
      "Final QC Notes": sanitizeSpreadsheetText(ticket.final_qc_notes || ""),
      "Handover Notes": sanitizeSpreadsheetText(ticket.handover_notes || ""),
      "Closed / Forwarded At": formatDateTimeForExcel(ticket.closed_at),
      "Project Completed At": formatDateTimeForExcel(ticket.completed_at),
      "Ticket Link": getDigitalTicketUrl(ticket.id),
      "Created At": formatDateTimeForExcel(ticket.created_at),
    });

    acts.forEach((act) => {
      const fb = feedbacksByActivity[act.id];
      const avg = getFeedbackAverage(fb);
      const criteriaDefs = ACTIVITY_BY_KEY[act.activity_key]?.criteria || [];
      activityRows.push({
        "Ticket Code": sanitizeSpreadsheetText(ticket.ticket_code || ""),
        "Project / Reel Title": sanitizeSpreadsheetText(ticket.title || ""),
        "Activity Name": sanitizeSpreadsheetText(act.activity_name || ""),
        "Requirement Status": sanitizeSpreadsheetText(
          act.requirement_status || ""
        ),
        "Workflow Status": sanitizeSpreadsheetText(act.workflow_status || ""),
        Overdue: isActivityOverdue(act) ? "Yes" : "No",
        Preparer: sanitizeSpreadsheetText(
          act.preparer_id ? getVolLabel(act.preparer_id) : "Unassigned"
        ),
        Reviewer: sanitizeSpreadsheetText(
          act.reviewer_id ? getVolLabel(act.reviewer_id) : "Unassigned"
        ),
        "Submission Deadline": act.submission_deadline
          ? formatDateShort(act.submission_deadline)
          : "",
        "10-Day Review Deadline": act.review_deadline
          ? formatDateShort(act.review_deadline)
          : act.requirement_status === "Required"
          ? "Starts on initial submission"
          : "",
        "Initial Submitted At": formatDateTimeForExcel(act.submitted_at),
        "Last Resubmitted At": formatDateTimeForExcel(act.resubmitted_at),
        "Approved At": formatDateTimeForExcel(act.approved_at),
        "Activity Instructions": sanitizeSpreadsheetText(act.instructions || ""),
        "Google Drive Folder Link": sanitizeSpreadsheetText(
          ticket.doc_link || ""
        ),
        "Avg Rating (/5)": avg ?? "",
        "Criterion 1": criteriaDefs[0]
          ? `${criteriaDefs[0].label}: ${fb?.criterion_1 ?? "-"}`
          : fb?.criterion_1 ?? "",
        "Criterion 2": criteriaDefs[1]
          ? `${criteriaDefs[1].label}: ${fb?.criterion_2 ?? "-"}`
          : fb?.criterion_2 ?? "",
        "Criterion 3": criteriaDefs[2]
          ? `${criteriaDefs[2].label}: ${fb?.criterion_3 ?? "-"}`
          : fb?.criterion_3 ?? "",
        "Criterion 4": criteriaDefs[3]
          ? `${criteriaDefs[3].label}: ${fb?.criterion_4 ?? "-"}`
          : fb?.criterion_4 ?? "",
        "Criterion 5": criteriaDefs[4]
          ? `${criteriaDefs[4].label}: ${fb?.criterion_5 ?? "-"}`
          : fb?.criterion_5 ?? "",
        "Reviewer Feedback": sanitizeSpreadsheetText(
          fb?.additional_feedback || ""
        ),
      });
    });
  });

  const wb = XLSX.utils.book_new();

  const overviewWs = XLSX.utils.json_to_sheet(overviewRows);
  overviewWs["!cols"] = [
    { wch: 12 },
    { wch: 30 },
    { wch: 40 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 48 },
    { wch: 40 },
    { wch: 36 },
    { wch: 22 },
    { wch: 40 },
    { wch: 32 },
    { wch: 32 },
    { wch: 20 },
    { wch: 20 },
    { wch: 42 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, overviewWs, "Tickets Overview");

  const activityWs = XLSX.utils.json_to_sheet(activityRows);
  activityWs["!cols"] = [
    { wch: 12 },
    { wch: 28 },
    { wch: 24 },
    { wch: 18 },
    { wch: 24 },
    { wch: 10 },
    { wch: 26 },
    { wch: 26 },
    { wch: 18 },
    { wch: 24 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 34 },
    { wch: 40 },
    { wch: 15 },
    { wch: 28 },
    { wch: 28 },
    { wch: 28 },
    { wch: 28 },
    { wch: 32 },
    { wch: 34 },
  ];
  XLSX.utils.book_append_sheet(wb, activityWs, "Activity Details");

  const dateStamp = new Date().toISOString().split("T")[0];
  XLSX.writeFile(wb, `Digital_Jinshasan_Tickets_${dateStamp}.xlsx`);
}

/**
 * Export volunteer contribution summary records to Excel.
 */
export async function exportVolunteerContributionsToExcel(summaries = []) {
  const XLSX = await import("xlsx");
  const rows = summaries.map((s) => ({
    "ILJ ID": sanitizeSpreadsheetText(s.ilj_id || ""),
    "Volunteer Name": sanitizeSpreadsheetText(s.name || ""),
    "Projects Involved": s.projectsCount,
    "Activities Completed": s.completedActivitiesCount,
    "Active / Pending Activities": s.pendingActivitiesCount,
    "Average Rating (/5)": s.avgRating ?? "",
    "Digital Jinshasan Hours": s.djHours,
    "Total Approved Org Hours": s.totalApprovedHours,
    "Total Logged Hours (All Statuses)": s.totalAllHours,
    "Pod-wise Hours Breakdown": sanitizeSpreadsheetText(s.podBreakdownText || ""),
    "Activity-wise Ratings": sanitizeSpreadsheetText(s.activityRatingsText || ""),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 12 },
    { wch: 26 },
    { wch: 16 },
    { wch: 20 },
    { wch: 22 },
    { wch: 18 },
    { wch: 22 },
    { wch: 24 },
    { wch: 28 },
    { wch: 44 },
    { wch: 48 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Volunteer Contributions");
  const dateStamp = new Date().toISOString().split("T")[0];
  XLSX.writeFile(
    wb,
    `Digital_Jinshasan_Volunteer_Contributions_${dateStamp}.xlsx`
  );
}
