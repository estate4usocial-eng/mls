/**
 * Studio → Pre-construction → "From the website".
 *
 * The client keeps their projects on a WordPress site; the backend reads it
 * (`mls/services/precon_wp_source.py`) and hands Studio a ready editor
 * payload. Photos and floor plans stay on the client's host until
 * `copyPreconSourceFiles` copies them into our storage, just before saving.
 */

import { apiFetch } from "@/lib/api/client";
import type { StudioPreconInput } from "@/lib/api/studioAdmin";

const SOURCE = "/api/mls/studio/precon/source";

export interface PreconSourceSummary {
  wpId: number;
  title: string;
  builder: string;
  community: string;
  address: string;
  price: number | null;
  homeTypeCount: number;
  imageUrl: string;
  lastUpdated: string;
  link: string;
  /** Our project id when this website project was imported before. */
  importedId: number | null;
}

export interface PreconSourceProject {
  wpId: number;
  link: string;
  lastUpdated: string;
  importedId: number | null;
  payload: StudioPreconInput;
}

interface RawSummary {
  wp_id: number;
  title?: string;
  builder?: string;
  community?: string;
  address?: string;
  price?: string;
  home_type_count?: number;
  image_url?: string;
  last_updated?: string;
  link?: string;
  imported_id?: number | null;
}

interface RawProject {
  wp_id: number;
  link?: string;
  last_updated?: string;
  imported_id?: number | null;
  payload: StudioPreconInput;
}

const str = (value: unknown) => (typeof value === "string" ? value : "");

export function mapSourceSummary(raw: RawSummary): PreconSourceSummary {
  const price = Number(raw.price);
  return {
    wpId: raw.wp_id,
    title: str(raw.title) || `Website project #${raw.wp_id}`,
    builder: str(raw.builder),
    community: str(raw.community),
    address: str(raw.address),
    price: raw.price && Number.isFinite(price) && price > 0 ? price : null,
    homeTypeCount: raw.home_type_count ?? 0,
    imageUrl: str(raw.image_url),
    lastUpdated: str(raw.last_updated),
    link: str(raw.link),
    importedId: typeof raw.imported_id === "number" ? raw.imported_id : null,
  };
}

export async function listPreconSource(token: string, refresh = false): Promise<PreconSourceSummary[]> {
  const data = await apiFetch<{ results?: RawSummary[] }>(`${SOURCE}/`, {
    token,
    cache: "no-store",
    params: { refresh: refresh ? "1" : undefined },
  });
  return (data.results ?? []).map(mapSourceSummary);
}

export async function getPreconSource(token: string, wpId: number, refresh = false): Promise<PreconSourceProject> {
  const raw = await apiFetch<RawProject>(`${SOURCE}/${wpId}/`, {
    token,
    cache: "no-store",
    params: { refresh: refresh ? "1" : undefined },
  });
  return {
    wpId: raw.wp_id,
    link: str(raw.link),
    lastUpdated: str(raw.last_updated),
    importedId: typeof raw.imported_id === "number" ? raw.imported_id : null,
    payload: raw.payload,
  };
}

export type CopiedFiles = {
  files: Record<string, { url: string; mime_type: string }>;
  /** Files left on the website, with the reason (too large, too slow…). */
  skipped: Record<string, string>;
};

export async function copyPreconSourceFiles(token: string, urls: string[]): Promise<CopiedFiles> {
  const data = await apiFetch<Partial<CopiedFiles>>(`${SOURCE}/copy/`, {
    method: "POST",
    token,
    body: { urls },
    // Floor-plan PDFs on the website can be over 100 MB.
    timeoutMs: 170_000,
  });
  return { files: data.files ?? {}, skipped: data.skipped ?? {} };
}
