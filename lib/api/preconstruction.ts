/**
 * Preconstruction projects.
 *
 * `developer_name` and `sales_stage` landed with API_GAPS G9, so the cards can
 * now show the developer and a real sales stage. Both are BLANK on rows the
 * brokerage has not filled in yet — the serializer defaults them to "" — so the
 * mapper nulls empty strings and the UI omits the chip rather than rendering an
 * empty badge. `status` remains the CMS publish state and is still not a sales
 * stage; do not display it as one.
 */

import { apiFetch, type RequestOptions } from "@/lib/api/client";
import { PRECON_TAG, preconTag } from "@/lib/precon/cache";
import { toNumber } from "@/lib/utils/format";
import {
  getOverviewHtml,
  parseDocuments,
  parseDocumentEntries,
  parsePreconMeta,
  splitAttachments,
  text,
  toMeta,
  type PreconAttachment,
  type PreconDocumentEntry,
  type PreconDocuments,
  type PreconMetaFields,
} from "@/lib/precon/parse";
import { isPreconSalesStage, type PreconSalesStage } from "@/lib/precon/stages";
import { preconPublicId } from "@/lib/precon/publicId";

const MLS = "/api/mls";

export { preconPublicId };

/** Backend enum; the UI renders the label, never the raw key. */
export { salesStageLabel, type PreconSalesStage } from "@/lib/precon/stages";

export type PreconDealSource = "pinned" | "history" | "local" | "newest" | string;

export interface PreconProject {
  id: number;
  /** Public card id — HA101, HA102, … */
  publicId: string;
  title: string;
  slug: string | null;
  address: string | null;
  /** Null when the brokerage has not recorded one (G9). */
  developer: string | null;
  salesStage: PreconSalesStage | null;
  price: number | null;
  /** Floor of the bedroom range (column / bedrooms_min). */
  bedrooms: number | null;
  /** Ceiling of the bedroom range when Studio set one. */
  bedroomsMax: number | null;
  bathrooms: number | null;
  bathroomsMax: number | null;
  /** Floor of the living-area band. */
  area: number | null;
  areaMin: number | null;
  areaMax: number | null;
  image: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Present on `/deals/` rows — which stage filled this slot (debug/UI). */
  dealSource?: PreconDealSource | null;
}

interface BackendPrecon {
  id: number;
  title: string | null;
  slug: string | null;
  address: string | null;
  price: string | number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  bedrooms_max?: string | number | null;
  bathrooms_max?: string | number | null;
  garages: number | null;
  area: string | number | null;
  area_min?: string | number | null;
  area_max?: string | number | null;
  lot_size: string | number | null;
  developer_name?: string | null;
  sales_stage?: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  featured_image_url: string | null;
  deal_source?: string | null;
  meta?: unknown;
}

function mapPrecon(raw: BackendPrecon): PreconProject {
  const dealSource = raw.deal_source?.trim() || null;
  const meta = toMeta(raw.meta);
  const bedrooms = raw.bedrooms ?? toNumber(meta.bedrooms_min) ?? toNumber(meta.bedrooms);
  const bathrooms =
    toNumber(raw.bathrooms) ?? toNumber(meta.bathrooms_min) ?? toNumber(meta.bathrooms);
  const area = toNumber(raw.area);
  const areaMin = toNumber(raw.area_min) ?? toNumber(meta.area_min) ?? area;
  const areaMax = toNumber(raw.area_max) ?? toNumber(meta.area_max);
  return {
    id: raw.id,
    publicId: preconPublicId(raw.id),
    title: raw.title?.trim() || `Project #${raw.id}`,
    slug: raw.slug ?? null,
    address: raw.address?.trim() || null,
    developer: raw.developer_name?.trim() || null,
    // Guarded: an unrecognised value is dropped rather than shown raw.
    salesStage: isPreconSalesStage(raw.sales_stage) ? raw.sales_stage : null,
    price: toNumber(raw.price),
    bedrooms,
    bedroomsMax: toNumber(raw.bedrooms_max) ?? toNumber(meta.bedrooms_max),
    bathrooms,
    bathroomsMax: toNumber(raw.bathrooms_max) ?? toNumber(meta.bathrooms_max),
    area,
    areaMin,
    areaMax,
    image: raw.featured_image_url?.trim() || null,
    latitude: toNumber(raw.latitude),
    longitude: toNumber(raw.longitude),
    dealSource,
  };
}

/** Homepage / browse filters for featured precon deals (search history only). */
export type PreconDealsQuery = {
  cities?: string[];
  bedsMin?: number;
  bathsMin?: number;
  priceMin?: number;
  priceMax?: number;
};

