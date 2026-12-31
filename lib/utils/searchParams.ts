import { areaByKey } from "@/lib/constants/areas";
import { parseBasements } from "@/lib/search/basement";
import { HOME_TYPE_PARAM, LUXURY_MIN_SQFT } from "@/lib/api/properties";
import type { ListingQuery, ListingSort, ListingTransaction } from "@/lib/types/domain";
import {
  MAX_POLYGON_POINTS,
  MAX_SCHOOL_POLYGON_POINTS,
  parsePolygonParam,
  serializePolygonParam,
} from "@/lib/map/polygon";
import { parsePostalList } from "@/lib/utils/postal";
import { parseLotAcres, parseStoreys, parseUnitFloors, parseUnits } from "@/lib/search/mlsFilters";

/**
 * URL search params are the single source of truth for listing filters, so any
 * filtered view is shareable and the back button restores it exactly.
 *
 * /listings and /map-search read the SAME params, so switching views carries
 * the search over instead of silently resetting it.
 *
 * Writers use the MLS filter contract names (`search`, `price_min`, `beds_min`,
 * …). Readers still accept the older camelCase / short aliases so bookmarks
 * and saved links keep working.
 */

export const PAGE_SIZE = 12;

type RawParams = Record<string, string | string[] | undefined>;

function all(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

function first(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/** First non-empty value among candidate keys (canonical first, then legacy). */
function pick(params: RawParams, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const raw = first(params[key])?.trim();
    if (raw) return raw;
  }
  return undefined;
}

function int(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

/** A YYYY-MM-DD day; anything else (a hand-edited URL) is dropped. */
function isoDay(value: string | undefined): string | undefined {
  const text = value?.trim() ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : undefined;
}

function parseKeywords(value: string | undefined): string[] | undefined {
  const words = (value ?? "").split(",").map((word) => word.trim()).filter(Boolean).slice(0, 30);
  return words.length > 0 ? words : undefined;
}

const SORTS: ListingSort[] = [
  "relevance",
  "newest",
  "price-asc",
  "price-desc",
  "beds-desc",
  "sqft-desc",
];

/** UI sort keys ↔ backend `orderby` (and legacy URL `sort=`). */
const ORDERBY_TO_SORT: Record<string, ListingSort> = {
  relevance: "relevance",
  "-modification_timestamp": "newest",
  "-original_entry_timestamp": "newest",
  list_price: "price-asc",
  "-list_price": "price-desc",
  "-bedrooms_total": "beds-desc",
  "-building_area_total": "sqft-desc",
};

const HOME_TYPE_TO_UI: Record<string, string> = Object.fromEntries(
  Object.entries(HOME_TYPE_PARAM).map(([ui, home]) => [home, ui]),
);
const HOME_TYPE_VALUES = new Set([
  "detached",
  "semi",
  "townhouse",
  "condo",
  "freehold_townhouse",
  "condo_townhouse",
  "stacked_townhouse",
  "multiplex",
  "land",
  "commercial",
  "other",
]);

function parseHomeTypes(value: string | string[] | undefined): string[] | undefined {
  const raw = Array.isArray(value) ? value : value ? [value] : [];
  const values = raw
    .flatMap((entry) => entry.split(","))
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry): entry is string => HOME_TYPE_VALUES.has(entry));
  if (values.length === 0) return undefined;
  return Array.from(new Set(values));
}

/**
 * `transaction_type=all|sale|rent|sold|precon|assignment` (aliases `tx=`).
 * `type=Rental` is the pre-`tx` spelling and still means Rent.
 */
/**
 * True when `status` only repeats the transaction (Sold for sold, Active for
 * sale / rent). Such a status is dropped so URLs carry `transaction_type` only.
 */
export function isRedundantStatus(
  transaction: ListingTransaction | undefined,
  status: string | undefined,
): boolean {
  const value = status?.trim().toLowerCase();
  if (!value) return false;
  const tx = transaction ?? "sale";
  if (tx === "sold") return value === "sold";
  if (tx === "all" || tx === "sale" || tx === "rent") return value === "active";
  return false;
}

