/**
 * Property search, detail and compare.
 *
 * Backend filter support (API_GAPS G1) landed in mls-v2 `PropertyFilterView`:
 * `price_min`/`price_max`, `beds_min`, `baths_min`, `sqft_min`/`sqft_max`,
 * `year_built_min` and a repeatable `property_sub_type` are now applied in SQL,
 * so those queries are exact, fully paginated and no longer window-capped.
 *
 * Property TYPE is server-side too, via the backend's `home_type` filter
 * (2026-09). This feed's `property_sub_type` is "Single Family" for 4,114 of
 * 4,622 rows, so it cannot tell a condo from a house; `home_type` reads
 * `structure_type` + `property_attached_yn` instead. "Luxury" is a living-area
 * band (effective sqft ≥ 3500 → `sqft_min=3500`), not a structure or price
 * floor. Only a type with no server mapping still falls back to the windowed
 * client-side match (disclosed in the UI as "About N").
 */

import { ApiError, apiFetch, type RequestOptions } from "@/lib/api/client";
import { cityParamFor } from "@/lib/constants/areas";
import { mapPropertyDetail, mapPropertySummary, mapPropertyTypeFacet, matchesUiType } from "@/lib/api/mappers";
import {
  DEFAULT_FILTER_SCHEMA,
  allowedHomeTypes,
  hasPriceFilter,
  isHomeTypeKey,
  normalizeFilterSchema,
  visibleFieldsFor,
  type FilterSchema,
  type SheetFieldKey,
} from "@/lib/search/filterSchema";
import { parseHomeTypeValue } from "@/lib/search/homeTypeValue";
import { FACET_GROUP_TO_FIELD } from "@/lib/search/mlsFilters";
import { backendStatusGroup } from "@/lib/utils/status";
import type {
  BackendListResponse,
  BackendPropertyDetail,
  BackendPropertySummary,
  BackendPropertyTypeFacet,
} from "@/lib/types/backend";
import type {
  FacetBucket,
  FacetRange,
  HomeTypeKey,
  ListingQuery,
  ListingSort,
  ListingTransaction,
  Paginated,
  PropertyDetail,
  PropertySummary,
  PropertyTypeFacet,
  TransactionFacets,
} from "@/lib/types/domain";

const MLS = "/api/mls";

/** Max rows we will pull when emulating an unsupported filter client-side. */
const CLIENT_FILTER_WINDOW = 300;
/** Backend caps `limit` at 100. */
const MAX_PAGE_SIZE = 100;

/** UI type → backend `home_type` (mls-v2 query_helpers.HOME_TYPE_Q). */
export const HOME_TYPE_PARAM: Readonly<Record<string, string>> = {
  Detached: "detached",
  "Semi-Detached": "semi",
  Townhome: "townhouse",
  Condo: "condo",
  "Freehold Townhome": "freehold_townhouse",
  "Condo Townhome": "condo_townhouse",
  "Stacked Townhome": "stacked_townhouse",
  Multiplex: "multiplex",
  Land: "land",
  Commercial: "commercial",
  Other: "other",
};
/**
 * Luxury = effective living area ≥ 3500 sq ft.
 * Listing API uses gte on Coalesce(above_grade, living_area, building_area_total).
 */
export const LUXURY_MIN_SQFT = 3500;

function typeIsServerSide(type: string): boolean {
  return type in HOME_TYPE_PARAM || type === "Luxury";
}

/** Min sqft with the Luxury size floor applied (no price floor for Luxury). */
function effectiveSqftMin(query: ListingQuery): number | undefined {
  return query.type === "Luxury"
    ? Math.max(query.sqftMin ?? 0, LUXURY_MIN_SQFT)
    : query.sqftMin;
}

export const SORT_TO_ORDERBY: Record<ListingSort, string> = {
  // Backend ranks by similarity to `semantic` (AI search's "Best match").
  relevance: "relevance",
  // Kept for explicit saved-search round-trips; default "newest" omits
  // orderby in toBackendParams (sorted active queries timeout or empty).
  newest: "-modification_timestamp",
  "price-asc": "list_price",
  "price-desc": "-list_price",
  "beds-desc": "-bedrooms_total",
  "sqft-desc": "-building_area_total",
};

/** True when the query uses a filter the backend cannot express. */
function needsClientFiltering(query: ListingQuery): boolean {
  // Picked home types are always filtered by the backend, `type` or not.
  return !query.homeTypes?.length && Boolean(query.type) && !typeIsServerSide(query.type!);
}

function applyClientFilters(items: PropertySummary[], query: ListingQuery): PropertySummary[] {
  if (!query.type) return items;
  return items.filter((item) => matchesUiType(item.type, query.type!));
}