function historyFilterParams(
  query: PreconDealsQuery = {},
): Record<string, string | number | undefined> {
  const cities = (query.cities ?? []).map((city) => city.trim()).filter(Boolean);
  return {
    ...(cities.length === 1
      ? { city: cities[0] }
      : cities.length > 1
        ? { cities: cities.join(",") }
        : {}),
    beds_min: query.bedsMin,
    baths_min: query.bathsMin,
    price_min: query.priceMin,
    price_max: query.priceMax,
  };
}

/**
 * Query params for the catalog list + View all href.
 * Homepage rail uses `getPreconDeals` instead — do not invent IP city here.
 */
export function toPreconDealsParams(
  query: PreconDealsQuery = {},
  options: { pageSize?: number; page?: number } = {},
): Record<string, string | number | undefined> {
  return {
    ordering: "featured",
    exclude_stage: "sold_out",
    page_size: options.pageSize,
    page: options.page,
    ...historyFilterParams(query),
  };
}

/** Params for GET /precon-properties/deals/ (staged pins → history/IP → newest). */
export function toPreconDealsApiParams(
  query: PreconDealsQuery = {},
  options: { limit?: number; fill?: boolean } = {},
): Record<string, string | number | boolean | undefined> {
  return {
    limit: options.limit ?? 8,
    fill: options.fill !== false,
    ...historyFilterParams(query),
  };
}

export type PreconDealsFeed = {
  items: PreconProject[];
  total: number;
  pinnedCount: number;
  historyCount: number;
  localCount: number;
  newestCount: number;
  hasSearchHistory: boolean;
  cities: string[];
};

/**
 * Homepage Pre-construction deals rail.
 * GET /api/mls/precon-properties/deals/ — pins first, then search history or
 * backend IP-local fill, then newest. Never invent IP city from the browser.
 */
export async function getPreconDeals(
  options: RequestOptions & {
    limit?: number;
    fill?: boolean;
    /** Search-history filters only. Omit entirely when the visitor has none. */
    deals?: PreconDealsQuery;
    /**
     * false = Studio pins, then newest published (no search-history / IP
     * stages). The homepage "New pre-construction projects" rail uses this.
     */
    personalize?: boolean;
  } = {},
): Promise<PreconDealsFeed> {
  const { limit = 8, fill = true, deals, personalize = true, ...rest } = options;
  const history = deals ?? {};
  const personalized = Boolean(
    history.cities?.length ||
      history.bedsMin ||
      history.bathsMin ||
      history.priceMin ||
      history.priceMax,
  );

  const data = await apiFetch<{
    count?: number;
    pinned_count?: number;
    history_count?: number;
    local_count?: number;
    newest_count?: number;
    has_search_history?: boolean;
    cities?: string[];
    results?: BackendPrecon[];
  }>(`${MLS}/precon-properties/deals/`, {
    revalidate: personalized ? 60 : 300,
    tags: [PRECON_TAG],
    ...rest,
    params: {
      ...toPreconDealsApiParams(history, { limit, fill }),
      ...(personalize ? {} : { personalize: 0 }),
      ...rest.params,
    },
  });

  const rows = data.results ?? [];
  return {
    items: rows.map(mapPrecon),
    total: data.count ?? rows.length,
    pinnedCount: data.pinned_count ?? 0,
    historyCount: data.history_count ?? 0,
    localCount: data.local_count ?? 0,
    newestCount: data.newest_count ?? 0,
    hasSearchHistory: Boolean(data.has_search_history) || personalized,
    cities: Array.isArray(data.cities)
      ? data.cities.filter((row): row is string => typeof row === "string" && row.trim().length > 0)
      : [],
  };
}

/** Catalog / map list — not the staged homepage deals rail. */
export async function getPreconProjects(
  options: RequestOptions & {
    limit?: number;
    page?: number;
    city?: string;
    /** Optional catalog filters (View all /preconstruction). Never pass IP city. */
    deals?: PreconDealsQuery;
  } = {},
): Promise<{
  items: PreconProject[];
  total: number;
  hasSearchHistory: boolean;
  cities: string[];
}> {
  const { limit = 12, page = 1, city, deals, ...rest } = options;
  const dealsParams = deals
    ? toPreconDealsParams(deals, { pageSize: limit, page })
    : {
        page_size: limit,
        page,
        city: city?.trim() || undefined,
      };
  const personalized = Boolean(
    deals?.cities?.length ||
      deals?.bedsMin ||
      deals?.bathsMin ||
      deals?.priceMin ||
      deals?.priceMax,
  );

  const data = await apiFetch<{
    count?: number;
    results?: BackendPrecon[];
    has_search_history?: boolean;
    cities?: string[];
  }>(`${MLS}/precon-properties/`, {
    revalidate: personalized ? 60 : 300,
    tags: [PRECON_TAG],
    ...rest,
    params: { ...dealsParams, ...rest.params },
  });

  const rows = data.results ?? [];
  return {
    items: rows.map(mapPrecon),
    total: data.count ?? rows.length,
    hasSearchHistory: Boolean(data.has_search_history),
    cities: Array.isArray(data.cities)
      ? data.cities.filter((row): row is string => typeof row === "string" && row.trim().length > 0)
      : [],
  };
}

