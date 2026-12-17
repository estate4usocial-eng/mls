import { apiFetch, ApiError, safeFetch } from "@/lib/api/client";
import { toFieldErrors } from "@/lib/api/listingSubmissions";

/**
 * mls-v2 `/api/home/` — the homepage's news feed and its three subscription
 * flows (newsletter, nearby-listing alerts, one-click unsubscribe).
 *
 * The feed sections live in lib/api/home.ts; this module is only the forms and
 * news. Browser code never calls these directly — it goes through the
 * `/api/home/*` route handlers, which attach the session token.
 */

const BASE = "/api/home";

/* -------------------------------------------------------------------------- */
/* Types (backend shapes)                                                      */
/* -------------------------------------------------------------------------- */

export interface HomeNewsArticle {
  /** `c-{id}` for Studio-curated rows. */
  id: string;
  title: string;
  url: string;
  summary: string;
  /** The publisher's description + the story's opening paragraphs, read from the article page. */
  full_summary: string;
  image_url: string;
  tag: string;
  source: string;
  published_at: string | null;
  origin?: "curated";
}

export interface NearbyAlert {
  id: number;
  label: string;
  /** DRF DecimalField — serialised as a string. */
  latitude: string;
  longitude: string;
  radius_km: string;
  created_at: string;
  last_notified_at: string | null;
}

export interface NearbyAlertInput {
  label: string;
  latitude: number;
  longitude: number;
  radius_km?: number;
  consent: true;
}

export interface NearbyAlertCreated {
  id: number;
  label: string;
  radius_km: number;
}

export interface NearbyListing {
  listing_key: string;
  address: string;
  city: string;
  list_price: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  distance_km: number;
  listed_at: string | null;
}

export interface NearbyActivity {
  results: NearbyListing[];
  radius_km: number;
}

export type UnsubscribeKind = "newsletter" | "nearby";

/** Backend limits, mirrored so the proxy rejects nonsense before forwarding. */
export const NEARBY_RADIUS_MIN_KM = 0.2;
export const NEARBY_RADIUS_MAX_KM = 5;

/* -------------------------------------------------------------------------- */
/* News (Server Component read)                                                */
/* -------------------------------------------------------------------------- */

type RawNewsArticle = {
  id?: number | string;
  title?: string;
  url?: string;
  summary?: string;
  full_summary?: string;
  image_url?: string;
  tag?: string;
  source?: string;
  published_at?: string | null;
  is_hidden?: boolean;
};

function isBlockedCurated(raw: RawNewsArticle): boolean {
  if (raw.is_hidden) return true;
  const tag = typeof raw.tag === "string" ? raw.tag.trim().toLowerCase() : "";
  return tag === "blocked";
}

function normalizeCurated(raw: RawNewsArticle): HomeNewsArticle | null {
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const url = typeof raw.url === "string" ? raw.url.trim() : "";
  if (!title || !url || isBlockedCurated(raw)) return null;
  const id = raw.id == null ? "" : String(raw.id);
  if (!id) return null;
  return {
    id: id.startsWith("c-") ? id : `c-${id}`,
    title,
    url,
    summary: typeof raw.summary === "string" ? raw.summary : "",
    full_summary: typeof raw.full_summary === "string" ? raw.full_summary : "",
    image_url: typeof raw.image_url === "string" ? raw.image_url : "",
    tag: typeof raw.tag === "string" && raw.tag.trim() ? raw.tag : "HomeAtlas",
    source: typeof raw.source === "string" && raw.source.trim() ? raw.source : "HomeAtlas",
    published_at: raw.published_at ?? null,
    origin: "curated",
  };
}

function articleKey(article: Pick<HomeNewsArticle, "url" | "title">): string {
  return `${article.url.split("&")[0].toLowerCase()}|${article.title.toLowerCase()}`;
}

/**
 * Studio-curated Daily News only (manual headlines from Studio → News).
 * Hidden / blocked rows are omitted. Deduped by URL and title.
 */
