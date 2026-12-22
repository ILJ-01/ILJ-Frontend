import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { sanitizeExternalUrl, getSafeErrorMessage } from "@/lib/security";
import { formatWhatsAppPhone } from "@/lib/questionUtils";
import {
  POD_TICKET_CONFIGS,
  POD_CONFIG_BY_CODE,
  JAINIFIC_PROJECT_ID,
} from "@/lib/podVolunteerFilter";
import {
  BLOG_KNOWLEDGE_PROJECT_ID,
  CONTENT_TYPES,
  getBlogTicketUrl,
  generateNewTicketWhatsAppLink,
} from "@/lib/blogPodUtils";
import {
  DIGITAL_JINSHASAN_ACTIVITIES,
  DIGITAL_JINSHASAN_PROJECT_ID,
  REQUIREMENT_STATUSES,
  getDigitalTicketUrl,
  generateActivityAssignedWhatsAppLink,
} from "@/lib/digitalJinshasanUtils";
import PodVolunteerSelect from "@/components/PodVolunteerSelect";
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
  Film,
  Sparkles,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  X,
  CheckCircle2,
  HelpCircle,
  MinusCircle,
  MessageCircle,
  ExternalLink,
} from "lucide-react";

const POD_ICONS = {
  "PRJ-004": BookOpen,
  "PRJ-001": Film,
  "PRJ-003": Sparkles,
};

function buildDefaultDjActivities(defaultReviewerId = "") {
  return DIGITAL_JINSHASAN_ACTIVITIES.map((def) => ({
    activity_key: def.key,
    activity_name: def.name,
    requirement_status: "Not Required",
    preparer_id: "",
    reviewer_id: defaultReviewerId || "",
    submission_deadline: "",
    instructions: "",
  }));
}