/**
 * ListingQuery → `properties/filter/` params. Exported because it is the ONE
 * translation: the map route and saved searches (whose `filters_json` stores
 * exactly this, minus paging) reuse it rather than re-deriving the mapping.
 */
/**
 * Most recent schema returned by getFilterSchema(). toBackendParams uses it so
 * the params it sends match the fields the UI showed (same `common_filters` /
 * `property_type_filters`), without threading the schema through every caller.
 */
let lastFilterSchema: FilterSchema = DEFAULT_FILTER_SCHEMA;

export function toBackendParams(
  query: ListingQuery,
  limit?: number,
  offset?: number,
  schema: FilterSchema = lastFilterSchema,
) {
  // Never ask the backend for relaxed / nearby / catalogue fallbacks. An empty
  // match must render the empty state — substitute listings are always wrong.
  const transaction = query.transaction ?? "sale";
  const isNonMls = transaction === "precon" || transaction === "assignment";
  const sortKey =
    query.sort === "relevance" && !query.semantic ? "newest" : (query.sort ?? "newest");
  // Omit default "newest" — sorted active+sale queries are intermittent and
  // often exceed the client timeout from Vercel, while the backend default is
  // fast and returns the full active set.
  const orderby =
    sortKey === "newest" ? undefined : SORT_TO_ORDERBY[sortKey];

  const resolvedHomeTypes: string[] = query.homeTypes?.length
    ? query.homeTypes
    : query.type && HOME_TYPE_PARAM[query.type] && isHomeTypeKey(HOME_TYPE_PARAM[query.type])
      ? [HOME_TYPE_PARAM[query.type]]
      : [];
  // Level 2 for non-MLS: only home types the schema accepts for this
  // transaction (none when `property_type_applicable` is false).
  const nonMlsHomeTypes = isNonMls
    ? allowedHomeTypes(schema, transaction, resolvedHomeTypes)
    : [];
  // Viewport scope (map) — not a sheet filter, kept as before for all inventories.
  const boundsParams = {
    lat_min: query.bounds?.latMin,
    lat_max: query.bounds?.latMax,
    lng_min: query.bounds?.lngMin,
    lng_max: query.bounds?.lngMax,
  };

  if (transaction === "precon") {
    const visible = visibleFieldsFor(schema, "precon", nonMlsHomeTypes);
    return {
      limit,
      offset,
      transaction_type: transaction,
      search: query.search,
      city: visible.has("city") ? cityParamFor(query) : undefined,
      neighbourhood: visible.has("neighbourhood") ? query.neighbourhood : undefined,
      developer_name: visible.has("developer_name") ? query.developerName : undefined,
      sales_stage: visible.has("sales_stage") ? query.salesStage : undefined,
      exclude_stage: visible.has("sales_stage") ? query.excludeStage : undefined,
      home_type: nonMlsHomeTypes.length ? nonMlsHomeTypes : undefined,
      price_min: query.priceMin,
      price_max: query.priceMax,
      beds_min: query.bedsMin,
      baths_min: query.bathsMin,
      building_area_min: visible.has("sqft") ? query.sqftMin : undefined,
      building_area_max: visible.has("sqft") ? query.sqftMax : undefined,
      lot_size_min: visible.has("land") ? query.lotSizeMin : undefined,
      lot_size_max: visible.has("land") ? query.lotSizeMax : undefined,
      garages_min: visible.has("garages") ? query.garagesMin : undefined,
      stories_min: visible.has("storeys") ? query.storiesMin : undefined,
      stories_max: visible.has("storeys") ? query.storiesMax : undefined,
      basement: visible.has("basement") && query.basement?.length ? query.basement.join(",") : undefined,
      association_fee_min: visible.has("maintenance") ? query.feeMin : undefined,
      association_fee_max: visible.has("maintenance") ? query.feeMax : undefined,
      occupancy_year_min: visible.has("occupancy_year") ? query.occupancyYearMin : undefined,
      occupancy_year_max: visible.has("occupancy_year") ? query.occupancyYearMax : undefined,
      common_interest: visible.has("ownership") ? query.ownership : undefined,
      keywords:
        visible.has("keywords") && query.keywords?.length
          ? query.keywords.join(",")
          : undefined,
      orderby,
      ...boundsParams,
      allow_fallback: "false",
    };
  }

  if (transaction === "assignment") {
    const visible = visibleFieldsFor(schema, "assignment", nonMlsHomeTypes);
    return {
      limit,
      offset,
      transaction_type: transaction,
      search: query.search,
      city: visible.has("city") ? cityParamFor(query) : undefined,
      postal_code:
        visible.has("postal_code") && query.postalCodes?.length
          ? query.postalCodes.join(",")
          : undefined,
      home_type: nonMlsHomeTypes.length ? nonMlsHomeTypes : undefined,
      price_min: query.priceMin,
      price_max: query.priceMax,
      beds_min: query.bedsMin,
      baths_min: query.bathsMin,
      building_area_min: visible.has("sqft") ? query.sqftMin : undefined,
      building_area_max: visible.has("sqft") ? query.sqftMax : undefined,
      stories_min: visible.has("storeys") ? query.storiesMin : undefined,
      stories_max: visible.has("storeys") ? query.storiesMax : undefined,
      association_fee_min: visible.has("maintenance") ? query.feeMin : undefined,
      association_fee_max: visible.has("maintenance") ? query.feeMax : undefined,
      occupancy_year_min: visible.has("occupancy_year") ? query.occupancyYearMin : undefined,
      occupancy_year_max: visible.has("occupancy_year") ? query.occupancyYearMax : undefined,
      builder_name: visible.has("builder_name") ? query.builderName : undefined,
      common_interest: visible.has("ownership") ? query.ownership : undefined,
      has_parking: visible.has("has_parking") && query.hasParking ? "1" : undefined,
      has_locker: visible.has("has_locker") && query.hasLocker ? "1" : undefined,
      precon_property: visible.has("precon_property") ? query.preconPropertyId : undefined,
      keywords:
        visible.has("keywords") && query.keywords?.length
          ? query.keywords.join(",")
          : undefined,
      orderby,
      ...boundsParams,
      allow_fallback: "false",
    };
  }

  // MLS (sale | rent | sold): unchanged from today.
  // Prefer an explicit status group. When the URL has none, For Sale / For Rent
  // must still exclude sold — otherwise map (and any caller that forgets
  // status=Active) mixes closed homes into the active catalogue.
  const explicitGroup = isNonMls ? undefined : backendStatusGroup(query.status);
  const group = isNonMls
    ? undefined
    : explicitGroup ??
      (query.status
        ? undefined
        : transaction === "sold"
          ? "sold"
          : "active");
  return {
    limit,
    offset,
    search: query.search,
    city: cityParamFor(query),
    status: group ? undefined : query.status,
    status_group: group ?? undefined,
    transaction_type: transaction,
    has_lease: query.hasLease ? "true" : undefined,
    orderby,
    semantic: query.semantic,
    // Server-side since G1 — exact counts, no window cap. "All" has no price
    // filter: sale prices and monthly rents don't share a range.
    price_min: hasPriceFilter(transaction) ? query.priceMin : undefined,
    price_max: hasPriceFilter(transaction) ? query.priceMax : undefined,
    bedrooms: query.bedsMin,
    beds_plus: query.bedsPlusMin,
    bathrooms: query.bathsMin,
    sold_within_days:
      transaction === "sold" ? query.soldWithinDays : undefined,
    sold_from: transaction === "sold" ? query.soldFrom : undefined,
    sold_to: transaction === "sold" ? query.soldTo : undefined,
    sqft_min: effectiveSqftMin(query),
    sqft_max: query.sqftMax,
    year_built_min: query.yearBuiltMin,
    // Home-type filters: the backend narrows only the picked types each one
    // belongs to (see lib/search/mlsFilters.ts).
    garages_min: query.garagesMin,
    stories_min: query.storeys?.length ? undefined : query.storiesMin,
    storeys: query.storeys?.length ? query.storeys.join(",") : undefined,
    unit_floor: query.unitFloors?.length ? query.unitFloors.join(",") : undefined,
    units: query.units?.length ? query.units.join(",") : undefined,
    lot_acres: query.lotAcres?.length ? query.lotAcres.join(",") : undefined,
    parking_min: query.hasParking ? 1 : undefined,
    has_locker: query.hasLocker ? "1" : undefined,
    basement: query.basement?.length ? query.basement.join(",") : undefined,
    // Repeatable: buildQuery() appends one key per entry, which DRF reads via
    // getlist(). Only sent when the caller passes real feed values.
    property_sub_type: !query.propertySubTypes?.length ? undefined : query.propertySubTypes,
    home_type: query.homeTypes?.length
      ? query.homeTypes
      : query.type
        ? HOME_TYPE_PARAM[query.type]
        : undefined,
    // OR'ed case-insensitive substrings matched against description, address,
    // appliances and parking/lot/interior/property features.
    keywords: query.keywords?.length ? query.keywords.join(",") : undefined,
    year_built_max: query.yearBuiltMax,
    stories_max: query.storeys?.length ? undefined : query.storiesMax,
    maintenance_fee_min: query.feeMin,
    maintenance_fee_max: query.feeMax,
    listed_since: query.listedSince,
    structure_type: query.buildingType,
    common_interest: query.ownership,
    lat_min: query.bounds?.latMin,
    lat_max: query.bounds?.latMax,
    lng_min: query.bounds?.lngMin,
    lng_max: query.bounds?.lngMax,
    polygon: query.polygon ? JSON.stringify(query.polygon) : undefined,
    // Backend normalises spaces/case; FSAs prefix-match, full codes are exact.
    postal_code: !query.postalCodes?.length ? undefined : query.postalCodes.join(","),
    has_open_house: query.livestream ? undefined : query.openHouse ? "1" : undefined,
    has_livestream: query.livestream ? "1" : undefined,
    allow_fallback: "false",
  };
}

