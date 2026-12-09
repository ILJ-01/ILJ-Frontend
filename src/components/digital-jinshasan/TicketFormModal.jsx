import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ArrowUp, ArrowDown, X, CheckCircle2, HelpCircle, MinusCircle } from "lucide-react";
import {
  DIGITAL_JINSHASAN_ACTIVITIES,
  DIGITAL_JINSHASAN_PROJECT_ID,
  REQUIREMENT_STATUSES,
} from "@/lib/digitalJinshasanUtils";
import { sanitizeExternalUrl } from "@/lib/security";

function buildDefaultActivitiesState(existingActivities = [], defaultReviewerId = "") {
  const byKey = Object.fromEntries(
    existingActivities.map((a) => [a.activity_key, a])
  );
  return DIGITAL_JINSHASAN_ACTIVITIES.map((def) => {
    const existing = byKey[def.key];
    return {
      id: existing?.id || null,
      activity_key: def.key,
      activity_name: def.name,
      requirement_status: existing?.requirement_status || "Not Required",
      preparer_id: existing?.preparer_id || "",
      reviewer_id: existing?.reviewer_id || defaultReviewerId || "",
      submission_deadline: existing?.submission_deadline
        ? existing.submission_deadline.slice(0, 10)
        : "",
      review_deadline: existing?.review_deadline
        ? existing.review_deadline.slice(0, 10)
        : "",
      instructions: existing?.instructions || "",
      workflow_status: existing?.workflow_status || "Not Assigned",
      submitted_at: existing?.submitted_at || null,
      resubmitted_at: existing?.resubmitted_at || null,
      approved_at: existing?.approved_at || null,
    };
  });
}

