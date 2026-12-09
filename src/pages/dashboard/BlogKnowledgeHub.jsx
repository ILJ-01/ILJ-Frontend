import { useState, useEffect, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { sanitizeExternalUrl } from "@/lib/security";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  BookOpen,
  Plus,
  Search,
  ExternalLink,
  MessageCircle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Star,
  ArrowUp,
  ArrowDown,
  X,
  Edit3,
  Trash2,
  Send,
  FileText,
  Users,
  Check,
  Copy,
  RefreshCw,
  ArrowRightCircle,
  RotateCcw,
  Download,
} from "lucide-react";
import {
  BLOG_KNOWLEDGE_PROJECT_ID,
  BLOG_KNOWLEDGE_PROJECT_CODE,
  CONTENT_TYPES,
  TICKET_STATUSES,
  FEEDBACK_CRITERIA,
  getBlogTicketUrl,
  getTimesheetUrl,
  generateNewTicketWhatsAppLink,
  generateDeadlineWhatsAppLink,
  generateFirstCutWhatsAppLink,
  generateApprovedWhatsAppLink,
  generateHandoverWhatsAppLink,
  exportBlogTicketsToExcel,
} from "@/lib/blogPodUtils";

const STATUS_BADGE_MAP = {
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  "Done - Approval Pending": "bg-blue-50 text-blue-700 border-blue-200",
  "Changes Required": "bg-rose-50 text-rose-700 border-rose-200",
  "Done & Approved": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Closed & Forwarded": "bg-purple-50 text-purple-700 border-purple-200",
};

const EMPTY_TICKET_FORM = {
  title: "",
  topic_description: "",
  content_type: "Blog",
  pods_linked: [],
  preparer_id: "",
  reviewer_id: "",
  submission_deadline: "",
  review_deadline: "",
  doc_link: "",
};

const EMPTY_FEEDBACK_FORM = {
  quality_of_work: 5,
  understanding_creativity: 5,
  timeliness: 5,
  ownership_responsibility: 5,
  responsiveness_revisions: 5,
  additional_feedback: "",
};