export default function CommonCreateTicketModal({
  open,
  onOpenChange,
  onCreated,
  isAdminContext = false,
  initialPodCode = "", // open directly on a Pod's ticket form (Pod Head dashboard)
  allowedPodCodes = null, // null = all Pods (admin / CP / VCP); otherwise only these Pod codes
}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedPodCode, setSelectedPodCode] = useState("");
  const [volunteers, setVolunteers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createdResult, setCreatedResult] = useState(null); // { summary, waLabel, waUrl, podConfig }

  // Blog & Knowledge form
  const [bkForm, setBkForm] = useState({
    title: "",
    topic_description: "",
    content_type: "Blog",
    submission_deadline: "",
    preparer_id: "",
    reviewer_id: "",
    doc_link: "",
    pods_linked: [],
  });

  // Digital Jinshasan form
  const [djForm, setDjForm] = useState({
    title: "",
    topic_description: "",
    source_ticket_code: "",
    doc_link: "",
    instructions: "",
    pods_linked: [],
  });
  const [djActivities, setDjActivities] = useState([]);

  // Jainific form
  const [jnForm, setJnForm] = useState({
    title: "",
    description: "",
    deadline: "",
    assignee_id: "",
  });

  const [podToAdd, setPodToAdd] = useState("");
  const [autoSelectedPod, setAutoSelectedPod] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelectedPodCode("");
    setCreatedResult(null);
    setPodToAdd("");
    setAutoSelectedPod(false);
    loadLookups();
  }, [open]);

  const loadLookups = async () => {
    setLoadingLookups(true);
    try {
      const [volRes, projRes] = await Promise.all([
        supabase
          .from("volunteers")
          .select(
            "id, ilj_id, first_name, last_name, mobile_number, email, activity_status, volunteering_preference1, volunteering_preference2, volunteering_preference3"
          )
          .neq("activity_status", "Suspended")
          .order("first_name", { ascending: true }),
        supabase
          .from("projects")
          .select("id, project_code, title, manager_id, sub_head_ids, status")
          .neq("status", "archived")
          .order("title", { ascending: true }),
      ]);
      setVolunteers(volRes.data || []);
      setProjects(projRes.data || []);
    } catch (err) {
      console.error("CommonCreateTicket lookups error:", err?.message || err);
    } finally {
      setLoadingLookups(false);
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

  const getVolName = (id) => {
    const v = volunteersMap[id];
    if (!v) return "Volunteer";
    return `${v.first_name || ""} ${v.last_name || ""}`.trim();
  };

  const handleSelectPod = (podCode) => {
    setSelectedPodCode(podCode);
    setCreatedResult(null);
    setPodToAdd("");

    if (podCode === "PRJ-004") {
      const bkPod = projectsMap[BLOG_KNOWLEDGE_PROJECT_ID];
      setBkForm({
        title: "",
        topic_description: "",
        content_type: "Blog",
        submission_deadline: "",
        preparer_id: "",
        reviewer_id: "",
        doc_link: "",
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
    } else if (podCode === "PRJ-001") {
      const djPod = projectsMap[DIGITAL_JINSHASAN_PROJECT_ID];
      const defaultReviewer =
        djPod?.manager_id || djPod?.sub_head_ids?.[0] || "";
      setDjForm({
        title: "",
        topic_description: "",
        source_ticket_code: "",
        doc_link: "",
        instructions: "",
        pods_linked: djPod
          ? [
              {
                project_id: djPod.id,
                project_title: djPod.title,
                sequence: 1,
                status: "active",
              },
            ]
          : [],
      });
      setDjActivities(buildDefaultDjActivities(defaultReviewer));
    } else if (podCode === "PRJ-003") {
      setJnForm({
        title: "",
        description: "",
        deadline: "",
        assignee_id: "",
      });
    }
  };

  // Linked pod helpers for BK or DJ
  const activePodList =
    selectedPodCode === "PRJ-004" ? bkForm.pods_linked : djForm.pods_linked;
  const setActivePodList = (updater) => {
    if (selectedPodCode === "PRJ-004") {
      setBkForm((prev) => ({
        ...prev,
        pods_linked: updater(prev.pods_linked),
      }));
    } else if (selectedPodCode === "PRJ-001") {
      setDjForm((prev) => ({
        ...prev,
        pods_linked: updater(prev.pods_linked),
      }));
    }
  };

  const handleAddPod = () => {
    if (!podToAdd) return;
    const proj = projectsMap[podToAdd];
    if (!proj) return;
    if (activePodList.some((p) => p.project_id === proj.id)) return;
    setActivePodList((prev) => [
      ...prev,
      {
        project_id: proj.id,
        project_title: proj.title,
        sequence: prev.length + 1,
        status: prev.length === 0 ? "active" : "pending",
      },
    ]);
    setPodToAdd("");
  };

  const movePod = (idx, dir) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= activePodList.length) return;
    setActivePodList((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy.map((p, i) => ({ ...p, sequence: i + 1 }));
    });
  };

  const removePod = (projectId) => {
    setActivePodList((prev) =>
      prev
        .filter((p) => p.project_id !== projectId)
        .map((p, i) => ({ ...p, sequence: i + 1 }))
    );
  };

  const updateDjActivity = (key, patch) => {
    const djPod = projectsMap[DIGITAL_JINSHASAN_PROJECT_ID];
    const defaultReviewer =
      djPod?.manager_id || djPod?.sub_head_ids?.[0] || "";
    setDjActivities((prev) =>
      prev.map((act) => {
        if (act.activity_key !== key) return act;
        const next = { ...act, ...patch };
        if (
          patch.requirement_status === "Required" &&
          !next.reviewer_id &&
          defaultReviewer
        ) {
          next.reviewer_id = defaultReviewer;
        }
        return next;
      })
    );
  };

  const handleCreateBlogKnowledge = async (e) => {
    e.preventDefault();
    if (!bkForm.title.trim()) return alert("Please enter a topic/title.");
    if (!bkForm.preparer_id) return alert("Please select a preparer.");
    if (!bkForm.reviewer_id) return alert("Please select a reviewer.");
    if (!bkForm.submission_deadline)
      return alert("Please set a submission deadline.");

    const rawDoc = bkForm.doc_link.trim();
    const safeDoc = rawDoc ? sanitizeExternalUrl(rawDoc) : null;
    if (rawDoc && !safeDoc) {
      return alert("Please enter a valid URL starting with https:// or http://.");
    }

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from("blog_knowledge_tickets")
        .insert({
          title: bkForm.title.trim(),
          topic_description: bkForm.topic_description.trim() || null,
          content_type: bkForm.content_type,
          pods_linked: bkForm.pods_linked,
          preparer_id: bkForm.preparer_id,
          reviewer_id: bkForm.reviewer_id,
          submission_deadline: new Date(
            `${bkForm.submission_deadline}T23:59:00`
          ).toISOString(),
          doc_link: safeDoc,
          created_by: user?.id || null,
          status: "Pending",
        })
        .select()
        .single();
      if (error) throw error;

      await supabase.from("notifications").insert({
        user_id: data.preparer_id,
        message: `New Blog & Knowledge ticket assigned: "${data.title}" (${data.ticket_code}).`,
        type: "blog_knowledge_ticket",
      });

      const prep = volunteersMap[data.preparer_id];
      const waUrl = prep?.mobile_number
        ? generateNewTicketWhatsAppLink({
            phone: prep.mobile_number,
            preparerName: getVolName(data.preparer_id),
            ticketCode: data.ticket_code,
            title: data.title,
            topicDescription: data.topic_description,
            contentType: data.content_type,
            deadline: data.submission_deadline,
            docLink: data.doc_link,
            ticketUrl: getBlogTicketUrl(data.id),
          })
        : "";

      const podConfig = POD_CONFIG_BY_CODE["PRJ-004"];
      setCreatedResult({
        summary: `Ticket ${data.ticket_code} ("${data.title}") created under Blog & Knowledge Pod!`,
        waLabel: waUrl
          ? `Notify ${getVolName(data.preparer_id)} via WhatsApp`
          : "",
        waUrl,
        podConfig,
      });
      onCreated?.(podConfig);
    } catch (err) {
      console.error("Create BK ticket error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to create ticket."));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateDigitalJinshasan = async (e) => {
    e.preventDefault();
    if (!djForm.title.trim())
      return alert("Please enter a project / reel title.");

    const rawDoc = djForm.doc_link.trim();
    const safeDoc = rawDoc ? sanitizeExternalUrl(rawDoc) : null;
    if (rawDoc && !safeDoc) {
      return alert("Please enter a valid URL starting with https:// or http://.");
    }

    for (const act of djActivities) {
      if (act.requirement_status === "Required") {
        if (!act.preparer_id)
          return alert(`Please select a Preparer for "${act.activity_name}".`);
        if (!act.reviewer_id)
          return alert(`Please select a Reviewer for "${act.activity_name}".`);
        if (!act.submission_deadline)
          return alert(
            `Please set a submission deadline for "${act.activity_name}".`
          );
      }
    }

    setSaving(true);
    try {
      const { data: savedTicket, error } = await supabase
        .from("digital_jinshasan_tickets")
        .insert({
          title: djForm.title.trim(),
          topic_description: djForm.topic_description.trim() || null,
          source_ticket_code: djForm.source_ticket_code.trim() || null,
          doc_link: safeDoc,
          instructions: djForm.instructions.trim() || null,
          pods_linked: djForm.pods_linked,
          created_by: user?.id || null,
          status: "In Progress",
        })
        .select()
        .single();
      if (error) throw error;

      const activityRows = djActivities.map((act) => {
        const isReq = act.requirement_status === "Required";
        return {
          ticket_id: savedTicket.id,
          activity_key: act.activity_key,
          activity_name: act.activity_name,
          requirement_status: act.requirement_status,
          preparer_id: isReq ? act.preparer_id || null : null,
          reviewer_id: isReq ? act.reviewer_id || null : null,
          submission_deadline:
            isReq && act.submission_deadline
              ? new Date(`${act.submission_deadline}T23:59:00`).toISOString()
              : null,
          instructions: act.instructions.trim() || null,
          workflow_status: isReq ? "Pending" : "Not Assigned",
        };
      });

      const { data: savedActs, error: actsErr } = await supabase
        .from("digital_jinshasan_activities")
        .insert(activityRows)
        .select();
      if (actsErr) throw actsErr;

      const assignedActs = (savedActs || []).filter(
        (a) => a.requirement_status === "Required" && a.preparer_id
      );

      if (assignedActs.length > 0) {
        await supabase.from("notifications").insert(
          assignedActs.map((act) => ({
            user_id: act.preparer_id,
            message: `New Digital Jinshasan activity assigned: ${act.activity_name} on "${savedTicket.title}" (${savedTicket.ticket_code}).`,
            type: "digital_jinshasan_activity",
          }))
        );
      }

      const firstNotifiable = assignedActs.find(
        (a) => volunteersMap[a.preparer_id]?.mobile_number
      );
      const waUrl = firstNotifiable
        ? generateActivityAssignedWhatsAppLink({
            phone: volunteersMap[firstNotifiable.preparer_id].mobile_number,
            preparerName: getVolName(firstNotifiable.preparer_id),
            ticketCode: savedTicket.ticket_code,
            title: savedTicket.title,
            topicDescription: savedTicket.topic_description,
            activityName: firstNotifiable.activity_name,
            reviewerName: getVolName(firstNotifiable.reviewer_id),
            deadline: firstNotifiable.submission_deadline,
            instructions: firstNotifiable.instructions || savedTicket.instructions,
            docLink: savedTicket.doc_link,
            ticketUrl: getDigitalTicketUrl(savedTicket.id),
          })
        : "";

      const podConfig = POD_CONFIG_BY_CODE["PRJ-001"];
      setCreatedResult({
        summary: `Ticket ${savedTicket.ticket_code} ("${savedTicket.title}") created under Digital Jinshasan Pod (${assignedActs.length} required activities)!`,
        waLabel: firstNotifiable
          ? `Notify ${getVolName(firstNotifiable.preparer_id)} (${firstNotifiable.activity_name})`
          : "",
        waUrl,
        podConfig,
      });
      onCreated?.(podConfig);
    } catch (err) {
      console.error("Create DJ ticket error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to create ticket."));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateJainific = async (e) => {
    e.preventDefault();
    if (!jnForm.title.trim()) return alert("Please enter a ticket title.");
    if (!jnForm.assignee_id) return alert("Please select a volunteer.");

    setSaving(true);
    try {
      const { data: taskData, error } = await supabase
        .from("tasks")
        .insert({
          title: jnForm.title.trim(),
          description: jnForm.description.trim() || null,
          project_id: JAINIFIC_PROJECT_ID,
          assignee_id: jnForm.assignee_id,
          deadline: jnForm.deadline
            ? new Date(`${jnForm.deadline}T23:59:00`).toISOString()
            : null,
          status: "pending",
        })
        .select()
        .single();
      if (error) throw error;

      await supabase.from("notifications").insert({
        user_id: jnForm.assignee_id,
        message: `New Jainific ticket assigned: "${taskData.title}".`,
        type: "task_assigned",
      });

      const assignee = volunteersMap[jnForm.assignee_id];
      const cleanPhone = formatWhatsAppPhone(assignee?.mobile_number);
      const waMsg = `Jai Jinendra ${getVolName(jnForm.assignee_id)},\n\nA new Jainific Pod ticket has been assigned to you on I Love Jinshasan.\n\nTicket: ${taskData.title}${
        jnForm.deadline ? `\nDeadline: ${jnForm.deadline}` : ""
      }${
        jnForm.description.trim()
          ? `\nDetails: ${jnForm.description.trim()}`
          : ""
      }\n\nPlease check My Tickets on your dashboard.\n\nWarm regards,\nI Love Jinshasan Team`;
      const waUrl = cleanPhone
        ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMsg)}`
        : "";

      const podConfig = POD_CONFIG_BY_CODE["PRJ-003"];
      setCreatedResult({
        summary: `Jainific ticket "${taskData.title}" created and assigned to ${getVolName(jnForm.assignee_id)}!`,
        waLabel: waUrl
          ? `Notify ${getVolName(jnForm.assignee_id)} via WhatsApp`
          : "",
        waUrl,
        podConfig,
      });
      onCreated?.(podConfig);
    } catch (err) {
      console.error("Create Jainific ticket error:", err?.message || err);
      alert(getSafeErrorMessage(err, "Failed to create Jainific ticket."));
    } finally {
      setSaving(false);
    }
  };

  // Jump straight to the requested Pod's form once lookups have loaded
  useEffect(() => {
    if (!open || autoSelectedPod || loadingLookups || !projects.length) return;
    if (initialPodCode && POD_CONFIG_BY_CODE[initialPodCode]) {
      handleSelectPod(initialPodCode);
    }
    setAutoSelectedPod(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, autoSelectedPod, loadingLookups, projects.length, initialPodCode]);

  const selectedPod = POD_CONFIG_BY_CODE[selectedPodCode];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white text-gray-900 max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl border border-gray-200">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {selectedPod && !createdResult && (
              <button
                type="button"
                onClick={() => setSelectedPodCode("")}
                className="p-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 cursor-pointer"
                title="Back to Pod selection"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <span>
              {createdResult
                ? "Ticket Created"
                : selectedPod
                ? `Create Ticket — ${selectedPod.name} Pod`
                : "Create Ticket — Select Pod"}
            </span>
          </DialogTitle>
          <DialogDescription>
            {createdResult
              ? "Your ticket has been saved and assigned."
              : selectedPod
              ? `Volunteer options prioritize ${selectedPod.name} categories (${selectedPod.shortLabel}), with an Others toggle for remaining categories.`
              : "Choose the Pod to launch its ticket creation form and Pod-filtered volunteer assignment."}
          </DialogDescription>
        </DialogHeader>

        {loadingLookups ? (
          <div className="py-10 text-center text-sm text-gray-500">
            Loading Pods and Volunteers...
          </div>
        ) : createdResult ? (
          <div className="space-y-4 py-2">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  {createdResult.summary}
                </p>
                <p className="text-xs text-emerald-700 mt-1">
                  In-app notification has been sent to the assigned volunteer(s).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {createdResult.waUrl && (
                <a
                  href={createdResult.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                >
                  <MessageCircle className="h-4 w-4" />
                  {createdResult.waLabel}
                </a>
              )}

              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  if (!isAdminContext && createdResult.podConfig?.workspacePath) {
                    navigate(createdResult.podConfig.workspacePath);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-xs font-semibold cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {isAdminContext
                  ? `View in ${createdResult.podConfig?.name}`
                  : `Open ${createdResult.podConfig?.name} Workspace`}
              </button>

              <button
                type="button"
                onClick={() => {
                  setCreatedResult(null);
                  setSelectedPodCode("");
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-medium cursor-pointer"
              >
                Create Another Ticket
              </button>
            </div>
          </div>
        ) : !selectedPod ? (
          /* STEP 1: Pod Selection */
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-2">
            {POD_TICKET_CONFIGS.filter(
              (pod) => !allowedPodCodes || allowedPodCodes.includes(pod.code)
            ).map((pod) => {
              const Icon = POD_ICONS[pod.code] || Sparkles;
              return (
                <button
                  key={pod.code}
                  type="button"
                  onClick={() => handleSelectPod(pod.code)}
                  className="text-left p-5 rounded-xl border border-gray-200 hover:border-[#ae2b2b] hover:bg-[#ae2b2b]/[0.02] transition flex flex-col justify-between gap-3 cursor-pointer group shadow-xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-lg bg-[#ae2b2b]/10 flex items-center justify-center text-[#ae2b2b] group-hover:bg-[#ae2b2b] group-hover:text-white transition">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                        {pod.code}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-gray-900">
                      {pod.name}
                    </h3>
                    <p className="text-xs text-gray-500 leading-relaxed">
                      {pod.description}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-gray-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                      Relevant Categories
                    </span>
                    <span className="text-xs font-semibold text-[#ae2b2b]">
                      {pod.shortLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : selectedPodCode === "PRJ-004" ? (
          /* STEP 2A: Blog & Knowledge Ticket Form */
          <form onSubmit={handleCreateBlogKnowledge} className="space-y-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Topic / Title <span className="text-[#ae2b2b]">*</span>
              </label>
              <input
                type="text"
                required
                value={bkForm.title}
                onChange={(e) => setBkForm({ ...bkForm, title: e.target.value })}
                placeholder="e.g., Significance of Paryushan Parva"
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Topic Description / Overview
              </label>
              <textarea
                rows={3}
                value={bkForm.topic_description}
                onChange={(e) =>
                  setBkForm({ ...bkForm, topic_description: e.target.value })
                }
                placeholder="Briefly describe the topic, key points, or overview..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Content Type <span className="text-[#ae2b2b]">*</span>
                </label>
                <select
                  value={bkForm.content_type}
                  onChange={(e) =>
                    setBkForm({ ...bkForm, content_type: e.target.value })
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
                  value={bkForm.submission_deadline}
                  onChange={(e) =>
                    setBkForm({
                      ...bkForm,
                      submission_deadline: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Preparer <span className="text-[#ae2b2b]">*</span>
                </label>
                <PodVolunteerSelect
                  volunteers={volunteers}
                  podCode="PRJ-004"
                  required
                  value={bkForm.preparer_id}
                  onChange={(val) =>
                    setBkForm({ ...bkForm, preparer_id: val })
                  }
                  placeholder="Select Preparer"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Reviewer <span className="text-[#ae2b2b]">*</span>
                </label>
                <PodVolunteerSelect
                  volunteers={volunteers}
                  podCode="PRJ-004"
                  required
                  value={bkForm.reviewer_id}
                  onChange={(val) =>
                    setBkForm({ ...bkForm, reviewer_id: val })
                  }
                  placeholder="Select Reviewer"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Google Drive Folder Link
              </label>
              <input
                type="url"
                value={bkForm.doc_link}
                onChange={(e) =>
                  setBkForm({ ...bkForm, doc_link: e.target.value })
                }
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            {/* Linked Pods */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Pods Linked (Arrange Sequence)
              </label>
              <div className="flex gap-2 mb-2">
                <select
                  value={podToAdd}
                  onChange={(e) => setPodToAdd(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white"
                >
                  <option value="">Select a Pod to add to sequence...</option>
                  {projects
                    .filter(
                      (p) =>
                        !activePodList.some((lp) => lp.project_id === p.id)
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.project_code})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddPod}
                  className="px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold cursor-pointer"
                >
                  Add Pod
                </button>
              </div>
              {activePodList.length > 0 && (
                <div className="space-y-1.5 bg-gray-50 p-3 rounded-lg border border-gray-200">
                  {activePodList.map((pod, idx) => (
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
                          onClick={() => movePod(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-gray-500 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePod(idx, 1)}
                          disabled={idx === activePodList.length - 1}
                          className="p-1 text-gray-500 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePod(pod.project_id)}
                          className="p-1 text-rose-500 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? "Creating..." : "Create Blog & Knowledge Ticket"}
              </button>
            </DialogFooter>
          </form>
        ) : selectedPodCode === "PRJ-001" ? (
          /* STEP 2B: Digital Jinshasan Ticket Form */
          <form onSubmit={handleCreateDigitalJinshasan} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Project / Reel Title <span className="text-[#ae2b2b]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={djForm.title}
                  onChange={(e) =>
                    setDjForm({ ...djForm, title: e.target.value })
                  }
                  placeholder="e.g., Anekantavada Reel Series - Episode 1"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Source Ticket ID (Optional)
                </label>
                <input
                  type="text"
                  value={djForm.source_ticket_code}
                  onChange={(e) =>
                    setDjForm({ ...djForm, source_ticket_code: e.target.value })
                  }
                  placeholder="e.g., BK-004"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Topic Description / Project Overview
              </label>
              <textarea
                rows={2}
                value={djForm.topic_description}
                onChange={(e) =>
                  setDjForm({ ...djForm, topic_description: e.target.value })
                }
                placeholder="Briefly describe the project/reel concept and overview..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Google Drive Folder Link
                </label>
                <input
                  type="url"
                  value={djForm.doc_link}
                  onChange={(e) =>
                    setDjForm({ ...djForm, doc_link: e.target.value })
                  }
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  General Instructions &amp; References
                </label>
                <textarea
                  rows={2}
                  value={djForm.instructions}
                  onChange={(e) =>
                    setDjForm({ ...djForm, instructions: e.target.value })
                  }
                  placeholder="Overall tone, visual direction, reference links..."
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
                />
              </div>
            </div>

            <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/70 space-y-3">
              <h4 className="text-sm font-bold text-gray-900">
                Activity Selection &amp; Task Allocation
              </h4>
              <div className="space-y-3">
                {djActivities.map((act, idx) => {
                  const isReq = act.requirement_status === "Required";
                  return (
                    <div
                      key={act.activity_key}
                      className={`rounded-xl border p-3 ${
                        isReq
                          ? "bg-white border-[#ae2b2b]/30"
                          : "bg-white/70 border-gray-200"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-sm font-bold text-gray-900">
                          {idx + 1}. {act.activity_name}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {REQUIREMENT_STATUSES.map((st) => {
                            const selected = act.requirement_status === st;
                            const Icon =
                              st === "Required"
                                ? CheckCircle2
                                : st === "To Be Decided"
                                ? HelpCircle
                                : MinusCircle;
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() =>
                                  updateDjActivity(act.activity_key, {
                                    requirement_status: st,
                                  })
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                                  selected
                                    ? st === "Required"
                                      ? "bg-[#ae2b2b] text-white border-[#ae2b2b]"
                                      : st === "To Be Decided"
                                      ? "bg-amber-600 text-white border-amber-600"
                                      : "bg-gray-900 text-white border-gray-900"
                                    : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                                }`}
                              >
                                <Icon className="h-3 w-3" />
                                {st}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {isReq && (
                        <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                              Preparer <span className="text-[#ae2b2b]">*</span>
                            </label>
                            <PodVolunteerSelect
                              volunteers={volunteers}
                              podCode="PRJ-001"
                              required
                              compact
                              value={act.preparer_id}
                              onChange={(val) =>
                                updateDjActivity(act.activity_key, {
                                  preparer_id: val,
                                })
                              }
                              placeholder="Select Preparer"
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                              Reviewer <span className="text-[#ae2b2b]">*</span>
                            </label>
                            <PodVolunteerSelect
                              volunteers={volunteers}
                              podCode="PRJ-001"
                              required
                              compact
                              value={act.reviewer_id}
                              onChange={(val) =>
                                updateDjActivity(act.activity_key, {
                                  reviewer_id: val,
                                })
                              }
                              placeholder="Select Reviewer"
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                              Deadline <span className="text-[#ae2b2b]">*</span>
                            </label>
                            <input
                              type="date"
                              required
                              value={act.submission_deadline}
                              onChange={(e) =>
                                updateDjActivity(act.activity_key, {
                                  submission_deadline: e.target.value,
                                })
                              }
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                              Activity Notes
                            </label>
                            <input
                              type="text"
                              value={act.instructions}
                              onChange={(e) =>
                                updateDjActivity(act.activity_key, {
                                  instructions: e.target.value,
                                })
                              }
                              placeholder="Specific instructions..."
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? "Creating..." : "Create Digital Jinshasan Ticket"}
              </button>
            </DialogFooter>
          </form>
        ) : (
          /* STEP 2C: Jainific Ticket Form */
          <form onSubmit={handleCreateJainific} className="space-y-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Ticket / Task Title <span className="text-[#ae2b2b]">*</span>
              </label>
              <input
                type="text"
                required
                value={jnForm.title}
                onChange={(e) =>
                  setJnForm({ ...jnForm, title: e.target.value })
                }
                placeholder="e.g., Jainific Stage Anchor Coordination"
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Description &amp; Requirements
              </label>
              <textarea
                rows={3}
                value={jnForm.description}
                onChange={(e) =>
                  setJnForm({ ...jnForm, description: e.target.value })
                }
                placeholder="Describe event management, public speaking, or photography requirements..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Assign Volunteer <span className="text-[#ae2b2b]">*</span>
                </label>
                <PodVolunteerSelect
                  volunteers={volunteers}
                  podCode="PRJ-003"
                  required
                  value={jnForm.assignee_id}
                  onChange={(val) =>
                    setJnForm({ ...jnForm, assignee_id: val })
                  }
                  placeholder="Select Volunteer"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Deadline
                </label>
                <input
                  type="date"
                  value={jnForm.deadline}
                  onChange={(e) =>
                    setJnForm({ ...jnForm, deadline: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
                />
              </div>
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? "Creating..." : "Create Jainific Ticket"}
              </button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
