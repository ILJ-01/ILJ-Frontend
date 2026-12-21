import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { formatWhatsAppPhone } from "@/lib/questionUtils";
import { Inbox, Loader2, FileSpreadsheet, MessageCircle, Phone, Mail, MapPin, Calendar, Search } from "lucide-react";
import * as XLSX from "xlsx";

/**
 * Common "Inquiries & Requests" tab.
 * - Pod inquiries / "Organize" requests (project_inquiries), one sub-section per programme
 * - Kiva session requests (kiva_registrations) under the Kiva sub-section
 * - Pathshala registrations (pathshalas) under the Pathshala sub-section
 * Any new programme that receives inquiries automatically gets its own sub-section.
 */

// Programmes that always get a sub-section (even when empty), with friendly labels.
const PINNED_SECTIONS = [
    { code: "PRJ-009", label: "Kiva Sessions", extra: "kiva" },
    { code: "PRJ-012", label: "Pathshala", extra: "pathshala" },
    { code: "PRJ-005", label: "Sanskaar Library", extra: null },
];

const SHORT_LABELS = {
    "PRJ-003": "Jainific",
    "PRJ-008-01": "Reconnect",
    "PRJ-008-02": "Reflect",
    "PRJ-010": "REVA",
    "PRJ-002": "Veer-Vanshaj",
};

const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "—");

const waLink = (phone, name) => {
    const clean = formatWhatsAppPhone(phone);
    if (!clean) return "";
    const msg = `Jai Jinendra ${name ? name.trim() : ""},\n\nThank you for reaching out to I Love Jinshasan. `;
    return `https://wa.me/${clean}?text=${encodeURIComponent(msg)}`;
};