export default function BlogKnowledgeHub({ adminMode = false }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightedTicketId = searchParams.get("ticket") || "";

  // Core data
  const [tickets, setTickets] = useState([]);
  const [feedbacksByTicket, setFeedbacksByTicket] = useState({});
  const [volunteers, setVolunteers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Role & tabs: ONLY Admin, PRJ-004 Project Manager, or PRJ-004 Pod Sub-Heads
  const isHeadOrSubhead = useMemo(() => {
    if (adminMode) return true;
    if (!user) return false;
    const fromAuth = (user.managed_projects || []).some(
      (p) =>
        (p.id === BLOG_KNOWLEDGE_PROJECT_ID ||
          p.project_code === BLOG_KNOWLEDGE_PROJECT_CODE) &&
        (p.manager_id === user.id ||
          (Array.isArray(p.sub_head_ids) && p.sub_head_ids.includes(user.id)))
    );
    if (fromAuth) return true;
    // Also check live projects table in case AuthContext localStorage is stale
    return projects.some(
      (p) =>
        (p.id === BLOG_KNOWLEDGE_PROJECT_ID ||
          p.project_code === BLOG_KNOWLEDGE_PROJECT_CODE) &&
        (p.manager_id === user.id ||
          (Array.isArray(p.sub_head_ids) && p.sub_head_ids.includes(user.id)))
    );
  }, [user, adminMode, projects]);

  const [activeTab, setActiveTab] = useState("preparer"); // 'preparer' | 'reviewer' | 'head'
  const [hasInitializedTab, setHasInitializedTab] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Modals
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [editingTicket, setEditingTicket] = useState(null);
  const [ticketForm, setTicketForm] = useState(EMPTY_TICKET_FORM);
  const [podToAdd, setPodToAdd] = useState("");

  const [approveTarget, setApproveTarget] = useState(null);
  const [feedbackForm, setFeedbackForm] = useState(EMPTY_FEEDBACK_FORM);

  const [handoverTarget, setHandoverTarget] = useState(null);
  const [handoverNotes, setHandoverNotes] = useState("");

  // WhatsApp action banner after state transitions
  const [waPrompt, setWaPrompt] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (user?.id || adminMode) {
      fetchAllData();
    }
  }, [user?.id, adminMode]);

  // Default tab based on role
  useEffect(() => {
    if (loading) return;
    const hasPrep = tickets.some((t) => t.preparer_id === user?.id);
    if (isHeadOrSubhead && (!hasInitializedTab || (activeTab === "preparer" && !hasPrep))) {
      setActiveTab("head");
      setHasInitializedTab(true);
      return;
    }
    if (!hasInitializedTab) {
      const hasReview = tickets.some((t) => t.reviewer_id === user?.id);
      if (!hasPrep && hasReview) setActiveTab("reviewer");
      else setActiveTab("preparer");
      setHasInitializedTab(true);
    }
  }, [isHeadOrSubhead, loading, tickets, user?.id, hasInitializedTab, activeTab]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [ticketsRes, feedbackRes, volunteersRes, projectsRes] =
        await Promise.all([
          supabase
            .from("blog_knowledge_tickets")
            .select("*")
            .order("created_at", { ascending: false }),
          supabase.from("blog_knowledge_feedback").select("*"),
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
        ]);

      if (ticketsRes.error) throw ticketsRes.error;
      setTickets(ticketsRes.data || []);

      if (feedbackRes.data) {
        const map = {};
        feedbackRes.data.forEach((f) => {
          map[f.ticket_id] = f;
        });
        setFeedbacksByTicket(map);
      }

      setVolunteers(volunteersRes.data || []);
      setProjects(projectsRes.data || []);
    } catch (err) {
      console.error("Error loading Blog & Knowledge Pod data:", err);
    } finally {
      setLoading(false);
    }
  };

  const volunteersMap = useMemo(() => {
    const map = {};
    volunteers.forEach((v) => {
      map[v.id] = v;
    });
    return map;
  }, [volunteers]);

  const projectsMap = useMemo(() => {
    const map = {};
    projects.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [projects]);

  const getVolunteerName = (id) => {
    const v = volunteersMap[id];
    if (!v) return "Unassigned";
    return `${v.first_name || ""} ${v.last_name || ""}`.trim();
  };

  const isTicketOverdue = (ticket) => {
    if (
      ticket.status === "Done & Approved" ||
      ticket.status === "Closed & Forwarded"
    ) {
      return false;
    }
    const now = new Date();
    if (
      ticket.status === "Done - Approval Pending" &&
      ticket.review_deadline
    ) {
      return new Date(ticket.review_deadline) < now;
    }
    if (ticket.submission_deadline) {
      return new Date(ticket.submission_deadline) < now;
    }
    return false;
  };

  const isDeadlineUpcoming = (ticket) => {
    if (
      ticket.status === "Done & Approved" ||
      ticket.status === "Closed & Forwarded"
    ) {
      return false;
    }
    const targetDate =
      ticket.status === "Done - Approval Pending" && ticket.review_deadline
        ? new Date(ticket.review_deadline)
        : new Date(ticket.submission_deadline);
    const diffHours = (targetDate - new Date()) / (1000 * 60 * 60);
    return diffHours >= 0 && diffHours <= 48;
  };

  // Filtered tickets per tab
  const preparerTickets = useMemo(
    () => tickets.filter((t) => t.preparer_id === user?.id),
    [tickets, user?.id]
  );

  const reviewerTickets = useMemo(
    () => tickets.filter((t) => t.reviewer_id === user?.id),
    [tickets, user?.id]
  );

  const isReviewer = isHeadOrSubhead || reviewerTickets.length > 0;

  const displayedTickets = useMemo(() => {
    let base = tickets;
    if (activeTab === "preparer") base = preparerTickets;
    else if (activeTab === "reviewer") base = reviewerTickets;

    return base.filter((t) => {
      if (highlightedTicketId && t.id === highlightedTicketId) return true;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (typeFilter !== "all" && t.content_type !== typeFilter) return false;
      if (overdueOnly && !isTicketOverdue(t)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const prepName = getVolunteerName(t.preparer_id).toLowerCase();
        const revName = getVolunteerName(t.reviewer_id).toLowerCase();
        const matches =
          (t.title || "").toLowerCase().includes(q) ||
          (t.topic_description || "").toLowerCase().includes(q) ||
          (t.ticket_code || "").toLowerCase().includes(q) ||
          prepName.includes(q) ||
          revName.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [
    tickets,
    activeTab,
    preparerTickets,
    reviewerTickets,
    statusFilter,
    typeFilter,
    overdueOnly,
    searchQuery,
    highlightedTicketId,
    volunteersMap,
  ]);

  // KPI summary for Overall Dashboard
  const stats = useMemo(() => {
    const total = tickets.length;
    const pendingPrep = tickets.filter(
      (t) => t.status === "Pending" || t.status === "Changes Required"
    ).length;
    const awaitingReview = tickets.filter(
      (t) => t.status === "Done - Approval Pending"
    ).length;
    const overdue = tickets.filter(isTicketOverdue).length;
    const approvedOrClosed = tickets.filter(
      (t) =>
        t.status === "Done & Approved" || t.status === "Closed & Forwarded"
    ).length;
    return { total, pendingPrep, awaitingReview, overdue, approvedOrClosed };
  }, [tickets]);

  // Pod sequencing helpers
  const handleAddLinkedPod = () => {
    if (!podToAdd) return;
    const proj = projectsMap[podToAdd];
    if (!proj) return;
    if (ticketForm.pods_linked.some((p) => p.project_id === proj.id)) return;
    setTicketForm((prev) => ({
      ...prev,
      pods_linked: [
        ...prev.pods_linked,
        {
          project_id: proj.id,
          project_title: proj.title,
          sequence: prev.pods_linked.length + 1,
          status: prev.pods_linked.length === 0 ? "active" : "pending",
        },
      ],
    }));
    setPodToAdd("");
  };

  const moveLinkedPod = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= ticketForm.pods_linked.length) return;
    const updated = [...ticketForm.pods_linked];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setTicketForm((prev) => ({
      ...prev,
      pods_linked: updated.map((p, idx) => ({ ...p, sequence: idx + 1 })),
    }));
  };

  const removeLinkedPod = (projectId) => {
    setTicketForm((prev) => ({
      ...prev,
      pods_linked: prev.pods_linked
        .filter((p) => p.project_id !== projectId)
        .map((p, idx) => ({ ...p, sequence: idx + 1 })),
    }));
  };

  // Create or Edit Ticket
  const openCreateModal = () => {
    setEditingTicket(null);
    const bkPod = projectsMap[BLOG_KNOWLEDGE_PROJECT_ID];
    setTicketForm({
      ...EMPTY_TICKET_FORM,
      pods_linked: bkPod
        ? [
            {
              project_id: bkPod.id,
              project_title: bkPod.title,
              sequence: 1,
              status: "active",
            },
          ]
        : [],
    });
    setShowTicketModal(true);
  };

  const openEditModal = (ticket) => {
    setEditingTicket(ticket);
    setTicketForm({
      title: ticket.title || "",
      topic_description: ticket.topic_description || "",
      content_type: ticket.content_type || "Blog",
      pods_linked: Array.isArray(ticket.pods_linked) ? ticket.pods_linked : [],
      preparer_id: ticket.preparer_id || "",
      reviewer_id: ticket.reviewer_id || "",
      submission_deadline: ticket.submission_deadline
        ? ticket.submission_deadline.slice(0, 10)
        : "",
      review_deadline: ticket.review_deadline
        ? ticket.review_deadline.slice(0, 10)
        : "",
      doc_link: ticket.doc_link || "",
    });
    setShowTicketModal(true);
  };

  const handleSaveTicket = async (e) => {
    e.preventDefault();
    if (!ticketForm.title.trim()) return alert("Please enter a topic/title.");
    if (!ticketForm.preparer_id) return alert("Please select a preparer.");
    if (!ticketForm.reviewer_id) return alert("Please select a reviewer.");
    if (!ticketForm.submission_deadline)
      return alert("Please set a submission deadline.");

    const rawDocLink = ticketForm.doc_link.trim();
    const safeDocLink = rawDocLink ? sanitizeExternalUrl(rawDocLink) : null;
    if (rawDocLink && !safeDocLink) {
      return alert(
        "Please enter a valid Google Drive folder URL starting with https:// or http://."
      );
    }

    setSaving(true);
    try {
      const payload = {
        title: ticketForm.title.trim(),
        topic_description: ticketForm.topic_description.trim() || null,
        content_type: ticketForm.content_type,
        pods_linked: ticketForm.pods_linked,
        preparer_id: ticketForm.preparer_id,
        reviewer_id: ticketForm.reviewer_id,
        submission_deadline: new Date(
          `${ticketForm.submission_deadline}T23:59:00`
        ).toISOString(),
        review_deadline: ticketForm.review_deadline
          ? new Date(`${ticketForm.review_deadline}T23:59:00`).toISOString()
          : null,
        doc_link: safeDocLink,
      };

      if (editingTicket) {
        const { data, error } = await supabase
          .from("blog_knowledge_tickets")
          .update(payload)
          .eq("id", editingTicket.id)
          .select()
          .single();

        if (error) throw error;
        setTickets((prev) =>
          prev.map((t) => (t.id === data.id ? data : t))
        );
        setShowTicketModal(false);
        showToast("Ticket updated successfully.");
      } else {
        const { data, error } = await supabase
          .from("blog_knowledge_tickets")
          .insert({
            ...payload,
            created_by: user?.id || null,
            status: "Pending",
          })
          .select()
          .single();

        if (error) throw error;

        // In-app notification to preparer
        await supabase.from("notifications").insert({
          user_id: data.preparer_id,
          message: `New Blog & Knowledge ticket assigned: "${data.title}" (${data.ticket_code}).`,
          type: "blog_knowledge_ticket",
        });

        setTickets((prev) => [data, ...prev]);
        setShowTicketModal(false);
        showToast(`Ticket ${data.ticket_code} created!`);

        const preparer = volunteersMap[data.preparer_id];
        if (preparer?.mobile_number) {
          setWaPrompt({
            label: `Notify Preparer (${getVolunteerName(data.preparer_id)}) via WhatsApp`,
            description: `Ticket ${data.ticket_code} has been created. Send the assignment details and Google Drive folder link to the preparer on WhatsApp.`,
            url: generateNewTicketWhatsAppLink({
              phone: preparer.mobile_number,
              preparerName: getVolunteerName(data.preparer_id),
              ticketCode: data.ticket_code,
              title: data.title,
              topicDescription: data.topic_description,
              contentType: data.content_type,
              deadline: data.submission_deadline,
              docLink: data.doc_link,
              ticketUrl: getBlogTicketUrl(data.id),
            }),
          });
        }
      }
    } catch (err) {
      console.error("Save ticket error:", err);
      alert("Failed to save ticket: " + (err.message || "Unknown error"));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTicket = async (ticket) => {
    if (!confirm(`Delete ticket ${ticket.ticket_code} ("${ticket.title}")?`))
      return;
    try {
      const { error } = await supabase
        .from("blog_knowledge_tickets")
        .delete()
        .eq("id", ticket.id);
      if (error) throw error;
      setTickets((prev) => prev.filter((t) => t.id !== ticket.id));
      showToast(`Ticket ${ticket.ticket_code} deleted.`);
    } catch (err) {
      console.error("Delete error:", err);
      alert("Failed to delete ticket.");
    }
  };

  // Preparer Action: Mark as Done -> sets 10-day review deadline & prompts WhatsApp to Reviewer
  const handleMarkAsDone = async (ticket) => {
    setSaving(true);
    try {
      const now = new Date();
      const reviewDeadline = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);

      const { data, error } = await supabase
        .from("blog_knowledge_tickets")
        .update({
          status: "Done - Approval Pending",
          submitted_at: now.toISOString(),
          review_deadline: reviewDeadline.toISOString(),
        })
        .eq("id", ticket.id)
        .select()
        .single();

      if (error) throw error;

      if (ticket.reviewer_id) {
        await supabase.from("notifications").insert({
          user_id: ticket.reviewer_id,
          message: `First cut ready for review: "${ticket.title}" (${ticket.ticket_code}). 10-day review deadline started.`,
          type: "blog_knowledge_review",
        });
      }

      setTickets((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      showToast("Marked as Done! 10-day review deadline started.");

      const reviewer = volunteersMap[data.reviewer_id];
      if (reviewer?.mobile_number) {
        setWaPrompt({
          label: `Notify Reviewer (${getVolunteerName(data.reviewer_id)}) via WhatsApp`,
          description: `First cut submitted and 10-day review deadline started. Send the WhatsApp notification to the reviewer.`,
          url: generateFirstCutWhatsAppLink({
            phone: reviewer.mobile_number,
            reviewerName: getVolunteerName(data.reviewer_id),
            preparerName: getVolunteerName(data.preparer_id),
            ticketCode: data.ticket_code,
            title: data.title,
            reviewDeadline: data.review_deadline,
            docLink: data.doc_link,
            ticketUrl: getBlogTicketUrl(data.id),
          }),
        });
      }
    } catch (err) {
      console.error("Mark as Done error:", err);
      alert("Failed to submit work.");
    } finally {
      setSaving(false);
    }
  };

  // Reviewer Action: Request Changes
  const handleRequestChanges = async (ticket) => {
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from("blog_knowledge_tickets")
        .update({ status: "Changes Required" })
        .eq("id", ticket.id)
        .select()
        .single();

      if (error) throw error;

      if (ticket.preparer_id) {
        await supabase.from("notifications").insert({
          user_id: ticket.preparer_id,
          message: `Changes requested on "${ticket.title}" (${ticket.ticket_code}). Please check comments in the Google Drive folder.`,
          type: "blog_knowledge_changes",
        });
      }

      setTickets((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      showToast("Status updated to Changes Required.");
    } catch (err) {
      console.error("Request changes error:", err);
      alert("Failed to request changes.");
    } finally {
      setSaving(false);
    }
  };

  // Reviewer Action: Approve & Submit 5-Star Feedback
  const openApproveModal = (ticket) => {
    setApproveTarget(ticket);
    setFeedbackForm(EMPTY_FEEDBACK_FORM);
  };

  const handleApproveAndSubmitFeedback = async (e) => {
    e.preventDefault();
    if (!approveTarget) return;
    setSaving(true);
    try {
      const { data: fbData, error: fbError } = await supabase
        .from("blog_knowledge_feedback")
        .upsert(
          {
            ticket_id: approveTarget.id,
            volunteer_id: approveTarget.preparer_id,
            reviewer_id: user?.id || null,
            quality_of_work: feedbackForm.quality_of_work,
            understanding_creativity: feedbackForm.understanding_creativity,
            timeliness: feedbackForm.timeliness,
            ownership_responsibility: feedbackForm.ownership_responsibility,
            responsiveness_revisions: feedbackForm.responsiveness_revisions,
            additional_feedback: feedbackForm.additional_feedback.trim() || null,
          },
          { onConflict: "ticket_id" }
        )
        .select()
        .single();

      if (fbError) throw fbError;

      const { data: updatedTicket, error: ticketError } = await supabase
        .from("blog_knowledge_tickets")
        .update({
          status: "Done & Approved",
          approved_at: new Date().toISOString(),
        })
        .eq("id", approveTarget.id)
        .select()
        .single();

      if (ticketError) throw ticketError;

      if (approveTarget.preparer_id) {
        await supabase.from("notifications").insert({
          user_id: approveTarget.preparer_id,
          message: `Your work on "${approveTarget.title}" (${approveTarget.ticket_code}) has been approved! Please submit your timesheet.`,
          type: "blog_knowledge_approved",
        });
      }

      setFeedbacksByTicket((prev) => ({
        ...prev,
        [approveTarget.id]: fbData,
      }));
      setTickets((prev) =>
        prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
      );

      const preparer = volunteersMap[updatedTicket.preparer_id];
      setApproveTarget(null);
      showToast("Work approved and 5-star feedback recorded!");

      if (preparer?.mobile_number) {
        setWaPrompt({
          label: `Notify Preparer (${getVolunteerName(updatedTicket.preparer_id)}) with Timesheet Link`,
          description: `Preparer's work is approved. Send the WhatsApp message with the direct timesheet link.`,
          url: generateApprovedWhatsAppLink({
            phone: preparer.mobile_number,
            preparerName: getVolunteerName(updatedTicket.preparer_id),
            ticketCode: updatedTicket.ticket_code,
            title: updatedTicket.title,
            timesheetUrl: getTimesheetUrl(),
            ticketUrl: getBlogTicketUrl(updatedTicket.id),
          }),
        });
      }
    } catch (err) {
      console.error("Approve error:", err);
      alert("Failed to approve ticket: " + (err.message || "Unknown error"));
    } finally {
      setSaving(false);
    }
  };

  // Pod Head Action: Finalise, Close & Forward to Next Pod
  const openHandoverModal = (ticket) => {
    setHandoverTarget(ticket);
    setHandoverNotes(ticket.handover_notes || "");
  };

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

  const handleCloseAndForward = async (e) => {
    e.preventDefault();
    if (!handoverTarget) return;
    setSaving(true);
    try {
      const linked = Array.isArray(handoverTarget.pods_linked)
        ? [...handoverTarget.pods_linked]
        : [];
      const currIdx = handoverTarget.current_pod_index || 0;
      const nextIdx = currIdx + 1;

      const updatedPods = linked.map((p, idx) => {
        if (idx === currIdx) {
          return { ...p, status: "completed", completed_at: new Date().toISOString() };
        }
        if (idx === nextIdx) {
          return { ...p, status: "active" };
        }
        return p;
      });

      const { data: updatedTicket, error } = await supabase
        .from("blog_knowledge_tickets")
        .update({
          pods_linked: updatedPods,
          current_pod_index: nextIdx < updatedPods.length ? nextIdx : currIdx,
          status: "Closed & Forwarded",
          closed_at: new Date().toISOString(),
          handover_notes: handoverNotes.trim() || null,
        })
        .eq("id", handoverTarget.id)
        .select()
        .single();

      if (error) throw error;

      const nextInfo = getNextPodInfo(handoverTarget);
      if (nextInfo?.headVol?.id) {
        await supabase.from("notifications").insert({
          user_id: nextInfo.headVol.id,
          message: `Ticket "${handoverTarget.title}" (${handoverTarget.ticket_code}) has been forwarded to ${nextInfo.nextPod.project_title}.`,
          type: "blog_knowledge_handover",
        });
      }

      setTickets((prev) =>
        prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
      );
      setHandoverTarget(null);
      showToast("Ticket closed and forwarded!");

      if (nextInfo?.headVol?.mobile_number) {
        setWaPrompt({
          label: `Notify Next Pod Head (${getVolunteerName(nextInfo.headVol.id)}) via WhatsApp`,
          description: `Forwarded to ${nextInfo.nextPod.project_title}. Send the WhatsApp notification with the final Google Drive folder link.`,
          url: generateHandoverWhatsAppLink({
            phone: nextInfo.headVol.mobile_number,
            nextPodHeadName: getVolunteerName(nextInfo.headVol.id),
            nextPodTitle: nextInfo.nextPod.project_title,
            ticketCode: updatedTicket.ticket_code,
            title: updatedTicket.title,
            docLink: updatedTicket.doc_link,
            ticketUrl: getBlogTicketUrl(updatedTicket.id),
          }),
        });
      }
    } catch (err) {
      console.error("Handover error:", err);
      alert("Failed to close & forward ticket.");
    } finally {
      setSaving(false);
    }
  };

  // Helper to get the right contextual WhatsApp button for any ticket row
  const getTicketWhatsAppAction = (ticket) => {
    const ticketUrl = getBlogTicketUrl(ticket.id);
    const preparer = volunteersMap[ticket.preparer_id];
    const reviewer = volunteersMap[ticket.reviewer_id];

    if (ticket.status === "Pending" || ticket.status === "Changes Required") {
      if (!preparer?.mobile_number) return null;
      const overdue = isTicketOverdue(ticket);
      const upcoming = isDeadlineUpcoming(ticket);
      if (overdue || upcoming) {
        return {
          label: overdue ? "Remind Preparer (Overdue)" : "Remind Preparer",
          url: generateDeadlineWhatsAppLink({
            phone: preparer.mobile_number,
            volunteerName: getVolunteerName(ticket.preparer_id),
            ticketCode: ticket.ticket_code,
            title: ticket.title,
            deadline: ticket.submission_deadline,
            isOverdue: overdue,
            docLink: ticket.doc_link,
            ticketUrl,
          }),
        };
      }
      return {
        label: "Notify Preparer",
        url: generateNewTicketWhatsAppLink({
          phone: preparer.mobile_number,
          preparerName: getVolunteerName(ticket.preparer_id),
          ticketCode: ticket.ticket_code,
          title: ticket.title,
          topicDescription: ticket.topic_description,
          contentType: ticket.content_type,
          deadline: ticket.submission_deadline,
          docLink: ticket.doc_link,
          ticketUrl,
        }),
      };
    }

    if (ticket.status === "Done - Approval Pending") {
      if (!reviewer?.mobile_number) return null;
      const overdue = isTicketOverdue(ticket);
      const upcoming = isDeadlineUpcoming(ticket);
      if (overdue || upcoming) {
        return {
          label: overdue ? "Remind Reviewer (Overdue)" : "Remind Reviewer",
          url: generateDeadlineWhatsAppLink({
            phone: reviewer.mobile_number,
            volunteerName: getVolunteerName(ticket.reviewer_id),
            ticketCode: ticket.ticket_code,
            title: ticket.title,
            deadline: ticket.review_deadline,
            isOverdue: overdue,
            docLink: ticket.doc_link,
            ticketUrl,
          }),
        };
      }
      return {
        label: "Notify Reviewer",
        url: generateFirstCutWhatsAppLink({
          phone: reviewer.mobile_number,
          reviewerName: getVolunteerName(ticket.reviewer_id),
          preparerName: getVolunteerName(ticket.preparer_id),
          ticketCode: ticket.ticket_code,
          title: ticket.title,
          reviewDeadline: ticket.review_deadline,
          docLink: ticket.doc_link,
          ticketUrl,
        }),
      };
    }

    if (ticket.status === "Done & Approved") {
      if (!preparer?.mobile_number) return null;
      return {
        label: "Send Timesheet Link",
        url: generateApprovedWhatsAppLink({
          phone: preparer.mobile_number,
          preparerName: getVolunteerName(ticket.preparer_id),
          ticketCode: ticket.ticket_code,
          title: ticket.title,
          timesheetUrl: getTimesheetUrl(),
          ticketUrl,
        }),
      };
    }

    if (ticket.status === "Closed & Forwarded") {
      const linked = Array.isArray(ticket.pods_linked) ? ticket.pods_linked : [];
      const currPod = linked[ticket.current_pod_index];
      const proj = currPod ? projectsMap[currPod.project_id] : null;
      const headId = proj?.manager_id || proj?.sub_head_ids?.[0];
      const headVol = headId ? volunteersMap[headId] : null;
      if (!headVol?.mobile_number) return null;
      return {
        label: "Notify Next Pod Head",
        url: generateHandoverWhatsAppLink({
          phone: headVol.mobile_number,
          nextPodHeadName: getVolunteerName(headVol.id),
          nextPodTitle: currPod?.project_title,
          ticketCode: ticket.ticket_code,
          title: ticket.title,
          docLink: ticket.doc_link,
          ticketUrl,
        }),
      };
    }

    return null;
  };

  const handleExportExcel = async () => {
    if (displayedTickets.length === 0) {
      showToast("No tickets available to export.");
      return;
    }
    try {
      await exportBlogTicketsToExcel({
        tickets: displayedTickets,
        feedbacksByTicket,
        volunteersMap,
        isTicketOverdue,
      });
      showToast(
        `Exported ${displayedTickets.length} ticket${
          displayedTickets.length === 1 ? "" : "s"
        } to Excel.`
      );
    } catch (err) {
      console.error("Excel export error:", err);
      alert("Failed to export tickets to Excel.");
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-gray-500">
        Loading Blog & Knowledge Pod workspace...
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
            <BookOpen className="h-6 w-6 text-[#ae2b2b]" />
            Blog & Knowledge Pod
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage content tickets, review submissions, five-star ratings, and pod handovers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportExcel}
            disabled={displayedTickets.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 text-sm font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Export the currently listed tickets and details to Excel"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            Export Excel
          </button>
          <button
            onClick={fetchAllData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 text-sm font-medium transition cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          {isHeadOrSubhead && (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Ticket
            </button>
          )}
        </div>
      </div>

      {/* WhatsApp Action Prompt Banner (same wa.me pattern as Ask Question) */}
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
            Overall Pod Dashboard ({tickets.length})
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
          My Preparer Tickets ({preparerTickets.length})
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
            Reviewer Queue ({reviewerTickets.length})
          </button>
        )}
      </div>

      {/* KPI Cards for Overall Pod Dashboard */}
      {activeTab === "head" && isHeadOrSubhead && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-gray-500">Total Tickets</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{stats.total}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-amber-600">Pending Submissions</p>
            <p className="text-2xl font-bold text-amber-700 mt-1">
              {stats.pendingPrep}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-blue-600">Awaiting Review</p>
            <p className="text-2xl font-bold text-blue-700 mt-1">
              {stats.awaitingReview}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-rose-600">Overdue Work</p>
            <p className="text-2xl font-bold text-rose-700 mt-1">{stats.overdue}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm col-span-2 sm:col-span-1">
            <p className="text-xs font-medium text-emerald-600">
              Approved / Forwarded
            </p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">
              {stats.approvedOrClosed}
            </p>
          </div>
        </div>
      )}

      {/* Highlighted Ticket Banner */}
      {highlightedTicketId && (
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

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by topic, ticket code, preparer, or reviewer..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:border-[#ae2b2b]"
        >
          <option value="all">All Statuses</option>
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:border-[#ae2b2b]"
        >
          <option value="all">All Content Types</option>
          {CONTENT_TYPES.map((ct) => (
            <option key={ct} value={ct}>
              {ct}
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

      {/* Ticket List */}
      {displayedTickets.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center shadow-sm">
          <BookOpen className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-900">
            No tickets found
          </h3>
          <p className="text-sm text-gray-500 mt-1">
            {activeTab === "preparer"
              ? "You currently have no content preparation tickets assigned."
              : activeTab === "reviewer"
              ? "No tickets are assigned to you for review."
              : "Create a new ticket to get started."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedTickets.map((ticket) => {
            const overdue = isTicketOverdue(ticket);
            const upcoming = isDeadlineUpcoming(ticket);
            const feedback = feedbacksByTicket[ticket.id];
            const waAction = getTicketWhatsAppAction(ticket);
            const canPreparerSubmit =
              ticket.preparer_id === user?.id &&
              (ticket.status === "Pending" ||
                ticket.status === "Changes Required");
            const canReview =
              (ticket.reviewer_id === user?.id || isHeadOrSubhead) &&
              ticket.status === "Done - Approval Pending";
            const canHandover =
              isHeadOrSubhead && ticket.status === "Done & Approved";
            const linkedPods = Array.isArray(ticket.pods_linked)
              ? ticket.pods_linked
              : [];

            return (
              <div
                key={ticket.id}
                className={`bg-white rounded-xl border shadow-sm p-5 transition ${
                  highlightedTicketId === ticket.id
                    ? "border-[#ae2b2b] ring-2 ring-[#ae2b2b]/15"
                    : "border-gray-200"
                }`}
              >
                {/* Top row: Code, Content Type, Status, Overdue, Actions */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-gray-100 text-gray-800">
                        {ticket.ticket_code}
                      </span>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[#ae2b2b]/10 text-[#ae2b2b]">
                        {ticket.content_type}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          STATUS_BADGE_MAP[ticket.status] ||
                          "bg-gray-100 text-gray-700 border-gray-200"
                        }`}
                      >
                        {ticket.status}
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
                          Topic Description & Overview
                        </span>
                        {ticket.topic_description}
                      </div>
                    )}

                    {/* Metadata grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 text-xs text-gray-600">
                      <div>
                        <span className="text-gray-400 block">Preparer</span>
                        <span className="font-semibold text-gray-800">
                          {getVolunteerName(ticket.preparer_id)}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Reviewer</span>
                        <span className="font-semibold text-gray-800">
                          {getVolunteerName(ticket.reviewer_id)}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">
                          Submission Deadline
                        </span>
                        <span className="font-semibold text-gray-800">
                          {ticket.submission_deadline
                            ? new Date(
                                ticket.submission_deadline
                              ).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">
                          10-Day Review Deadline
                        </span>
                        <span className="font-semibold text-gray-800">
                          {ticket.review_deadline
                            ? new Date(
                                ticket.review_deadline
                              ).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : "Starts on submission"}
                        </span>
                      </div>
                    </div>

                    {/* Linked Pods Sequence */}
                    {linkedPods.length > 0 && (
                      <div className="pt-2 flex flex-wrap items-center gap-1.5 text-xs">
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

                    {/* Google Drive Folder Link & Feedback Summary */}
                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      {(() => {
                        const safeDocLink = sanitizeExternalUrl(ticket.doc_link);
                        return safeDocLink ? (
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
                        );
                      })()}

                      {feedback && (
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
                          <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                          <span>
                            Avg Rating:{" "}
                            {(
                              (feedback.quality_of_work +
                                feedback.understanding_creativity +
                                feedback.timeliness +
                                feedback.ownership_responsibility +
                                feedback.responsiveness_revisions) /
                              5
                            ).toFixed(1)}{" "}
                            / 5
                          </span>
                        </div>
                      )}

                      {ticket.status === "Done & Approved" &&
                        ticket.preparer_id === user?.id && (
                          <Link
                            to="/dashboard/timesheet"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Log Hours in Timesheet
                          </Link>
                        )}
                    </div>

                    {feedback?.additional_feedback && (
                      <p className="text-xs text-gray-600 bg-gray-50 border border-gray-100 rounded-lg p-2.5 mt-2">
                        <strong>Reviewer Feedback:</strong>{" "}
                        {feedback.additional_feedback}
                      </p>
                    )}

                    {ticket.handover_notes && (
                      <p className="text-xs text-purple-800 bg-purple-50 border border-purple-100 rounded-lg p-2.5 mt-2">
                        <strong>Handover Notes:</strong> {ticket.handover_notes}
                      </p>
                    )}
                  </div>

                  {/* Action Buttons Column */}
                  <div className="flex flex-wrap lg:flex-col items-stretch gap-2 shrink-0 lg:w-52">
                    {/* Preparer: Mark as Done */}
                    {canPreparerSubmit && (
                      <button
                        onClick={() => handleMarkAsDone(ticket)}
                        disabled={saving}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {ticket.status === "Changes Required"
                          ? "Resubmit (Mark as Done)"
                          : "Mark as Done"}
                      </button>
                    )}

                    {/* Reviewer / Pod Head: Approve or Request Changes */}
                    {canReview && (
                      <>
                        <button
                          onClick={() => openApproveModal(ticket)}
                          disabled={saving}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve & Rate
                        </button>
                        <button
                          onClick={() => handleRequestChanges(ticket)}
                          disabled={saving}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Request Changes
                        </button>
                      </>
                    )}

                    {/* Pod Head: Finalise & Forward */}
                    {canHandover && (
                      <button
                        onClick={() => openHandoverModal(ticket)}
                        disabled={saving}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                      >
                        <ArrowRightCircle className="h-3.5 w-3.5" />
                        Close & Forward Pod
                      </button>
                    )}

                    {/* Contextual WhatsApp Action (Ask Question logic)
                        On preparer tab: only show Notify/Remind Reviewer when submitted for review */}
                    {waAction &&
                      (activeTab !== "preparer" ||
                        ticket.status === "Done - Approval Pending") && (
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

                    {/* Copy Ticket Link (Pod Head / Reviewer only) */}
                    {activeTab !== "preparer" && (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(getBlogTicketUrl(ticket.id));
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
                    )}

                    {/* Pod Head Management: Edit & Delete */}
                    {isHeadOrSubhead && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => openEditModal(ticket)}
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
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Ticket Modal */}
      <Dialog open={showTicketModal} onOpenChange={setShowTicketModal}>
        <DialogContent className="bg-white text-gray-900 max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
          <DialogHeader>
            <DialogTitle>
              {editingTicket
                ? `Edit Ticket (${editingTicket.ticket_code})`
                : "Create Blog & Knowledge Ticket"}
            </DialogTitle>
            <DialogDescription>
              Fill in the ticket details, topic overview, linked pod sequence, preparer, reviewer, and Google Drive folder link.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTicket} className="space-y-4 pt-2">
            {/* Topic / Title */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Topic / Title <span className="text-[#ae2b2b]">*</span>
              </label>
              <input
                type="text"
                required
                value={ticketForm.title}
                onChange={(e) =>
                  setTicketForm({ ...ticketForm, title: e.target.value })
                }
                placeholder="e.g., Significance of Paryushan Parva"
                className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            {/* Topic Description / Overview */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Topic Description / Overview
              </label>
              <textarea
                rows={3}
                value={ticketForm.topic_description}
                onChange={(e) =>
                  setTicketForm({
                    ...ticketForm,
                    topic_description: e.target.value,
                  })
                }
                placeholder="Briefly describe the topic, key points, angle, or overview for the preparer and reviewer..."
                className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            {/* Content Type & Submission Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Content Type <span className="text-[#ae2b2b]">*</span>
                </label>
                <select
                  value={ticketForm.content_type}
                  onChange={(e) =>
                    setTicketForm({
                      ...ticketForm,
                      content_type: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
                >
                  {CONTENT_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Submission Deadline <span className="text-[#ae2b2b]">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={ticketForm.submission_deadline}
                  onChange={(e) =>
                    setTicketForm({
                      ...ticketForm,
                      submission_deadline: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
                />
              </div>
            </div>

            {/* Edit-only Review Deadline override */}
            {editingTicket && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Review Deadline (Optional override)
                </label>
                <input
                  type="date"
                  value={ticketForm.review_deadline}
                  onChange={(e) =>
                    setTicketForm({
                      ...ticketForm,
                      review_deadline: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
                />
              </div>
            )}

            {/* Preparer & Reviewer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Preparer <span className="text-[#ae2b2b]">*</span>
                </label>
                <select
                  required
                  value={ticketForm.preparer_id}
                  onChange={(e) =>
                    setTicketForm({
                      ...ticketForm,
                      preparer_id: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
                >
                  <option value="">Select Preparer</option>
                  {volunteers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.first_name} {v.last_name} ({v.ilj_id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Reviewer <span className="text-[#ae2b2b]">*</span>
                </label>
                <select
                  required
                  value={ticketForm.reviewer_id}
                  onChange={(e) =>
                    setTicketForm({
                      ...ticketForm,
                      reviewer_id: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
                >
                  <option value="">Select Reviewer</option>
                  {volunteers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.first_name} {v.last_name} ({v.ilj_id})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Google Drive Folder Link (simple URL input) */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Google Drive Folder Link
              </label>
              <input
                type="url"
                value={ticketForm.doc_link}
                onChange={(e) =>
                  setTicketForm({ ...ticketForm, doc_link: e.target.value })
                }
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Link to the Google Drive folder containing the main doc and any supporting material.
              </p>
            </div>

            {/* Pods Linked & Sequence */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Pods Linked (Arrange Sequence)
              </label>
              <div className="flex gap-2 mb-2">
                <select
                  value={podToAdd}
                  onChange={(e) => setPodToAdd(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
                >
                  <option value="">Select a Pod to add to sequence...</option>
                  {projects
                    .filter(
                      (p) =>
                        !ticketForm.pods_linked.some(
                          (lp) => lp.project_id === p.id
                        )
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.project_code})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddLinkedPod}
                  className="px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold cursor-pointer"
                >
                  Add Pod
                </button>
              </div>

              {ticketForm.pods_linked.length > 0 && (
                <div className="space-y-1.5 bg-gray-50 p-3 rounded-lg border border-gray-200">
                  {ticketForm.pods_linked.map((pod, idx) => (
                    <div
                      key={pod.project_id}
                      className="flex items-center justify-between bg-white px-3 py-1.5 rounded border border-gray-200 text-xs"
                    >
                      <span className="font-medium text-gray-800">
                        {idx + 1}. {pod.project_title}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveLinkedPod(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-gray-500 hover:text-gray-800 disabled:opacity-30 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLinkedPod(idx, 1)}
                          disabled={idx === ticketForm.pods_linked.length - 1}
                          className="p-1 text-gray-500 hover:text-gray-800 disabled:opacity-30 cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeLinkedPod(pod.project_id)}
                          className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                          title="Remove"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter className="pt-2">
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingTicket
                  ? "Save Changes"
                  : "Create Ticket"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Five-Star Performance Rating Modal (Part C) */}
      <Dialog
        open={!!approveTarget}
        onOpenChange={(open) => !open && setApproveTarget(null)}
      >
        <DialogContent className="bg-white text-gray-900 max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
          <DialogHeader>
            <DialogTitle>Approve Work & 5-Star Performance Rating</DialogTitle>
            <DialogDescription>
              Rate {getVolunteerName(approveTarget?.preparer_id)} for "
              {approveTarget?.title}" ({approveTarget?.ticket_code}).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleApproveAndSubmitFeedback} className="space-y-4 pt-2">
            {FEEDBACK_CRITERIA.map((criterion) => (
              <div
                key={criterion.key}
                className="bg-gray-50 rounded-lg p-3 border border-gray-200"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-gray-900">
                    {criterion.label}
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() =>
                          setFeedbackForm((prev) => ({
                            ...prev,
                            [criterion.key]: star,
                          }))
                        }
                        className="p-0.5 cursor-pointer"
                      >
                        <Star
                          className={`h-5 w-5 transition ${
                            star <= feedbackForm[criterion.key]
                              ? "fill-amber-400 text-amber-400"
                              : "text-gray-300"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-1">{criterion.question}</p>
              </div>
            ))}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Additional Feedback (Optional)
              </label>
              <textarea
                rows={3}
                value={feedbackForm.additional_feedback}
                onChange={(e) =>
                  setFeedbackForm({
                    ...feedbackForm,
                    additional_feedback: e.target.value,
                  })
                }
                placeholder="Share appreciation, strengths, or areas of improvement..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saving ? "Approving..." : "Approve & Submit Rating"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Finalisation & Handover Modal */}
      <Dialog
        open={!!handoverTarget}
        onOpenChange={(open) => !open && setHandoverTarget(null)}
      >
        <DialogContent className="bg-white text-gray-900 max-w-md shadow-2xl border border-gray-200">
          <DialogHeader>
            <DialogTitle>Close & Forward to Next Pod</DialogTitle>
            <DialogDescription>
              Finalise "{handoverTarget?.title}" ({handoverTarget?.ticket_code})
              and trigger the next pod's workflow.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCloseAndForward} className="space-y-4 pt-2">
            {(() => {
              const nextInfo = getNextPodInfo(handoverTarget);
              if (!nextInfo) {
                return (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
                    This is the final pod in the sequence. Closing will mark the
                    ticket as <strong>Closed & Forwarded</strong>.
                  </div>
                );
              }
              return (
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 text-xs text-purple-900 space-y-1">
                  <p>
                    <strong>Next Pod:</strong> {nextInfo.nextPod.project_title}
                  </p>
                  <p>
                    <strong>Next Pod Head:</strong>{" "}
                    {nextInfo.headVol
                      ? getVolunteerName(nextInfo.headVol.id)
                      : "Not assigned"}
                  </p>
                </div>
              );
            })()}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Handover Notes (Optional)
              </label>
              <textarea
                rows={3}
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                placeholder="Any notes or instructions for the next pod..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => setHandoverTarget(null)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saving ? "Forwarding..." : "Close & Forward"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