export interface ListingsResult extends Paginated<PropertySummary> {
  /**
   * True when unsupported filters forced client-side filtering, so `total` is a
   * count within the fetched window rather than the full result set.
   */
  approximate: boolean;
  /** True when the client-side window was exhausted and results may be missing. */
  truncated: boolean;
  /** Top-level sold gate from filter/ — anonymous sold search. */
  soldLocked: boolean;
  /** Homes found; more than `total` when the 100-sold-per-search limit applies. */
  matches: number;
}

/** Listings filter often needs >15s from Vercel when the feed is under load. */
const LISTINGS_TIMEOUT_MS = 25_000;

type FilterParams = ReturnType<typeof toBackendParams>;

/**
 * Params for one results page. "All" with no status picked leaves the status
 * to the backend, which mixes active listings, sold ones (signed-in viewers
 * only), preconstruction projects and assignments. Facets, counts and the map
 * keep toBackendParams' explicit "active".
 */
export function listPageParams(query: ListingQuery, limit?: number, offset?: number): FilterParams {
  const params = toBackendParams(query, limit, offset);
  if ((query.transaction ?? "sale") === "all" && !query.status) {
    return { ...params, status_group: undefined };
  }
  return params;
}

/**
 * Fetch one filter page. On timeout / empty active+orderby responses, retry
 * once without orderby so the For Sale tab still renders.
 */
