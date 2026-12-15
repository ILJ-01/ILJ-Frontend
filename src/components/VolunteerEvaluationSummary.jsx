import { useMemo, useState } from "react";
import {
  Award,
  Clock,
  FolderOpen,
  Star,
  Search,
  Download,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
} from "lucide-react";
import { exportVolunteerEvaluationsToExcel } from "@/lib/volunteerEvaluation";

function formatShortDate(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(d);
  }
}

/**
 * Reusable evaluation summary card for a single volunteer (used in ProfilePage & Admin volunteer modal).
 */
export function SingleVolunteerEvaluationCard({ summary, loading = false }) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-500">
        Loading cross-pod evaluation &amp; star ratings...
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="space-y-4">
      {/* Top 4 Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-center">
          <p className="text-xs font-medium text-amber-700">
            Overall Star Rating
          </p>
          <p className="text-2xl font-bold text-amber-800 mt-1 flex items-center justify-center gap-1">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
            {summary.overallAvgRating !== null
              ? `${summary.overallAvgRating} / 5`
              : "N/A"}
          </p>
          <p className="text-[11px] text-amber-600 mt-0.5">
            {summary.totalReviewsCount} review
            {summary.totalReviewsCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-3.5 text-center">
          <p className="text-xs font-medium text-gray-500">Total Pods</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {summary.totalProjectsCount}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">Active ILJ Pods</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-3.5 text-center">
          <p className="text-xs font-medium text-gray-500">Approved Hours</p>
          <p className="text-2xl font-bold text-[#ae2b2b] mt-1">
            {summary.totalApprovedHours}h
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {summary.totalLoggedHours}h total logged
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-3.5 text-center">
          <p className="text-xs font-medium text-gray-500">
            Completed Activities
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {summary.completedActivitiesCount}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {summary.completedStcCount} STC completed
          </p>
        </div>
      </div>

      {/* Pod-wise Contributions */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
          <FolderOpen className="h-3.5 w-3.5 text-[#ae2b2b]" />
          Pod-wise Contributions ({summary.podContributions.length})
        </h4>
        {summary.podContributions.length === 0 ? (
          <p className="text-xs text-gray-500 italic">
            No pod contributions recorded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {summary.podContributions.map((pod) => (
              <div
                key={pod.projectId}
                className="p-3 rounded-lg bg-gray-50 border border-gray-200 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-gray-900">
                    {pod.projectTitle}
                    {pod.projectCode ? ` (${pod.projectCode})` : ""}
                  </p>
                  <p className="text-gray-500 mt-0.5">
                    {pod.completedItemsCount}/{pod.totalItemsCount} activities
                    completed &middot; {pod.approvedHours}h approved
                  </p>
                </div>
                {pod.avgRating !== null && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold shrink-0">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                    {pod.avgRating}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Individual Activity Ratings & Feedback */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
          <Award className="h-3.5 w-3.5 text-[#ae2b2b]" />
          Individual Activity Ratings &amp; Feedback (
          {summary.activityRatings.length})
        </h4>
        {summary.activityRatings.length === 0 ? (
          <p className="text-xs text-gray-500 italic">
            No activity ratings recorded yet.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {summary.activityRatings.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-lg bg-gray-50 border border-gray-200 text-xs space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-bold text-gray-900">
                      {r.itemCode} &middot; {r.title}
                    </span>
                    <span className="ml-2 px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-600 text-[10px] font-semibold">
                      {r.sourcePod} — {r.activityName}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold shrink-0">
                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                    {r.rating} / 5
                  </span>
                </div>

                {r.criteriaBreakdown?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.criteriaBreakdown.map((c) => (
                      <span
                        key={c.key || c.label}
                        className="px-1.5 py-0.5 rounded bg-white border border-amber-200 text-amber-800 text-[10px]"
                      >
                        {c.label}: {c.score}/5
                      </span>
                    ))}
                  </div>
                )}

                {r.feedbackText && (
                  <p className="text-gray-600 italic">
                    &ldquo;{r.feedbackText}&rdquo;
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Central cross-pod summary view for all volunteers (Admin Panel -> Volunteer Evaluation).
 */
export default function VolunteerEvaluationSummary({
  summaries = [],
  projects = [],
}) {
  const [search, setSearch] = useState("");
  const [podFilter, setPodFilter] = useState("all");
  const [sortBy, setSortBy] = useState("rating"); // 'rating' | 'hours' | 'projects' | 'name'
  const [onlyWithActivity, setOnlyWithActivity] = useState(true);
  const [expandedId, setExpandedId] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = summaries.filter((s) => {
      if (
        onlyWithActivity &&
        s.totalProjectsCount === 0 &&
        s.totalApprovedHours === 0 &&
        s.totalReviewsCount === 0
      ) {
        return false;
      }
      if (
        podFilter !== "all" &&
        !s.podContributions.some(
          (p) => p.projectId === podFilter || p.projectCode === podFilter
        )
      ) {
        return false;
      }
      if (q) {
        const hay = `${s.ilj_id} ${s.name} ${s.email} ${s.podContributions
          .map((p) => p.projectTitle)
          .join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "rating") {
        return (
          (b.overallAvgRating ?? -1) - (a.overallAvgRating ?? -1) ||
          b.totalReviewsCount - a.totalReviewsCount ||
          b.totalApprovedHours - a.totalApprovedHours
        );
      }
      if (sortBy === "hours") {
        return b.totalApprovedHours - a.totalApprovedHours;
      }
      if (sortBy === "projects") {
        return b.totalProjectsCount - a.totalProjectsCount;
      }
      return a.name.localeCompare(b.name);
    });
  }, [summaries, onlyWithActivity, podFilter, search, sortBy]);

  const orgMetrics = useMemo(() => {
    const active = summaries.filter(
      (s) =>
        s.totalProjectsCount > 0 ||
        s.totalApprovedHours > 0 ||
        s.totalReviewsCount > 0
    );
    const rated = summaries.filter((s) => s.overallAvgRating !== null);
    const totalReviews = rated.reduce((sum, s) => sum + s.totalReviewsCount, 0);
    const avgOrgRating =
      rated.length > 0
        ? Number(
            (
              rated.reduce((sum, s) => sum + s.overallAvgRating, 0) /
              rated.length
            ).toFixed(1)
          )
        : null;
    const totalHours = Number(
      summaries
        .reduce((sum, s) => sum + s.totalApprovedHours, 0)
        .toFixed(1)
    );
    return {
      activeVolunteers: active.length,
      totalReviews,
      avgOrgRating,
      totalHours,
    };
  }, [summaries]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Award className="h-5 w-5 text-[#ae2b2b]" />
            Overall Volunteer Evaluation (All ILJ Pods)
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Central summary of volunteer contributions, pod-wise hours,
            completed activities, and star ratings across all ILJ Pods.
          </p>
        </div>

        <button
          onClick={() => exportVolunteerEvaluationsToExcel(filtered)}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Export Evaluation Excel
        </button>
      </div>

      {/* Org KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-500">
            Active Contributors
          </p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {orgMetrics.activeVolunteers}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-amber-600">
            Overall Avg Rating
          </p>
          <p className="text-2xl font-bold text-amber-700 mt-1 flex items-center gap-1.5">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
            {orgMetrics.avgOrgRating !== null
              ? `${orgMetrics.avgOrgRating} / 5`
              : "N/A"}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-blue-600">
            Total Activity Ratings
          </p>
          <p className="text-2xl font-bold text-blue-700 mt-1">
            {orgMetrics.totalReviews}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-[#ae2b2b]">
            Total Approved Hours
          </p>
          <p className="text-2xl font-bold text-[#ae2b2b] mt-1">
            {orgMetrics.totalHours}h
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search volunteer name, ILJ ID, email, or Pod..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
          />
        </div>

        <select
          value={podFilter}
          onChange={(e) => setPodFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700"
        >
          <option value="all">All ILJ Pods</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} ({p.project_code})
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700"
        >
          <option value="rating">Sort: Highest Rating</option>
          <option value="hours">Sort: Most Hours</option>
          <option value="projects">Sort: Most Pods</option>
          <option value="name">Sort: Name</option>
        </select>

        <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer px-2">
          <input
            type="checkbox"
            checked={onlyWithActivity}
            onChange={(e) => setOnlyWithActivity(e.target.checked)}
            className="rounded border-gray-300 text-[#ae2b2b]"
          />
          <span>Active contributors only</span>
        </label>
      </div>

      {/* Volunteer Evaluation List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-500">
          No volunteers match the selected filters.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((s) => {
            const expanded = expandedId === s.id;
            return (
              <div
                key={s.id}
                className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
              >
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                        {s.ilj_id}
                      </span>
                      <h3 className="text-base font-bold text-gray-900">
                        {s.name}
                      </h3>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                        {s.rank}
                      </span>
                      {s.overallAvgRating !== null && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                          {s.overallAvgRating} / 5 ({s.totalReviewsCount})
                        </span>
                      )}
                    </div>

                    {s.podContributions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] text-gray-600">
                        <FolderOpen className="h-3.5 w-3.5 text-gray-400" />
                        {s.podContributions.map((pc) => (
                          <span
                            key={pc.projectId}
                            className="px-2 py-0.5 rounded bg-gray-50 border border-gray-200"
                          >
                            {pc.projectTitle}: <strong>{pc.approvedHours}h</strong>
                            {pc.completedItemsCount > 0 &&
                              ` · ${pc.completedItemsCount} done`}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">Pods</span>
                      <span className="text-sm font-bold text-gray-900">
                        {s.totalProjectsCount}
                      </span>
                    </div>
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">Completed</span>
                      <span className="text-sm font-bold text-emerald-700">
                        {s.completedActivitiesCount}
                      </span>
                    </div>
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">STC</span>
                      <span className="text-sm font-bold text-gray-700">
                        {s.completedStcCount}
                      </span>
                    </div>
                    <div className="text-center px-2">
                      <span className="text-gray-400 block">Approved Hrs</span>
                      <span className="text-sm font-bold text-[#ae2b2b]">
                        {s.totalApprovedHours}h
                      </span>
                    </div>

                    <button
                      onClick={() => setExpandedId(expanded ? null : s.id)}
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
                  <div className="border-t border-gray-100 bg-gray-50/70 p-4 space-y-4">
                    <SingleVolunteerEvaluationCard summary={s} />

                    {s.historicalTimesheets.length > 0 && (
                      <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-[#ae2b2b]" />
                          Historical Timesheet Records (
                          {s.historicalTimesheets.length})
                        </h4>
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 text-xs">
                          {s.historicalTimesheets.slice(0, 25).map((ts) => (
                            <div
                              key={ts.id}
                              className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 flex items-start justify-between gap-2"
                            >
                              <div>
                                <p className="font-semibold text-gray-900">
                                  {ts.projectTitle}
                                  {ts.role ? ` — ${ts.role}` : ""}
                                </p>
                                {ts.description && (
                                  <p className="text-gray-600 mt-0.5">
                                    {ts.description}
                                  </p>
                                )}
                                <p className="text-[11px] text-gray-400 mt-0.5">
                                  {formatShortDate(ts.date_worked)} &middot;{" "}
                                  {ts.work_mode || "Online"}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-bold text-gray-900 block">
                                  {ts.hours}h
                                </span>
                                <span
                                  className={`inline-flex items-center gap-0.5 text-[10px] font-semibold uppercase ${
                                    ts.status === "approved"
                                      ? "text-emerald-600"
                                      : ts.status === "rejected"
                                      ? "text-rose-600"
                                      : "text-amber-600"
                                  }`}
                                >
                                  {ts.status === "approved" && (
                                    <CheckCircle2 className="h-3 w-3" />
                                  )}
                                  {ts.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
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