function parseTransaction(params: RawParams): {
  transaction: ListingTransaction;
  type: string | undefined;
} {
  const typeRaw = pick(params, "type");
  const homeType = pick(params, "home_type");
  const legacyRent = typeRaw?.toLowerCase() === "rental";
  const raw = pick(params, "transaction_type", "tx")?.toLowerCase();
  const mappedHomeType =
    homeType && !homeType.includes(",")
      ? HOME_TYPE_TO_UI[homeType.toLowerCase()] ?? homeType
      : undefined;
  const type = legacyRent
    ? undefined
    : typeRaw || mappedHomeType;
  // Legacy links (`?status=Sold` without transaction_type) still open Sold.
  const legacySold =
    !raw && pick(params, "status_group", "status")?.trim().toLowerCase() === "sold";
  if (raw === "sold" || legacySold) return { transaction: "sold", type };
  if (raw === "rent" || legacyRent) return { transaction: "rent", type };
  if (raw === "all") return { transaction: "all", type };
  if (raw === "precon") return { transaction: "precon", type };
  if (raw === "assignment") return { transaction: "assignment", type };
  return { transaction: "sale", type };
}

function parseSort(params: RawParams, semantic: string | undefined): ListingSort {
  const sortRaw = pick(params, "sort");
  const orderbyRaw = pick(params, "orderby");
  const defaultSort: ListingSort = semantic ? "relevance" : "newest";
  if (sortRaw && SORTS.includes(sortRaw as ListingSort)) return sortRaw as ListingSort;
  if (orderbyRaw && ORDERBY_TO_SORT[orderbyRaw]) return ORDERBY_TO_SORT[orderbyRaw];
  return defaultSort;
}