export default function TicketFormModal({
  open,
  onOpenChange,
  editingTicket,
  editingActivities = [],
  volunteers = [],
  projects = [],
  projectsMap = {},
  saving,
  onSave,
}) {
  const djPod = projectsMap[DIGITAL_JINSHASAN_PROJECT_ID];
  const defaultReviewerId =
    djPod?.manager_id || djPod?.sub_head_ids?.[0] || "";

  const [form, setForm] = useState({
    title: "",
    topic_description: "",
    source_ticket_code: "",
    doc_link: "",
    instructions: "",
    pods_linked: [],
  });
  const [activities, setActivities] = useState([]);
  const [podToAdd, setPodToAdd] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editingTicket) {
      setForm({
        title: editingTicket.title || "",
        topic_description: editingTicket.topic_description || "",
        source_ticket_code: editingTicket.source_ticket_code || "",
        doc_link: editingTicket.doc_link || "",
        instructions: editingTicket.instructions || "",
        pods_linked: Array.isArray(editingTicket.pods_linked)
          ? editingTicket.pods_linked
          : [],
      });
      setActivities(
        buildDefaultActivitiesState(editingActivities, defaultReviewerId)
      );
    } else {
      setForm({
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
      setActivities(buildDefaultActivitiesState([], defaultReviewerId));
    }
    setPodToAdd("");
  }, [open, editingTicket, editingActivities, djPod, defaultReviewerId]);

  const updateActivity = (key, patch) => {
    setActivities((prev) =>
      prev.map((act) => {
        if (act.activity_key !== key) return act;
        const next = { ...act, ...patch };
        if (
          patch.requirement_status === "Required" &&
          !next.reviewer_id &&
          defaultReviewerId
        ) {
          next.reviewer_id = defaultReviewerId;
        }
        return next;
      })
    );
  };

  const handleAddLinkedPod = () => {
    if (!podToAdd) return;
    const proj = projectsMap[podToAdd];
    if (!proj) return;
    if (form.pods_linked.some((p) => p.project_id === proj.id)) return;
    setForm((prev) => ({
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
    if (targetIndex < 0 || targetIndex >= form.pods_linked.length) return;
    const updated = [...form.pods_linked];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setForm((prev) => ({
      ...prev,
      pods_linked: updated.map((p, idx) => ({ ...p, sequence: idx + 1 })),
    }));
  };

  const removeLinkedPod = (projectId) => {
    setForm((prev) => ({
      ...prev,
      pods_linked: prev.pods_linked
        .filter((p) => p.project_id !== projectId)
        .map((p, idx) => ({ ...p, sequence: idx + 1 })),
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      alert("Please enter a project / reel title.");
      return;
    }

    const rawDocLink = form.doc_link.trim();
    const safeDocLink = rawDocLink ? sanitizeExternalUrl(rawDocLink) : null;
    if (rawDocLink && !safeDocLink) {
      alert(
        "Please enter a valid Google Drive folder URL starting with https:// or http://."
      );
      return;
    }

    for (const act of activities) {
      if (act.requirement_status === "Required") {
        if (!act.preparer_id) {
          alert(`Please select a Preparer for "${act.activity_name}".`);
          return;
        }
        if (!act.reviewer_id) {
          alert(`Please select a Reviewer for "${act.activity_name}".`);
          return;
        }
        if (!act.submission_deadline) {
          alert(
            `Please set a submission deadline for "${act.activity_name}".`
          );
          return;
        }
      }
    }

    onSave({
      ticketPayload: {
        title: form.title.trim(),
        topic_description: form.topic_description.trim() || null,
        source_ticket_code: form.source_ticket_code.trim() || null,
        doc_link: safeDocLink,
        instructions: form.instructions.trim() || null,
        pods_linked: form.pods_linked,
      },
      activitiesPayload: activities,
    });
  };

  const requiredCount = activities.filter(
    (a) => a.requirement_status === "Required"
  ).length;
  const tbdCount = activities.filter(
    (a) => a.requirement_status === "To Be Decided"
  ).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white text-gray-900 max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl border border-gray-200">
        <DialogHeader>
          <DialogTitle>
            {editingTicket
              ? `Edit Ticket (${editingTicket.ticket_code})`
              : "Create Digital Jinshasan Ticket"}
          </DialogTitle>
          <DialogDescription>
            Create one unified ticket for the project/reel, select which of the 6
            activities are Required, Not Required, or To Be Decided, and assign
            Preparers, Reviewers, and deadlines for each required activity.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {/* Project / Reel Title & Source Ticket */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Project / Reel Title <span className="text-[#ae2b2b]">*</span>
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Anekantavada Reel Series - Episode 1"
                className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Source Ticket ID (Optional)
              </label>
              <input
                type="text"
                value={form.source_ticket_code}
                onChange={(e) =>
                  setForm({ ...form, source_ticket_code: e.target.value })
                }
                placeholder="e.g., BK-004"
                className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>
          </div>

          {/* Topic Description / Overview */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Topic Description / Project Overview
            </label>
            <textarea
              rows={2}
              value={form.topic_description}
              onChange={(e) =>
                setForm({ ...form, topic_description: e.target.value })
              }
              placeholder="Briefly describe the project/reel concept, key message, and overview..."
              className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
            />
          </div>

          {/* Google Drive Folder & General Instructions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Google Drive Folder Link
              </label>
              <input
                type="url"
                value={form.doc_link}
                onChange={(e) => setForm({ ...form, doc_link: e.target.value })}
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Folder containing scripts, docs, raw assets, and supporting material.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                General Instructions & References
              </label>
              <textarea
                rows={2}
                value={form.instructions}
                onChange={(e) =>
                  setForm({ ...form, instructions: e.target.value })
                }
                placeholder="Overall tone, visual direction, reference reel links, or notes..."
                className="w-full px-3 py-2 text-sm bg-white text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>
          </div>

          {/* 6 Activities Allocation Matrix */}
          <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-gray-900">
                  Activity Selection & Task Allocation
                </h4>
                <p className="text-xs text-gray-500">
                  Only activities marked as <strong>Required</strong> move
                  forward for Preparer/Reviewer assignment.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                  Required: {requiredCount}
                </span>
                {tbdCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                    TBD: {tbdCount}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {activities.map((act, idx) => {
                const isReq = act.requirement_status === "Required";
                return (
                  <div
                    key={act.activity_key}
                    className={`rounded-xl border p-3.5 transition ${
                      isReq
                        ? "bg-white border-[#ae2b2b]/30 shadow-xs"
                        : "bg-white/70 border-gray-200"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-700 text-xs font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-bold text-gray-900">
                          {act.activity_name}
                        </span>
                        {editingTicket && isReq && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                            {act.workflow_status}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {REQUIREMENT_STATUSES.map((statusOption) => {
                          const selected =
                            act.requirement_status === statusOption;
                          let activeStyle =
                            "bg-gray-900 text-white border-gray-900";
                          let Icon = MinusCircle;
                          if (statusOption === "Required") {
                            activeStyle =
                              "bg-[#ae2b2b] text-white border-[#ae2b2b]";
                            Icon = CheckCircle2;
                          } else if (statusOption === "To Be Decided") {
                            activeStyle =
                              "bg-amber-600 text-white border-amber-600";
                            Icon = HelpCircle;
                          }
                          return (
                            <button
                              key={statusOption}
                              type="button"
                              onClick={() =>
                                updateActivity(act.activity_key, {
                                  requirement_status: statusOption,
                                })
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                                selected
                                  ? activeStyle
                                  : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                              }`}
                            >
                              <Icon className="h-3 w-3" />
                              {statusOption}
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
                          <select
                            required
                            value={act.preparer_id}
                            onChange={(e) =>
                              updateActivity(act.activity_key, {
                                preparer_id: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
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
                          <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                            Reviewer <span className="text-[#ae2b2b]">*</span>
                          </label>
                          <select
                            required
                            value={act.reviewer_id}
                            onChange={(e) =>
                              updateActivity(act.activity_key, {
                                reviewer_id: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
                          >
                            <option value="">Select Reviewer</option>
                            {volunteers.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.first_name} {v.last_name} ({v.ilj_id})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                            Submission Deadline{" "}
                            <span className="text-[#ae2b2b]">*</span>
                          </label>
                          <input
                            type="date"
                            required
                            value={act.submission_deadline}
                            onChange={(e) =>
                              updateActivity(act.activity_key, {
                                submission_deadline: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                            Activity Instructions (Optional)
                          </label>
                          <input
                            type="text"
                            value={act.instructions}
                            onChange={(e) =>
                              updateActivity(act.activity_key, {
                                instructions: e.target.value,
                              })
                            }
                            placeholder={`Specific notes for ${act.activity_name}...`}
                            className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
                          />
                        </div>

                        {editingTicket && act.id && (
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                              Review Deadline Override
                            </label>
                            <input
                              type="date"
                              value={act.review_deadline}
                              onChange={(e) =>
                                updateActivity(act.activity_key, {
                                  review_deadline: e.target.value,
                                })
                              }
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pods Linked & Sequence */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Pods Linked (Handover Sequence)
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
                      !form.pods_linked.some((lp) => lp.project_id === p.id)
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

            {form.pods_linked.length > 0 && (
              <div className="space-y-1.5 bg-gray-50 p-3 rounded-lg border border-gray-200">
                {form.pods_linked.map((pod, idx) => (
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
                        disabled={idx === form.pods_linked.length - 1}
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
              onClick={() => onOpenChange(false)}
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
  );
}