async function fetchListingsPage(
  params: FilterParams,
  opts: RequestOptions,
): Promise<BackendListResponse<BackendPropertySummary>> {
  const request = (next: FilterParams, extra: RequestOptions = {}) =>
    apiFetch<BackendListResponse<BackendPropertySummary>>(`${MLS}/properties/filter/`, {
      ...opts,
      timeoutMs: LISTINGS_TIMEOUT_MS,
      ...extra,
      // Cards only: the backend trims the description and drops page-only
      // fields (about 40% of the payload). Detail pages use their own endpoint.
      params: { ...next, compact: "1" },
    });

  const withoutOrderby = { ...params, orderby: undefined };

  try {
    const data = await request(params);
    if (
      (data.count ?? 0) === 0 &&
      (data.results?.length ?? 0) === 0 &&
      "status_group" in params &&
      params.status_group === "active" &&
      params.orderby
    ) {
      return request(withoutOrderby, { cache: "no-store" });
    }
    return data;
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 504 &&
      params.orderby
    ) {
      return request(withoutOrderby, { cache: "no-store" });
    }
    throw error;
  }
}

export async function searchProperties(
  query: ListingQuery = {},
  options: RequestOptions = {},
): Promise<ListingsResult> {
  const pageSize = Math.min(query.limit ?? 12, MAX_PAGE_SIZE);
  const offset = query.offset ?? 0;
  // Feed-backed search is safe to ISR briefly; callers that need fresh data
  // (personalization, auth) pass cache: "no-store" or their own revalidate.
  const opts: RequestOptions = { revalidate: 60, ...options };

  if (!needsClientFiltering(query)) {
    const params = listPageParams(query, pageSize, offset);
    const data = await fetchListingsPage(params, opts);
    const soldLocked =
      data.sold_locked === true || data.sold_login_required === true;
    return {
      items: (data.results ?? []).map(mapPropertySummary),
      total: data.count ?? 0,
      nextOffset: data.next,
      previousOffset: data.previous,
      approximate: false,
      truncated: false,
      soldLocked,
      matches: data.total_matches ?? data.count ?? 0,
    };
  }

  // Type filter only: every OTHER filter still narrows the query server-side
  // first, so the window we scan is already as small as the backend can make it.
  const data = await fetchListingsPage(listPageParams(query, MAX_PAGE_SIZE, 0), opts);

  const first = (data.results ?? []).map(mapPropertySummary);
  const available = Math.min(data.count ?? 0, CLIENT_FILTER_WINDOW);

  // Fetch the remaining window pages CONCURRENTLY. Serially these were three
  // round-trips stacked inside one render, which blew the client's timeout
  // and failed the page outright — a parallel fan-out costs one round-trip.
  const offsets: number[] = [];
  for (let at = first.length; at < available; at += MAX_PAGE_SIZE) {
    offsets.push(at);
  }

  const pages = await Promise.all(
    offsets.map((at) =>
      fetchListingsPage(toBackendParams(query, MAX_PAGE_SIZE, at), opts)
        .then((page) => (page.results ?? []).map(mapPropertySummary))
        // One slow page must not fail the whole grid; it only narrows the
        // window, which `truncated` already discloses.
        .catch(() => [] as PropertySummary[]),
    ),
  );

  const pool = first.concat(...pages);
  const fetched = pool.length;

  const filtered = applyClientFilters(pool, query);
  const page = filtered.slice(offset, offset + pageSize);

  return {
    items: page,
    total: filtered.length,
    nextOffset: offset + pageSize < filtered.length ? offset + pageSize : null,
    previousOffset: offset > 0 ? Math.max(0, offset - pageSize) : null,
    approximate: true,
    truncated: (data.count ?? 0) > fetched,
    matches: filtered.length,
    soldLocked:
      data.sold_locked === true || data.sold_login_required === true,
  };
}