/** Reads a listing query out of Next's resolved searchParams object. */
export function parseListingParams(params: RawParams): ListingQuery {
  const { transaction, type } = parseTransaction(params);
  const page = int(pick(params, "page")) ?? 1;
  // Invalid tokens in a hand-edited URL are dropped rather than failing the
  // page; the filter form is where a user gets told what was wrong.
  const postal = parsePostalList(pick(params, "postal_code", "postal") ?? "").codes;
  const polygon = parsePolygonParam(pick(params, "poly"));
  const semantic = pick(params, "semantic", "ai")?.slice(0, 300) || undefined;
  const sort = parseSort(params, semantic);
  const openHouseRaw = pick(params, "has_open_house", "openHouse");
  const homeTypes = parseHomeTypes(params.home_type);
  const livestreamRaw = pick(params, "has_livestream", "livestream");
  const livestream =
    livestreamRaw === "1" || livestreamRaw === "true" || undefined;
  // Livestream is stricter; don't keep a redundant open-house flag alongside it.
  const openHouse = livestream
    ? undefined
    : openHouseRaw === "1" || openHouseRaw === "true" || undefined;
  const hasParkingRaw = pick(params, "has_parking");
  const hasParking =
    hasParkingRaw === "1" || hasParkingRaw === "true" || undefined;
  const hasLockerRaw = pick(params, "has_locker");
  const hasLocker =
    hasLockerRaw === "1" || hasLockerRaw === "true" || undefined;

  return {
    search: pick(params, "search", "q") || undefined,
    city: pick(params, "city") || undefined,
    area: areaByKey(pick(params, "area"))?.key,
    neighbourhood: pick(params, "neighbourhood") || undefined,
    status: (() => {
      const status = pick(params, "status_group", "status") || undefined;
      return isRedundantStatus(transaction, status) ? undefined : status;
    })(),
    transaction,
    type,
    homeTypes,
    priceMin: int(pick(params, "price_min", "priceMin")),
    priceMax: int(pick(params, "price_max", "priceMax")),
    bedsMin: int(pick(params, "bedrooms", "beds_min", "beds")),
    bedsPlusMin: int(pick(params, "beds_plus")),
    bathsMin: int(pick(params, "bathrooms", "baths_min", "baths")),
    soldWithinDays: int(pick(params, "sold_within_days", "soldWithinDays")),
    soldFrom: isoDay(pick(params, "sold_from", "soldFrom")),
    soldTo: isoDay(pick(params, "sold_to", "soldTo")),
    salesStage: pick(params, "sales_stage", "salesStage") || undefined,
    excludeStage: pick(params, "exclude_stage") || undefined,
    developerName: pick(params, "developer_name", "developerName") || undefined,
    builderName: pick(params, "builder_name") || undefined,
    preconPropertyId: int(pick(params, "precon_property", "preconProperty")),
    sqftMin: int(pick(params, "sqft_min", "sqftMin", "building_area_min")),
    sqftMax: int(pick(params, "sqft_max", "sqftMax", "building_area_max")),
    lotSizeMin: int(pick(params, "lot_size_min")),
    lotSizeMax: int(pick(params, "lot_size_max")),
    occupancyYearMin: int(pick(params, "occupancy_year_min")),
    occupancyYearMax: int(pick(params, "occupancy_year_max")),
    hasParking,
    hasLocker,
    yearBuiltMin: int(pick(params, "year_built_min", "yearBuiltMin")),
    garagesMin: int(pick(params, "garages_min", "garages")),
    storiesMin: int(pick(params, "stories_min", "floors")),
    basement: parseBasements(all(params.basement)),
    yearBuiltMax: int(pick(params, "year_built_max", "yearBuiltMax")),
    storiesMax: int(pick(params, "stories_max", "floorsMax")),
    storeys: parseStoreys(all(params.storeys)),
    unitFloors: parseUnitFloors(all(params.unit_floor)),
    units: parseUnits(all(params.units)),
    lotAcres: parseLotAcres(all(params.lot_acres)),
    feeMin: int(pick(params, "maintenance_fee_min", "association_fee_min", "feeMin")),
    feeMax: int(pick(params, "maintenance_fee_max", "association_fee_max", "feeMax")),
    listedSince: /^\d{4}-\d{2}-\d{2}$/.test(pick(params, "listed_since", "listedSince") ?? "")
      ? pick(params, "listed_since", "listedSince")
      : undefined,
    buildingType: pick(params, "structure_type", "building") || undefined,
    ownership: pick(params, "common_interest", "ownership") || undefined,
    keywords: parseKeywords(pick(params, "keywords")),
    postalCodes: postal.length > 0 ? postal : undefined,
    openHouse,
    livestream,
    polygon: polygon ?? undefined,
    schoolLabel: pick(params, "school")?.slice(0, 120) || undefined,
    schoolKm: (() => {
      const km = int(pick(params, "schoolKm"));
      return km && km >= 1 && km <= 10 ? km : undefined;
    })(),
    schoolBoundary: (() => {
      const raw = pick(params, "schoolBoundary");
      return raw === "1" || raw === "true" ? true : undefined;
    })(),
    semantic,
    view: pick(params, "view") === "list" ? "list" : undefined,
    sort: sort === "relevance" && !semantic ? "newest" : sort,
    limit: PAGE_SIZE,
    offset: (Math.max(1, page) - 1) * PAGE_SIZE,
  };
}

/** Same as `parseListingParams`, for a URLSearchParams (client components). */
export function parseListingSearch(search: URLSearchParams | string): ListingQuery {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const raw: RawParams = {};
  for (const [key, value] of params.entries()) {
    const existing = raw[key];
    if (existing === undefined) {
      raw[key] = value;
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      raw[key] = [existing, value];
    }
  }
  return parseListingParams(raw);
}