export async function getNews(limit = 4): Promise<HomeNewsArticle[] | null> {
  const capped = Math.max(1, Math.min(limit, 48));
  const curatedRaw = await safeFetch(
    apiFetch<{ results?: RawNewsArticle[] }>(`${BASE}/news/`, {
      params: { limit: Math.min(Math.max(capped * 2, 24), 48) },
      revalidate: 300,
      tags: ["home-news"],
    }).then((data) => (Array.isArray(data?.results) ? data.results : [])),
    [] as RawNewsArticle[],
    "home news",
  );

  const seen = new Set<string>();
  const merged: HomeNewsArticle[] = [];
  for (const raw of curatedRaw) {
    const article = normalizeCurated(raw);
    if (!article) continue;
    const key = articleKey(article);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(article);
    if (merged.length >= capped) break;
  }

  return merged.length > 0 ? merged : null;
}

/** One curated article, or null when it is gone / hidden. */
export async function getNewsArticle(id: string): Promise<HomeNewsArticle | null> {
  const needle = id.trim();
  if (!needle) return null;
  const articles = (await getNews(48)) ?? [];
  return articles.find((row) => row.id === needle) ?? null;
}

/* -------------------------------------------------------------------------- */
/* Writes and per-user reads (route handlers only)                             */
/* -------------------------------------------------------------------------- */

export function subscribeNewsletter(
  input: { email: string; source?: string },
  { token, clientIp }: { token: string | null; clientIp: string | null },
) {
  return apiFetch<{ subscribed: boolean }>(`${BASE}/newsletter/subscribe/`, {
    method: "POST",
    token,
    body: { email: input.email, consent: true, source: input.source || "homepage" },
    // The backend throttles and records consent per client IP.
    headers: clientIp ? { "X-Forwarded-For": clientIp } : undefined,
  });
}

/** Feedback page → POST /api/home/feedback/. Email is optional (reply only). */
export function submitFeedback(
  input: { message: string; email?: string; pageUrl?: string; website?: string },
  { token, clientIp }: { token: string | null; clientIp: string | null },
) {
  return apiFetch<{ received: boolean }>(`${BASE}/feedback/`, {
    method: "POST",
    token,
    body: {
      message: input.message,
      email: input.email || "",
      page_url: input.pageUrl || "",
      website: input.website || "",
    },
    headers: clientIp ? { "X-Forwarded-For": clientIp } : undefined,
  });
}

export async function listNearbyAlerts(token: string): Promise<NearbyAlert[]> {
  const data = await apiFetch<{ results?: NearbyAlert[] }>(`${BASE}/nearby-alerts/`, {
    token,
    cache: "no-store",
  });
  return Array.isArray(data?.results) ? data.results : [];
}

export function createNearbyAlert(token: string, input: NearbyAlertInput) {
  return apiFetch<NearbyAlertCreated>(`${BASE}/nearby-alerts/`, {
    method: "POST",
    token,
    body: input,
  });
}

export function deleteNearbyAlert(token: string, id: number) {
  return apiFetch<void>(`${BASE}/nearby-alerts/${id}/`, { method: "DELETE", token });
}

export function getNearbyActivity(point: {
  lat: number;
  lng: number;
  radiusKm?: number;
  limit?: number;
}) {
  return apiFetch<NearbyActivity>(`${BASE}/nearby-activity/`, {
    params: {
      lat: point.lat,
      lng: point.lng,
      radius_km: point.radiusKm,
      limit: point.limit ?? 4,
    },
    revalidate: 300,
  });
}

export function unsubscribe(kind: UnsubscribeKind, token: string) {
  return apiFetch<{ unsubscribed: boolean }>(`${BASE}/unsubscribe/`, {
    method: "POST",
    body: { kind, token },
  });
}

/* -------------------------------------------------------------------------- */
/* Error shaping                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Any thrown error → `{error, fieldErrors}` + status, the shape fetchJson reads.
 * These forms have one or two inputs, so the summary line is the first field
 * message itself ("Enter a valid email address.") rather than a generic prompt.
 */
export function toHomeError(
  error: unknown,
  fallback: string,
): { body: { error: string; fieldErrors: Record<string, string> }; status: number } {
  if (error instanceof ApiError) {
    const fieldErrors = error.status === 400 ? toFieldErrors(error.payload) : {};
    return { body: { error: error.message || fallback, fieldErrors }, status: error.status || 500 };
  }
  return { body: { error: fallback, fieldErrors: {} }, status: 500 };
}
