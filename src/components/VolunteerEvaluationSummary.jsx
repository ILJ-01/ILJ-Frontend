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

function StarRow({ value = 0, size = "h-4 w-4" }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={`${size} ${i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "fill-gray-100 text-gray-200"}`}
        />
      ))}
    </div>
  );
}

function StatTile({ icon: Icon, label, value, hint, accent = "text-gray-900", iconBg = "bg-gray-100 text-gray-500" }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-3 min-w-0">
      <div className="flex items-center gap-2">
        <div className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
          <Icon className="h-4 w-4" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 leading-tight">{label}</p>
      </div>
      <p className={`text-2xl font-bold leading-tight mt-2 ${accent}`}>{value}</p>
      {hint && <p className="text-[11px] text-gray-400 leading-snug mt-0.5">{hint}</p>}
    </div>
  );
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

  const rated = summary.overallAvgRating !== null;
  const maxHours = Math.max(1, ...summary.podContributions.map((p) => p.approvedHours || 0));

  return (
    <div className="@container space-y-4">
      {/* Rating + key numbers (sized by the card's own width, not the screen) */}
      <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-3">
        <div className="bg-gradient-to-br from-amber-50 to-white border border-amber-200 rounded-xl p-4 flex items-center justify-between gap-3 @2xl:flex-col @2xl:items-start @2xl:justify-center">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Overall Star Rating</p>
            {rated ? (
              <div className="flex items-end gap-1.5 mt-1">
                <span className="text-3xl font-bold text-amber-800 leading-none">{summary.overallAvgRating}</span>
                <span className="text-sm text-amber-700 mb-0.5">/ 5</span>
              </div>
            ) : (
              <p className="text-base font-semibold text-amber-800 mt-1">Not rated yet</p>
            )}
          </div>
          <div className="flex flex-col items-end @2xl:items-start gap-1 shrink-0">
            <StarRow value={rated ? summary.overallAvgRating : 0} />
            <span className="text-xs text-amber-700 whitespace-nowrap">
              {summary.totalReviewsCount} review{summary.totalReviewsCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        <div className="@2xl:col-span-2 grid grid-cols-3 gap-3">
          <StatTile
            icon={FolderOpen}
            label="Pods"
            value={summary.totalProjectsCount}
            iconBg="bg-[#ae2b2b]/10 text-[#ae2b2b]"
          />
          <StatTile
            icon={Clock}
            label="Hours"
            value={`${summary.totalApprovedHours}h`}
            hint={`${summary.totalLoggedHours}h logged`}
            accent="text-[#ae2b2b]"
            iconBg="bg-[#ae2b2b]/10 text-[#ae2b2b]"
          />
          <StatTile
            icon={CheckCircle2}
            label="Done"
            value={summary.completedActivitiesCount}
            hint={`${summary.completedStcCount} STC`}
            accent="text-emerald-700"
            iconBg="bg-emerald-50 text-emerald-600"
          />
        </div>
      </div>

      {/* Pod-wise Contributions */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5 mb-3">
          <FolderOpen className="h-3.5 w-3.5 text-[#ae2b2b]" />
          Pod-wise Contributions
        </h4>
        {summary.podContributions.length === 0 ? (
          <p className="text-sm text-gray-500">No pod contributions recorded yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {summary.podContributions.map((pod) => {
              const title = pod.projectTitle === "General / Other" ? "Other / not linked to a Pod" : pod.projectTitle;
              return (
                <div key={pod.projectId} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {title}
                        {pod.projectCode && <span className="ml-1.5 text-xs font-normal text-gray-400">{pod.projectCode}</span>}
                      </p>
                      <p className="text-xs text-gray-500">
                        {pod.approvedHours}h approved
                        {pod.totalItemsCount > 0 && ` · ${pod.completedItemsCount} of ${pod.totalItemsCount} activities done`}
                      </p>
                    </div>
                    {pod.avgRating !== null && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold shrink-0">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                        {pod.avgRating}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#ae2b2b]/70"
                      style={{ width: `${Math.round(((pod.approvedHours || 0) / maxHours) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Individual Activity Ratings & Feedback */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5 mb-3">
          <Award className="h-3.5 w-3.5 text-[#ae2b2b]" />
          Ratings &amp; Feedback
          {summary.activityRatings.length > 0 && <span className="text-gray-400">({summary.activityRatings.length})</span>}
        </h4>
        {summary.activityRatings.length === 0 ? (
          <div className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 border border-dashed border-gray-200">
            <Award className="h-8 w-8 text-gray-300 shrink-0" />
            <p className="text-sm text-gray-500">
              No ratings yet. When a Pod Head approves your ticket work, their star rating and feedback will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {summary.activityRatings.map((r) => (
              <div key={r.id} className="p-3 rounded-lg border border-gray-200 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900">{r.title}</p>
                    <p className="text-xs text-gray-500">
                      {r.itemCode} · {r.sourcePod} — {r.activityName} · {formatShortDate(r.date)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end shrink-0">
                    <StarRow value={r.rating} size="h-3.5 w-3.5" />
                    <span className="text-xs font-semibold text-amber-800 mt-0.5">{r.rating} / 5</span>
                  </div>
                </div>
                {r.criteriaBreakdown?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.criteriaBreakdown.map((c) => (
                      <span key={c.key || c.label} className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-100 text-amber-800 text-[11px]">
                        {c.label}: {c.score}/5
                      </span>
                    ))}
                  </div>
                )}
                {r.feedbackText && <p className="text-sm text-gray-600 italic">&ldquo;{r.feedbackText}&rdquo;</p>}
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