/** Serializes a query into a bare querystring (no "?"), dropping defaults and blanks. */
export function buildListingQueryString(
  query: Partial<ListingQuery> & { page?: number },
): string {
  const params = new URLSearchParams();
  if (query.search) params.set("search", query.search);
  if (query.city) params.set("city", query.city);
  if (query.area) params.set("area", query.area);
  if (query.neighbourhood) params.set("neighbourhood", query.neighbourhood);
  if (query.status && !isRedundantStatus(query.transaction, query.status)) {
    // Readers accept `status` and `status_group`. Transaction Type is the
    // primary sale/rent/sold control; status remains for staff / deep links.
    params.set("status", query.status);
  }
  // Always explicit (For sale included) so the Transaction filter is visibly
  // set on every /listings URL. A missing value still parses as sale.
  params.set("transaction_type", query.transaction ?? "sale");
  if (query.salesStage) params.set("sales_stage", query.salesStage);
  if (query.excludeStage) params.set("exclude_stage", query.excludeStage);
  if (query.developerName) params.set("developer_name", query.developerName);
  if (query.builderName) params.set("builder_name", query.builderName);
  if (query.preconPropertyId) {
    params.set("precon_property", String(query.preconPropertyId));
  }
  if (query.homeTypes?.length) {
    for (const homeType of query.homeTypes) {
      params.append("home_type", homeType);
    }
  } else if (query.type) {
    const home = HOME_TYPE_PARAM[query.type];
    if (home) params.set("home_type", home);
    else params.set("type", query.type); // e.g. Luxury size-band chip
  }
  if (query.priceMin) params.set("price_min", String(query.priceMin));
  if (query.priceMax) params.set("price_max", String(query.priceMax));
  // Canonical names only; readers still accept beds_min / baths_min.
  if (query.bedsMin) params.set("bedrooms", String(query.bedsMin));
  if (query.bedsPlusMin) params.set("beds_plus", String(query.bedsPlusMin));
  if (query.bathsMin) params.set("bathrooms", String(query.bathsMin));
  if (query.soldWithinDays) {
    params.set("sold_within_days", String(query.soldWithinDays));
  }
  if (query.soldFrom) params.set("sold_from", query.soldFrom);
  if (query.soldTo) params.set("sold_to", query.soldTo);
  // Luxury is a size band (≥3500 sq ft); keep the URL in sync when type=Luxury.
  const sqftMin =
    query.type === "Luxury" ? Math.max(query.sqftMin ?? 0, LUXURY_MIN_SQFT) : query.sqftMin;
  if (sqftMin) params.set("sqft_min", String(sqftMin));
  if (query.sqftMax) params.set("sqft_max", String(query.sqftMax));
  if (query.lotSizeMin) params.set("lot_size_min", String(query.lotSizeMin));
  if (query.lotSizeMax) params.set("lot_size_max", String(query.lotSizeMax));
  if (query.occupancyYearMin) {
    params.set("occupancy_year_min", String(query.occupancyYearMin));
  }
  if (query.occupancyYearMax) {
    params.set("occupancy_year_max", String(query.occupancyYearMax));
  }
  if (query.hasParking) params.set("has_parking", "1");
  if (query.hasLocker) params.set("has_locker", "1");
  if (query.yearBuiltMin) params.set("year_built_min", String(query.yearBuiltMin));
  if (query.garagesMin) params.set("garages_min", String(query.garagesMin));
  if (query.storiesMin) params.set("stories_min", String(query.storiesMin));
  if (query.basement?.length) params.set("basement", query.basement.join(","));
  if (query.yearBuiltMax) params.set("year_built_max", String(query.yearBuiltMax));
  if (query.storiesMax) params.set("stories_max", String(query.storiesMax));
  if (query.storeys?.length) params.set("storeys", query.storeys.join(","));
  if (query.unitFloors?.length) params.set("unit_floor", query.unitFloors.join(","));
  if (query.units?.length) params.set("units", query.units.join(","));
  if (query.lotAcres?.length) params.set("lot_acres", query.lotAcres.join(","));
  if (query.feeMin) params.set("maintenance_fee_min", String(query.feeMin));
  if (query.feeMax) params.set("maintenance_fee_max", String(query.feeMax));
  if (query.listedSince) params.set("listed_since", query.listedSince);
  if (query.buildingType) params.set("structure_type", query.buildingType);
  if (query.ownership) params.set("common_interest", query.ownership);
  if (query.keywords?.length) params.set("keywords", query.keywords.join(","));
  if (query.postalCodes?.length) params.set("postal_code", query.postalCodes.join(","));
  if (query.livestream) params.set("has_livestream", "1");
  else if (query.openHouse) params.set("has_open_house", "1");
  const poly = serializePolygonParam(
    query.polygon,
    query.schoolLabel || query.schoolBoundary ? MAX_SCHOOL_POLYGON_POINTS : MAX_POLYGON_POINTS,
  );
  if (poly) params.set("poly", poly);
  // School label only makes sense with an area; drop orphans from hand-edited URLs.
  if (poly && query.schoolLabel) params.set("school", query.schoolLabel);
  if (poly && query.schoolLabel && query.schoolBoundary) {
    params.set("schoolBoundary", "1");
  } else if (poly && query.schoolLabel && query.schoolKm) {
    params.set("schoolKm", String(query.schoolKm));
  }
  if (query.semantic) params.set("semantic", query.semantic);
  // Omit the default sort, which depends on whether semantic preferences exist.
  const defaultSort = query.semantic ? "relevance" : "newest";
  if (query.sort && query.sort !== defaultSort) params.set("sort", query.sort);
  if (query.view === "list") params.set("view", "list");
  if (query.page && query.page > 1) params.set("page", String(query.page));
  return params.toString();
}

