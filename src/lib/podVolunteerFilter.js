import { BLOG_KNOWLEDGE_PROJECT_CODE, BLOG_KNOWLEDGE_PROJECT_ID } from "@/lib/blogPodUtils";
import { DIGITAL_JINSHASAN_PROJECT_CODE, DIGITAL_JINSHASAN_PROJECT_ID } from "@/lib/digitalJinshasanUtils";

export const JAINIFIC_PROJECT_CODE = "PRJ-003";
export const JAINIFIC_PROJECT_ID = "134f3fc8-8546-4bb3-b39a-e671bfcb0808";

/**
 * Pod-specific volunteer category filter definitions.
 * Exact preference strings match VolunteerForm.jsx & public.volunteers.volunteering_preference1/2/3.
 */
export const POD_TICKET_CONFIGS = [
  {
    code: BLOG_KNOWLEDGE_PROJECT_CODE,
    id: BLOG_KNOWLEDGE_PROJECT_ID,
    name: "Blog & Knowledge",
    shortLabel: "Content Writing, Research",
    description:
      "Assign content writing, articles, scripts, and research tickets with Google Drive folders and 5-star review.",
    categories: [
      "Content Writing (Articles, Blogs, Scripts)",
      "Research & Documentation",
    ],
    categoryKeywords: ["content writing", "research"],
    workspacePath: "/blog-knowledge",
    adminTab: "blog-knowledge",
  },
  {
    code: DIGITAL_JINSHASAN_PROJECT_CODE,
    id: DIGITAL_JINSHASAN_PROJECT_ID,
    name: "Digital Jinshasan",
    shortLabel: "Marketing, Public Speaking, Graphics, Photography",
    description:
      "Create unified project/reel tickets across Voiceover, On-camera, Shooting, Photography, AI Image Creation, and Editing.",
    categories: [
      "Marketing & Outreach",
      "Public Speaking, Acting & Stage Activities",
      "Graphic Design & Video Editing",
      "Photography & Videography",
    ],
    categoryKeywords: [
      "marketing",
      "public speaking",
      "graphic",
      "photography",
    ],
    workspacePath: "/digital-jinshasan",
    adminTab: "digital-jinshasan",
  },
  {
    code: JAINIFIC_PROJECT_CODE,
    id: JAINIFIC_PROJECT_ID,
    name: "Jainific",
    shortLabel: "Event Management, Public Speaking, Photography",
    description:
      "Create Jainific event, stage, and photography coordination tickets for assigned pod volunteers.",
    categories: [
      "Event Planning & Management",
      "Public Speaking, Acting & Stage Activities",
      "Photography & Videography",
    ],
    categoryKeywords: ["event planning", "event management", "public speaking", "photography"],
    workspacePath: "/dashboard/pod-management",
    adminTab: "tickets",
  },
];

export const POD_CONFIG_BY_CODE = Object.fromEntries(
  POD_TICKET_CONFIGS.map((c) => [c.code, c])
);

const SHORT_CATEGORY_NAME = {
  "Content Writing (Articles, Blogs, Scripts)": "Content Writing",
  "Research & Documentation": "Research",
  "Marketing & Outreach": "Marketing",
  "Public Speaking, Acting & Stage Activities": "Public Speaking",
  "Graphic Design & Video Editing": "Graphics",
  "Photography & Videography": "Photography",
  "Event Planning & Management": "Event Management",
};

export function getShortCategoryLabel(pref) {
  return SHORT_CATEGORY_NAME[pref] || pref;
}

/**
 * Split volunteers into `relevant` (matching Pod categories, ordered by preference rank & name)
 * and `others` (all remaining volunteers).
 */
export function splitVolunteersByPod(volunteers = [], podCode) {
  const config = POD_CONFIG_BY_CODE[podCode];
  if (!config) {
    return {
      podConfig: null,
      relevant: volunteers.map((v) => ({ volunteer: v, matchedLabels: [], bestRank: 99 })),
      others: [],
    };
  }

  const relevant = [];
  const others = [];

  volunteers.forEach((v) => {
    const prefs = [
      v.volunteering_preference1,
      v.volunteering_preference2,
      v.volunteering_preference3,
    ].filter(Boolean);

    const matchedPrefs = [];
    let bestRank = 99;

    prefs.forEach((pref, idx) => {
      const lower = String(pref).toLowerCase();
      const matchesExact = config.categories.includes(pref);
      const matchesKeyword = config.categoryKeywords.some((kw) =>
        lower.includes(kw)
      );
      if (matchesExact || matchesKeyword) {
        matchedPrefs.push(getShortCategoryLabel(pref));
        if (idx + 1 < bestRank) bestRank = idx + 1;
      }
    });

    if (matchedPrefs.length > 0) {
      relevant.push({
        volunteer: v,
        matchedLabels: Array.from(new Set(matchedPrefs)),
        bestRank,
      });
    } else {
      others.push({
        volunteer: v,
        matchedLabels: prefs.slice(0, 1).map(getShortCategoryLabel),
        bestRank: 99,
      });
    }
  });

  const byRankThenName = (a, b) => {
    if (a.bestRank !== b.bestRank) return a.bestRank - b.bestRank;
    const nameA = `${a.volunteer.first_name || ""} ${a.volunteer.last_name || ""}`.trim();
    const nameB = `${b.volunteer.first_name || ""} ${b.volunteer.last_name || ""}`.trim();
    return nameA.localeCompare(nameB);
  };

  relevant.sort(byRankThenName);
  others.sort(byRankThenName);

  return { podConfig: config, relevant, others };
}