export default function AdminRequests() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [projects, setProjects] = useState([]);
    const [inquiries, setInquiries] = useState([]);
    const [kivaRegs, setKivaRegs] = useState([]);
    const [pathshalas, setPathshalas] = useState([]);
    const [activeSection, setActiveSection] = useState("all");
    const [search, setSearch] = useState("");

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                const [pRes, iRes, kRes, psRes] = await Promise.all([
                    supabase.from("projects").select("id, title, project_code"),
                    supabase.from("project_inquiries").select("*").order("created_at", { ascending: false }),
                    supabase.from("kiva_registrations").select("*").order("created_at", { ascending: false }),
                    supabase.from("pathshalas").select("*").order("created_at", { ascending: false }),
                ]);
                if (pRes.error) throw pRes.error;
                if (iRes.error) throw iRes.error;
                setProjects(pRes.data || []);
                setInquiries(iRes.data || []);
                if (kRes.error) console.error("Kiva registrations:", getSafeErrorMessage(kRes.error));
                else setKivaRegs(kRes.data || []);
                if (psRes.error) console.error("Pathshalas:", getSafeErrorMessage(psRes.error));
                else setPathshalas(psRes.data || []);
            } catch (err) {
                console.error("Error loading requests:", getSafeErrorMessage(err));
                setError(getSafeErrorMessage(err, "Unable to load inquiries & requests."));
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const projectById = useMemo(() => {
        const map = {};
        projects.forEach((p) => (map[p.id] = p));
        return map;
    }, [projects]);

    // Build sub-sections: pinned programmes first, then any other programme with inquiries.
    const sections = useMemo(() => {
        const byCode = {};
        projects.forEach((p) => (byCode[p.project_code] = p));
        const list = [];
        const usedProjectIds = new Set();

        PINNED_SECTIONS.forEach((s) => {
            const project = byCode[s.code];
            if (project) usedProjectIds.add(project.id);
            list.push({ key: s.code, label: s.label, projectId: project?.id || null, extra: s.extra });
        });

        const otherIds = [...new Set(inquiries.map((i) => i.project_id))].filter((id) => !usedProjectIds.has(id));
        otherIds.forEach((id) => {
            const p = projectById[id];
            list.push({
                key: id || "unknown",
                label: (p && (SHORT_LABELS[p.project_code] || p.title?.trim())) || "Other",
                projectId: id,
                extra: null,
            });
        });

        return list.map((s) => {
            const inq = inquiries.filter((i) => s.projectId && i.project_id === s.projectId);
            const extraCount = s.extra === "kiva" ? kivaRegs.length : s.extra === "pathshala" ? pathshalas.length : 0;
            return { ...s, inquiries: inq, count: inq.length + extraCount };
        });
    }, [projects, inquiries, kivaRegs, pathshalas, projectById]);

    const totalCount = inquiries.length + kivaRegs.length + pathshalas.length;
    const current = sections.find((s) => s.key === activeSection) || null;

    const matches = (...fields) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return fields.some((f) => String(f || "").toLowerCase().includes(q));
    };

    const visibleInquiries = (current ? current.inquiries : inquiries).filter((i) =>
        matches(i.name, i.mobile, i.email, i.message, i.sangh_name, i.proposed_venue)
    );
    const showKiva = !current || current.extra === "kiva";
    const showPathshala = !current || current.extra === "pathshala";
    const visibleKiva = showKiva ? kivaRegs.filter((k) => matches(k.full_name, k.mobile_number, k.ilj_id, k.preferred_dates)) : [];
    const visiblePathshalas = showPathshala
        ? pathshalas.filter((p) => matches(p.name, p.sangh_name, p.contact_person, p.mobile_number, p.city))
        : [];

    const handleExport = () => {
        const wb = XLSX.utils.book_new();
        if (visibleInquiries.length) {
            XLSX.utils.book_append_sheet(
                wb,
                XLSX.utils.json_to_sheet(
                    visibleInquiries.map((i) => ({
                        Programme: projectById[i.project_id]?.title || "Unknown",
                        Name: i.name,
                        Mobile: i.mobile,
                        Email: i.email,
                        Message: i.message,
                        Sangh: i.sangh_name || "",
                        Sangh_Address: i.sangh_address || "",
                        Proposed_Venue: i.proposed_venue || "",
                        Proposed_Dates: i.proposed_dates || "",
                        How_Did_You_Know: i.how_did_you_know || "",
                        Created_At: fmtDate(i.created_at),
                    }))
                ),
                "Inquiries"
            );
        }
        if (visibleKiva.length) {
            XLSX.utils.book_append_sheet(
                wb,
                XLSX.utils.json_to_sheet(
                    visibleKiva.map((k) => ({
                        Name: k.full_name,
                        Mobile: k.mobile_number,
                        ILJ_Volunteer: k.is_ilj_volunteer ? "Yes" : "No",
                        ILJ_ID: k.ilj_id || "",
                        Preferred_Dates: k.preferred_dates || "",
                        Attendance: k.attendance_status || "",
                        Created_At: fmtDate(k.created_at),
                    }))
                ),
                "Kiva Session Requests"
            );
        }
        if (visiblePathshalas.length) {
            XLSX.utils.book_append_sheet(
                wb,
                XLSX.utils.json_to_sheet(
                    visiblePathshalas.map((p) => ({
                        Pathshala: p.name,
                        Sangh: p.sangh_name || "",
                        Contact_Person: p.contact_person || "",
                        Mobile: p.mobile_number || "",
                        Email: p.email || "",
                        Address: [p.address, p.city, p.state, p.pincode].filter(Boolean).join(", "),
                        Created_At: fmtDate(p.created_at),
                    }))
                ),
                "Pathshala Registrations"
            );
        }
        if (!wb.SheetNames.length) return;
        const suffix = current ? current.label.replace(/[^a-z0-9]/gi, "_") : "all";
        XLSX.writeFile(wb, `inquiries_requests_${suffix}_${new Date().toISOString().split("T")[0]}.xlsx`);
    };

    const pillClass = (active) =>
        `px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${active
            ? "bg-[#ae2b2b] text-white border-[#ae2b2b]"
            : "bg-white text-gray-600 border-gray-200 hover:border-[#ae2b2b]/40 hover:text-[#ae2b2b]"
        }`;

    const ContactActions = ({ phone, name, email }) => {
        const wa = waLink(phone, name);
        return (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
                {wa && (
                    <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                    >
                        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                )}
                {phone && (
                    <a href={`tel:${phone}`} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50">
                        <Phone className="h-3.5 w-3.5" /> Call
                    </a>
                )}
                {email && (
                    <a href={`mailto:${email}`} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50">
                        <Mail className="h-3.5 w-3.5" /> Email
                    </a>
                )}
            </div>
        );
    };

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-[#ae2b2b]" />
            </div>
        );
    }

    const nothing = visibleInquiries.length === 0 && visibleKiva.length === 0 && visiblePathshalas.length === 0;

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900 font-serif flex items-center gap-2">
                        <Inbox className="h-6 w-6 text-[#ae2b2b]" /> Inquiries &amp; Requests
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">
                        All inquiries and requests in one place — Kiva Sessions, Pathshala, Sanskaar Library and every other programme.
                    </p>
                </div>
                <button
                    onClick={handleExport}
                    disabled={nothing}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-semibold disabled:opacity-50"
                >
                    <FileSpreadsheet className="h-4 w-4" /> Export
                </button>
            </div>

            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

            <div className="flex flex-wrap gap-2">
                <button onClick={() => setActiveSection("all")} className={pillClass(activeSection === "all")}>
                    All <span className="opacity-70">({totalCount})</span>
                </button>
                {sections.map((s) => (
                    <button key={s.key} onClick={() => setActiveSection(s.key)} className={pillClass(activeSection === s.key)}>
                        {s.label} <span className="opacity-70">({s.count})</span>
                    </button>
                ))}
            </div>

            <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, phone, sangh, message..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20"
                />
            </div>

            {nothing && (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                    <Inbox className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-medium text-gray-900">No records found</h3>
                    <p className="text-gray-500 text-sm">Nothing in this section yet.</p>
                </div>
            )}

            {/* Pathshala registrations */}
            {visiblePathshalas.length > 0 && (
                <section className="space-y-3">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">
                        Pathshala Registrations ({visiblePathshalas.length})
                    </h3>
                    {visiblePathshalas.map((p) => (
                        <div key={p.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-3 justify-between">
                            <div className="space-y-1 text-sm">
                                <p className="font-bold text-gray-900">{p.name}</p>
                                <p className="text-gray-600">
                                    {p.sangh_name && <span className="mr-3"><strong>Sangh:</strong> {p.sangh_name}</span>}
                                    {p.contact_person && <span className="mr-3"><strong>Contact:</strong> {p.contact_person}</span>}
                                    {p.mobile_number && <span><strong>Mobile:</strong> {p.mobile_number}</span>}
                                </p>
                                <p className="text-xs text-gray-500 flex items-center gap-1">
                                    <MapPin className="h-3 w-3" /> {[p.address, p.city, p.state, p.pincode].filter(Boolean).join(", ") || "—"}
                                </p>
                                <p className="text-xs text-gray-400">{fmtDate(p.created_at)}</p>
                            </div>
                            <ContactActions phone={p.mobile_number} name={p.contact_person} email={p.email} />
                        </div>
                    ))}
                </section>
            )}

            {/* Kiva session requests */}
            {visibleKiva.length > 0 && (
                <section className="space-y-3">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">
                        Kiva Session Requests ({visibleKiva.length})
                    </h3>
                    {visibleKiva.map((k) => (
                        <div key={k.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-3 justify-between">
                            <div className="space-y-1 text-sm">
                                <p className="font-bold text-gray-900">
                                    {k.full_name}{" "}
                                    {k.is_ilj_volunteer && (
                                        <span className="ml-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#ae2b2b]/10 text-[#ae2b2b]">
                                            ILJ Volunteer {k.ilj_id ? `· ${k.ilj_id}` : ""}
                                        </span>
                                    )}
                                </p>
                                <p className="text-gray-600"><strong>Mobile:</strong> {k.mobile_number || "—"}</p>
                                {k.preferred_dates && (
                                    <p className="text-gray-600 flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {k.preferred_dates}</p>
                                )}
                                <p className="text-xs text-gray-400">
                                    {fmtDate(k.created_at)}
                                    {k.attendance_status && <span className="ml-2 capitalize">• {k.attendance_status}</span>}
                                </p>
                            </div>
                            <ContactActions phone={k.mobile_number} name={k.full_name} />
                        </div>
                    ))}
                </section>
            )}

            {/* Programme inquiries / organise requests */}
            {visibleInquiries.length > 0 && (
                <section className="space-y-3">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">
                        Inquiries &amp; Organise Requests ({visibleInquiries.length})
                    </h3>
                    {visibleInquiries.map((i) => (
                        <div key={i.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-3 justify-between">
                            <div className="space-y-2 text-sm flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-semibold uppercase tracking-wide px-2 py-0.5 bg-gray-100 text-gray-600 rounded">
                                        {projectById[i.project_id]?.title || "Unknown Programme"}
                                    </span>
                                    <span className="text-xs text-gray-400">{fmtDate(i.created_at)}</span>
                                </div>
                                <p className="font-bold text-gray-900">
                                    {i.name} <span className="text-gray-400 font-normal">({i.mobile})</span>
                                </p>
                                {i.email && <p className="text-gray-600">{i.email}</p>}
                                {(i.sangh_name || i.proposed_venue || i.proposed_dates || i.how_did_you_know) && (
                                    <div className="text-xs text-gray-600 flex flex-wrap gap-x-4 gap-y-1">
                                        {i.sangh_name && <span><strong>Sangh:</strong> {i.sangh_name}</span>}
                                        {i.sangh_address && <span><strong>Sangh Address:</strong> {i.sangh_address}</span>}
                                        {i.proposed_venue && <span><strong>Venue:</strong> {i.proposed_venue}</span>}
                                        {i.proposed_dates && <span><strong>Dates:</strong> {i.proposed_dates}</span>}
                                        {i.how_did_you_know && <span><strong>Heard via:</strong> {i.how_did_you_know}</span>}
                                    </div>
                                )}
                                {i.message && (
                                    <p className="text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100 leading-relaxed">{i.message}</p>
                                )}
                            </div>
                            <ContactActions phone={i.mobile} name={i.name} email={i.email} />
                        </div>
                    ))}
                </section>
            )}
        </div>
    );
}