/**
 * Similar projects for the detail page rail. Same list shape as the index;
 * the backend scores by shared title/address terms and price proximity.
 */
export async function getSimilarPrecon(
  id: number,
  options: RequestOptions = {},
): Promise<PreconProject[]> {
  const rows = await apiFetch<BackendPrecon[]>(
    `${MLS}/precon-properties/${id}/recommendations/`,
    { revalidate: 300, tags: [PRECON_TAG, preconTag(id)], ...options, params: { limit: 4 } },
  );
  return Array.isArray(rows) ? rows.map(mapPrecon) : [];
}

/**
 * One project, with the extra fields the detail endpoint adds over the list:
 * long-form `body`, `excerpt`, gallery images, and the typed view of `meta`
 * (see lib/precon/parse.ts). Gated document URLs are never on this object —
 * only `documents` flags; the URL comes from `document-intent/` on click.
 */
export interface PreconProjectDetail extends PreconProject, PreconMetaFields {
  body: string | null;
  /** `body` with the sections the page renders from meta cut out. */
  overviewHtml: string | null;
  excerpt: string | null;
  garages: number | null;
  lotSize: number | null;
  publishedAt: string | null;
  /** Last time the listing was saved; falls back to published date. */
  updatedAt: string | null;
  images: string[];
  attachmentsDocuments: PreconAttachment[];
  documents: PreconDocuments;
  /** The form's labelled documents (section 09), without their links. */
  documentEntries: PreconDocumentEntry[];
}

interface BackendPreconDetail extends Omit<BackendPrecon, "featured_image_url"> {
  featured_image_url?: string | null;
  body?: string | null;
  excerpt?: string | null;
  published_at?: string | null;
  updated_at?: string | null;
  attachments?: unknown;
  meta?: unknown;
  has_floor_plan?: boolean;
  has_price_list?: boolean;
  has_brochure?: boolean;
  documents?: unknown;
}

/** Pure mapper, exported for tests. */
export function mapPreconDetail(raw: BackendPreconDetail): PreconProjectDetail {
  const meta = toMeta(raw.meta);
  const base = mapPrecon({ ...raw, featured_image_url: raw.featured_image_url ?? null });
  const { images, documents } = splitAttachments(raw.attachments);
  // The detail serializer only gained developer / featured image recently;
  // fall back to the meta the WP importer writes so older backends still show them.
  const featured = base.image ?? text(meta.featured_image_url);
  const overview = getOverviewHtml(raw.body);

  return {
    ...base,
    developer: base.developer ?? text(meta.developer),
    image: featured,
    ...parsePreconMeta(meta, {
      bedrooms: base.bedrooms,
      bathrooms: base.bathrooms,
      area: base.area,
      garages: raw.garages ?? null,
    }),
    body: raw.body?.trim() || null,
    overviewHtml: overview.trim() || null,
    excerpt: raw.excerpt?.trim() || null,
    garages: raw.garages ?? null,
    lotSize: toNumber(raw.lot_size),
    publishedAt: raw.published_at ?? null,
    updatedAt: raw.updated_at ?? raw.published_at ?? null,
    // The featured image may not be in `attachments`; lead with it when present.
    images: Array.from(new Set([...(featured ? [featured] : []), ...images])),
    attachmentsDocuments: documents,
    documents: parseDocuments(raw, meta),
    documentEntries: parseDocumentEntries(raw.documents),
  };
}

export async function getPreconProject(
  id: number | string,
  options: RequestOptions = {},
): Promise<PreconProjectDetail> {
  const { tags: extraTags, ...rest } = options;
  const raw = await apiFetch<BackendPreconDetail>(
    `${MLS}/precon-properties/${encodeURIComponent(String(id))}/`,
    {
      revalidate: 300,
      ...rest,
      tags: [PRECON_TAG, preconTag(id), ...(extraTags ?? [])],
    },
  );
  return mapPreconDetail(raw);
}

/** "document": one labelled file from the form, picked by its `index`. */
export type PreconDocumentType = "floor_plan" | "price_list" | "brochure" | "document";

/** Server-side call behind app/api/precon/[id]/document. */
export async function requestPreconDocument(
  token: string,
  id: number,
  type: PreconDocumentType,
  /** A home type's name: its own floor plan instead of the project's. */
  homeType?: string,
  /** For "document": the entry's position in the project's documents. */
  index?: number,
): Promise<{ access_url: string }> {
  const body =
    type === "document" ? { type, index } : homeType ? { type, home_type: homeType } : { type };
  return apiFetch<{ access_url: string }>(`${MLS}/precon-properties/${id}/document-intent/`, { method: "POST", token, body });
}