/**
 * GET properties/facets/ — counts per status, sub-type and price bucket for the
 * current filter set (API_GAPS G2). Powers the listings status tabs.
 *
 * Sends the same scoping filters as the listings query (including `search`)
 * so tab counts match the result total. Polygon is still omitted — expensive
 * and rare on this strip. A failure returns null; tabs stay without counts.
 */
/** Option sets + sheet visibility by transaction_type. Falls back on 404. */
export async function getFilterSchema(
  options: RequestOptions = {},
): Promise<FilterSchema> {
  try {
    const data = await apiFetch<unknown>(`${MLS}/properties/filter-schema/`, {
      revalidate: 3600,
      ...options,
    });
    const schema = normalizeFilterSchema(data);
    lastFilterSchema = schema;
    return schema;
  } catch {
    return DEFAULT_FILTER_SCHEMA;
  }
}

function asFacetBuckets(raw: unknown): FacetBucket[] {
  if (!Array.isArray(raw)) return [];
  const out: FacetBucket[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const value = (item as { value?: unknown }).value;
    const count = Number((item as { count?: unknown }).count ?? 0);
    if (value === null || value === undefined || String(value).trim() === "") continue;
    out.push({
      value: String(value).trim(),
      count: Number.isFinite(count) ? count : 0,
    });
  }
  return out;
}

function asFacetRange(raw: unknown): FacetRange | null {
  if (!raw || typeof raw !== "object") return null;
  const minRaw = (raw as { min?: unknown }).min;
  const maxRaw = (raw as { max?: unknown }).max;
  const min = minRaw === null || minRaw === undefined ? null : Number(minRaw);
  const max = maxRaw === null || maxRaw === undefined ? null : Number(maxRaw);
  const validMin = min !== null && Number.isFinite(min) ? min : null;
  const validMax = max !== null && Number.isFinite(max) ? max : null;
  if (validMin === null && validMax === null) return null;
  return { min: validMin, max: validMax };
}

/**
 * GET /api/mls/properties/facets/?transaction_type=precon|assignment
 * Cached (~5 min) inventory-wide facets for option lists, slider ranges, and
 * `available_fields` gating. Returns null on network error; returns
 * `availableFields: null` when the backend still serves legacy MLS facets.
 */
export async function getTransactionFacets(
  transaction: ListingTransaction,
  options: RequestOptions = {},
): Promise<TransactionFacets | null> {
  try {
    const data = await apiFetch<Record<string, unknown>>(
      `${MLS}/properties/facets/`,
      {
        revalidate: 300,
        ...options,
        params: { transaction_type: transaction },
      },
    );
    if (!data || typeof data !== "object") return null;
    const ptRaw = data.property_types;
    const propertyTypes: Partial<Record<HomeTypeKey, number>> = {};
    if (ptRaw && typeof ptRaw === "object") {
      for (const [key, raw] of Object.entries(ptRaw as Record<string, unknown>)) {
        const count = Number(raw);
        if (isHomeTypeKey(key) && Number.isFinite(count)) propertyTypes[key] = count;
      }
    }
    const rangesRaw =
      data.ranges && typeof data.ranges === "object"
        ? (data.ranges as Record<string, unknown>)
        : {};
    const availableFields = Array.isArray(data.available_fields)
      ? data.available_fields.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0,
        )
      : null;

    return {
      total: Number.isFinite(Number(data.total)) ? Number(data.total) : 0,
      propertyTypes,
      salesStages: asFacetBuckets(data.sales_stages),
      cities: asFacetBuckets(data.cities),
      neighbourhoods: asFacetBuckets(data.neighbourhoods),
      developers: asFacetBuckets(data.developers),
      builders: asFacetBuckets(data.builders),
      occupancyYears: asFacetBuckets(data.occupancy_years),
      ownershipTypes: asFacetBuckets(data.ownership_types),
      ranges: {
        price: asFacetRange(rangesRaw.price),
        bedrooms: asFacetRange(rangesRaw.bedrooms),
        bathrooms: asFacetRange(rangesRaw.bathrooms),
        area: asFacetRange(rangesRaw.area),
        lotSize: asFacetRange(rangesRaw.lot_size),
        stories: asFacetRange(rangesRaw.stories),
        maintenanceFee: asFacetRange(rangesRaw.maintenance_fee),
      },
      availableFields,
    };
  } catch {
    return null;
  }
}