/** Serializes a query back into a URL. Keeps `view` so pagination and tabs don't reset it. */
/** Pre-construction and assignments have their own pages; MLS stays on /listings. */
export const PRECON_PATH = "/pre-construction";
export const ASSIGNMENTS_PATH = "/assignments";

export function listingsPathFor(transaction?: ListingTransaction | null): string {
  if (transaction === "precon") return PRECON_PATH;
  if (transaction === "assignment") return ASSIGNMENTS_PATH;
  return "/listings";
}

export function buildListingHref(
  query: Partial<ListingQuery> & { page?: number },
  base = listingsPathFor(query.transaction),
): string {
  const qs = buildListingQueryString(query);
  return qs ? `${base}?${qs}` : base;
}

export function currentPage(query: ListingQuery): number {
  return Math.floor((query.offset ?? 0) / (query.limit ?? PAGE_SIZE)) + 1;
}

export function hasActiveFilters(query: ListingQuery): boolean {
  return Boolean(
      query.search ||
      query.city ||
      query.area ||
      query.neighbourhood ||
      query.type ||
      query.homeTypes?.length ||
      query.transaction === "all" ||
      query.transaction === "rent" ||
      query.transaction === "sold" ||
      query.transaction === "precon" ||
      query.transaction === "assignment" ||
      query.priceMin ||
      query.priceMax ||
      query.bedsMin ||
      query.bedsPlusMin ||
      query.bathsMin ||
      query.soldWithinDays ||
      query.soldFrom ||
      query.soldTo ||
      query.salesStage ||
      query.excludeStage ||
      query.developerName ||
      query.builderName ||
      query.preconPropertyId ||
      query.sqftMin ||
      query.sqftMax ||
      query.lotSizeMin ||
      query.lotSizeMax ||
      query.occupancyYearMin ||
      query.occupancyYearMax ||
      query.hasParking ||
      query.hasLocker ||
      query.yearBuiltMin ||
      query.garagesMin ||
      query.storiesMin ||
      query.basement?.length ||
      query.yearBuiltMax ||
      query.storiesMax ||
      query.storeys?.length ||
      query.unitFloors?.length ||
      query.units?.length ||
      query.lotAcres?.length ||
      query.feeMin ||
      query.feeMax ||
      query.listedSince ||
      query.buildingType ||
      query.ownership ||
      query.keywords?.length ||
      query.postalCodes?.length ||
      query.openHouse ||
      query.livestream ||
      query.semantic ||
      query.polygon?.length ||
      query.schoolLabel,
  );
}

/**
 * Legacy URL keys that may still appear on old bookmarks. Writers should clear
 * these when setting the matching canonical key so both never coexist.
 */
export const LEGACY_LISTING_PARAM_KEYS = [
  "q",
  "tx",
  "priceMin",
  "priceMax",
  "beds",
  "baths",
  "sqftMin",
  "sqftMax",
  "yearBuiltMin",
  "yearBuiltMax",
  "garages",
  "floors",
  "floorsMax",
  "feeMin",
  "feeMax",
  "listedSince",
  "building",
  "ownership",
  "postal",
  "openHouse",
  "livestream",
  "ai",
  "domMax",
  "familyRoom",
  "kitchens",
] as const;
