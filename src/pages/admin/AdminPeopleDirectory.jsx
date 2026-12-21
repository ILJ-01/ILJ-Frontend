import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import {
  buildUnifiedPeopleDirectory,
  getLocationArea,
  UNRECOGNISED_LOCATION,
} from "@/lib/personNormalization";
import NotifyModal from "@/components/NotifyModal";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Users,
  MapPin,
  Building2,
  Search,
  Download,
  RefreshCw,
  Filter,
  Layers,
  Eye,
  X,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  AlertTriangle,
} from "lucide-react";

const DEFAULT_NOTIFY_MESSAGE = `Jai Jinendra {name} ji,

Warm greetings from Team I ❤️ Jinshasan (ILJ Foundation).

[Write your message here]

With warm wishes,
Team I ❤️ Jinshasan`;

function sanitizeSpreadsheetCell(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) return `'${str}`;
  return str;
}

export default function AdminPeopleDirectory() {
  const [volunteers, setVolunteers] = useState([]);
  const [eventRegistrations, setEventRegistrations] = useState([]);
  const [kivaRegistrations, setKivaRegistrations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  // View & Filter state
  const [viewMode, setViewMode] = useState("unique"); // 'unique' | 'all'
  const [hideTestEntries, setHideTestEntries] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  // Multiple locations can be selected together (empty = all locations)
  const [selectedLocations, setSelectedLocations] = useState([]);
  const [notifyRecipients, setNotifyRecipients] = useState(null);
  const [sanghFilter, setSanghFilter] = useState("all");
  const [showAllLocations, setShowAllLocations] = useState(false);
  const [showAllSanghs, setShowAllSanghs] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState(null);

  useEffect(() => {
    fetchAllPeopleData();
  }, []);

  const fetchAllPeopleData = async () => {
    setLoading(true);
    try {
      const [volRes, evRes, kivaRes, projRes] = await Promise.all([
        supabase
          .from("volunteers")
          .select(
            "id, ilj_id, first_name, middle_name, last_name, gender, age, dob, mobile_number, email, address_line1, address_line2, city, district, state, pincode, sangh_name, designation, activity_status, created_at"
          )
          .order("first_name", { ascending: true }),
        supabase
          .from("event_registrations")
          .select(
            "id, project_id, full_name, whatsapp_number, mobile_number, email, gender, age, dob, address, sangh_name, created_at"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("kiva_registrations")
          .select(
            "id, project_id, is_ilj_volunteer, ilj_id, full_name, mobile_number, attendance_status, created_at"
          )
          .order("created_at", { ascending: false }),
        supabase.from("projects").select("id, project_code, title"),
      ]);

      if (volRes.error) throw volRes.error;
      if (evRes.error) throw evRes.error;
      if (kivaRes.error) throw kivaRes.error;

      setVolunteers(volRes.data || []);
      setEventRegistrations(evRes.data || []);
      setKivaRegistrations(kivaRes.data || []);
      setProjects(projRes.data || []);
    } catch (err) {
      console.error(
        "Error loading unified people directory:",
        err?.message || err
      );
    } finally {
      setLoading(false);
    }
  };

  const projectsMap = useMemo(
    () => Object.fromEntries(projects.map((p) => [p.id, p])),
    [projects]
  );

  const { allRecords, uniquePersons } = useMemo(
    () =>
      buildUnifiedPeopleDirectory({
        volunteers,
        eventRegistrations,
        kivaRegistrations,
        projectsMap,
      }),
    [volunteers, eventRegistrations, kivaRegistrations, projectsMap]
  );

  const baseDataset = useMemo(() => {
    const raw = viewMode === "unique" ? uniquePersons : allRecords;
    return hideTestEntries ? raw.filter((item) => !item.isTestEntry) : raw;
  }, [viewMode, uniquePersons, allRecords, hideTestEntries]);

  const sourceOptions = useMemo(() => {
    const set = new Set();
    baseDataset.forEach((item) => {
      if (viewMode === "unique") {
        (item.sources || []).forEach((s) => {
          if (s.startsWith("Volunteer")) set.add("Volunteer");
          else set.add(s);
        });
      } else {
        set.add(
          item.sourceType === "Volunteer" ? "Volunteer" : item.sourceLabel
        );
      }
    });
    return Array.from(set).sort();
  }, [baseDataset, viewMode]);

  const locationGroups = useMemo(() => {
    const counts = {};
    baseDataset.forEach((item) => {
      const key = item.normalizedLocation || "Not Mentioned";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [baseDataset]);

  const sanghGroups = useMemo(() => {
    const counts = {};
    baseDataset.forEach((item) => {
      const key = item.normalizedSangh || "Not Mentioned";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [baseDataset]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseDataset.filter((item) => {
      if (sourceFilter !== "all") {
        if (viewMode === "unique") {
          const matchesSource = (item.sources || []).some((s) =>
            sourceFilter === "Volunteer"
              ? s.startsWith("Volunteer")
              : s === sourceFilter
          );
          if (!matchesSource) return false;
        } else {
          const itemSource =
            item.sourceType === "Volunteer" ? "Volunteer" : item.sourceLabel;
          if (itemSource !== sourceFilter) return false;
        }
      }

      if (
        selectedLocations.length > 0 &&
        !selectedLocations.includes(item.normalizedLocation || "Not Mentioned")
      ) {
        return false;
      }

      if (sanghFilter !== "all" && item.normalizedSangh !== sanghFilter) {
        return false;
      }

      if (q) {
        const hay = [
          item.fullName,
          item.iljId,
          item.phone,
          item.email,
          item.normalizedLocation,
          item.rawAddress,
          item.normalizedSangh,
          item.rawSangh,
          ...(item.sources || [item.sourceLabel]),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    baseDataset,
    viewMode,
    sourceFilter,
    selectedLocations,
    sanghFilter,
    searchQuery,
  ]);

  // Area families, e.g. Borivali -> [Borivali (West), Borivali (East), Borivali (Area Not Mentioned)]
  const areaFamilies = useMemo(() => {
    const fam = {};
    locationGroups.forEach((g) => {
      const area = getLocationArea(g.name);
      if (!fam[area]) fam[area] = { area, names: [], count: 0 };
      fam[area].names.push(g.name);
      fam[area].count += g.count;
    });
    return Object.values(fam)
      .filter((f) => f.names.length > 1)
      .sort((a, b) => b.count - a.count || a.area.localeCompare(b.area));
  }, [locationGroups]);

  const toggleLocation = (name) =>
    setSelectedLocations((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );

  const toggleAreaFamily = (family) =>
    setSelectedLocations((prev) => {
      const allIn = family.names.every((n) => prev.includes(n));
      if (allIn) return prev.filter((n) => !family.names.includes(n));
      return [...new Set([...prev, ...family.names])];
    });

  const needsReviewCount =
    locationGroups.find((g) => g.name === UNRECOGNISED_LOCATION)?.count || 0;

  const toRecipient = (item) => ({
    id: viewMode === "unique" ? item.personKey : item.recordId,
    name: item.fullName,
    phone: item.phone || item.rawPhone || "",
    subtitle: [item.normalizedLocation, item.normalizedSangh !== "Not Mentioned" ? item.normalizedSangh : ""]
      .filter(Boolean)
      .join(" · "),
  });

  const testEntriesCount = useMemo(
    () =>
      (viewMode === "unique" ? uniquePersons : allRecords).filter(
        (i) => i.isTestEntry
      ).length,
    [viewMode, uniquePersons, allRecords]
  );

  const handleExportExcel = async () => {
    if (filteredList.length === 0) {
      alert("No records to export.");
      return;
    }
    try {
      const XLSX = await import("xlsx");
      const rows = filteredList.map((item) => ({
        "ILJ ID": sanitizeSpreadsheetCell(item.iljId || ""),
        "Full Name": sanitizeSpreadsheetCell(item.fullName),
        "Phone / WhatsApp": sanitizeSpreadsheetCell(
          item.phone || item.rawPhone || ""
        ),
        Email: sanitizeSpreadsheetCell(item.email || ""),
        Gender: sanitizeSpreadsheetCell(item.gender || ""),
        Age: item.age || "",
        Birthday: sanitizeSpreadsheetCell(
          item.dob ? new Date(item.dob).toLocaleDateString("en-IN") : ""
        ),
        "Normalized Location": sanitizeSpreadsheetCell(item.normalizedLocation),
        Pincode: sanitizeSpreadsheetCell(item.pincode || ""),
        "Cleaned Raw Address": sanitizeSpreadsheetCell(item.rawAddress || ""),
        "Normalized Sangh": sanitizeSpreadsheetCell(item.normalizedSangh),
        "Raw Sangh": sanitizeSpreadsheetCell(item.rawSangh || ""),
        "Sources / Registrations": sanitizeSpreadsheetCell(
          viewMode === "unique"
            ? (item.sources || []).join(", ")
            : item.sourceLabel
        ),
        "Record Count": viewMode === "unique" ? item.records.length : 1,
      }));

      const locRows = locationGroups.map((g) => ({
        "Normalized Location": sanitizeSpreadsheetCell(g.name),
        Count: g.count,
      }));
      const sanghRows = sanghGroups.map((g) => ({
        "Normalized Sangh": sanitizeSpreadsheetCell(g.name),
        Count: g.count,
      }));

      const wb = XLSX.utils.book_new();
      const mainWs = XLSX.utils.json_to_sheet(rows);
      mainWs["!cols"] = [
        { wch: 12 },
        { wch: 26 },
        { wch: 16 },
        { wch: 28 },
        { wch: 10 },
        { wch: 8 },
        { wch: 14 },
        { wch: 28 },
        { wch: 10 },
        { wch: 44 },
        { wch: 36 },
        { wch: 34 },
        { wch: 32 },
        { wch: 12 },
      ];
      XLSX.utils.book_append_sheet(wb, mainWs, "People Directory");

      const locWs = XLSX.utils.json_to_sheet(locRows);
      locWs["!cols"] = [{ wch: 34 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, locWs, "Location Summary");

      const sanghWs = XLSX.utils.json_to_sheet(sanghRows);
      sanghWs["!cols"] = [{ wch: 42 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, sanghWs, "Sangh Summary");

      const stamp = new Date().toISOString().split("T")[0];
      XLSX.writeFile(wb, `ILJ_Unified_People_Directory_${stamp}.xlsx`);
    } catch (err) {
      console.error("People export error:", err?.message || err);
      alert("Failed to export directory to Excel.");
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-500 text-sm">
        Loading and normalizing all volunteers &amp; registration records...
      </div>
    );
  }

  const visibleLocations = showAllLocations
    ? locationGroups
    : locationGroups.slice(0, 12);
  const visibleSanghs = showAllSanghs ? sanghGroups : sanghGroups.slice(0, 12);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Layers className="h-5 w-5 text-[#ae2b2b]" />
            Unified People Directory (Volunteers &amp; Registrations)
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Cleaned, deduplicated, and normalized view across Volunteers,
            Event Registrations, and KIVA Registrations with grouped Sangh &amp;
            Location analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setNotifyRecipients(filteredList.map(toRecipient))}
            disabled={filteredList.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            title="Notify everyone in the current filter via WhatsApp"
          >
            <MessageCircle className="h-4 w-4" /> Notify filtered ({filteredList.length})
          </button>
          <button
            onClick={handleExportExcel}
            disabled={filteredList.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export Excel ({filteredList.length})
          </button>
          <button
            onClick={fetchAllPeopleData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium transition cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-500">Unique Persons</p>
          <p className="text-2xl font-bold text-[#ae2b2b] mt-1">
            {
              uniquePersons.filter((p) => !hideTestEntries || !p.isTestEntry)
                .length
            }
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-500">
            Total Raw Records
          </p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {
              allRecords.filter((r) => !hideTestEntries || !r.isTestEntry)
                .length
            }
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {volunteers.length} Vol &middot; {eventRegistrations.length} Event
            &middot; {kivaRegistrations.length} KIVA
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-500">
            Normalized Locations
          </p>
          <p className="text-2xl font-bold text-blue-700 mt-1">
            {locationGroups.length}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-500">Normalized Sanghs</p>
          <p className="text-2xl font-bold text-purple-700 mt-1">
            {sanghGroups.length}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm col-span-2 md:col-span-1">
          <p className="text-xs font-medium text-gray-500">
            Test / Incomplete
          </p>
          <p className="text-2xl font-bold text-amber-600 mt-1">
            {testEntriesCount}
          </p>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-600 mt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={hideTestEntries}
              onChange={(e) => setHideTestEntries(e.target.checked)}
              className="rounded border-gray-300 text-[#ae2b2b]"
            />
            Hide test entries
          </label>
        </div>
      </div>

      {/* Location & Sangh Interactive Grouping Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Normalized Locations */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-[#ae2b2b]" />
              Locations / Areas ({locationGroups.length})
            </h3>
            <div className="flex items-center gap-2">
              {selectedLocations.length > 0 && (
                <button
                  onClick={() => setSelectedLocations([])}
                  className="text-xs font-semibold text-[#ae2b2b] hover:underline cursor-pointer"
                >
                  Clear ({selectedLocations.length})
                </button>
              )}
              {locationGroups.length > 12 && (
                <button
                  onClick={() => setShowAllLocations((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-gray-900 cursor-pointer"
                >
                  {showAllLocations ? (
                    <>
                      Show less <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Show all ({locationGroups.length}){" "}
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-gray-500 -mt-1">
            Tap several areas to select them together. New registrations are sorted into these areas automatically each time this page loads.
          </p>

          {areaFamilies.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mr-1">
                Whole area:
              </span>
              {areaFamilies.map((fam) => {
                const allIn = fam.names.every((n) => selectedLocations.includes(n));
                return (
                  <button
                    key={fam.area}
                    onClick={() => toggleAreaFamily(fam)}
                    title={fam.names.join(", ")}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                      allIn
                        ? "bg-[#ae2b2b]/10 text-[#ae2b2b] border-[#ae2b2b]/40"
                        : "bg-white text-gray-600 border-dashed border-gray-300 hover:border-[#ae2b2b]/40"
                    }`}
                  >
                    {fam.area} (all {fam.names.length}) · {fam.count}
                  </button>
                );
              })}
            </div>
          )}

          {needsReviewCount > 0 && (
            <button
              onClick={() => setSelectedLocations([UNRECOGNISED_LOCATION])}
              className="w-full text-left flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 cursor-pointer hover:bg-amber-100"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>{needsReviewCount}</strong> address(es) could not be matched to a known area. Click to review them — share any new area names with the IT team so a sorting rule can be added.
              </span>
            </button>
          )}

          <div className="flex flex-wrap gap-1.5">
            {visibleLocations.map((grp) => {
              const active = selectedLocations.includes(grp.name);
              return (
                <button
                  key={grp.name}
                  onClick={() => toggleLocation(grp.name)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    active
                      ? "bg-[#ae2b2b] text-white border-[#ae2b2b]"
                      : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <span>{grp.name}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-white text-gray-600 border border-gray-200"
                    }`}
                  >
                    {grp.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Normalized Sanghs */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-[#ae2b2b]" />
              Normalized Sanghs ({sanghGroups.length})
            </h3>
            <div className="flex items-center gap-2">
              {sanghFilter !== "all" && (
                <button
                  onClick={() => setSanghFilter("all")}
                  className="text-xs font-semibold text-[#ae2b2b] hover:underline cursor-pointer"
                >
                  Clear filter
                </button>
              )}
              {sanghGroups.length > 12 && (
                <button
                  onClick={() => setShowAllSanghs((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-gray-900 cursor-pointer"
                >
                  {showAllSanghs ? (
                    <>
                      Show less <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Show all ({sanghGroups.length}){" "}
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleSanghs.map((grp) => {
              const active = sanghFilter === grp.name;
              return (
                <button
                  key={grp.name}
                  onClick={() => setSanghFilter(active ? "all" : grp.name)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    active
                      ? "bg-[#ae2b2b] text-white border-[#ae2b2b]"
                      : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <span>{grp.name}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-white text-gray-600 border border-gray-200"
                    }`}
                  >
                    {grp.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Controls & Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* View Mode Switch */}
          <div className="inline-flex bg-gray-100 p-1 rounded-lg self-start">
            <button
              onClick={() => setViewMode("unique")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                viewMode === "unique"
                  ? "bg-white text-[#ae2b2b] shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              Unique Persons (Merged)
            </button>
            <button
              onClick={() => setViewMode("all")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                viewMode === "all"
                  ? "bg-white text-[#ae2b2b] shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              All Raw Records
            </button>
          </div>

          <div className="flex flex-1 flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, ILJ ID, phone, email, address, area, or Sangh..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#ae2b2b]"
              />
            </div>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:border-[#ae2b2b]"
            >
              <option value="all">All Sources</option>
              {sourceOptions.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>


            <select
              value={sanghFilter}
              onChange={(e) => setSanghFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:border-[#ae2b2b]"
            >
              <option value="all">All Sanghs</option>
              {sanghGroups.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name} ({g.count})
                </option>
              ))}
            </select>
          </div>
        </div>

        {(sourceFilter !== "all" ||
          selectedLocations.length > 0 ||
          sanghFilter !== "all" ||
          searchQuery.trim() !== "") && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-100 text-xs text-gray-600">
            <span className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-[#ae2b2b]" />
              Showing <strong>{filteredList.length}</strong> matching{" "}
              {viewMode === "unique" ? "people" : "records"}
              {selectedLocations.length > 0 && (
                <span className="text-gray-500">
                  {" "}in {selectedLocations.join(", ")}
                </span>
              )}
            </span>
            <button
              onClick={() => {
                setSearchQuery("");
                setSourceFilter("all");
                setSelectedLocations([]);
                setSanghFilter("all");
              }}
              className="inline-flex items-center gap-1 text-[#ae2b2b] font-semibold hover:underline cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> Reset all filters
            </button>
          </div>
        )}
      </div>

      {/* Unified Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-bold uppercase tracking-wider text-gray-500">
                <th className="py-3.5 px-4">Person</th>
                <th className="py-3.5 px-4">Contact</th>
                <th className="py-3.5 px-4">Normalized Location &amp; Address</th>
                <th className="py-3.5 px-4">Normalized Sangh</th>
                <th className="py-3.5 px-4">Sources / Registrations</th>
                <th className="py-3.5 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredList.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-gray-500 text-sm"
                  >
                    <Users className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                    No people match your active filters.
                  </td>
                </tr>
              ) : (
                filteredList.map((item) => {
                  const key =
                    viewMode === "unique" ? item.personKey : item.recordId;
                  const sources =
                    viewMode === "unique"
                      ? item.sources || []
                      : [item.sourceLabel];
                  return (
                    <tr
                      key={key}
                      onClick={() => setSelectedPerson(item)}
                      className="hover:bg-gray-50 transition cursor-pointer"
                    >
                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-gray-900">
                          {item.fullName}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-xs text-gray-500">
                          {item.iljId && (
                            <span className="font-bold text-[#ae2b2b] bg-[#ae2b2b]/10 px-1.5 py-0.2 rounded">
                              {item.iljId}
                            </span>
                          )}
                          {(item.gender || item.age) && (
                            <span>
                              {[item.gender, item.age ? `${item.age} yrs` : ""]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-xs">
                        <div className="font-medium text-gray-800">
                          {item.phone || item.rawPhone || "—"}
                        </div>
                        <div className="text-gray-500 break-all mt-0.5">
                          {item.email || "—"}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-100 text-xs font-semibold">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {item.normalizedLocation}
                        </span>
                        {item.rawAddress && (
                          <p
                            className="text-[11px] text-gray-500 mt-1 line-clamp-2 max-w-xs"
                            title={item.rawAddress}
                          >
                            {item.rawAddress}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-100 text-xs font-semibold">
                          {item.normalizedSangh}
                        </span>
                        {item.rawSangh &&
                          item.rawSangh.toLowerCase() !==
                            item.normalizedSangh.toLowerCase() && (
                            <p className="text-[11px] text-gray-400 mt-1">
                              Raw: {item.rawSangh}
                            </p>
                          )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="flex flex-wrap gap-1">
                          {sources.map((src) => (
                            <span
                              key={src}
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                src.startsWith("Volunteer")
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-amber-50 text-amber-800 border-amber-200"
                              }`}
                            >
                              {src}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setNotifyRecipients([toRecipient(item)]);
                          }}
                          disabled={!(item.phone || item.rawPhone)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 mr-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          title={item.phone || item.rawPhone ? "Notify via WhatsApp" : "No phone number"}
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Notify
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPerson(item);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 text-xs font-medium cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <NotifyModal
        open={!!notifyRecipients}
        onClose={() => setNotifyRecipients(null)}
        recipients={notifyRecipients || []}
        title={
          notifyRecipients?.length === 1
            ? `Notify ${notifyRecipients[0].name}`
            : `Notify ${notifyRecipients?.length || 0} people${selectedLocations.length ? ` in ${selectedLocations.length} location(s)` : ""}`
        }
        defaultMessage={DEFAULT_NOTIFY_MESSAGE}
        storageKey="ilj_people_notify_template"
      />

      {/* Person / Records Detail Modal */}
      <Dialog
        open={!!selectedPerson}
        onOpenChange={(open) => !open && setSelectedPerson(null)}
      >
        <DialogContent className="bg-white text-gray-900 max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span>{selectedPerson?.fullName}</span>
              {selectedPerson?.iljId && (
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#ae2b2b]/10 text-[#ae2b2b]">
                  {selectedPerson.iljId}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              Normalized profile &amp; underlying Volunteer / Registration
              records.
            </DialogDescription>
          </DialogHeader>

          {selectedPerson && (
            <div className="space-y-4 pt-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 border border-gray-200 rounded-xl p-3.5">
                <div>
                  <span className="text-gray-400 block">Normalized Location</span>
                  <span className="font-bold text-blue-800">
                    {selectedPerson.normalizedLocation}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block">Normalized Sangh</span>
                  <span className="font-bold text-purple-800">
                    {selectedPerson.normalizedSangh}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block">Phone / WhatsApp</span>
                  <span className="font-semibold text-gray-900">
                    {selectedPerson.phone || selectedPerson.rawPhone || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block">Email</span>
                  <span className="font-semibold text-gray-900">
                    {selectedPerson.email || "—"}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-gray-400 block">
                    Cleaned Combined Address
                  </span>
                  <span className="font-medium text-gray-800">
                    {selectedPerson.rawAddress || "—"}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-gray-900">
                  Source Records (
                  {viewMode === "unique"
                    ? selectedPerson.records.length
                    : 1}
                  )
                </h4>
                {(viewMode === "unique"
                  ? selectedPerson.records
                  : [selectedPerson]
                ).map((rec) => (
                  <div
                    key={rec.recordId}
                    className="border border-gray-200 rounded-lg p-3 space-y-1 bg-white"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-gray-900">
                        {rec.sourceLabel}
                      </span>
                      <span className="text-[11px] text-gray-400">
                        {rec.createdAt
                          ? new Date(rec.createdAt).toLocaleDateString("en-IN")
                          : ""}
                      </span>
                    </div>
                    <p className="text-gray-600">
                      <strong>Raw Sangh:</strong> {rec.rawSangh || "—"} &rarr;{" "}
                      <span className="text-purple-700 font-semibold">
                        {rec.normalizedSangh}
                      </span>
                    </p>
                    <p className="text-gray-600">
                      <strong>Raw Address:</strong> {rec.rawAddress || "—"} &rarr;{" "}
                      <span className="text-blue-700 font-semibold">
                        {rec.normalizedLocation}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