export interface FacetOption {
  value: string;
  count: number;
}

/** One property type in the database; `value` goes in the `home_type` param. */
export interface PropertyTypeOption extends FacetOption {
  label: string;
}

function asPropertyTypes(raw: unknown): PropertyTypeOption[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.flatMap((item) => {
    const option = (item ?? {}) as { value?: unknown; label?: unknown; count?: unknown };
    const value = typeof option.value === "string" ? parseHomeTypeValue(option.value) : null;
    const count = Number(option.count);
    return value && typeof option.label === "string" && Number.isFinite(count)
      ? [{ value, label: option.label, count }]
      : [];
  });
}

/** GET facets?v=2 — the listings page's tab counts and option counts. */
export interface ListingFacets {
  /** Result count per transaction tab for the current filters (sold null when locked). */
  tabs: { sale: number; rent: number; sold: number | null };
  /** Same number as the results count. */
  total: number;
  homeTypes: Partial<Record<HomeTypeKey, number>>;
  /** Option counts by sheet field: beds, baths, storeys, unit_floor, basement, garages, has_parking, has_locker. */
  options: Partial<Record<string, FacetOption[]>>;
  /** Sheet fields with data for this search (home-type fields only). */
  visibleFields: SheetFieldKey[] | null;
  /** On an empty result: the filter whose removal gives the most homes. */
  emptyHint: { group: string; wouldGive: number } | null;
}

function asFacetOptions(raw: unknown): FacetOption[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const value = String((item as { value?: unknown }).value ?? "");
    const count = Number((item as { count?: unknown }).count);
    return value && Number.isFinite(count) ? [{ value, count }] : [];
  });
}

/**
 * Every property type the listings of an MLS search have, most homes first.
 * Its own small request: the full facets can take many seconds the first time
 * a search is run. Throws on failure so callers can tell it from loading.
 */
export async function getSearchPropertyTypes(
  query: ListingQuery,
  options: RequestOptions = {},
): Promise<PropertyTypeOption[]> {
  const params: Record<string, unknown> = { ...toBackendParams(query) };
  for (const key of ["limit", "offset", "orderby", "semantic", "allow_fallback"]) delete params[key];
  const data = await apiFetch<Record<string, unknown>>(`${MLS}/properties/facets/`, {
    revalidate: 300,
    ...options,
    params: { ...(params as NonNullable<RequestOptions["params"]>), v: "2", part: "property_types" },
  });
  const types = asPropertyTypes(data?.property_types);
  if (!types) throw new Error("No property types in the response");
  return types;
}

/**
 * Tab counts, result total and per-option counts for an MLS search, from the
 * same backend filter as the results (mls/services/listing_search.py), so
 * every number on the page agrees. Null on error or for precon / assignment.
 */
export async function getListingFacets(
  query: ListingQuery,
  options: RequestOptions = {},
): Promise<ListingFacets | null> {
  const transaction = query.transaction ?? "sale";
  if (transaction === "precon" || transaction === "assignment") return null;
  // Paging, sorting and AI ranking do not change counts.
  const {
    limit: _limit,
    offset: _offset,
    orderby: _orderby,
    semantic: _semantic,
    allow_fallback: _fallback,
    ...params
  } = toBackendParams(query) as Record<string, unknown>;
  void _limit;
  void _offset;
  void _orderby;
  void _semantic;
  void _fallback;
  try {
    const data = await apiFetch<Record<string, unknown>>(`${MLS}/properties/facets/`, {
      revalidate: 300,
      ...options,
      params: { ...(params as NonNullable<RequestOptions["params"]>), v: "2" },
    });
    if (!data || typeof data !== "object" || !data.tabs) return null;
    const tabs = data.tabs as Record<string, unknown>;
    const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
    const homeTypes: Partial<Record<HomeTypeKey, number>> = {};
    for (const option of asFacetOptions(data.home_type)) {
      homeTypes[option.value as HomeTypeKey] = option.count;
    }
    const fields =
      data.fields && typeof data.fields === "object"
        ? (data.fields as Record<string, { options?: unknown }>)
        : {};
    const optionsByField: Partial<Record<string, FacetOption[]>> = {};
    for (const [group, value] of Object.entries(fields)) {
      if (!value?.options) continue;
      const field = FACET_GROUP_TO_FIELD[group] ?? group;
      optionsByField[field] = asFacetOptions(value.options);
    }
    const visibleFields = Array.isArray(data.visible_fields)
      ? (data.visible_fields as unknown[]).flatMap((group) =>
          typeof group === "string" ? [FACET_GROUP_TO_FIELD[group] ?? (group as SheetFieldKey)] : [],
        )
      : null;
    const hint = data.empty_hint as { remove?: unknown; would_give?: unknown } | null;
    return {
      tabs: {
        sale: num(tabs.sale),
        rent: num(tabs.rent),
        sold: tabs.sold === null || tabs.sold === undefined ? null : num(tabs.sold),
      },
      total: num(data.total),
      homeTypes,
      options: optionsByField,
      visibleFields,
      emptyHint:
        hint && typeof hint.remove === "string"
          ? { group: hint.remove, wouldGive: num(hint.would_give) }
          : null,
    };
  } catch {
    return null;
  }
}

