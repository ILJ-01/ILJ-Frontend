import { useMemo, useState, useEffect } from "react";
import { splitVolunteersByPod } from "@/lib/podVolunteerFilter";

/**
 * Reusable Pod-aware Volunteer dropdown.
 * Shows volunteers matching the Pod's relevant categories first,
 * with an inline "Others" toggle to reveal volunteers from all remaining categories.
 */
export default function PodVolunteerSelect({
  volunteers = [],
  podCode,
  value,
  onChange,
  required = false,
  placeholder = "Select Volunteer",
  className = "w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#ae2b2b]",
  compact = false,
}) {
  const { podConfig, relevant, others } = useMemo(
    () => splitVolunteersByPod(volunteers, podCode),
    [volunteers, podCode]
  );

  const selectedInOthers = useMemo(
    () => Boolean(value) && others.some((item) => item.volunteer.id === value),
    [value, others]
  );

  const [showOthers, setShowOthers] = useState(selectedInOthers);

  useEffect(() => {
    if (selectedInOthers) setShowOthers(true);
  }, [selectedInOthers]);

  const formatOptionLabel = (item, includeCategory) => {
    const v = item.volunteer;
    const base = `${v.first_name || ""} ${v.last_name || ""} (${v.ilj_id || "ILJ"})`.trim();
    if (includeCategory && item.matchedLabels.length > 0) {
      return `${base} — ${item.matchedLabels.join(", ")}`;
    }
    return base;
  };

  return (
    <div className="space-y-1">
      {podConfig && (
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span
            className={`${
              compact ? "text-[10px]" : "text-[11px]"
            } text-gray-500 truncate`}
            title={podConfig.shortLabel}
          >
            {podConfig.shortLabel} ({relevant.length})
          </span>
          {others.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOthers((prev) => !prev)}
              className={`${
                compact ? "text-[10px] px-1.5 py-0.5" : "text-[11px] px-2 py-0.5"
              } rounded border font-semibold transition cursor-pointer shrink-0 ${
                showOthers
                  ? "bg-[#ae2b2b]/10 text-[#ae2b2b] border-[#ae2b2b]/30"
                  : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
              }`}
            >
              {showOthers ? "Hide Others" : `+ Others (${others.length})`}
            </button>
          )}
        </div>
      )}

      <select
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      >
        <option value="">{placeholder}</option>

        {podConfig ? (
          <>
            {relevant.length > 0 && (
              <optgroup label={`${podConfig.name}: ${podConfig.shortLabel}`}>
                {relevant.map((item) => (
                  <option key={item.volunteer.id} value={item.volunteer.id}>
                    {formatOptionLabel(item, true)}
                  </option>
                ))}
              </optgroup>
            )}
            {showOthers && others.length > 0 && (
              <optgroup label="Others (All Remaining Categories)">
                {others.map((item) => (
                  <option key={item.volunteer.id} value={item.volunteer.id}>
                    {formatOptionLabel(item, true)}
                  </option>
                ))}
              </optgroup>
            )}
          </>
        ) : (
          volunteers.map((v) => (
            <option key={v.id} value={v.id}>
              {v.first_name} {v.last_name} ({v.ilj_id})
            </option>
          ))
        )}
      </select>
    </div>
  );
}
