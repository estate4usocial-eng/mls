import { defaultCuratedDocument, type CuratedDocument } from "@/lib/seo/curatedPages";
import defaults from "@/lib/site/defaults.json";
import { currentHref, withUnifiedListingsLink } from "@/lib/site/navLinks";
import {
  SECTION_IDS,
  type ChromeDocument,
  type HomepageDocument,
  type SectionId,
  type SeoDocument,
  type SiteKey,
} from "@/lib/site/types";

/**
 * Fill keys that exist in the shipped defaults but are missing from a saved
 * draft. Older homepage heroes were saved before `tryPrompts` existed, so the
 * Studio form had nothing to render for them — this puts those fields back
 * without overwriting anything the admin already set.
 */
function fillMissing(target: unknown, source: unknown): unknown {
  if (Array.isArray(source)) {
    if (!Array.isArray(target)) return structuredClone(source);
    return target;
  }
  if (source && typeof source === "object") {
    const from = source as Record<string, unknown>;
    const into =
      target && typeof target === "object" && !Array.isArray(target)
        ? { ...(target as Record<string, unknown>) }
        : {};
    for (const [key, value] of Object.entries(from)) {
      if (!(key in into) || into[key] === undefined || into[key] === null) {
        into[key] = structuredClone(value);
      } else {
        into[key] = fillMissing(into[key], value);
      }
    }
    return into;
  }
  return target === undefined || target === null ? structuredClone(source) : target;
}

/**
 * Add sections that shipped after this document was saved, each placed after
 * the nearest earlier section in SECTION_IDS order (mirrors the backend's
 * inject_missing_homepage_sections). Existing order and content are kept.
 */
export function withMissingSections<T extends { id: SectionId }>(
  sections: T[],
  make: (id: SectionId) => T | null,
): T[] {
  const out = sections.slice();
  for (const id of SECTION_IDS) {
    if (out.some((section) => section.id === id)) continue;
    const added = make(id);
    if (!added) continue;
    const earlier = SECTION_IDS.slice(0, SECTION_IDS.indexOf(id)).reverse();
    let insertAt = out.length;
    for (const prev of earlier) {
      const at = out.findIndex((section) => section.id === prev);
      if (at >= 0) {
        insertAt = at + 1;
        break;
      }
    }
    out.splice(insertAt, 0, added);
  }
  return out;
}

/**
 * Shipped copy that changed meaning (not wording the team chose): an old
 * publish still holding the exact previous default gets the current one.
 */
const RETIRED_COPY: Record<string, string> = {
  "Homes that sold again for more than their previous sale price in the last 12 months.":
    "Homes that sold again for more than their previous sale price in the last 24 months.",
  "Browse all homes": "Send us Enquiry",
};

export function withCurrentCopy<T extends Record<string, unknown>>(content: T): T {
  let changed = false;
  const out: Record<string, unknown> = { ...content };
  for (const [key, value] of Object.entries(content)) {
    if (typeof value === "string" && RETIRED_COPY[value.trim()]) {
      out[key] = RETIRED_COPY[value.trim()];
      changed = true;
    }
  }
  return (changed ? out : content) as T;
}

/** Rewrite every `href` / `actionHref` string in a value to its current link. */
export function withCurrentHrefs<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => withCurrentHrefs(item)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] =
        (key === "href" || key.endsWith("Href")) && typeof item === "string"
          ? currentHref(item)
          : withCurrentHrefs(item);
    }
    return out as T;
  }
  return value;
}

export function fillHomepageDefaults(draft: unknown): HomepageDocument {
  const saved = (draft && typeof draft === "object" ? draft : {}) as Partial<HomepageDocument>;
  const base = defaults.homepage as HomepageDocument;
  const byId = new Map(base.sections.map((section) => [section.id, section]));
  const sections = Array.isArray(saved.sections)
    ? withMissingSections(saved.sections, (id) => {
        const fallback = byId.get(id);
        return fallback ? structuredClone(fallback) : null;
      })
    : base.sections;
  return {
    sections: sections.map((section) => {
      const fallback = byId.get(section.id);
      if (!fallback) return section;
      const content = fillMissing(section.content ?? {}, fallback.content) as Record<string, unknown>;
      // Removed from the product; drop stale keys from older drafts so Studio
      // and the public hero stop showing them.
      if (section.id === "hero") delete content.popularSearches;
      // Daily News "All News" used to point at /blog or Google News; it now has its own page.
      if (
        section.id === "dailyNews" &&
        (content.actionHref === "/blog" ||
          (typeof content.actionHref === "string" && content.actionHref.includes("news.google.com")))
      ) {
        content.actionHref = "/news";
      }
      // Older drafts point at /preconstruction, /assignments or ?status=Sold;
      // show (and save) the links the site actually uses.
      return { ...section, content: withCurrentCopy(withCurrentHrefs(content)) };
    }),
  };
}

export function fillChromeDefaults(draft: unknown): ChromeDocument {
  const filled = withCurrentHrefs(fillMissing(draft, defaults.chrome) as ChromeDocument);
  const links = Array.isArray(filled.nav?.links) ? filled.nav.links : [];
  const footer = withCurrentCopy(filled.footer as unknown as Record<string, unknown>) as ChromeDocument["footer"];
  return {
    ...filled,
    footer,
    nav: {
      ...filled.nav,
      // Older publishes still store Buy + Rent; fold them into Listings so
      // Studio and the public header show the same menu.
      links: withUnifiedListingsLink(
        links.map((link) => ({
          label: typeof link?.label === "string" ? link.label : "",
          href: typeof link?.href === "string" ? link.href : "",
        })),
      ),
    },
  };
}

export function fillSeoDefaults(draft: unknown): SeoDocument {
  return fillMissing(draft, defaults.seo) as SeoDocument;
}

export function fillCuratedDefaults(draft: unknown): CuratedDocument {
  const saved = draft && typeof draft === "object" ? (draft as Partial<CuratedDocument>) : {};
  if (Array.isArray(saved.pages) && saved.pages.length > 0) {
    return { pages: saved.pages };
  }
  return defaultCuratedDocument();
}

export function fillSiteDefaults(siteKey: SiteKey, draft: unknown): unknown {
  if (siteKey === "homepage") return fillHomepageDefaults(draft);
  if (siteKey === "chrome") return fillChromeDefaults(draft);
  if (siteKey === "seo") return fillSeoDefaults(draft);
  if (siteKey === "curated") return fillCuratedDefaults(draft);
  return draft;
}