export async function getProperty(
  listingKey: string,
  options: RequestOptions = {},
): Promise<PropertyDetail> {
  const data = await apiFetch<BackendPropertyDetail>(
    `${MLS}/properties/${encodeURIComponent(listingKey)}/`,
    options,
  );
  return mapPropertyDetail(data);
}

/** GET properties/compare/?listing_key=A&listing_key=B */
export async function compareProperties(
  listingKeys: string[],
  options: RequestOptions = {},
): Promise<PropertyDetail[]> {
  if (listingKeys.length === 0) return [];
  const data = await apiFetch<BackendPropertyDetail[]>(`${MLS}/properties/compare/`, {
    ...options,
    params: { listing_key: listingKeys },
  });
  return (data ?? []).map(mapPropertyDetail);
}

export async function getPropertyTypes(
  options: RequestOptions = {},
): Promise<PropertyTypeFacet[]> {
  const data = await apiFetch<{ results: BackendPropertyTypeFacet[] }>(
    `${MLS}/properties/property-types/`,
    { revalidate: 3600, ...options },
  );
  return (data.results ?? []).map(mapPropertyTypeFacet);
}

/** Curated rails used on the home page. */
export async function getNewlyListed(
  limit = 8,
  options: RequestOptions = {},
): Promise<PropertySummary[]> {
  const data = await apiFetch<BackendListResponse<BackendPropertySummary>>(
    `${MLS}/properties/newly-listed-properties/`,
    { revalidate: 600, ...options, params: { limit, ...options.params } },
  );
  return (data.results ?? []).map(mapPropertySummary);
}

/**
 * Home "Featured" rail (mls-backend FeaturedPropertiesAPIView).
 *
 * Pass last-search filter params only when the visitor has real search history
 * — the backend treats those as “has history” (featured_source=history) and
 * skips curated fill. Omit them (still forward IP headers) so IP-local +
 * curated defaults can run. Never invent cities. Rentals are excluded server-side.
 * Default limit is 12.
 */
export async function getFeaturedProperties(
  limit = 12,
  options: RequestOptions & {
    /** @deprecated Prefer `historyParams` — kept for city-only callers. */
    cities?: string[];
    /** Last-search filters (city, price_min, beds_min, …). Empty → no history. */
    historyParams?: Record<string, string | number | undefined>;
  } = {},
): Promise<{
  listings: PropertySummary[];
  pinnedCount: number;
  localCount: number;
  historyCount: number;
  curatedCount: number;
  hasSearchHistory: boolean;
}> {
  const { cities, historyParams, ...rest } = options;
  const history = { ...(historyParams ?? {}) };
  // Legacy city-only callers → cities= so backend still detects history.
  if (!history.city && !history.cities && cities?.length) {
    history.cities = cities.join(",");
  }
  const hasHistoryParams = Object.values(history).some(
    (value) => value !== undefined && value !== null && String(value).trim() !== "",
  );

  const data = await apiFetch<
    BackendListResponse<BackendPropertySummary & { featured_source?: string }> & {
      pinned_count?: number;
      local_count?: number;
      history_count?: number;
      curated_count?: number;
      has_search_history?: boolean;
    }
  >(`${MLS}/properties/featured-properties/`, {
    revalidate: hasHistoryParams ? 60 : 300,
    ...rest,
    params: {
      limit,
      // Never send IP city as cities= — only real search history.
      ...(hasHistoryParams ? history : {}),
      ...rest.params,
    },
  });
  return {
    listings: (data.results ?? []).map(mapPropertySummary),
    pinnedCount: data.pinned_count ?? 0,
    localCount: data.local_count ?? 0,
    historyCount: data.history_count ?? 0,
    curatedCount: data.curated_count ?? 0,
    hasSearchHistory: Boolean(data.has_search_history) || hasHistoryParams,
  };
}

