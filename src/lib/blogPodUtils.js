import { formatWhatsAppPhone } from "@/lib/questionUtils";

export const BLOG_KNOWLEDGE_PROJECT_CODE = "PRJ-004";
export const BLOG_KNOWLEDGE_PROJECT_ID = "1736f19b-817-4bc5-888b-a412f464e03a";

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
  contentType,
  deadline,
  docLink,
  ticketUrl,
}) {
  const greetingName = preparerName ? preparerName.trim() : "Volunteer";
  const message = `Jai Jinendra ${greetingName},

A new Blog & Knowledge Pod ticket has been assigned to you on I Love Jinshasan.

Ticket: ${ticketCode || ""} - ${title}
Content Type: ${contentType}
Submission Deadline: ${formatDeadlineText(deadline)}${docLink ? `\nGoogle Doc: ${docLink}` : ""}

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
Deadline: ${formatDeadlineText(deadline)}${docLink ? `\nGoogle Doc: ${docLink}` : ""}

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

The first cut for "${title}" (${ticketCode || ""}) has been marked as done and is ready for your review.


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

  Ticket: ${ticketCode || ""} - ${title}${docLink ? `\nFinal Google Doc: ${docLink}` : ""}

View ticket details here:
${ticketUrl}

Warm regards,
  I Love Jinshasan Team`;

  return buildWaMeUrl(phone, message);
}
