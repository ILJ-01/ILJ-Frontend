import { useMemo, useState } from "react";
import { Award, Clock, Download, Search, Star, ChevronDown, ChevronUp, FolderOpen } from "lucide-react";
import {
  DIGITAL_JINSHASAN_PROJECT_ID,
  exportVolunteerContributionsToExcel,
  formatDateShort,
  getFeedbackAverage,
} from "@/lib/digitalJinshasanUtils";

export default function VolunteerContributionsView({
  tickets = [],
  activities = [],
  feedbacks = [],
  timesheets = [],
  volunteersMap = {},
  projectsMap = {},
  onToast,
}) {
  const [search, setSearch] = useState("");
  const [expandedVolId, setExpandedVolId] = useState(null);

  const ticketsMap = useMemo(
    () => Object.fromEntries(tickets.map((t) => [t.id, t])),
    [tickets]
  );

  const feedbacksByActivity = useMemo(
    () => Object.fromEntries(feedbacks.map((f) => [f.activity_id, f])),
    [feedbacks]
  );

  const volunteerSummaries = useMemo(() => {
    const involvedIds = new Set();
    activities.forEach((a) => {
      if (a.requirement_status === "Required" && a.preparer_id) {
        involvedIds.add(a.preparer_id);
      }
    });
    feedbacks.forEach((f) => {
      if (f.volunteer_id) involvedIds.add(f.volunteer_id);
    });
    timesheets.forEach((ts) => {
      if (ts.project_id === DIGITAL_JINSHASAN_PROJECT_ID && ts.volunteer_id) {
        involvedIds.add(ts.volunteer_id);
      }
    });

    return Array.from(involvedIds)
      .map((volId) => {
        const vol = volunteersMap[volId];
        const name = vol
          ? `${vol.first_name || ""} ${vol.last_name || ""}`.trim()
          : "Unknown Volunteer";

        const myActivities = activities.filter(
          (a) => a.requirement_status === "Required" && a.preparer_id === volId
        );
        const completedActivities = myActivities.filter(
          (a) => a.workflow_status === "Done & Approved"
        );
        const pendingActivities = myActivities.filter(
          (a) => a.workflow_status !== "Done & Approved"
        );
        const projectIds = new Set(myActivities.map((a) => a.ticket_id));

        const myFeedbacks = feedbacks.filter((f) => f.volunteer_id === volId);
        const avgRatings = myFeedbacks
          .map((f) => getFeedbackAverage(f))
          .filter((v) => v !== null);
        const avgRating =
          avgRatings.length > 0
            ? Number(
                (
                  avgRatings.reduce((acc, v) => acc + v, 0) / avgRatings.length
                ).toFixed(1)
              )
            : null;

        const myTimesheets = timesheets.filter((ts) => ts.volunteer_id === volId);
        const approvedTimesheets = myTimesheets.filter(
          (ts) => ts.status === "approved"
        );
        const djHours = Number(
          approvedTimesheets
            .filter((ts) => ts.project_id === DIGITAL_JINSHASAN_PROJECT_ID)
            .reduce((sum, ts) => sum + (Number(ts.hours) || 0), 0)
            .toFixed(1)
        );
        const totalApprovedHours = Number(
          approvedTimesheets
            .reduce((sum, ts) => sum + (Number(ts.hours) || 0), 0)
            .toFixed(1)
        );
        const totalAllHours = Number(
          myTimesheets
            .reduce((sum, ts) => sum + (Number(ts.hours) || 0), 0)
            .toFixed(1)
        );

        const podHoursMap = {};
        approvedTimesheets.forEach((ts) => {
          const podName =
            projectsMap[ts.project_id]?.title || "General / Other";
          podHoursMap[podName] =
            (podHoursMap[podName] || 0) + (Number(ts.hours) || 0);
        });
        const podBreakdown = Object.entries(podHoursMap).map(([pod, hrs]) => ({
          pod,
          hours: Number(hrs.toFixed(1)),
        }));

        return {
          id: volId,
          ilj_id: vol?.ilj_id || "—",
          name,
          projectsCount: projectIds.size,
          completedActivitiesCount: completedActivities.length,
          pendingActivitiesCount: pendingActivities.length,
          avgRating,
          djHours,
          totalApprovedHours,
          totalAllHours,
          podBreakdown,
          podBreakdownText: podBreakdown
            .map((p) => `${p.pod}: ${p.hours}h`)
            .join(" | "),
          activityRatingsText: myActivities
            .map((act) => {
              const fb = feedbacksByActivity[act.id];
              const ticket = ticketsMap[act.ticket_id];
              const score = getFeedbackAverage(fb);
              return `${ticket?.ticket_code || ""} ${act.activity_name}: ${
                score !== null ? `${score}/5` : act.workflow_status
              }`;
            })
            .join(" | "),
          myActivities,
          myTimesheets,
        };
      })
      .sort(
        (a, b) =>
          b.completedActivitiesCount - a.completedActivitiesCount ||
          b.djHours - a.djHours ||
          a.name.localeCompare(b.name)
      );
  }, [
    activities,
    feedbacks,
    timesheets,
    volunteersMap,
    projectsMap,
    feedbacksByActivity,
    ticketsMap,
  ]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return volunteerSummaries;
    return volunteerSummaries.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.ilj_id.toLowerCase().includes(q) ||
        s.activityRatingsText.toLowerCase().includes(q)
    );
  }, [volunteerSummaries, search]);

  const handleExport = async () => {
    if (filtered.length === 0) {
      onToast?.("No volunteer contribution records to export.");
      return;
    }
    try {
      await exportVolunteerContributionsToExcel(filtered);
      onToast?.(`Exported ${filtered.length} volunteer contribution record(s).`);
    } catch (err) {
      console.error("Contribution export error:", err);
      alert("Failed to export contribution records.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search volunteer name, ILJ ID, or activity..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
          />
        </div>

        <button
          onClick={handleExport}
          disabled={filtered.length === 0}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium transition cursor-pointer disabled:opacity-50"
        >
          <Download className="h-4 w-4 text-emerald-600" />
          Export Contributions Excel
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-500 shadow-sm">
          No volunteer activity or Digital Jinshasan timesheet contributions found yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((summary) => {
            const expanded = expandedVolId === summary.id;
            return (
              <div
                key={summary.id}
                className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
              >
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                        {summary.ilj_id}
                      </span>
                      <h3 className="text-base font-bold text-gray-900">
                        {summary.name}
                      </h3>
                      {summary.avgRating !== null && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          {summary.avgRating} / 5 avg
                        </span>
                      )}
                    </div>

                    {summary.podBreakdown.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] text-gray-600">
                        <FolderOpen className="h-3.5 w-3.5 text-gray-400" />
                        {summary.podBreakdown.map((pb) => (
                          <span
                            key={pb.pod}
                            className="px-2 py-0.5 rounded bg-gray-50 border border-gray-200"
                          >
                            {pb.pod}: <strong>{pb.hours}h</strong>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">Projects</span>
                      <span className="text-sm font-bold text-gray-900">
                        {summary.projectsCount}
                      </span>
                    </div>
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">Completed</span>
                      <span className="text-sm font-bold text-emerald-700">
                        {summary.completedActivitiesCount}
                      </span>
                    </div>
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">Pending</span>
                      <span className="text-sm font-bold text-amber-700">
                        {summary.pendingActivitiesCount}
                      </span>
                    </div>
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">DJ Hours</span>
                      <span className="text-sm font-bold text-[#ae2b2b]">
                        {summary.djHours}h
                      </span>
                    </div>
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">Total Approved</span>
                      <span className="text-sm font-bold text-gray-900">
                        {summary.totalApprovedHours}h
                      </span>
                    </div>

                    <button
                      onClick={() =>
                        setExpandedVolId(expanded ? null : summary.id)
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold cursor-pointer"
                    >
                      {expanded ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" /> Hide Details
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" /> View Details
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-gray-100 bg-gray-50/70 p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                    <div>
                      <h4 className="font-bold text-gray-900 mb-2 flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5 text-[#ae2b2b]" />
                        Activity-wise Ratings &amp; Feedback
                      </h4>
                      {summary.myActivities.length === 0 ? (
                        <p className="text-gray-500">No assigned activities.</p>
                      ) : (
                        <div className="space-y-2">
                          {summary.myActivities.map((act) => {
                            const ticket = ticketsMap[act.ticket_id];
                            const fb = feedbacksByActivity[act.id];
                            const avg = getFeedbackAverage(fb);
                            return (
                              <div
                                key={act.id}
                                className="bg-white rounded-lg border border-gray-200 p-2.5 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-gray-900">
                                    {ticket?.ticket_code || ""} &middot;{" "}
                                    {ticket?.title || ""} ({act.activity_name})
                                  </span>
                                  <span className="text-[11px] font-semibold text-gray-600">
                                    {avg !== null ? `${avg} / 5 ★` : act.workflow_status}
                                  </span>
                                </div>
                                {Array.isArray(fb?.criteria_breakdown) &&
                                  fb.criteria_breakdown.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {fb.criteria_breakdown.map((c) => (
                                        <span
                                          key={c.key || c.label}
                                          className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-100 text-[10px]"
                                        >
                                          {c.label}: {c.score}/5
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                {fb?.additional_feedback && (
                                  <p className="text-gray-600 italic">
                                    &ldquo;{fb.additional_feedback}&rdquo;
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="font-bold text-gray-900 mb-2 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#ae2b2b]" />
                        Historical Timesheet Records ({summary.myTimesheets.length})
                      </h4>
                      {summary.myTimesheets.length === 0 ? (
                        <p className="text-gray-500">No timesheet entries logged.</p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                          {summary.myTimesheets.slice(0, 20).map((ts) => (
                            <div
                              key={ts.id}
                              className="bg-white rounded-lg border border-gray-200 p-2.5 flex items-start justify-between gap-2"
                            >
                              <div>
                                <p className="font-semibold text-gray-900">
                                  {projectsMap[ts.project_id]?.title || "General"}
                                  {ts.role ? ` — ${ts.role}` : ""}
                                </p>
                                {ts.description && (
                                  <p className="text-gray-600 mt-0.5">
                                    {ts.description}
                                  </p>
                                )}
                                <p className="text-[11px] text-gray-400 mt-0.5">
                                  {formatDateShort(ts.date_worked)} &middot;{" "}
                                  {ts.work_mode || "Online"}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-bold text-gray-900 block">
                                  {ts.hours}h
                                </span>
                                <span
                                  className={`text-[10px] font-semibold uppercase ${
                                    ts.status === "approved"
                                      ? "text-emerald-600"
                                      : ts.status === "rejected"
                                      ? "text-rose-600"
                                      : "text-amber-600"
                                  }`}
                                >
                                  {ts.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
