import { formatWhatsAppPhone } from "@/lib/questionUtils";

export const BLOG_KNOWLEDGE_PROJECT_CODE = "PRJ-004";
export const BLOG_KNOWLEDGE_PROJECT_ID = "1736f19b-b817-4bc5-888b-a412f464e03a";

export const CONTENT_TYPES = ["Blog", "Article", "Short Video", "Long Video"];

export const TICKET_STATUSES = [
  "Pending",
  "Done - Approval Pending",
  "Changes Required",
  "Done & Approved",
  "Closed & Forwarded",
];

export const FEEDBACK_CRITERIA = [
  {
    key: "quality_of_work",
    label: "Quality of Work",
    question:
      "How would you rate the overall quality, accuracy and standard of the work submitted?",
  },
  {
    key: "understanding_creativity",
    label: "Understanding & Creativity",
    question:
      "How well did the volunteer understand the requirement and contribute meaningful ideas?",
  },
  {
    key: "timeliness",
    label: "Timeliness",
    question:
      "How would you rate the volunteer's time management and adherence to deadlines?",
  },
  {
    key: "ownership_responsibility",
    label: "Ownership & Responsibility",
    question:
      "How responsibly and independently did the volunteer handle the assigned work?",
  },
  {
    key: "responsiveness_revisions",
    label: "Responsiveness & Revisions",
    question:
      "How effectively did the volunteer respond to feedback and incorporate the required changes?",
  },
];

function getAppOrigin() {
  return typeof window !== "undefined" && window.location.origin
    ? window.location.origin
    : "https://www.ilovejinshasan.org";
}

export function getBlogTicketUrl(ticketId) {
  return `${getAppOrigin()}/blog-knowledge?ticket=${encodeURIComponent(ticketId)}`;
}

export function getTimesheetUrl() {
  return `${getAppOrigin()}/dashboard/timesheet`;
}

