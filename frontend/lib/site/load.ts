import { cache } from "react";
import { apiFetch } from "@/lib/api/client";
import { getPublicConnections } from "@/lib/api/integrations";
import { WHATSAPP_NUMBER } from "@/lib/constants/contact";
import {
  CURATED_PAGES,
  mergeCuratedPages,
  type CuratedPage,
} from "@/lib/seo/curatedPages";
import defaults from "@/lib/site/defaults.json";
import {
  fillChromeDefaults,
  withCurrentCopy,
  withCurrentHrefs,
  withMissingSections,
} from "@/lib/site/fillDefaults";
import {
  SECTION_IDS,
  type ChromeDocument,
  type HomepageDocument,
  type SectionId,
  type SeoDocument,
  type SiteKey,
  type SiteSection,
  type TestimonialsBlock,
} from "@/lib/site/types";

interface PublicBody {
  document?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

const loadPublished = cache(async (key: SiteKey): Promise<unknown | null> => {
  try {
    const body = await apiFetch<PublicBody>(`/api/home/content/${key}/`, {
      revalidate: 600,
      // Bust on Studio publish (app/api/studio/site/_shared.ts HOME_CONTENT_TAG).
      tags: ["home-content"],
      timeoutMs: 2000,
    });
    return body.document ?? null;
  } catch {
    return null;
  }
});

export async function getHomepageDocument(): Promise<HomepageDocument | null> {
  const document = await loadPublished("homepage");
  if (!isRecord(document) || !Array.isArray(document.sections)) return null;
  const sections: SiteSection[] = [];
  for (const raw of document.sections) {
    if (!isRecord(raw) || typeof raw.id !== "string") continue;
    if (!SECTION_IDS.includes(raw.id as SectionId)) continue;
    sections.push({
      id: raw.id as SectionId,
      visible: raw.id === "hero" ? true : raw.visible !== false,
      // Same upgrades the Studio editor shows (old /preconstruction, bare
      // /listings, retired copy), so the live page never lags the editor.
      content: isRecord(raw.content) ? withCurrentCopy(withCurrentHrefs(raw.content)) : {},
    });
  }
  if (!sections.length) return null;
  // Sections shipped after the last publish (e.g. New assignments) still render.
  const shipped = (defaults.homepage.sections as SiteSection[]).filter(Boolean);
  return {
    sections: withMissingSections(sections, (id) => {
      const fallback = shipped.find((section) => section.id === id);
      return fallback ? { id, visible: fallback.visible !== false, content: { ...fallback.content } } : null;
    }),
  };
}

export async function getChromeDocument(): Promise<ChromeDocument | null> {
  const document = await loadPublished("chrome");
  if (!isRecord(document) || !isRecord(document.nav) || !isRecord(document.footer)) return null;
  // Fill keys added after an older publish (e.g. Blog in the nav) without
  // overwriting anything the team already set.
  return fillChromeDefaults(document);
}

/** Seller reviews for /sell, from the published chrome document. Empty when none are published. */
export async function getSellTestimonials(): Promise<TestimonialsBlock> {
  const fallback = defaults.chrome.testimonials as TestimonialsBlock;
  const block = (await getChromeDocument())?.testimonials;
  if (!block || !Array.isArray(block.items)) return { ...fallback, items: [] };
  return {
    eyebrow: block.eyebrow || fallback.eyebrow,
    heading: block.heading || fallback.heading,
    items: block.items
      .filter((item) => isRecord(item) && typeof item.quote === "string" && typeof item.name === "string")
      .map((item) => ({
        quote: item.quote,
        name: item.name,
        detail: typeof item.detail === "string" ? item.detail : "",
        source: typeof item.source === "string" ? item.source : "",
        rating: typeof item.rating === "number" ? Math.min(5, Math.max(0, Math.round(item.rating))) : 0,
        photoUrl: typeof item.photoUrl === "string" ? item.photoUrl : "",
      })),
  };
}

export async function getSeoDocument(): Promise<SeoDocument | null> {
  const document = await loadPublished("seo");
  if (!isRecord(document) || typeof document.title !== "string") return null;
  return document as unknown as SeoDocument;
}

/** Keyword / curated searches: Studio publish when set, else code defaults. */
export async function getCuratedPages(): Promise<CuratedPage[]> {
  const document = await loadPublished("curated");
  if (!document) return [...CURATED_PAGES];
  return mergeCuratedPages(document);
}

export async function getWhatsappNumber(): Promise<string> {
  const connections = await getPublicConnections();
  const fromConnections = (connections.whatsappNumber || "").replace(/\D/g, "");
  if (fromConnections.length >= 10) return fromConnections;
  const chrome = await getChromeDocument();
  const digits = (chrome?.contact?.whatsapp || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits : WHATSAPP_NUMBER;
}
