import { useEffect } from "react";
import { DEFAULT_OG_IMAGE, DEFAULT_SEO, SITE_URL, resolveAbsoluteImageUrl } from "../lib/seo";

export interface PageMetaOptions {
  canonicalPath?: string;
  ogType?: "website" | "article";
  ogImage?: string;
  noIndex?: boolean;
}

function upsertMeta(attr: "name" | "property", key: string, content: string): () => void {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  const existed = Boolean(el);
  const previous = el ? el.getAttribute("content") : null;

  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);

  return () => {
    if (!el) return;
    if (existed && previous !== null) {
      el.setAttribute("content", previous);
    } else if (!existed && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  };
}

function upsertCanonical(href: string): () => void {
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  const existed = Boolean(link);
  const previous = link ? link.getAttribute("href") : null;

  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);

  return () => {
    if (!link) return;
    if (existed && previous !== null) {
      link.setAttribute("href", previous);
    } else if (!existed && link.parentNode) {
      link.parentNode.removeChild(link);
    }
  };
}

export function usePageMeta(title: string, description?: string, options?: PageMetaOptions) {
  const canonicalPath = options?.canonicalPath;
  const ogType = options?.ogType || "website";
  const ogImage = options?.ogImage;
  const noIndex = options?.noIndex ?? false;

  useEffect(() => {
    const previousTitle = document.title;
    const formattedTitle = title.includes("Skill2Bills") ? title : `${title} | Skill2Bills`;
    document.title = formattedTitle;

    const cleanDescription = (description || DEFAULT_SEO.description).trim();
    const resolvedPath =
      canonicalPath || (typeof window !== "undefined" ? window.location.pathname : "/");
    const normalizedPath = resolvedPath === "/" ? "/" : resolvedPath.replace(/\/+$/, "");
    const canonicalUrl = `${SITE_URL}${normalizedPath === "/" ? "/" : normalizedPath}`;
    const resolvedImage = ogImage ? resolveAbsoluteImageUrl(ogImage) : DEFAULT_OG_IMAGE;
    const robotsValue = noIndex ? "noindex, nofollow" : "index, follow";

    const cleanups = [
      upsertMeta("name", "description", cleanDescription),
      upsertMeta("name", "robots", robotsValue),
      upsertMeta("property", "og:title", formattedTitle),
      upsertMeta("property", "og:description", cleanDescription),
      upsertMeta("property", "og:type", ogType),
      upsertMeta("property", "og:url", canonicalUrl),
      upsertMeta("property", "og:image", resolvedImage),
      upsertMeta("name", "twitter:title", formattedTitle),
      upsertMeta("name", "twitter:description", cleanDescription),
      upsertMeta("name", "twitter:image", resolvedImage),
      upsertCanonical(canonicalUrl),
    ];

    return () => {
      document.title = previousTitle;
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [title, description, canonicalPath, ogType, ogImage, noIndex]);
}
