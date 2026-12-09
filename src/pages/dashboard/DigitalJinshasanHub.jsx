import { useState, useEffect, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { sanitizeExternalUrl, getSafeErrorMessage } from "@/lib/security";
import TicketFormModal from "@/components/digital-jinshasan/TicketFormModal";
import ActivityApproveModal from "@/components/digital-jinshasan/ActivityApproveModal";
import FinalQcHandoverModal from "@/components/digital-jinshasan/FinalQcHandoverModal";
import VolunteerContributionsView from "@/components/digital-jinshasan/VolunteerContributionsView";
import {
  DIGITAL_JINSHASAN_PROJECT_ID,
  DIGITAL_JINSHASAN_PROJECT_CODE,
  DIGITAL_JINSHASAN_ACTIVITIES,
  ACTIVITY_WORKFLOW_STATUSES,
  TICKET_STATUSES,
  getDigitalTicketUrl,
  getActivityTimesheetUrl,
  isActivityOverdue,
  isActivityDeadlineUpcoming,
  computeOverallTicketStatus,
  getFeedbackAverage,
  formatDateShort,
  generateActivityAssignedWhatsAppLink,
  generateActivityDeadlineWhatsAppLink,
  generateActivitySubmittedWhatsAppLink,
  generateActivityChangesWhatsAppLink,
  generateActivityApprovedWhatsAppLink,
  generateDjHandoverWhatsAppLink,
  exportDigitalJinshasanTicketsToExcel,
} from "@/lib/digitalJinshasanUtils";
import {
  Film,
  Plus,
  Search,
  ExternalLink,
  MessageCircle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Star,
  X,
  Edit3,
  Trash2,
  FileText,
  Users,
  Check,
  Copy,
  RefreshCw,
  ArrowRightCircle,
  RotateCcw,
  Download,
  Award,
  ShieldCheck,
} from "lucide-react";

const TICKET_STATUS_BADGE_MAP = {
  "In Progress": "bg-amber-50 text-amber-700 border-amber-200",
  "Ready for Final Check": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "Closed & Forwarded": "bg-purple-50 text-purple-700 border-purple-200",
  "Project Completed": "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const ACTIVITY_STATUS_BADGE_MAP = {
  "Not Assigned": "bg-gray-100 text-gray-500 border-gray-200",
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  "Done - Approval Pending": "bg-blue-50 text-blue-700 border-blue-200",
  "Changes Required": "bg-rose-50 text-rose-700 border-rose-200",
  "Done & Approved": "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export default function DigitalJinshasanHub({ adminMode = false }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightedTicketId = searchParams.get("ticket") || "";

  // Core state
  const [tickets, setTickets] = useState([]);
  const [activities, setActivities] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [timesheets, setTimesheets] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Access check: ONLY Admin, PRJ-001 Project Manager, or PRJ-001 Pod Sub-Heads
  const isHeadOrSubhead = useMemo(() => {
    if (adminMode) return true;
    if (!user) return false;
    const fromAuth = (user.managed_projects || []).some(
      (p) =>
        (p.id === DIGITAL_JINSHASAN_PROJECT_ID ||
          p.project_code === DIGITAL_JINSHASAN_PROJECT_CODE) &&
        (p.manager_id === user.id ||
          (Array.isArray(p.sub_head_ids) && p.sub_head_ids.includes(user.id)))
    );
    if (fromAuth) return true;
    return projects.some(
      (p) =>
        (p.id === DIGITAL_JINSHASAN_PROJECT_ID ||
          p.project_code === DIGITAL_JINSHASAN_PROJECT_CODE) &&
        (p.manager_id === user.id ||
          (Array.isArray(p.sub_head_ids) && p.sub_head_ids.includes(user.id)))
    );
  }, [user, adminMode, projects]);

  const [activeTab, setActiveTab] = useState("preparer"); // 'head' | 'preparer' | 'reviewer' | 'contributions'
  const [hasInitializedTab, setHasInitializedTab] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [ticketStatusFilter, setTicketStatusFilter] = useState("all");
  const [activityFilter, setActivityFilter] = useState("all");
  const [workflowFilter, setWorkflowFilter] = useState("all");
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Modals
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [editingTicket, setEditingTicket] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null); // { ticket, activity }
  const [handoverTarget, setHandoverTarget] = useState(null);

  // Feedback / Notifications
  const [waPrompt, setWaPrompt] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (user?.id || adminMode) {
      fetchAllData();
    }
  }, [user?.id, adminMode]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [
        ticketsRes,
        activitiesRes,
        feedbackRes,
        volunteersRes,
        projectsRes,
        timesheetsRes,
      ] = await Promise.all([
        supabase
          .from("digital_jinshasan_tickets")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("digital_jinshasan_activities")
          .select("*")
          .order("created_at", { ascending: true }),
        supabase.from("digital_jinshasan_feedback").select("*"),
        supabase
          .from("volunteers")
          .select(
            "id, ilj_id, first_name, last_name, mobile_number, email, activity_status"
          )
          .neq("activity_status", "Suspended")
          .order("first_name", { ascending: true }),
        supabase
          .from("projects")
          .select("id, project_code, title, manager_id, sub_head_ids, status")
          .neq("status", "archived")
          .order("title", { ascending: true }),
        supabase
          .from("timesheets")
          .select(
            "id, volunteer_id, project_id, role, hours, work_mode, description, status, date_worked"
          )
          .order("date_worked", { ascending: false }),
      ]);

      if (ticketsRes.error) throw ticketsRes.error;
      if (activitiesRes.error) throw activitiesRes.error;

      setTickets(ticketsRes.data || []);
      setActivities(activitiesRes.data || []);
      setFeedbacks(feedbackRes.data || []);
      setVolunteers(volunteersRes.data || []);
      setProjects(projectsRes.data || []);
      setTimesheets(timesheetsRes.data || []);
    } catch (err) {
      console.error("Error loading Digital Jinshasan Pod data:", err?.message || err);
    } finally {
      setLoading(false);
    }
  };

  const volunteersMap = useMemo(
    () => Object.fromEntries(volunteers.map((v) => [v.id, v])),
    [volunteers]
  );

  const projectsMap = useMemo(
    () => Object.fromEntries(projects.map((p) => [p.id, p])),
    [projects]
  );

  const ticketsMap = useMemo(
    () => Object.fromEntries(tickets.map((t) => [t.id, t])),
    [tickets]
  );

  const activitiesByTicket = useMemo(() => {
    const map = {};
    activities.forEach((a) => {
      if (!map[a.ticket_id]) map[a.ticket_id] = [];
      map[a.ticket_id].push(a);
    });
    return map;
  }, [activities]);

  const feedbacksByActivity = useMemo(
    () => Object.fromEntries(feedbacks.map((f) => [f.activity_id, f])),
    [feedbacks]
  );

  const getVolunteerName = (id) => {
    const v = volunteersMap[id];
    if (!v) return "Unassigned";
    return `${v.first_name || ""} ${v.last_name || ""}`.trim();
  };

  // Activity subsets for Preparer & Reviewer
  const myPreparerActivities = useMemo(
    () =>
      activities.filter(
        (a) => a.requirement_status === "Required" && a.preparer_id === user?.id
      ),
    [activities, user?.id]
  );

  const myReviewerActivities = useMemo(
    () =>
      activities.filter(
        (a) => a.requirement_status === "Required" && a.reviewer_id === user?.id
      ),
    [activities, user?.id]
  );

  const isReviewer = isHeadOrSubhead || myReviewerActivities.length > 0;

  // Initialize default active tab based on role
  useEffect(() => {
    if (loading) return;
    if (
      isHeadOrSubhead &&
      (!hasInitializedTab ||
        (activeTab === "preparer" && myPreparerActivities.length === 0))
    ) {
      setActiveTab("head");
      setHasInitializedTab(true);
      return;
    }
    if (!hasInitializedTab) {
      if (myPreparerActivities.length === 0 && myReviewerActivities.length > 0) {
        setActiveTab("reviewer");
      } else {
        setActiveTab("preparer");
      }
      setHasInitializedTab(true);
    }
  }, [
    isHeadOrSubhead,
    loading,
    hasInitializedTab,
    activeTab,
    myPreparerActivities.length,
    myReviewerActivities.length,
  ]);

  // Filtered tickets (for Pod Head tab)
  const displayedTickets = useMemo(() => {
    return tickets.filter((ticket) => {
      if (highlightedTicketId && ticket.id === highlightedTicketId) return true;
      const ticketActs = activitiesByTicket[ticket.id] || [];
      const effectiveStatus = computeOverallTicketStatus(ticket, ticketActs);

      if (
        ticketStatusFilter !== "all" &&
        effectiveStatus !== ticketStatusFilter
      ) {
        return false;
      }

      const reqActs = ticketActs.filter(
        (a) => a.requirement_status === "Required"
      );

      if (
        activityFilter !== "all" &&
        !reqActs.some((a) => a.activity_key === activityFilter)
      ) {
        return false;
      }

      if (
        workflowFilter !== "all" &&
        !reqActs.some((a) => a.workflow_status === workflowFilter)
      ) {
        return false;
      }

      if (overdueOnly && !reqActs.some(isActivityOverdue)) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTicket =
          (ticket.title || "").toLowerCase().includes(q) ||
          (ticket.topic_description || "").toLowerCase().includes(q) ||
          (ticket.ticket_code || "").toLowerCase().includes(q) ||
          (ticket.source_ticket_code || "").toLowerCase().includes(q);
        const matchesActs = ticketActs.some(
          (a) =>
            (a.activity_name || "").toLowerCase().includes(q) ||
            getVolunteerName(a.preparer_id).toLowerCase().includes(q) ||
            getVolunteerName(a.reviewer_id).toLowerCase().includes(q)
        );
        if (!matchesTicket && !matchesActs) return false;
      }

      return true;
    });
  }, [
    tickets,
    activitiesByTicket,
    highlightedTicketId,
    ticketStatusFilter,
    activityFilter,
    workflowFilter,
    overdueOnly,
    searchQuery,
    volunteersMap,
  ]);

  // Filtered activities (for Preparer & Reviewer tabs)
  const displayedActivities = useMemo(() => {
    const base =
      activeTab === "preparer" ? myPreparerActivities : myReviewerActivities;
    return base.filter((act) => {
      const ticket = ticketsMap[act.ticket_id];
      if (!ticket) return false;
      if (highlightedTicketId && ticket.id === highlightedTicketId) return true;
      if (activityFilter !== "all" && act.activity_key !== activityFilter) {
        return false;
      }
      if (workflowFilter !== "all" && act.workflow_status !== workflowFilter) {
        return false;
      }
      if (overdueOnly && !isActivityOverdue(act)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          (ticket.title || "").toLowerCase().includes(q) ||
          (ticket.topic_description || "").toLowerCase().includes(q) ||
          (ticket.ticket_code || "").toLowerCase().includes(q) ||
          (act.activity_name || "").toLowerCase().includes(q) ||
          getVolunteerName(act.preparer_id).toLowerCase().includes(q) ||
          getVolunteerName(act.reviewer_id).toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [
    activeTab,
    myPreparerActivities,
    myReviewerActivities,
    ticketsMap,
    highlightedTicketId,
    activityFilter,
    workflowFilter,
    overdueOnly,
    searchQuery,
    volunteersMap,
  ]);

  // KPIs
  const stats = useMemo(() => {
    const requiredActs = activities.filter(
      (a) => a.requirement_status === "Required"
    );
    return {
      totalTickets: tickets.length,
      pendingPrep: requiredActs.filter(
        (a) =>
          a.workflow_status === "Pending" ||
          a.workflow_status === "Changes Required"
      ).length,
      awaitingReview: requiredActs.filter(
        (a) => a.workflow_status === "Done - Approval Pending"
      ).length,
      overdue: requiredActs.filter(isActivityOverdue).length,
      readyOrCompleted: tickets.filter((t) => {
        const effective = computeOverallTicketStatus(
          t,
          activitiesByTicket[t.id] || []
        );
        return (
          effective === "Ready for Final Check" ||
          effective === "Closed & Forwarded" ||
          effective === "Project Completed"
        );
      }).length,
    };
  }, [tickets, activities, activitiesByTicket]);

  // Save Ticket + 6 Activities
  const handleSaveTicket = async ({ ticketPayload, activitiesPayload }) => {
    setSaving(true);
    try {
      let savedTicket;
      const existingActs = editingTicket
        ? activitiesByTicket[editingTicket.id] || []
        : [];
      const existingByKey = Object.fromEntries(
        existingActs.map((a) => [a.activity_key, a])
      );

      if (editingTicket) {
        const { data, error } = await supabase
          .from("digital_jinshasan_tickets")
          .update(ticketPayload)
          .eq("id", editingTicket.id)
          .select()
          .single();
        if (error) throw error;
        savedTicket = data;
      } else {
        const { data, error } = await supabase
          .from("digital_jinshasan_tickets")
          .insert({
            ...ticketPayload,
            created_by: user?.id || null,
            status: "In Progress",
          })
          .select()
          .single();
        if (error) throw error;
        savedTicket = data;
      }

      const activityRows = activitiesPayload.map((act) => {
        const prev = existingByKey[act.activity_key];
        const isRequired = act.requirement_status === "Required";
        let workflowStatus = "Not Assigned";
        if (isRequired) {
          workflowStatus =
            prev?.workflow_status && prev.workflow_status !== "Not Assigned"
              ? prev.workflow_status
              : "Pending";
        }
        return {
          ticket_id: savedTicket.id,
          activity_key: act.activity_key,
          activity_name: act.activity_name,
          requirement_status: act.requirement_status,
          preparer_id: isRequired ? act.preparer_id || null : null,
          reviewer_id: isRequired ? act.reviewer_id || null : null,
          submission_deadline:
            isRequired && act.submission_deadline
              ? new Date(`${act.submission_deadline}T23:59:00`).toISOString()
              : null,
          review_deadline:
            isRequired && act.review_deadline
              ? new Date(`${act.review_deadline}T23:59:00`).toISOString()
              : prev?.review_deadline || null,
          instructions: act.instructions.trim() || null,
          workflow_status: workflowStatus,
          submitted_at: prev?.submitted_at || null,
          resubmitted_at: prev?.resubmitted_at || null,
          approved_at: prev?.approved_at || null,
        };
      });

      const { data: savedActs, error: actsError } = await supabase
        .from("digital_jinshasan_activities")
        .upsert(activityRows, { onConflict: "ticket_id,activity_key" })
        .select();
      if (actsError) throw actsError;

      // Sync overall status if not yet closed/completed
      const nextOverallStatus = computeOverallTicketStatus(
        savedTicket,
        savedActs || []
      );
      if (
        nextOverallStatus !== savedTicket.status &&
        savedTicket.status !== "Closed & Forwarded" &&
        savedTicket.status !== "Project Completed"
      ) {
        const { data: statusTicket } = await supabase
          .from("digital_jinshasan_tickets")
          .update({ status: nextOverallStatus })
          .eq("id", savedTicket.id)
          .select()
          .single();
        if (statusTicket) savedTicket = statusTicket;
      }

      // Notify newly assigned preparers
      const newlyAssigned = (savedActs || []).filter((act) => {
        if (act.requirement_status !== "Required" || !act.preparer_id) {
          return false;
        }
        const prev = existingByKey[act.activity_key];
        return (
          !prev ||
          prev.requirement_status !== "Required" ||
          prev.preparer_id !== act.preparer_id
        );
      });

      if (newlyAssigned.length > 0) {
        await supabase.from("notifications").insert(
          newlyAssigned.map((act) => ({
            user_id: act.preparer_id,
            message: `New Digital Jinshasan activity assigned: ${act.activity_name} on "${savedTicket.title}" (${savedTicket.ticket_code}).`,
            type: "digital_jinshasan_activity",
          }))
        );
      }

      await fetchAllData();
      setShowTicketModal(false);
      showToast(
        editingTicket
          ? `Ticket ${savedTicket.ticket_code} updated.`
          : `Ticket ${savedTicket.ticket_code} created!`
      );

      // Prompt WhatsApp for first newly assigned preparer with a mobile number
      const firstNotifiable = newlyAssigned.find(
        (act) => volunteersMap[act.preparer_id]?.mobile_number
      );
      if (firstNotifiable) {
        const prep = volunteersMap[firstNotifiable.preparer_id];
        setWaPrompt({
          label: `Notify ${getVolunteerName(firstNotifiable.preparer_id)} (${firstNotifiable.activity_name})`,
          description:
            newlyAssigned.length > 1
              ? `${newlyAssigned.length} activities were assigned. Send WhatsApp notifications from each activity card below or start with ${firstNotifiable.activity_name}.`
              : `Activity "${firstNotifiable.activity_name}" assigned. Send the details and Google Drive folder link via WhatsApp.`,
          url: generateActivityAssignedWhatsAppLink({
            phone: prep.mobile_number,
            preparerName: getVolunteerName(firstNotifiable.preparer_id),
            ticketCode: savedTicket.ticket_code,
            title: savedTicket.title,
            topicDescription: savedTicket.topic_description,
            activityName: firstNotifiable.activity_name,
            reviewerName: getVolunteerName(firstNotifiable.reviewer_id),
            deadline: firstNotifiable.submission_deadline,
            instructions:
              firstNotifiable.instructions || savedTicket.instructions,
            docLink: savedTicket.doc_link,
            ticketUrl: getDigitalTicketUrl(savedTicket.id),
          }),
        });
      }
    } catch (err) {
      console.error("Save Digital Jinshasan ticket error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to save ticket."));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTicket = async (ticket) => {
    if (!confirm(`Delete ticket ${ticket.ticket_code} ("${ticket.title}")?`)) {
      return;
    }
    try {
      const { error } = await supabase
        .from("digital_jinshasan_tickets")
        .delete()
        .eq("id", ticket.id);
      if (error) throw error;
      setTickets((prev) => prev.filter((t) => t.id !== ticket.id));
      setActivities((prev) => prev.filter((a) => a.ticket_id !== ticket.id));
      showToast(`Ticket ${ticket.ticket_code} deleted.`);
    } catch (err) {
      console.error("Delete DJ ticket error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to delete ticket."));
    }
  };

  // Preparer Action: Mark as Done / Resubmit
  // CRITICAL: 10-day review period starts ONLY on initial Mark as Done.
  // Resubmission after Changes Required does NOT restart the 10-day review period.
  const handleMarkAsDone = async (ticket, activity) => {
    setSaving(true);
    try {
      const now = new Date();
      const isInitialSubmission =
        !activity.submitted_at && !activity.review_deadline;

      const updatePayload = {
        workflow_status: "Done - Approval Pending",
        ...(isInitialSubmission
          ? {
              submitted_at: now.toISOString(),
              review_deadline: new Date(
                now.getTime() + 10 * 24 * 60 * 60 * 1000
              ).toISOString(),
            }
          : {
              resubmitted_at: now.toISOString(),
            }),
      };

      const { data: updatedAct, error } = await supabase
        .from("digital_jinshasan_activities")
        .update(updatePayload)
        .eq("id", activity.id)
        .select()
        .single();
      if (error) throw error;

      if (activity.reviewer_id) {
        await supabase.from("notifications").insert({
          user_id: activity.reviewer_id,
          message: isInitialSubmission
            ? `${activity.activity_name} ready for review on "${ticket.title}" (${ticket.ticket_code}). 10-day review deadline started.`
            : `${activity.activity_name} resubmitted after changes on "${ticket.title}" (${ticket.ticket_code}).`,
          type: "digital_jinshasan_review",
        });
      }

      setActivities((prev) =>
        prev.map((a) => (a.id === updatedAct.id ? updatedAct : a))
      );
      showToast(
        isInitialSubmission
          ? "Marked as Done! 10-day review period started."
          : "Resubmitted for review (original 10-day review period retained)."
      );

      const reviewer = volunteersMap[updatedAct.reviewer_id];
      if (reviewer?.mobile_number) {
        setWaPrompt({
          label: `Notify Reviewer (${getVolunteerName(updatedAct.reviewer_id)}) via WhatsApp`,
          description: isInitialSubmission
            ? `Work submitted for "${updatedAct.activity_name}" and 10-day review period started. Notify the reviewer on WhatsApp.`
            : `Revised work submitted for "${updatedAct.activity_name}". Notify the reviewer on WhatsApp.`,
          url: generateActivitySubmittedWhatsAppLink({
            phone: reviewer.mobile_number,
            reviewerName: getVolunteerName(updatedAct.reviewer_id),
            preparerName: getVolunteerName(updatedAct.preparer_id),
            ticketCode: ticket.ticket_code,
            title: ticket.title,
            activityName: updatedAct.activity_name,
            reviewDeadline: updatedAct.review_deadline,
            docLink: ticket.doc_link,
            ticketUrl: getDigitalTicketUrl(ticket.id),
          }),
        });
      }
    } catch (err) {
      console.error("Mark as Done error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to submit activity."));
    } finally {
      setSaving(false);
    }
  };

  // Reviewer Action: Request Changes (communicated personally via WhatsApp)
  const handleRequestChanges = async (ticket, activity) => {
    setSaving(true);
    try {
      const { data: updatedAct, error } = await supabase
        .from("digital_jinshasan_activities")
        .update({ workflow_status: "Changes Required" })
        .eq("id", activity.id)
        .select()
        .single();
      if (error) throw error;

      if (activity.preparer_id) {
        await supabase.from("notifications").insert({
          user_id: activity.preparer_id,
          message: `Changes requested for ${activity.activity_name} on "${ticket.title}" (${ticket.ticket_code}). Reviewer will share details on WhatsApp.`,
          type: "digital_jinshasan_changes",
        });
      }

      setActivities((prev) =>
        prev.map((a) => (a.id === updatedAct.id ? updatedAct : a))
      );
      showToast("Marked as Changes Required.");

      const preparer = volunteersMap[updatedAct.preparer_id];
      if (preparer?.mobile_number) {
        setWaPrompt({
          label: `Message Preparer (${getVolunteerName(updatedAct.preparer_id)}) on WhatsApp`,
          description: `Communicate the required changes for "${updatedAct.activity_name}" personally to the preparer on WhatsApp.`,
          url: generateActivityChangesWhatsAppLink({
            phone: preparer.mobile_number,
            preparerName: getVolunteerName(updatedAct.preparer_id),
            reviewerName: getVolunteerName(updatedAct.reviewer_id),
            ticketCode: ticket.ticket_code,
            title: ticket.title,
            activityName: updatedAct.activity_name,
            docLink: ticket.doc_link,
            ticketUrl: getDigitalTicketUrl(ticket.id),
          }),
        });
      }
    } catch (err) {
      console.error("Request changes error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to update status."));
    } finally {
      setSaving(false);
    }
  };

  // Reviewer Action: Approve & Submit 5-Star Feedback
  const handleApproveActivity = async ({
    target,
    scores,
    criteria,
    additionalFeedback,
  }) => {
    const { ticket, activity } = target;
    setSaving(true);
    try {
      const breakdown = criteria.map((c, idx) => ({
        key: c.key,
        label: c.label,
        score: scores[idx],
      }));

      const { data: fbData, error: fbError } = await supabase
        .from("digital_jinshasan_feedback")
        .upsert(
          {
            ticket_id: ticket.id,
            activity_id: activity.id,
            activity_key: activity.activity_key,
            volunteer_id: activity.preparer_id,
            reviewer_id: user?.id || activity.reviewer_id || null,
            criterion_1: scores[0],
            criterion_2: scores[1],
            criterion_3: scores[2],
            criterion_4: scores[3],
            criterion_5: scores[4],
            criteria_breakdown: breakdown,
            additional_feedback: additionalFeedback,
          },
          { onConflict: "activity_id" }
        )
        .select()
        .single();
      if (fbError) throw fbError;

      const { data: updatedAct, error: actError } = await supabase
        .from("digital_jinshasan_activities")
        .update({
          workflow_status: "Done & Approved",
          approved_at: new Date().toISOString(),
        })
        .eq("id", activity.id)
        .select()
        .single();
      if (actError) throw actError;

      const nextActs = activities.map((a) =>
        a.id === updatedAct.id ? updatedAct : a
      );
      setActivities(nextActs);
      setFeedbacks((prev) => {
        const filtered = prev.filter((f) => f.activity_id !== fbData.activity_id);
        return [...filtered, fbData];
      });

      // Check if all required activities are now approved -> Ready for Final Check
      const ticketActs = nextActs.filter((a) => a.ticket_id === ticket.id);
      const nextStatus = computeOverallTicketStatus(ticket, ticketActs);
      if (
        nextStatus === "Ready for Final Check" &&
        ticket.status !== "Ready for Final Check"
      ) {
        const { data: updatedTicket } = await supabase
          .from("digital_jinshasan_tickets")
          .update({ status: "Ready for Final Check" })
          .eq("id", ticket.id)
          .select()
          .single();
        if (updatedTicket) {
          setTickets((prev) =>
            prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
          );
        }
      }

      if (activity.preparer_id) {
        await supabase.from("notifications").insert({
          user_id: activity.preparer_id,
          message: `Your ${activity.activity_name} work on "${ticket.title}" (${ticket.ticket_code}) has been approved! Please log your hours in the timesheet.`,
          type: "digital_jinshasan_approved",
        });
      }

      setApproveTarget(null);
      showToast(`${activity.activity_name} approved and 5-star rating saved!`);

      const preparer = volunteersMap[updatedAct.preparer_id];
      if (preparer?.mobile_number) {
        setWaPrompt({
          label: `Notify Preparer (${getVolunteerName(updatedAct.preparer_id)}) with Timesheet Link`,
          description: `Activity approved! Send the WhatsApp confirmation with the direct ticket-specific timesheet link.`,
          url: generateActivityApprovedWhatsAppLink({
            phone: preparer.mobile_number,
            preparerName: getVolunteerName(updatedAct.preparer_id),
            ticketCode: ticket.ticket_code,
            title: ticket.title,
            activityName: updatedAct.activity_name,
            timesheetUrl: getActivityTimesheetUrl({
              ticketCode: ticket.ticket_code,
              activityName: updatedAct.activity_name,
            }),
            ticketUrl: getDigitalTicketUrl(ticket.id),
          }),
        });
      }
    } catch (err) {
      console.error("Approve activity error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to approve activity."));
    } finally {
      setSaving(false);
    }
  };

  // Next pod lookup for handover
  const getNextPodInfo = (ticket) => {
    const linked = Array.isArray(ticket?.pods_linked) ? ticket.pods_linked : [];
    const nextIdx = (ticket?.current_pod_index || 0) + 1;
    if (nextIdx >= linked.length) return null;
    const nextPod = linked[nextIdx];
    const proj = projectsMap[nextPod.project_id];
    const headId = proj?.manager_id || proj?.sub_head_ids?.[0] || null;
    const headVol = headId ? volunteersMap[headId] : null;
    return { nextPod, nextIdx, proj, headVol };
  };

  const handleConfirmFinalClosure = async ({
    ticket,
    finalQcNotes,
    handoverNotes,
  }) => {
    setSaving(true);
    try {
      const linked = Array.isArray(ticket.pods_linked)
        ? [...ticket.pods_linked]
        : [];
      const currIdx = ticket.current_pod_index || 0;
      const nextIdx = currIdx + 1;
      const hasNextPod = nextIdx < linked.length;

      const updatedPods = linked.map((p, idx) => {
        if (idx === currIdx) {
          return {
            ...p,
            status: "completed",
            completed_at: new Date().toISOString(),
          };
        }
        if (hasNextPod && idx === nextIdx) {
          return { ...p, status: "active" };
        }
        return p;
      });

      const nowIso = new Date().toISOString();
      const { data: updatedTicket, error } = await supabase
        .from("digital_jinshasan_tickets")
        .update({
          pods_linked: updatedPods,
          current_pod_index: hasNextPod ? nextIdx : currIdx,
          status: hasNextPod ? "Closed & Forwarded" : "Project Completed",
          final_qc_notes: finalQcNotes,
          handover_notes: handoverNotes,
          closed_at: nowIso,
          ...(hasNextPod ? {} : { completed_at: nowIso }),
        })
        .eq("id", ticket.id)
        .select()
        .single();
      if (error) throw error;

      const nextInfo = getNextPodInfo(ticket);
      if (nextInfo?.headVol?.id) {
        await supabase.from("notifications").insert({
          user_id: nextInfo.headVol.id,
          message: `Digital Jinshasan ticket "${ticket.title}" (${ticket.ticket_code}) passed Final QC and was forwarded to ${nextInfo.nextPod.project_title}.`,
          type: "digital_jinshasan_handover",
        });
      }

      setTickets((prev) =>
        prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
      );
      setHandoverTarget(null);
      showToast(
        hasNextPod
          ? "Stage closed and forwarded to next pod!"
          : "Final Quality Check passed — Project Completed!"
      );

      if (nextInfo?.headVol?.mobile_number) {
        setWaPrompt({
          label: `Notify Next Pod Head (${getVolunteerName(nextInfo.headVol.id)}) via WhatsApp`,
          description: `Forwarded to ${nextInfo.nextPod.project_title}. Send the handover notification with Google Drive folder link.`,
          url: generateDjHandoverWhatsAppLink({
            phone: nextInfo.headVol.mobile_number,
            nextPodHeadName: getVolunteerName(nextInfo.headVol.id),
            nextPodTitle: nextInfo.nextPod.project_title,
            ticketCode: updatedTicket.ticket_code,
            title: updatedTicket.title,
            docLink: updatedTicket.doc_link,
            ticketUrl: getDigitalTicketUrl(updatedTicket.id),
          }),
        });
      }
    } catch (err) {
      console.error("Final closure error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to close ticket."));
    } finally {
      setSaving(false);
    }
  };

  // Contextual WhatsApp action per activity
  const getActivityWhatsAppAction = (ticket, activity) => {
    if (activity.requirement_status !== "Required") return null;
    const ticketUrl = getDigitalTicketUrl(ticket.id);
    const preparer = volunteersMap[activity.preparer_id];
    const reviewer = volunteersMap[activity.reviewer_id];

    if (
      activity.workflow_status === "Pending" ||
      activity.workflow_status === "Changes Required"
    ) {
      if (!preparer?.mobile_number) return null;
      const overdue = isActivityOverdue(activity);
      const upcoming = isActivityDeadlineUpcoming(activity);
      if (overdue || upcoming) {
        return {
          label: overdue ? "Remind Preparer (Overdue)" : "Remind Preparer",
          url: generateActivityDeadlineWhatsAppLink({
            phone: preparer.mobile_number,
            volunteerName: getVolunteerName(activity.preparer_id),
            ticketCode: ticket.ticket_code,
            title: ticket.title,
            activityName: activity.activity_name,
            deadline: activity.submission_deadline,
            isOverdue: overdue,
            isReviewDeadline: false,
            docLink: ticket.doc_link,
            ticketUrl,
          }),
        };
      }
      if (activity.workflow_status === "Changes Required") {
        return {
          label: "Send Changes on WhatsApp",
          url: generateActivityChangesWhatsAppLink({
            phone: preparer.mobile_number,
            preparerName: getVolunteerName(activity.preparer_id),
            reviewerName: getVolunteerName(activity.reviewer_id),
            ticketCode: ticket.ticket_code,
            title: ticket.title,
            activityName: activity.activity_name,
            docLink: ticket.doc_link,
            ticketUrl,
          }),
        };
      }
      return {
        label: "Notify Preparer",
        url: generateActivityAssignedWhatsAppLink({
          phone: preparer.mobile_number,
          preparerName: getVolunteerName(activity.preparer_id),
          ticketCode: ticket.ticket_code,
          title: ticket.title,
          topicDescription: ticket.topic_description,
          activityName: activity.activity_name,
          reviewerName: getVolunteerName(activity.reviewer_id),
          deadline: activity.submission_deadline,
          instructions: activity.instructions || ticket.instructions,
          docLink: ticket.doc_link,
          ticketUrl,
        }),
      };
    }

    if (activity.workflow_status === "Done - Approval Pending") {
      if (!reviewer?.mobile_number) return null;
      const overdue = isActivityOverdue(activity);
      const upcoming = isActivityDeadlineUpcoming(activity);
      if (overdue || upcoming) {
        return {
          label: overdue ? "Remind Reviewer (Overdue)" : "Remind Reviewer",
          url: generateActivityDeadlineWhatsAppLink({
            phone: reviewer.mobile_number,
            volunteerName: getVolunteerName(activity.reviewer_id),
            ticketCode: ticket.ticket_code,
            title: ticket.title,
            activityName: activity.activity_name,
            deadline: activity.review_deadline,
            isOverdue: overdue,
            isReviewDeadline: true,
            docLink: ticket.doc_link,
            ticketUrl,
          }),
        };
      }
      return {
        label: "Notify Reviewer",
        url: generateActivitySubmittedWhatsAppLink({
          phone: reviewer.mobile_number,
          reviewerName: getVolunteerName(activity.reviewer_id),
          preparerName: getVolunteerName(activity.preparer_id),
          ticketCode: ticket.ticket_code,
          title: ticket.title,
          activityName: activity.activity_name,
          reviewDeadline: activity.review_deadline,
          docLink: ticket.doc_link,
          ticketUrl,
        }),
      };
    }

    if (activity.workflow_status === "Done & Approved") {
      if (!preparer?.mobile_number) return null;
      return {
        label: "Send Timesheet Link",
        url: generateActivityApprovedWhatsAppLink({
          phone: preparer.mobile_number,
          preparerName: getVolunteerName(activity.preparer_id),
          ticketCode: ticket.ticket_code,
          title: ticket.title,
          activityName: activity.activity_name,
          timesheetUrl: getActivityTimesheetUrl({
            ticketCode: ticket.ticket_code,
            activityName: activity.activity_name,
          }),
          ticketUrl,
        }),
      };
    }

    return null;
  };

  const handleExportTicketsExcel = async () => {
    const exportList =
      activeTab === "head"
        ? displayedTickets
        : Array.from(
            new Set(displayedActivities.map((a) => a.ticket_id))
          )
            .map((tid) => ticketsMap[tid])
            .filter(Boolean);

    if (exportList.length === 0) {
      showToast("No tickets available to export.");
      return;
    }

    try {
      await exportDigitalJinshasanTicketsToExcel({
        tickets: exportList,
        activitiesByTicket,
        feedbacksByActivity,
        volunteersMap,
      });
      showToast(
        `Exported ${exportList.length} ticket${
          exportList.length === 1 ? "" : "s"
        } to Excel.`
      );
    } catch (err) {
      console.error("DJ Excel export error:", err?.message || err);
      alert("Failed to export tickets to Excel.");
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-gray-500">
        Loading Digital Jinshasan Pod workspace...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-gray-900 text-white px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <Film className="h-6 w-6 text-[#ae2b2b]" />
            Digital Jinshasan Pod
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Unified project &amp; reel ticket management across Voiceover,
            On-camera, Shooting, Photography, AI Images, and Editing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab !== "contributions" && (
            <button
              onClick={handleExportTicketsExcel}
              disabled={
                activeTab === "head"
                  ? displayedTickets.length === 0
                  : displayedActivities.length === 0
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 text-sm font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Export tickets and activity details to Excel"
            >
              <Download className="h-4 w-4 text-emerald-600" />
              Export Excel
            </button>
          )}
          <button
            onClick={fetchAllData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 text-sm font-medium transition cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          {isHeadOrSubhead && (
            <button
              onClick={() => {
                setEditingTicket(null);
                setShowTicketModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Ticket
            </button>
          )}
        </div>
      </div>

      {/* WhatsApp Action Prompt Banner */}
      {waPrompt && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-emerald-900">
              WhatsApp Notification Ready
            </p>
            <p className="text-xs text-emerald-800 mt-0.5">
              {waPrompt.description}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={waPrompt.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{waPrompt.label}</span>
            </a>
            <button
              onClick={() => setWaPrompt(null)}
              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
              title="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Role Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
        {isHeadOrSubhead && (
          <button
            onClick={() => setActiveTab("head")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              activeTab === "head"
                ? "bg-[#ae2b2b] text-white shadow-sm"
                : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
            }`}
          >
            <Users className="h-4 w-4" />
            Pod Head Dashboard ({tickets.length})
          </button>
        )}

        <button
          onClick={() => setActiveTab("preparer")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
            activeTab === "preparer"
              ? "bg-[#ae2b2b] text-white shadow-sm"
              : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
          }`}
        >
          <FileText className="h-4 w-4" />
          My Preparer Activities ({myPreparerActivities.length})
        </button>

        {isReviewer && (
          <button
            onClick={() => setActiveTab("reviewer")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              activeTab === "reviewer"
                ? "bg-[#ae2b2b] text-white shadow-sm"
                : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            Reviewer Queue ({myReviewerActivities.length})
          </button>
        )}

        {isHeadOrSubhead && (
          <button
            onClick={() => setActiveTab("contributions")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              activeTab === "contributions"
                ? "bg-[#ae2b2b] text-white shadow-sm"
                : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
            }`}
          >
            <Award className="h-4 w-4" />
            Volunteer Contributions
          </button>
        )}
      </div>

      {/* KPI Cards on Pod Head Dashboard */}
      {activeTab === "head" && isHeadOrSubhead && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-gray-500">Total Tickets</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {stats.totalTickets}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-amber-600">
              Pending Activities
            </p>
            <p className="text-2xl font-bold text-amber-700 mt-1">
              {stats.pendingPrep}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-blue-600">
              Awaiting Review
            </p>
            <p className="text-2xl font-bold text-blue-700 mt-1">
              {stats.awaitingReview}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-rose-600">
              Overdue Activities
            </p>
            <p className="text-2xl font-bold text-rose-700 mt-1">
              {stats.overdue}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm col-span-2 sm:col-span-1">
            <p className="text-xs font-medium text-emerald-600">
              Ready / Completed
            </p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">
              {stats.readyOrCompleted}
            </p>
          </div>
        </div>
      )}

      {/* Highlighted Ticket Banner */}
      {highlightedTicketId && activeTab !== "contributions" && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-blue-800">
          <span>Showing linked ticket from notification.</span>
          <button
            onClick={() => setSearchParams({})}
            className="font-semibold underline cursor-pointer"
          >
            Show All Tickets
          </button>
        </div>
      )}

      {/* Contributions View */}
      {activeTab === "contributions" && isHeadOrSubhead ? (
        <VolunteerContributionsView
          tickets={tickets}
          activities={activities}
          feedbacks={feedbacks}
          timesheets={timesheets}
          volunteersMap={volunteersMap}
          projectsMap={projectsMap}
          onToast={showToast}
        />
      ) : (
        <>
          {/* Search & Filters */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by ticket code, project title, activity, preparer, or reviewer..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b]"
              />
            </div>

            {activeTab === "head" && (
              <select
                value={ticketStatusFilter}
                onChange={(e) => setTicketStatusFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:border-[#ae2b2b]"
              >
                <option value="all">All Ticket Statuses</option>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:border-[#ae2b2b]"
            >
              <option value="all">All Activities</option>
              {DIGITAL_JINSHASAN_ACTIVITIES.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={workflowFilter}
              onChange={(e) => setWorkflowFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:border-[#ae2b2b]"
            >
              <option value="all">All Activity Statuses</option>
              {ACTIVITY_WORKFLOW_STATUSES.filter(
                (s) => s !== "Not Assigned"
              ).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer px-2">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
                className="rounded border-gray-300 text-[#ae2b2b] focus:ring-[#ae2b2b]"
              />
              <span>Overdue only</span>
            </label>
          </div>

          {/* POD HEAD VIEW: Unified Ticket Cards with All Activities */}
          {activeTab === "head" &&
            (displayedTickets.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-12 text-center shadow-sm">
                <Film className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-gray-900">
                  No Digital Jinshasan tickets found
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  Create a new project/reel ticket to allocate activities.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {displayedTickets.map((ticket) => {
                  const ticketActs = activitiesByTicket[ticket.id] || [];
                  const effectiveStatus = computeOverallTicketStatus(
                    ticket,
                    ticketActs
                  );
                  const requiredActs = ticketActs.filter(
                    (a) => a.requirement_status === "Required"
                  );
                  const tbdActs = ticketActs.filter(
                    (a) => a.requirement_status === "To Be Decided"
                  );
                  const notRequiredActs = ticketActs.filter(
                    (a) => a.requirement_status === "Not Required"
                  );
                  const approvedCount = requiredActs.filter(
                    (a) => a.workflow_status === "Done & Approved"
                  ).length;
                  const canFinalClose =
                    isHeadOrSubhead &&
                    ticket.status !== "Closed & Forwarded" &&
                    ticket.status !== "Project Completed" &&
                    requiredActs.length > 0 &&
                    tbdActs.length === 0 &&
                    approvedCount === requiredActs.length;
                  const linkedPods = Array.isArray(ticket.pods_linked)
                    ? ticket.pods_linked
                    : [];
                  const safeDocLink = sanitizeExternalUrl(ticket.doc_link);

                  return (
                    <div
                      key={ticket.id}
                      className={`bg-white rounded-xl border shadow-sm p-5 space-y-4 ${
                        highlightedTicketId === ticket.id
                          ? "border-[#ae2b2b] ring-2 ring-[#ae2b2b]/15"
                          : "border-gray-200"
                      }`}
                    >
                      {/* Ticket Header */}
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-2 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-gray-100 text-gray-800">
                              {ticket.ticket_code}
                            </span>
                            {ticket.source_ticket_code && (
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                                From {ticket.source_ticket_code}
                              </span>
                            )}
                            <span
                              className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                                TICKET_STATUS_BADGE_MAP[effectiveStatus] ||
                                "bg-gray-100 text-gray-700 border-gray-200"
                              }`}
                            >
                              {effectiveStatus}
                            </span>
                            <span className="text-xs font-medium text-gray-600 bg-gray-50 px-2.5 py-0.5 rounded-full border border-gray-200">
                              {approvedCount} / {requiredActs.length} Activities
                              Approved
                            </span>
                            {tbdActs.length > 0 && (
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                {tbdActs.length} TBD
                              </span>
                            )}
                          </div>

                          <h3 className="text-lg font-bold text-gray-900">
                            {ticket.title}
                          </h3>

                          {ticket.topic_description && (
                            <div className="text-xs text-gray-700 bg-gray-50 border border-gray-100 rounded-lg p-3 whitespace-pre-line">
                              <span className="font-semibold text-gray-900 block mb-1">
                                Topic Description &amp; Overview
                              </span>
                              {ticket.topic_description}
                            </div>
                          )}

                          {ticket.instructions && (
                            <p className="text-xs text-gray-700 bg-amber-50/50 border border-amber-100 rounded-lg p-2.5 whitespace-pre-line">
                              <strong>General Instructions:</strong>{" "}
                              {ticket.instructions}
                            </p>
                          )}

                          {/* Linked Pods Sequence */}
                          {linkedPods.length > 0 && (
                            <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="text-gray-400 font-medium mr-1">
                                Pod Sequence:
                              </span>
                              {linkedPods.map((pod, idx) => (
                                <div
                                  key={pod.project_id}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <span
                                    className={`px-2 py-0.5 rounded border font-medium ${
                                      pod.status === "completed"
                                        ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                        : idx === ticket.current_pod_index
                                        ? "bg-[#ae2b2b]/10 border-[#ae2b2b]/30 text-[#ae2b2b] font-semibold"
                                        : "bg-gray-50 border-gray-200 text-gray-600"
                                    }`}
                                  >
                                    {idx + 1}. {pod.project_title}
                                  </span>
                                  {idx < linkedPods.length - 1 && (
                                    <span className="text-gray-300">→</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            {safeDocLink ? (
                              <a
                                href={safeDocLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-100"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Open Google Drive Folder
                              </a>
                            ) : (
                              <span className="text-xs text-gray-400 italic">
                                No Google Drive folder link attached
                              </span>
                            )}
                          </div>

                          {ticket.final_qc_notes && (
                            <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-100 rounded-lg p-2.5">
                              <strong>Final QC Notes:</strong>{" "}
                              {ticket.final_qc_notes}
                            </p>
                          )}
                          {ticket.handover_notes && (
                            <p className="text-xs text-purple-800 bg-purple-50 border border-purple-100 rounded-lg p-2.5">
                              <strong>Handover Notes:</strong>{" "}
                              {ticket.handover_notes}
                            </p>
                          )}
                        </div>

                        {/* Ticket Management Controls */}
                        <div className="flex flex-wrap lg:flex-col items-stretch gap-2 shrink-0 lg:w-52">
                          {canFinalClose && (
                            <button
                              onClick={() => setHandoverTarget(ticket)}
                              disabled={saving}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Final QC &amp; Close
                            </button>
                          )}

                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(
                                getDigitalTicketUrl(ticket.id)
                              );
                              setCopiedId(ticket.id);
                              setTimeout(() => setCopiedId(null), 2000);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium transition cursor-pointer"
                          >
                            {copiedId === ticket.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span>Link Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 text-gray-400" />
                                <span>Copy Ticket Link</span>
                              </>
                            )}
                          </button>

                          {isHeadOrSubhead && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => {
                                  setEditingTicket(ticket);
                                  setShowTicketModal(true);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium transition cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeleteTicket(ticket)}
                                className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-medium transition cursor-pointer"
                                title="Delete Ticket"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Required Activities Grid under Ticket */}
                      <div className="border-t border-gray-100 pt-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                            Required Activities ({requiredActs.length})
                          </h4>
                          {(tbdActs.length > 0 || notRequiredActs.length > 0) && (
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              {tbdActs.map((a) => (
                                <span
                                  key={a.id}
                                  className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200"
                                >
                                  {a.activity_name}: TBD
                                </span>
                              ))}
                              {notRequiredActs.length > 0 && (
                                <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-500">
                                  Not Required:{" "}
                                  {notRequiredActs
                                    .map((a) => a.activity_name)
                                    .join(", ")}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {requiredActs.length === 0 ? (
                          <p className="text-xs text-gray-500 italic">
                            No activities marked as Required yet. Edit the ticket
                            to assign activities.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {requiredActs.map((act) => {
                              const overdue = isActivityOverdue(act);
                              const upcoming = isActivityDeadlineUpcoming(act);
                              const fb = feedbacksByActivity[act.id];
                              const avg = getFeedbackAverage(fb);
                              const waAction = getActivityWhatsAppAction(
                                ticket,
                                act
                              );
                              const canReviewAct =
                                (act.reviewer_id === user?.id ||
                                  isHeadOrSubhead) &&
                                act.workflow_status === "Done - Approval Pending";

                              return (
                                <div
                                  key={act.id}
                                  className="rounded-lg border border-gray-200 bg-gray-50/60 p-3.5 flex flex-col justify-between gap-3"
                                >
                                  <div className="space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-sm font-bold text-gray-900">
                                        {act.activity_name}
                                      </span>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                            ACTIVITY_STATUS_BADGE_MAP[
                                              act.workflow_status
                                            ] ||
                                            "bg-gray-100 text-gray-700 border-gray-200"
                                          }`}
                                        >
                                          {act.workflow_status}
                                        </span>
                                        {overdue && (
                                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                            <AlertTriangle className="h-3 w-3" />
                                            Overdue
                                          </span>
                                        )}
                                        {!overdue && upcoming && (
                                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                            <Clock className="h-3 w-3" />
                                            Due Soon
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 text-xs text-gray-600">
                                      <div>
                                        <span className="text-gray-400 block">
                                          Preparer
                                        </span>
                                        <span className="font-semibold text-gray-800">
                                          {getVolunteerName(act.preparer_id)}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-gray-400 block">
                                          Reviewer
                                        </span>
                                        <span className="font-semibold text-gray-800">
                                          {getVolunteerName(act.reviewer_id)}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-gray-400 block">
                                          Submission Deadline
                                        </span>
                                        <span className="font-semibold text-gray-800">
                                          {formatDateShort(
                                            act.submission_deadline
                                          )}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-gray-400 block">
                                          10-Day Review Deadline
                                        </span>
                                        <span className="font-semibold text-gray-800">
                                          {act.review_deadline
                                            ? formatDateShort(
                                                act.review_deadline
                                              )
                                            : "Starts on submission"}
                                        </span>
                                      </div>
                                    </div>

                                    {act.instructions && (
                                      <p className="text-[11px] text-gray-600 bg-white border border-gray-200 rounded p-2">
                                        <strong>Note:</strong>{" "}
                                        {act.instructions}
                                      </p>
                                    )}

                                    {avg !== null && (
                                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded border border-amber-200">
                                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                                        Rating: {avg} / 5
                                        {fb?.additional_feedback &&
                                          ` — "${fb.additional_feedback}"`}
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    {canReviewAct && (
                                      <>
                                        <button
                                          onClick={() =>
                                            setApproveTarget({
                                              ticket,
                                              activity: act,
                                            })
                                          }
                                          disabled={saving}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                        >
                                          <Check className="h-3 w-3" />
                                          Approve &amp; Rate
                                        </button>
                                        <button
                                          onClick={() =>
                                            handleRequestChanges(ticket, act)
                                          }
                                          disabled={saving}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                        >
                                          <RotateCcw className="h-3 w-3" />
                                          Request Changes
                                        </button>
                                      </>
                                    )}
                                    {waAction && (
                                      <a
                                        href={waAction.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                                      >
                                        <MessageCircle className="h-3 w-3" />
                                        {waAction.label}
                                      </a>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

          {/* PREPARER & REVIEWER ACTIVITY QUEUE VIEWS */}
          {(activeTab === "preparer" || activeTab === "reviewer") &&
            (displayedActivities.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-12 text-center shadow-sm">
                <Film className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-gray-900">
                  No activities found
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  {activeTab === "preparer"
                    ? "You currently have no Digital Jinshasan activities assigned."
                    : "No activities are assigned to you for review."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {displayedActivities.map((act) => {
                  const ticket = ticketsMap[act.ticket_id];
                  if (!ticket) return null;
                  const overdue = isActivityOverdue(act);
                  const upcoming = isActivityDeadlineUpcoming(act);
                  const fb = feedbacksByActivity[act.id];
                  const avg = getFeedbackAverage(fb);
                  const waAction = getActivityWhatsAppAction(ticket, act);
                  const safeDocLink = sanitizeExternalUrl(ticket.doc_link);

                  const canPreparerSubmit =
                    act.preparer_id === user?.id &&
                    (act.workflow_status === "Pending" ||
                      act.workflow_status === "Changes Required");
                  const canReview =
                    (act.reviewer_id === user?.id || isHeadOrSubhead) &&
                    act.workflow_status === "Done - Approval Pending";

                  const timesheetPath = `/dashboard/timesheet?projectId=${DIGITAL_JINSHASAN_PROJECT_ID}&ticket=${encodeURIComponent(
                    ticket.ticket_code || ""
                  )}&activity=${encodeURIComponent(act.activity_name || "")}`;

                  return (
                    <div
                      key={act.id}
                      className={`bg-white rounded-xl border shadow-sm p-5 transition ${
                        highlightedTicketId === ticket.id
                          ? "border-[#ae2b2b] ring-2 ring-[#ae2b2b]/15"
                          : "border-gray-200"
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-2 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-gray-100 text-gray-800">
                              {ticket.ticket_code}
                            </span>
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[#ae2b2b]/10 text-[#ae2b2b]">
                              {act.activity_name}
                            </span>
                            <span
                              className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                                ACTIVITY_STATUS_BADGE_MAP[
                                  act.workflow_status
                                ] ||
                                "bg-gray-100 text-gray-700 border-gray-200"
                              }`}
                            >
                              {act.workflow_status}
                            </span>
                            {overdue && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                <AlertTriangle className="h-3 w-3" />
                                Overdue
                              </span>
                            )}
                            {!overdue && upcoming && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                <Clock className="h-3 w-3" />
                                Due Soon
                              </span>
                            )}
                          </div>

                          <h3 className="text-lg font-bold text-gray-900">
                            {ticket.title}
                          </h3>

                          {ticket.topic_description && (
                            <div className="text-xs text-gray-700 bg-gray-50 border border-gray-100 rounded-lg p-3 whitespace-pre-line">
                              <span className="font-semibold text-gray-900 block mb-1">
                                Topic Description &amp; Overview
                              </span>
                              {ticket.topic_description}
                            </div>
                          )}

                          {(act.instructions || ticket.instructions) && (
                            <div className="text-xs text-gray-700 bg-amber-50/50 border border-amber-100 rounded-lg p-2.5 space-y-1">
                              {ticket.instructions && (
                                <p>
                                  <strong>General Instructions:</strong>{" "}
                                  {ticket.instructions}
                                </p>
                              )}
                              {act.instructions && (
                                <p>
                                  <strong>
                                    {act.activity_name} Instructions:
                                  </strong>{" "}
                                  {act.instructions}
                                </p>
                              )}
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 text-xs text-gray-600">
                            <div>
                              <span className="text-gray-400 block">
                                Preparer
                              </span>
                              <span className="font-semibold text-gray-800">
                                {getVolunteerName(act.preparer_id)}
                              </span>
                            </div>
                            <div>
                              <span className="text-gray-400 block">
                                Reviewer
                              </span>
                              <span className="font-semibold text-gray-800">
                                {getVolunteerName(act.reviewer_id)}
                              </span>
                            </div>
                            <div>
                              <span className="text-gray-400 block">
                                Submission Deadline
                              </span>
                              <span className="font-semibold text-gray-800">
                                {formatDateShort(act.submission_deadline)}
                              </span>
                            </div>
                            <div>
                              <span className="text-gray-400 block">
                                10-Day Review Deadline
                              </span>
                              <span className="font-semibold text-gray-800">
                                {act.review_deadline
                                  ? formatDateShort(act.review_deadline)
                                  : "Starts on initial submission"}
                              </span>
                            </div>
                          </div>

                          <div className="pt-2 flex flex-wrap items-center gap-3">
                            {safeDocLink ? (
                              <a
                                href={safeDocLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-100"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Open Google Drive Folder
                              </a>
                            ) : (
                              <span className="text-xs text-gray-400 italic">
                                No Google Drive folder link attached
                              </span>
                            )}

                            {avg !== null && (
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
                                <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                                Avg Rating: {avg} / 5
                              </div>
                            )}

                            {act.workflow_status === "Done & Approved" &&
                              act.preparer_id === user?.id && (
                                <Link
                                  to={timesheetPath}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200"
                                >
                                  <Clock className="h-3.5 w-3.5" />
                                  Log Hours in Ticket Timesheet
                                </Link>
                              )}
                          </div>

                          {fb?.additional_feedback && (
                            <p className="text-xs text-gray-600 bg-gray-50 border border-gray-100 rounded-lg p-2.5 mt-2">
                              <strong>Reviewer Feedback:</strong>{" "}
                              {fb.additional_feedback}
                            </p>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap lg:flex-col items-stretch gap-2 shrink-0 lg:w-52">
                          {canPreparerSubmit && (
                            <button
                              onClick={() => handleMarkAsDone(ticket, act)}
                              disabled={saving}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {act.workflow_status === "Changes Required"
                                ? "Resubmit (Mark as Done)"
                                : "Mark as Done"}
                            </button>
                          )}

                          {canReview && (
                            <>
                              <button
                                onClick={() =>
                                  setApproveTarget({ ticket, activity: act })
                                }
                                disabled={saving}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve &amp; Rate
                              </button>
                              <button
                                onClick={() =>
                                  handleRequestChanges(ticket, act)
                                }
                                disabled={saving}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Request Changes
                              </button>
                            </>
                          )}

                          {waAction &&
                            (activeTab !== "preparer" ||
                              act.workflow_status ===
                                "Done - Approval Pending") && (
                              <a
                                href={waAction.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>{waAction.label}</span>
                              </a>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
        </>
      )}

      {/* Modals */}
      <TicketFormModal
        open={showTicketModal}
        onOpenChange={setShowTicketModal}
        editingTicket={editingTicket}
        editingActivities={
          editingTicket ? activitiesByTicket[editingTicket.id] || [] : []
        }
        volunteers={volunteers}
        projects={projects}
        projectsMap={projectsMap}
        saving={saving}
        onSave={handleSaveTicket}
      />

      <ActivityApproveModal
        target={approveTarget}
        onClose={() => setApproveTarget(null)}
        getVolunteerName={getVolunteerName}
        saving={saving}
        onSubmitApproval={handleApproveActivity}
      />

      <FinalQcHandoverModal
        target={handoverTarget}
        onClose={() => setHandoverTarget(null)}
        nextInfo={handoverTarget ? getNextPodInfo(handoverTarget) : null}
        getVolunteerName={getVolunteerName}
        saving={saving}
        onConfirmClose={handleConfirmFinalClosure}
      />
    </div>
  );
}