function buildWaMeUrl(phone, message) {
  const cleanPhone = formatWhatsAppPhone(phone);
  if (!cleanPhone) return "";
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

function formatDeadlineText(dateStr) {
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

/**
 * 1. Trigger: New ticket assigned -> Notification to: Preparer
 */
export function generateNewTicketWhatsAppLink({
  phone,
  preparerName,
  ticketCode,
  title,
  topicDescription,
  contentType,
  deadline,
  docLink,
  ticketUrl,
}) {
  const greetingName = preparerName ? preparerName.trim() : "Volunteer";
  const overviewLine = topicDescription?.trim()
    ? `\nTopic Overview: ${topicDescription.trim()}`
    : "";
  const message = `Jai Jinendra ${greetingName},

A new Blog & Knowledge Pod ticket has been assigned to you on I Love Jinshasan.

Ticket: ${ticketCode || ""} - ${title}
Content Type: ${contentType}
Submission Deadline: ${formatDeadlineText(deadline)}${overviewLine}${docLink ? `\nGoogle Drive Folder: ${docLink}` : ""}

View your ticket on the dashboard:
${ticketUrl}

Warm regards,
I Love Jinshasan Team`;

  return buildWaMeUrl(phone, message);
}

/**
 * 2. Trigger: Upcoming / overdue deadline -> Notification to: Assigned volunteer
 */
export function generateDeadlineWhatsAppLink({
  phone,
  volunteerName,
  ticketCode,
  title,
  deadline,
  isOverdue,
  docLink,
  ticketUrl,
}) {
  const greetingName = volunteerName ? volunteerName.trim() : "Volunteer";
  const statusLine = isOverdue
    ? "This is a reminder that the deadline for the following ticket has passed (Overdue):"
    : "This is a reminder about an upcoming deadline for your assigned ticket:";

  const message = `Jai Jinendra ${greetingName},

${statusLine}

Ticket: ${ticketCode || ""} - ${title}
Deadline: ${formatDeadlineText(deadline)}${docLink ? `\nGoogle Drive Folder: ${docLink}` : ""}

Please check and update the ticket here:
${ticketUrl}

Warm regards,
I Love Jinshasan Team`;

  return buildWaMeUrl(phone, message);
}

/**
 * 3. Trigger: First cut submitted -> Notification to: Reviewer
 */
export function generateFirstCutWhatsAppLink({
  phone,
  reviewerName,
  preparerName,
  ticketCode,
  title,
  reviewDeadline,
  docLink,
  ticketUrl,
}) {
  const greetingName = reviewerName ? reviewerName.trim() : "Reviewer";
  const message = `Jai Jinendra ${greetingName},

The first cut for "${title}" (${ticketCode || ""}) has been marked as done and is ready for your review.${reviewDeadline ? `\nReview Deadline: ${formatDeadlineText(reviewDeadline)}` : ""}${docLink ? `\nGoogle Drive Folder: ${docLink}` : ""}

Review the submission on your dashboard:
${ticketUrl}

Warm regards,
${preparerName}`;

  return buildWaMeUrl(phone, message);
}

/**
 * 4. Trigger: Preparer's work approved -> Notification to: Preparer (with timesheet link)
 */
export function generateApprovedWhatsAppLink({
  phone,
  preparerName,
  ticketCode,
  title,
  timesheetUrl,
  ticketUrl,
}) {
  const greetingName = preparerName ? preparerName.trim() : "Volunteer";
  const message = `Jai Jinendra ${greetingName},

    Your work on "${title}"(${ticketCode || ""}) has been approved! Thank you for your seva.

Please log your hours in the timesheet using the link below:
  ${timesheetUrl}

View ticket details:
${ticketUrl}

Warm regards,
  I Love Jinshasan Team`;

  return buildWaMeUrl(phone, message);
}

/**
 * 5. Trigger: Current pod ticket closed and forwarded -> Notification to: Next Pod Head
 */
export function generateHandoverWhatsAppLink({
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

A Blog & Knowledge Pod ticket has been finalised and forwarded to ${nextPodTitle || "your pod"} for the next stage.

  Ticket: ${ticketCode || ""} - ${title}${docLink ? `\nFinal Google Drive Folder: ${docLink}` : ""}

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
 * Export Blog & Knowledge Pod tickets along with all metadata and 5-star review ratings to an .xlsx workbook.
 */
export async function exportBlogTicketsToExcel({
  tickets,
  feedbacksByTicket = {},
  volunteersMap = {},
  isTicketOverdue,
}) {
  const XLSX = await import("xlsx");

  const getVolLabel = (id) => {
    const v = volunteersMap[id];
    if (!v) return "Unassigned";
    const name = `${v.first_name || ""} ${v.last_name || ""}`.trim();
    return v.ilj_id ? `${name} (${v.ilj_id})` : name || "Unassigned";
  };

  const rows = tickets.map((ticket) => {
    const feedback = feedbacksByTicket[ticket.id];
    const linkedPods = Array.isArray(ticket.pods_linked) ? ticket.pods_linked : [];
    const currentPod = linkedPods[ticket.current_pod_index || 0];
    const podsSequence = linkedPods
      .map((pod, idx) => `${idx + 1}. ${pod.project_title} (${pod.status || "pending"})`)
      .join(" -> ");

    const avgRating = feedback
      ? Number(
          (
            (feedback.quality_of_work +
              feedback.understanding_creativity +
              feedback.timeliness +
              feedback.ownership_responsibility +
              feedback.responsiveness_revisions) /
            5
          ).toFixed(1)
        )
      : "";

    return {
      "Ticket Code": sanitizeSpreadsheetText(ticket.ticket_code || ""),
      "Topic / Title": sanitizeSpreadsheetText(ticket.title || ""),
      "Topic Description": sanitizeSpreadsheetText(ticket.topic_description || ""),
      "Content Type": sanitizeSpreadsheetText(ticket.content_type || ""),
      Status: sanitizeSpreadsheetText(ticket.status || ""),
      Overdue: isTicketOverdue?.(ticket) ? "Yes" : "No",
      Preparer: sanitizeSpreadsheetText(getVolLabel(ticket.preparer_id)),
      Reviewer: sanitizeSpreadsheetText(getVolLabel(ticket.reviewer_id)),
      "Submission Deadline": formatDeadlineText(ticket.submission_deadline),
      "Review Deadline": ticket.review_deadline
        ? formatDeadlineText(ticket.review_deadline)
        : "Starts on submission",
      "Google Drive Folder Link": sanitizeSpreadsheetText(ticket.doc_link || ""),
      "Current Pod": sanitizeSpreadsheetText(currentPod?.project_title || ""),
      "Linked Pods Sequence": sanitizeSpreadsheetText(podsSequence),
      "Submitted At": formatDateTimeForExcel(ticket.submitted_at),
      "Approved At": formatDateTimeForExcel(ticket.approved_at),
      "Closed / Forwarded At": formatDateTimeForExcel(ticket.closed_at),
      "Handover Notes": sanitizeSpreadsheetText(ticket.handover_notes || ""),
      "Avg Rating (/5)": avgRating,
      "Quality of Work (/5)": feedback?.quality_of_work ?? "",
      "Understanding & Creativity (/5)": feedback?.understanding_creativity ?? "",
      "Timeliness (/5)": feedback?.timeliness ?? "",
      "Ownership & Responsibility (/5)": feedback?.ownership_responsibility ?? "",
      "Responsiveness & Revisions (/5)": feedback?.responsiveness_revisions ?? "",
      "Reviewer Feedback": sanitizeSpreadsheetText(feedback?.additional_feedback || ""),
      "Ticket Link": getBlogTicketUrl(ticket.id),
      "Created At": formatDateTimeForExcel(ticket.created_at),
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet["!cols"] = [
    { wch: 12 }, // Ticket Code
    { wch: 32 }, // Topic / Title
    { wch: 44 }, // Topic Description
    { wch: 15 }, // Content Type
    { wch: 24 }, // Status
    { wch: 10 }, // Overdue
    { wch: 26 }, // Preparer
    { wch: 26 }, // Reviewer
    { wch: 18 }, // Submission Deadline
    { wch: 20 }, // Review Deadline
    { wch: 42 }, // Google Drive Folder Link
    { wch: 24 }, // Current Pod
    { wch: 42 }, // Linked Pods Sequence
    { wch: 20 }, // Submitted At
    { wch: 20 }, // Approved At
    { wch: 20 }, // Closed / Forwarded At
    { wch: 32 }, // Handover Notes
    { wch: 15 }, // Avg Rating
    { wch: 18 }, // Quality
    { wch: 26 }, // Understanding
    { wch: 14 }, // Timeliness
    { wch: 26 }, // Ownership
    { wch: 26 }, // Responsiveness
    { wch: 36 }, // Reviewer Feedback
    { wch: 42 }, // Ticket Link
    { wch: 20 }, // Created At
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Tickets");
  const dateStamp = new Date().toISOString().split("T")[0];
  XLSX.writeFile(workbook, `Blog_Knowledge_Tickets_${dateStamp}.xlsx`);
}
