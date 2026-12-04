import { BLOG_ARTICLES, COURSE_TRACKS } from "../data/contentData";

const envSiteUrl =
  (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_SITE_URL) ||
  (typeof process !== "undefined" && process.env?.VITE_SITE_URL) ||
  "";

export const SITE_URL = (envSiteUrl || "https://pathivo.com").replace(/\/+$/, "");
export const SITE_NAME = "Pathivo";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/brand-logo.jpg`;

export function getAuthRedirectOrigin(): string {
  const configured = envSiteUrl.trim().replace(/\/+$/, "");
  if (configured && typeof window !== "undefined") {
    const origin = window.location.origin;
    if (!origin.includes("localhost") && !origin.includes("127.0.0.1")) {
      return configured;
    }
  }
  return typeof window !== "undefined" ? window.location.origin : SITE_URL;
}

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  ogType: "website" | "article";
  ogImage: string;
  noIndex?: boolean;
}

export const DEFAULT_SEO: RouteSeoMeta = {
  title: "Pathivo — Structured Pathways for Emerging Digital Skills",
  description:
    "Move beyond random online tutorials. Pathivo helps young creators and digital operators discover, learn, practise, and build portfolios in emerging digital skills like AI content creation and automation.",
  canonicalPath: "/",
  ogType: "website",
  ogImage: DEFAULT_OG_IMAGE,
};

const PROGRAMME_SLUG_TO_ID: Record<string, string> = {
  "ai-virtual-influencers": "ai-influencer",
  "content-clipping": "content-creation",
  "live-streaming": "live-streaming",
  "youtube-automation": "youtube-automation",
  "clipping-mastery": "content-creation",
  "stream-engineer": "live-streaming",
};

export const PUBLIC_PRERENDER_PATHS: string[] = [
  "/",
  "/programmes/ai-virtual-influencers",
  "/programmes/content-clipping",
  "/programmes/live-streaming",
  "/programmes/youtube-automation",
  "/blog",
  ...BLOG_ARTICLES.map((article) => `/blog/${article.id}`),
  "/support",
  "/terms",
  "/privacy",
  "/earnings-disclaimer",
];

export function truncateMeta(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sliced = clean.slice(0, max - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

export function resolveAbsoluteImageUrl(image: string): string {
  if (!image) return DEFAULT_OG_IMAGE;
  if (image.startsWith("http://") || image.startsWith("https://")) return image;
  const clean = image.startsWith("/") ? image : `/${image}`;
  return `${SITE_URL}${clean}`;
}

export function getSeoForPath(pathname: string): RouteSeoMeta {
  const cleanPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");

  if (cleanPath === "/") {
    return DEFAULT_SEO;
  }

  if (cleanPath.startsWith("/programmes/")) {
    const slug = cleanPath.replace("/programmes/", "");
    const trackId = PROGRAMME_SLUG_TO_ID[slug] || slug;
    const track = COURSE_TRACKS.find((t) => t.id === trackId) || COURSE_TRACKS[0];
    return {
      title: `${track.title} | Pathivo`,
      description: truncateMeta(track.description),
      canonicalPath: cleanPath,
      ogType: "website",
      ogImage: resolveAbsoluteImageUrl(track.image),
    };
  }

  if (cleanPath === "/blog") {
    return {
      title: "The Latest – Creator Playbooks & Insights | Pathivo",
      description:
        "Field notes, creator economy case studies, AI influencer workflows, and actionable growth systems from Pathivo.",
      canonicalPath: "/blog",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
    };
  }

  if (cleanPath.startsWith("/blog/")) {
    const slug = cleanPath.replace("/blog/", "");
    const article = BLOG_ARTICLES.find((a) => a.id === slug);
    if (article) {
      return {
        title: `${article.title} | Pathivo`,
        description: truncateMeta(article.summary),
        canonicalPath: cleanPath,
        ogType: "article",
        ogImage: resolveAbsoluteImageUrl(article.image),
      };
    }
  }

  if (cleanPath === "/support") {
    return {
      title: "Support & FAQ | Pathivo",
      description: "Find answers to student questions or message the Pathivo creator support team.",
      canonicalPath: "/support",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
    };
  }

  if (cleanPath === "/terms") {
    return {
      title: "Terms of Service | Pathivo",
      description: "Official Terms of Service for the Pathivo digital skills education platform.",
      canonicalPath: "/terms",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
    };
  }

  if (cleanPath === "/privacy") {
    return {
      title: "Privacy Policy | Pathivo",
      description: "How Pathivo collects, stores, and protects learner account and progress data.",
      canonicalPath: "/privacy",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
    };
  }

  if (cleanPath === "/earnings-disclaimer") {
    return {
      title: "Earnings & Outcomes Disclaimer | Pathivo",
      description: "Important educational disclaimers regarding creator outcomes and Pathivo training.",
      canonicalPath: "/earnings-disclaimer",
      ogType: "website",
      ogImage: DEFAULT_OG_IMAGE,
    };
  }

  return {
    title: DEFAULT_SEO.title,
    description: DEFAULT_SEO.description,
    canonicalPath: cleanPath,
    ogType: "website",
    ogImage: DEFAULT_OG_IMAGE,
    noIndex: true,
  };
}

export function buildStructuredDataJson(pathname: string, seo: RouteSeoMeta): string {
  const cleanPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  const pageUrl = `${SITE_URL}${cleanPath === "/" ? "/" : cleanPath}`;

  if (cleanPath.startsWith("/blog/")) {
    const slug = cleanPath.replace("/blog/", "");
    const article = BLOG_ARTICLES.find((a) => a.id === slug);
    if (article) {
      return JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Article",
        headline: article.title,
        description: article.summary,
        image: [resolveAbsoluteImageUrl(article.image)],
        author: {
          "@type": "Person",
          name: article.author.name,
        },
        publisher: {
          "@type": "Organization",
          name: SITE_NAME,
          logo: {
            "@type": "ImageObject",
            url: DEFAULT_OG_IMAGE,
          },
        },
        mainEntityOfPage: pageUrl,
      });
    }
  }

  if (cleanPath.startsWith("/programmes/")) {
    const slug = cleanPath.replace("/programmes/", "");
    const trackId = PROGRAMME_SLUG_TO_ID[slug] || slug;
    const track = COURSE_TRACKS.find((t) => t.id === trackId);
    if (track) {
      return JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Course",
        name: track.title,
        description: track.description,
        provider: {
          "@type": "EducationalOrganization",
          name: SITE_NAME,
          url: SITE_URL,
        },
        url: pageUrl,
      });
    }
  }

  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: SITE_NAME,
        url: SITE_URL,
        description: seo.description,
      },
      {
        "@type": "EducationalOrganization",
        name: SITE_NAME,
        url: SITE_URL,
        logo: DEFAULT_OG_IMAGE,
      },
    ],
  });
}
