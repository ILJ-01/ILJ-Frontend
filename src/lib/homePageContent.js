import { supabase } from "@/lib/supabase";

/**
 * Homepage content managed from Admin → Pods → Home Page Changes (site_settings key "home_page").
 * DEFAULT_HOME_CONTENT mirrors the original hard-coded homepage, so the site looks the same
 * until an admin saves changes (and if the settings can't be loaded).
 */
export const HOME_SETTINGS_KEY = "home_page";
const CACHE_KEY = "ilj_home_page_content_v1";

export const DEFAULT_HOME_CONTENT = {
    announcement: { enabled: false, text: "", link: "", link_label: "Know more" },
    banner_desktop_url: "/Website cover page_20260203_234914_0000.png",
    banner_mobile_url: "/cover_mobile_20260204_092551_0000.png",
    banner_link: "",
    banner_alt: "ILJ Banner",
    intro_title: "What is Team I Love Jinshasan?",
    intro_text:
        "We are a mission driven organization that transforms how the world perceives and practices Jainism. We focus on three core transitions:",
    cards: [
        {
            title: "From Faith to Function",
            text: "We take deep-rooted devotion and give it a practical outlet, turning belief into actionable service.",
        },
        {
            title: "From Career to Contribution",
            text: "We help professionals use their unique skills—from tech to teaching—to serve the community meaningfuly.",
        },
        {
            title: "From History to Heritage",
            text: 'We ensure our "Ancient Wisdom" isn\'t just a story from the past, but a living legacy for the future.',
        },
    ],
    show_projects: true,
    why_join_title: "Why Join Us",
    why_join_text:
        "Joining us means turning your time and talents into meaningful service for Jinshasan. Our volunteering is purposeful - guided by respect, responsibility, and teamwork - while helping you grow along the way. You gain hands-on experience, build leadership and communication skills, deepen your spiritual connection, and connect with like-minded youth. We value sincere service and recognize commitment through certificates, acknowledgments, and growth opportunities because here, service leads to transformation.",
    cta_label: "Register Now",
    cta_link: "/volunteer-registration",
};

/** Deep-ish merge of saved settings over defaults (keeps defaults for missing/blank fields). */
export function mergeHomeContent(saved) {
    const s = saved && typeof saved === "object" ? saved : {};
    const pick = (key) => (s[key] === undefined || s[key] === null || s[key] === "" ? DEFAULT_HOME_CONTENT[key] : s[key]);
    const cards = DEFAULT_HOME_CONTENT.cards.map((c, i) => ({
        title: s.cards?.[i]?.title || c.title,
        text: s.cards?.[i]?.text || c.text,
    }));
    return {
        ...DEFAULT_HOME_CONTENT,
        banner_desktop_url: pick("banner_desktop_url"),
        banner_mobile_url: pick("banner_mobile_url"),
        banner_link: s.banner_link || "",
        banner_alt: pick("banner_alt"),
        intro_title: pick("intro_title"),
        intro_text: pick("intro_text"),
        cards,
        show_projects: s.show_projects === undefined ? true : !!s.show_projects,
        why_join_title: pick("why_join_title"),
        why_join_text: pick("why_join_text"),
        cta_label: pick("cta_label"),
        cta_link: pick("cta_link"),
        announcement: { ...DEFAULT_HOME_CONTENT.announcement, ...(s.announcement || {}) },
    };
}

export function getCachedHomeContent() {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        return raw ? mergeHomeContent(JSON.parse(raw)) : DEFAULT_HOME_CONTENT;
    } catch {
        return DEFAULT_HOME_CONTENT;
    }
}

export async function fetchHomeContent() {
    const { data, error } = await supabase.from("site_settings").select("value").eq("key", HOME_SETTINGS_KEY).maybeSingle();
    if (error) throw error;
    const value = data?.value || {};
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(value));
    } catch {
        /* ignore */
    }
    return mergeHomeContent(value);
}

export async function saveHomeContent(value, userId = null) {
    const { error } = await supabase
        .from("site_settings")
        .upsert({ key: HOME_SETTINGS_KEY, value, updated_by: userId }, { onConflict: "key" });
    if (error) throw error;
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(value));
    } catch {
        /* ignore */
    }
}
