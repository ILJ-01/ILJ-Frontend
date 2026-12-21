import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { getSafeErrorMessage, validateUploadFile, sanitizeExternalUrl } from "@/lib/security";
import { DEFAULT_HOME_CONTENT, fetchHomeContent, saveHomeContent } from "@/lib/homePageContent";
import { Home, Save, Upload, RotateCcw, ExternalLink, Loader2, Megaphone, Image as ImageIcon } from "lucide-react";

const inputCls = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b]";
const labelCls = "block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1";

function Section({ title, icon: Icon, children, hint }) {
    return (
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
            <div>
                <h3 className="font-bold text-gray-900 flex items-center gap-2">
                    {Icon && <Icon className="h-4 w-4 text-[#ae2b2b]" />} {title}
                </h3>
                {hint && <p className="text-xs text-gray-500 mt-0.5">{hint}</p>}
            </div>
            {children}
        </div>
    );
}

/**
 * Admin → Pods → Home Page Changes: manage the website homepage (cover images, texts, cards,
 * announcement strip, call-to-action). Saved to site_settings ("home_page").
 */
export default function AdminHomePageSettings() {
    const { user } = useAuth();
    const [form, setForm] = useState(DEFAULT_HOME_CONTENT);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState("");
    const [message, setMessage] = useState("");

    useEffect(() => {
        fetchHomeContent()
            .then(setForm)
            .catch((err) => setMessage(getSafeErrorMessage(err, "Could not load saved homepage settings — showing defaults.")))
            .finally(() => setLoading(false));
    }, []);

    const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
    const setCard = (i, key, value) =>
        setForm((f) => ({ ...f, cards: f.cards.map((c, idx) => (idx === i ? { ...c, [key]: value } : c)) }));
    const setAnnouncement = (key, value) => setForm((f) => ({ ...f, announcement: { ...f.announcement, [key]: value } }));

    const uploadBanner = async (field, file) => {
        if (!file) return;
        const check = validateUploadFile(file, { maxBytes: 8 * 1024 * 1024 });
        if (!check.valid) return alert(check.error);
        setUploading(field);
        try {
            const ext = (file.name.split(".").pop() || "png").toLowerCase();
            const path = `home/${crypto.randomUUID()}.${ext}`;
            const { error } = await supabase.storage.from("project-banners").upload(path, file);
            if (error) throw error;
            const { data } = supabase.storage.from("project-banners").getPublicUrl(path);
            set(field, data.publicUrl);
        } catch (err) {
            alert(getSafeErrorMessage(err, "Upload failed."));
        } finally {
            setUploading("");
        }
    };

    const validateLinks = () => {
        const links = [
            ["Cover image link", form.banner_link],
            ["Button link", form.cta_link],
            ["Announcement link", form.announcement?.link],
        ];
        for (const [label, value] of links) {
            if (value && !sanitizeExternalUrl(value, { allowRelative: true })) {
                return `${label} must start with "/" (a page on this site) or "https://".`;
            }
        }
        return "";
    };

    const handleSave = async () => {
        const linkError = validateLinks();
        if (linkError) return setMessage(linkError);
        setSaving(true);
        setMessage("");
        try {
            await saveHomeContent(form, user?.id || null);
            setMessage("Saved! The homepage is updated for all visitors.");
        } catch (err) {
            setMessage(getSafeErrorMessage(err, "Failed to save homepage changes."));
        } finally {
            setSaving(false);
        }
    };

    const handleReset = () => {
        if (!confirm("Reset all homepage fields to the original content? (Nothing changes on the website until you click Save.)")) return;
        setForm(DEFAULT_HOME_CONTENT);
    };

    if (loading) {
        return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-[#ae2b2b]" /></div>;
    }

    const imagePreview = (url) => {
        const safe = sanitizeExternalUrl(url, { allowRelative: true });
        return safe ? <img src={safe} alt="" className="mt-2 max-h-32 rounded-lg border border-gray-200 object-contain bg-gray-50" /> : null;
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                        <Home className="h-5 w-5 text-[#ae2b2b]" /> Home Page Changes
                    </h2>
                    <p className="text-sm text-gray-500">Update the website homepage — cover page, texts and buttons. Changes go live when you click Save.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-700 hover:bg-gray-50">
                        <ExternalLink className="h-4 w-4" /> View homepage
                    </a>
                    <button onClick={handleReset} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-700 hover:bg-gray-50">
                        <RotateCcw className="h-4 w-4" /> Reset to original
                    </button>
                    <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-semibold disabled:opacity-50">
                        <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Changes"}
                    </button>
                </div>
            </div>

            {message && <div className="p-3 rounded-lg bg-gray-50 border border-gray-200 text-sm text-gray-700">{message}</div>}

            <Section title="Announcement Strip" icon={Megaphone} hint="Optional red bar shown at the very top of the homepage (e.g. upcoming event, registrations open).">
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={!!form.announcement?.enabled} onChange={(e) => setAnnouncement("enabled", e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-[#ae2b2b]" />
                    Show announcement
                </label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-3">
                        <label className={labelCls}>Text</label>
                        <input className={inputCls} value={form.announcement?.text || ""} onChange={(e) => setAnnouncement("text", e.target.value)} placeholder="e.g. Registrations for Reconnect are now open!" />
                    </div>
                    <div className="md:col-span-2">
                        <label className={labelCls}>Link (optional)</label>
                        <input className={inputCls} value={form.announcement?.link || ""} onChange={(e) => setAnnouncement("link", e.target.value)} placeholder="/projects or https://..." />
                    </div>
                    <div>
                        <label className={labelCls}>Link label</label>
                        <input className={inputCls} value={form.announcement?.link_label || ""} onChange={(e) => setAnnouncement("link_label", e.target.value)} />
                    </div>
                </div>
            </Section>

            <Section title="Cover Page" icon={ImageIcon} hint="Upload JPG / PNG / WEBP up to 8 MB. Desktop is wide; mobile is tall/narrow.">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {[["banner_desktop_url", "Desktop cover image"], ["banner_mobile_url", "Mobile cover image"]].map(([field, label]) => (
                        <div key={field}>
                            <label className={labelCls}>{label}</label>
                            <div className="flex gap-2">
                                <input className={inputCls} value={form[field] || ""} onChange={(e) => set(field, e.target.value)} />
                                <label className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-700 hover:bg-gray-50 cursor-pointer shrink-0">
                                    {uploading === field ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload
                                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { uploadBanner(field, e.target.files?.[0]); e.target.value = ""; }} />
                                </label>
                            </div>
                            {imagePreview(form[field])}
                        </div>
                    ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Cover image link (optional)</label>
                        <input className={inputCls} value={form.banner_link || ""} onChange={(e) => set("banner_link", e.target.value)} placeholder="Make the cover clickable, e.g. /projects" />
                    </div>
                    <div>
                        <label className={labelCls}>Image description (for accessibility)</label>
                        <input className={inputCls} value={form.banner_alt || ""} onChange={(e) => set("banner_alt", e.target.value)} />
                    </div>
                </div>
            </Section>

            <Section title="What is ILJ — Intro & Cards">
                <div>
                    <label className={labelCls}>Heading</label>
                    <input className={inputCls} value={form.intro_title} onChange={(e) => set("intro_title", e.target.value)} />
                </div>
                <div>
                    <label className={labelCls}>Intro text</label>
                    <textarea rows={3} className={inputCls} value={form.intro_text} onChange={(e) => set("intro_text", e.target.value)} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {form.cards.map((card, i) => (
                        <div key={i} className="p-3 rounded-lg border border-gray-100 bg-gray-50 space-y-2">
                            <label className={labelCls}>Card {i + 1} title</label>
                            <input className={inputCls} value={card.title} onChange={(e) => setCard(i, "title", e.target.value)} />
                            <label className={labelCls}>Card {i + 1} text</label>
                            <textarea rows={3} className={inputCls} value={card.text} onChange={(e) => setCard(i, "text", e.target.value)} />
                        </div>
                    ))}
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={!!form.show_projects} onChange={(e) => set("show_projects", e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-[#ae2b2b]" />
                    Show the Projects / Pods grid on the homepage
                </label>
            </Section>

            <Section title="Why Join Us & Button">
                <div>
                    <label className={labelCls}>Heading</label>
                    <input className={inputCls} value={form.why_join_title} onChange={(e) => set("why_join_title", e.target.value)} />
                </div>
                <div>
                    <label className={labelCls}>Text</label>
                    <textarea rows={5} className={inputCls} value={form.why_join_text} onChange={(e) => set("why_join_text", e.target.value)} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Button label</label>
                        <input className={inputCls} value={form.cta_label} onChange={(e) => set("cta_label", e.target.value)} />
                    </div>
                    <div>
                        <label className={labelCls}>Button link</label>
                        <input className={inputCls} value={form.cta_link} onChange={(e) => set("cta_link", e.target.value)} />
                    </div>
                </div>
            </Section>
        </div>
    );
}
