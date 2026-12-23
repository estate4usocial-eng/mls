/**
 * Resources & Guides — files (PDF, Word, Excel, …) and links managed in
 * Studio → Resources, separate from blog posts.
 *
 * Every resource has a readable address, `/resources/<slug>`: a file opens
 * there in a viewer with a download button; a link forwards to its target.
 */

import { apiFetch, safeFetch } from "./client";

export type ResourceKind = "file" | "link";
/** Which homepage section a row belongs to: Resources & Guides or Research & Insights. */
export type ResourceSection = "resources" | "research";

export interface SiteResource {
  id: number;
  section: ResourceSection;
  title: string;
  slug: string;
  tag: string;
  description: string;
  coverImageUrl: string;
  kind: ResourceKind;
  fileUrl: string;
  fileName: string;
  fileSize: number | null;
  linkUrl: string;
  publishedOn: string | null;
  isActive: boolean;
  displayOrder: number;
}

/** Cache tag busted when Studio edits a resource (same as other homepage content). */
const TAGS = ["home-content"];

export const RESOURCE_MAX_BYTES = 25 * 1024 * 1024;
export const RESOURCE_FILE_EXTENSIONS = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".ppt", ".pptx", ".jpg", ".jpeg", ".png", ".webp",
];
export const RESOURCE_FILE_ACCEPT = RESOURCE_FILE_EXTENSIONS.join(",");

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function mapResource(raw: Record<string, unknown>): SiteResource {
  return {
    id: Number(raw.id) || 0,
    section: raw.section === "research" ? "research" : "resources",
    title: text(raw.title),
    slug: text(raw.slug),
    tag: text(raw.tag),
    description: text(raw.description),
    coverImageUrl: text(raw.cover_image_url),
    kind: raw.kind === "link" ? "link" : "file",
    fileUrl: text(raw.file_url),
    fileName: text(raw.file_name),
    fileSize: typeof raw.file_size === "number" ? raw.file_size : null,
    linkUrl: text(raw.link_url),
    publishedOn: text(raw.published_on) || null,
    isActive: raw.is_active !== false,
    displayOrder: Number(raw.display_order) || 0,
  };
}

function rowsOf(payload: unknown): Record<string, unknown>[] {
  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && Array.isArray((payload as { results?: unknown }).results)
      ? (payload as { results: unknown[] }).results
      : [];
  return rows.filter((row): row is Record<string, unknown> => !!row && typeof row === "object");
}

/** Published rows of one section in Studio order; null when the API is unreachable. */
export function getResources(limit?: number, section: ResourceSection = "resources"): Promise<SiteResource[] | null> {
  const params: Record<string, string | number> = {};
  if (limit) params.limit = limit;
  if (section !== "resources") params.section = section;
  return safeFetch(
    apiFetch<unknown>("/api/home/resources/", {
      revalidate: 300,
      tags: TAGS,
      timeoutMs: 4000,
      params: Object.keys(params).length ? params : undefined,
    }).then((payload) => rowsOf(payload).map(mapResource)),
    null,
    `home:${section}`,
  );
}

export function getResource(slug: string): Promise<SiteResource | null> {
  return safeFetch(
    apiFetch<Record<string, unknown>>(`/api/home/resources/${encodeURIComponent(slug)}/`, {
      revalidate: 300,
      tags: TAGS,
      timeoutMs: 4000,
    }).then(mapResource),
    null,
    `home:resource:${slug}`,
  );
}

export function resourceHref(resource: Pick<SiteResource, "slug">): string {
  return `/resources/${resource.slug}`;
}

/** True when a link leaves HomeAtlas (opens in a new tab). */
export function isExternalLink(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

type FileType = "pdf" | "word" | "excel" | "powerpoint" | "image" | "file";

export function fileTypeOf(resource: Pick<SiteResource, "fileName" | "fileUrl">): FileType {
  const source = (resource.fileName || resource.fileUrl).toLowerCase().split("?")[0];
  const extension = source.match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  if (extension === "pdf") return "pdf";
  if (extension === "doc" || extension === "docx") return "word";
  if (extension === "xls" || extension === "xlsx" || extension === "csv") return "excel";
  if (extension === "ppt" || extension === "pptx") return "powerpoint";
  if (["jpg", "jpeg", "png", "webp"].includes(extension)) return "image";
  return "file";
}

const TYPE_LABEL: Record<FileType, string> = {
  pdf: "PDF",
  word: "Word document",
  excel: "Spreadsheet",
  powerpoint: "Presentation",
  image: "Image",
  file: "File",
};

export function fileTypeLabel(resource: Pick<SiteResource, "fileName" | "fileUrl">): string {
  return TYPE_LABEL[fileTypeOf(resource)];
}

export function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

/** "PDF · 2.4 MB" for files, "Opens HomeAtlas page" / "External link" for links. */
export function resourceMeta(resource: SiteResource): string {
  if (resource.kind === "link") return isExternalLink(resource.linkUrl) ? "External link" : "HomeAtlas page";
  return [fileTypeLabel(resource), formatFileSize(resource.fileSize)].filter(Boolean).join(" · ");
}

/** The action word on a card: Read, View or Open. */
export function resourceAction(resource: SiteResource): string {
  if (resource.kind === "link") return isExternalLink(resource.linkUrl) ? "Open link" : "Read more";
  return fileTypeOf(resource) === "pdf" ? "Read guide" : "View file";
}