export async function getExclusiveProperties(
  limit = 8,
  options: RequestOptions = {},
): Promise<PropertySummary[]> {
  const data = await apiFetch<BackendListResponse<BackendPropertySummary>>(
    `${MLS}/properties/exclusive-properties/`,
    { revalidate: 600, ...options, params: { limit, ...options.params } },
  );
  return (data.results ?? []).map(mapPropertySummary);
}

export async function getOpenHouses(
  limit = 8,
  options: RequestOptions = {},
): Promise<PropertySummary[]> {
  const data = await apiFetch<
    BackendListResponse<BackendPropertySummary> | BackendPropertySummary[]
  >(`${MLS}/properties/open-houses/`, {
    revalidate: 300,
    ...options,
    params: { limit, ...options.params },
  });
  const rows = Array.isArray(data) ? data : (data.results ?? []);
  return rows.map(mapPropertySummary);
}

export async function getSimilarProperties(
  listingKey: string,
  options: RequestOptions = {},
): Promise<PropertySummary[]> {
  const data = await apiFetch<
    | BackendPropertySummary[]
    | {
        results?: BackendPropertySummary[];
        /** Ranked matches. Each row wraps the listing under `property`. */
        for_this_home?: Array<{ property?: BackendPropertySummary | null }>;
        fallback?: Array<{ property?: BackendPropertySummary | null }>;
      }
  >(`${MLS}/properties/${encodeURIComponent(listingKey)}/recommendations/`, {
    revalidate: 300,
    ...options,
  });
  if (Array.isArray(data)) return data.map(mapPropertySummary);
  const ranked = (data.for_this_home ?? [])
    .map((row) => row.property)
    .filter((row): row is BackendPropertySummary => Boolean(row?.listing_key));
  if (ranked.length > 0) return ranked.map(mapPropertySummary);
  const fallback = (data.fallback ?? [])
    .map((row) => row.property)
    .filter((row): row is BackendPropertySummary => Boolean(row?.listing_key));
  const rows = fallback.length > 0 ? fallback : (data.results ?? []);
  return rows.map(mapPropertySummary);
}

/** Sold / for-sale / rent peers for the Comparables tab (distance + type + beds + price). */
export async function getPropertyComparables(
  listingKey: string,
  limit = 4,
  options: RequestOptions = {},
): Promise<{ sale: PropertySummary[]; sold: PropertySummary[]; rent: PropertySummary[] }> {
  const data = await apiFetch<{
    sale?: BackendPropertySummary[];
    sold?: BackendPropertySummary[];
    rent?: BackendPropertySummary[];
  }>(`${MLS}/properties/${encodeURIComponent(listingKey)}/comparables/`, {
    revalidate: 300,
    ...options,
    params: { limit, ...options.params },
  });
  return {
    sale: (data.sale ?? []).map(mapPropertySummary),
    sold: (data.sold ?? []).map(mapPropertySummary),
    rent: (data.rent ?? []).map(mapPropertySummary),
  };
}

/** Listings flagged as community features (curated by the brokerage). */
export async function getCommunityProperties(
  limit = 8,
  options: RequestOptions = {},
): Promise<PropertySummary[]> {
  const data = await apiFetch<BackendListResponse<BackendPropertySummary>>(
    `${MLS}/properties/community-properties/`,
    { revalidate: 600, ...options, params: { limit, ...options.params } },
  );
  return (data.results ?? []).map(mapPropertySummary);
}

/**
 * Lease-only listings (lease_amount > 0). Backs the navbar's "Rent" entry point
 * more accurately than filtering resale rows by property type.
 */
export async function getLeaseProperties(
  limit = 12,
  options: RequestOptions = {},
): Promise<PropertySummary[]> {
  const data = await apiFetch<BackendListResponse<BackendPropertySummary>>(
    `${MLS}/properties/lease-properties/`,
    { revalidate: 600, ...options, params: { limit, ...options.params } },
  );
  return (data.results ?? []).map(mapPropertySummary);
}

/**
 * AI-written listing summary. The endpoint is generative, so treat a failure as
 * "no summary" rather than an error — the page always has public_remarks.
 */
export async function getListingSummary(
  listingKey: string,
  options: RequestOptions = {},
): Promise<string | null> {
  try {
    const data = await apiFetch<{ summary?: string; text?: string }>(
      `${MLS}/properties/ai-summary/`,
      { revalidate: 3600, ...options, params: { listing_key: listingKey } },
    );
    const summary = (data.summary ?? data.text ?? "").trim();
    return summary.length > 0 ? summary : null;
  } catch {
    return null;
  }
}
