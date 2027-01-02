/**
 * Filter panel state: the draft the panel edits, how it is read from and
 * written to the URL, and which fields are cleared when they stop applying.
 * Shared by the listings page and map search (one panel, one set of rules).
 */

import { orderedYears } from "@/components/search/YearBuiltFields";
import { parseTransactionParam } from "@/lib/queries/listingsSearch";
import {
  ALL_SHEET_FIELDS,
  allowedHomeTypes,
  isMlsTransaction,
  isPropertyTypeApplicable,
  panelVisibleFields as visibleSheetFields,
  type FilterSchema,
  type SheetFieldKey,
} from "@/lib/search/filterSchema";
import { parseHomeTypeValues } from "@/lib/search/homeTypeValue";
import { storeysFromRange } from "@/lib/search/mlsFilters";
import { RELEVANCE_SORT, type ListingTransaction } from "@/lib/types/domain";
import {
  formatPostal,
  looksLikePostal,
  parsePostalList,
} from "@/lib/utils/postal";
import {
  buildListingQueryString,
  parseListingSearch,
} from "@/lib/utils/searchParams";

/** `params` with `changes` applied (null / "" deletes), page reset, canonical form. */
export function stageListingParams(
  params: URLSearchParams,
  changes: Record<string, string | string[] | null>,
): URLSearchParams {
  const staged = new URLSearchParams(params.toString());
  for (const [key, value] of Object.entries(changes)) {
    if (value === null || value === "") {
      staged.delete(key);
    } else if (Array.isArray(value)) {
      staged.delete(key);
      for (const item of value) staged.append(key, item);
    } else {
      staged.set(key, value);
    }
  }
  staged.delete("page");
  return canonicalizeListingParams(staged);
}

export function canonicalizeListingParams(
  params: URLSearchParams,
): URLSearchParams {
  const query = parseListingSearch(params);
  const page = params.get("page");
  const next = new URLSearchParams(
    buildListingQueryString({
      ...query,
      page: page && Number(page) > 1 ? Number(page) : undefined,
    }),
  );
  return next;
}

/** Draft field → canonical URL key (MLS filter contract). Bar owns price/beds/baths. */
export const PANEL_FIELDS = [
  { draft: "city", url: "city" },
  { draft: "area", url: "area" },
  { draft: "neighbourhood", url: "neighbourhood" },
  { draft: "postal", url: "postal_code" },
  { draft: "sqftMin", url: "sqft_min" },
  { draft: "sqftMax", url: "sqft_max" },
  { draft: "lotSizeMin", url: "lot_size_min" },
  { draft: "lotSizeMax", url: "lot_size_max" },
  { draft: "garages", url: "garages_min" },
  { draft: "bedsPlus", url: "beds_plus" },
  { draft: "floors", url: "stories_min" },
  { draft: "basement", url: "basement" },
  { draft: "yearBuiltMin", url: "year_built_min" },
  { draft: "yearBuiltMax", url: "year_built_max" },
  { draft: "floorsMax", url: "stories_max" },
  { draft: "storeys", url: "storeys" },
  { draft: "unitFloors", url: "unit_floor" },
  { draft: "units", url: "units" },
  { draft: "lotAcres", url: "lot_acres" },
  { draft: "feeMin", url: "maintenance_fee_min" },
  { draft: "feeMax", url: "maintenance_fee_max" },
  { draft: "listedSince", url: "listed_since" },
  { draft: "building", url: "structure_type" },
  { draft: "ownership", url: "common_interest" },
  { draft: "keywords", url: "keywords" },
  { draft: "soldWithinDays", url: "sold_within_days" },
  { draft: "soldFrom", url: "sold_from" },
  { draft: "soldTo", url: "sold_to" },
  { draft: "salesStage", url: "sales_stage" },
  { draft: "developerName", url: "developer_name" },
  { draft: "builderName", url: "builder_name" },
  { draft: "occupancyYearMin", url: "occupancy_year_min" },
  { draft: "occupancyYearMax", url: "occupancy_year_max" },
  { draft: "hasParking", url: "has_parking" },
  { draft: "hasLocker", url: "has_locker" },
  { draft: "preconProperty", url: "precon_property" },
  { draft: "event", url: "has_open_house" },
] as const;

export type PanelKey = (typeof PANEL_FIELDS)[number]["draft"];
export type DetailDraft = Record<PanelKey, string>;

/** Full panel draft — quick filters + details; applied only on Show homes. */
export type Draft = DetailDraft & {
  transaction: ListingTransaction;
  priceMin: string;
  priceMax: string;
  beds: string;
  baths: string;
  homeTypes: string[];
  sort: string;
  status: string;
  /** Free-text search; only panels that show a search box write it. */
  search: string;
};

export type PanelTab = "filters" | "ai";

/** A YYYY-MM-DD day, or "" for anything else (a hand-edited URL). */
function isoDayOrEmpty(value: string | null | undefined): string {
  const text = value?.trim() ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

/** Canonical (+ a few display-only) keys that count toward the Filters badge. */
export const ALL_KEYS = [
  "semantic",
  "search",
  "type",
  "home_type",
  "poly",
  "transaction_type",
  "price_min",
  "price_max",
  "bedrooms",
  "bathrooms",
  "beds_min",
  "baths_min",
  "status",
  "has_livestream",
  ...PANEL_FIELDS.map((field) => field.url),
] as const;
export type FilterKey = (typeof ALL_KEYS)[number];

export const EMPTY_DETAILS: DetailDraft = {
  city: "",
  area: "",
  neighbourhood: "",
  postal: "",
  sqftMin: "",
  sqftMax: "",
  lotSizeMin: "",
  lotSizeMax: "",
  garages: "",
  bedsPlus: "",
  floors: "",
  basement: "",
  yearBuiltMin: "",
  yearBuiltMax: "",
  floorsMax: "",
  storeys: "",
  unitFloors: "",
  units: "",
  lotAcres: "",
  feeMin: "",
  feeMax: "",
  listedSince: "",
  building: "",
  ownership: "",
  keywords: "",
  soldWithinDays: "",
  soldFrom: "",
  soldTo: "",
  salesStage: "",
  developerName: "",
  builderName: "",
  occupancyYearMin: "",
  occupancyYearMax: "",
  hasParking: "",
  hasLocker: "",
  preconProperty: "",
  event: "",
};

/** Map sheet visibility keys → draft fields cleared when a field is not visible. */
export const SHEET_FIELD_DRAFT_KEYS: Partial<
  Record<SheetFieldKey, Array<keyof DetailDraft>>
> = {
  city: ["city", "area"],
  neighbourhood: ["neighbourhood"],
  postal_code: ["postal"],
  sqft: ["sqftMin", "sqftMax"],
  land: ["lotSizeMin", "lotSizeMax"],
  basement: ["basement"],
  garages: ["garages"],
  storeys: ["floors", "floorsMax", "storeys"],
  unit_floor: ["unitFloors"],
  units: ["units"],
  lot_acres: ["lotAcres"],
  year_built: ["yearBuiltMin", "yearBuiltMax"],
  maintenance: ["feeMin", "feeMax"],
  listed_since: ["listedSince"],
  building_type: ["building"],
  ownership: ["ownership"],
  keywords: ["keywords"],
  sold_within_days: ["soldWithinDays"],
  sold_date: ["soldFrom", "soldTo"],
  open_houses: ["event"],
  sales_stage: ["salesStage"],
  developer_name: ["developerName"],
  builder_name: ["builderName"],
  occupancy_year: ["occupancyYearMin", "occupancyYearMax"],
  has_parking: ["hasParking"],
  has_locker: ["hasLocker"],
  precon_property: ["preconProperty"],
  property_type: [],
  tax: [],
};

export function emptyDraft(transaction: ListingTransaction = "sale"): Draft {
  return {
    ...EMPTY_DETAILS,
    transaction,
    priceMin: "",
    priceMax: "",
    beds: "",
    baths: "",
    homeTypes: [],
    sort: "newest",
    status: transaction === "sold" ? "Sold" : "Active",
    search: "",
  };
}

export function paramGet(params: URLSearchParams, ...keys: string[]): string {
  for (const key of keys) {
    const value = params.get(key);
    if (value) return value;
  }
  return "";
}

export function postalDraft(raw: string | null): string {
  return parsePostalList(raw ?? "")
    .codes.map(formatPostal)
    .join(", ");
}

export const UI_TO_HOME_TYPE: Record<string, string> = {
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

export function resolveHomeTypesFromParams(params: URLSearchParams): string[] {
  if (params.get("type") === "Rental") return [];
  const fromHomeType = parseHomeTypeValues(params.getAll("home_type"));
  if (fromHomeType.length > 0) return fromHomeType;
  const legacyType = paramGet(params, "type");
  if (!legacyType) return [];
  const mapped = UI_TO_HOME_TYPE[legacyType];
  return mapped ? [mapped] : [];
}

export function draftFromParams(params: URLSearchParams): Draft {
  const livestream = paramGet(params, "has_livestream", "livestream");
  const openHouse = paramGet(params, "has_open_house", "openHouse");
  const transaction = parseTransactionParam(params);
  const hasSemantic = Boolean(paramGet(params, "semantic", "ai"));
  const event =
    livestream === "1" || livestream === "true"
      ? "livestream"
      : openHouse === "1" || openHouse === "true"
        ? "openHouse"
        : "";
  return {
    city: paramGet(params, "city"),
    area: paramGet(params, "area"),
    neighbourhood: paramGet(params, "neighbourhood"),
    postal: postalDraft(paramGet(params, "postal_code", "postal")),
    sqftMin: paramGet(params, "sqft_min", "sqftMin", "building_area_min"),
    sqftMax: paramGet(params, "sqft_max", "sqftMax", "building_area_max"),
    lotSizeMin: paramGet(params, "lot_size_min"),
    lotSizeMax: paramGet(params, "lot_size_max"),
    garages: paramGet(params, "garages_min", "garages"),
    bedsPlus: paramGet(params, "beds_plus"),
    floors: paramGet(params, "stories_min", "floors"),
    basement: params.getAll("basement").join(","),
    yearBuiltMin: paramGet(params, "year_built_min", "yearBuiltMin"),
    yearBuiltMax: paramGet(params, "year_built_max", "yearBuiltMax"),
    floorsMax: paramGet(params, "stories_max", "floorsMax"),
    // Old links carry stories_min / stories_max; MLS now picks storey types.
    storeys:
      params.getAll("storeys").join(",") ||
      (isMlsTransaction(transaction)
        ? storeysFromRange(
            Number(paramGet(params, "stories_min", "floors")) || null,
            Number(paramGet(params, "stories_max", "floorsMax")) || null,
          ).join(",")
        : ""),
    unitFloors: params.getAll("unit_floor").join(","),
    units: params.getAll("units").join(","),
    lotAcres: params.getAll("lot_acres").join(","),
    feeMin: paramGet(
      params,
      "maintenance_fee_min",
      "association_fee_min",
      "feeMin",
    ),
    feeMax: paramGet(
      params,
      "maintenance_fee_max",
      "association_fee_max",
      "feeMax",
    ),
    listedSince: paramGet(params, "listed_since", "listedSince"),
    building: paramGet(params, "structure_type", "building"),
    ownership: paramGet(params, "common_interest", "ownership"),
    keywords: paramGet(params, "keywords"),
    soldWithinDays: paramGet(params, "sold_within_days", "soldWithinDays"),
    soldFrom: isoDayOrEmpty(paramGet(params, "sold_from", "soldFrom")),
    soldTo: isoDayOrEmpty(paramGet(params, "sold_to", "soldTo")),
    salesStage: paramGet(params, "sales_stage", "salesStage"),
    developerName: paramGet(params, "developer_name", "developerName"),
    builderName: paramGet(params, "builder_name"),
    occupancyYearMin: paramGet(params, "occupancy_year_min"),
    occupancyYearMax: paramGet(params, "occupancy_year_max"),
    hasParking:
      paramGet(params, "has_parking") === "1" ||
      paramGet(params, "has_parking") === "true"
        ? "1"
        : "",
    hasLocker:
      paramGet(params, "has_locker") === "1" ||
      paramGet(params, "has_locker") === "true"
        ? "1"
        : "",
    preconProperty: paramGet(params, "precon_property", "preconProperty"),
    event,
    transaction,
    priceMin: paramGet(params, "price_min", "priceMin"),
    priceMax: paramGet(params, "price_max", "priceMax"),
    beds: paramGet(params, "bedrooms", "beds_min", "beds"),
    baths: paramGet(params, "bathrooms", "baths_min", "baths"),
    homeTypes: resolveHomeTypesFromParams(params),
    sort: params.get("sort") ?? (hasSemantic ? RELEVANCE_SORT.value : "newest"),
    search: paramGet(params, "search", "q"),
    status:
      transaction === "sold" ? "Sold" : paramGet(params, "status") || "Active",
  };
}

/** Sheet field → URL keys it owns (used to strip stale params). */
export const SHEET_FIELD_URL_KEYS: Partial<Record<SheetFieldKey, string[]>> = {
  city: ["city", "area"],
  neighbourhood: ["neighbourhood"],
  postal_code: ["postal_code"],
  sqft: ["sqft_min", "sqft_max"],
  land: ["lot_size_min", "lot_size_max"],
  basement: ["basement"],
  garages: ["garages_min"],
  storeys: ["stories_min", "stories_max", "storeys"],
  unit_floor: ["unit_floor"],
  units: ["units"],
  lot_acres: ["lot_acres"],
  year_built: ["year_built_min", "year_built_max"],
  maintenance: ["maintenance_fee_min", "maintenance_fee_max"],
  listed_since: ["listed_since"],
  building_type: ["structure_type"],
  ownership: ["common_interest"],
  open_houses: ["has_open_house", "has_livestream"],
  sold_within_days: ["sold_within_days"],
  sold_date: ["sold_from", "sold_to"],
  sales_stage: ["sales_stage", "exclude_stage"],
  developer_name: ["developer_name"],
  builder_name: ["builder_name"],
  occupancy_year: ["occupancy_year_min", "occupancy_year_max"],
  has_parking: ["has_parking"],
  has_locker: ["has_locker"],
  precon_property: ["precon_property"],
  keywords: ["keywords"],
};

/** URL keys that only precon / assignment understand — never kept on MLS. */
export const NON_MLS_URL_KEYS = [
  "neighbourhood",
  "builder_name",
  "occupancy_year_min",
  "occupancy_year_max",
  "exclude_stage",
  "lot_size_min",
  "lot_size_max",
] as const;

export function clearHiddenDraftFields(
  draft: Draft,
  schema: FilterSchema,
  transaction: ListingTransaction,
  availableFields?: readonly string[] | null,
): Draft {
  const next = { ...draft };
  if (isMlsTransaction(transaction)) {
    // Fields hidden for this transaction or for the picked home types
    // (unit floor without Condo, storeys without a house type, ...) are
    // cleared so they can never narrow results unseen.
    const visible = visibleSheetFields(schema, transaction, next.homeTypes);
    for (const field of ALL_SHEET_FIELDS) {
      if (field === "property_type" || visible.has(field)) continue;
      for (const key of SHEET_FIELD_DRAFT_KEYS[field] ?? []) next[key] = "";
    }
    return next;
  }

  next.homeTypes = allowedHomeTypes(schema, transaction, next.homeTypes);
  const visible = visibleSheetFields(
    schema,
    transaction,
    next.homeTypes,
    availableFields,
  );
  for (const field of ALL_SHEET_FIELDS) {
    if (field === "property_type" || visible.has(field)) continue;
    for (const key of SHEET_FIELD_DRAFT_KEYS[field] ?? []) next[key] = "";
  }
  next.event = "";
  next.soldWithinDays = "";
  next.soldFrom = "";
  next.soldTo = "";
  next.listedSince = "";
  next.building = "";
  next.status = "Active";
  return next;
}

/**
 * URL keys to clear for `transaction`. MLS keeps the schema `hide` list (plus
 * non-MLS-only keys). Precon / assignment clear every field outside the
 * visible set for the given home types, so nothing stale reaches the request.
 */
export function hiddenUrlClears(
  schema: FilterSchema,
  transaction: ListingTransaction,
  homeTypes: readonly string[] = [],
  availableFields?: readonly string[] | null,
): Record<string, null> {
  const clears: Record<string, null> = {};
  const clearField = (field: SheetFieldKey) => {
    if (field === "property_type") {
      clears.home_type = null;
      clears.type = null;
      return;
    }
    for (const key of SHEET_FIELD_URL_KEYS[field] ?? []) clears[key] = null;
  };

  if (isMlsTransaction(transaction)) {
    const visible = visibleSheetFields(schema, transaction, homeTypes);
    for (const field of ALL_SHEET_FIELDS) {
      if (field === "property_type" || visible.has(field)) continue;
      clearField(field);
    }
    for (const key of NON_MLS_URL_KEYS) clears[key] = null;
    return clears;
  }

  const allowed = allowedHomeTypes(schema, transaction, homeTypes);
  const visible = visibleSheetFields(
    schema,
    transaction,
    allowed,
    availableFields,
  );
  for (const field of ALL_SHEET_FIELDS) {
    if (field === "property_type" || visible.has(field)) continue;
    clearField(field);
  }
  if (!isPropertyTypeApplicable(schema, transaction)) clears.home_type = null;
  clears.type = null;
  clears.has_open_house = null;
  clears.has_livestream = null;
  clears.sold_within_days = null;
  clears.sold_from = null;
  clears.sold_to = null;
  clears.listed_since = null;
  clears.structure_type = null;
  clears.status = null;
  return clears;
}

export function sameDraft(a: Draft, b: Draft) {
  return (
    a.transaction === b.transaction &&
    a.priceMin === b.priceMin &&
    a.priceMax === b.priceMax &&
    a.beds === b.beds &&
    a.baths === b.baths &&
    a.homeTypes.join(",") === b.homeTypes.join(",") &&
    a.sort === b.sort &&
    a.status === b.status &&
    a.search === b.search &&
    PANEL_FIELDS.every((field) => a[field.draft] === b[field.draft])
  );
}

/** URL changes the draft stands for: applied by Show homes, counted live. */
export function draftToParamChanges(
  draft: Draft,
  postalCodes: string[],
  schema: FilterSchema,
  /** Precon / assignment `available_fields` from facets; ignored for MLS. */
  availableFields: readonly string[] | null | undefined,
  /** Write `search` from the draft (panels that show a search box). */
  includeSearch = false,
): Record<string, string | string[] | null> {
  let { sqftMin, sqftMax } = draft;
  const sqftLo = Number(sqftMin);
  const sqftHi = Number(sqftMax);
  if (
    sqftMin &&
    sqftMax &&
    Number.isFinite(sqftLo) &&
    Number.isFinite(sqftHi) &&
    sqftLo > sqftHi
  ) {
    [sqftMin, sqftMax] = [sqftMax, sqftMin];
  }

  let priceMin = draft.priceMin;
  let priceMax = draft.priceMax;
  const priceLo = Number(priceMin);
  const priceHi = Number(priceMax);
  if (
    priceMin &&
    priceMax &&
    Number.isFinite(priceLo) &&
    Number.isFinite(priceHi) &&
    priceLo > priceHi
  ) {
    [priceMin, priceMax] = [priceMax, priceMin];
  }

  // A postal code typed in the search box joins the postal filter.
  let searchChanges: Record<string, string | null> = {};
  if (includeSearch) {
    const term = draft.search.trim();
    if (term && looksLikePostal(term)) {
      postalCodes = parsePostalList([...postalCodes, term].join(",")).codes;
      searchChanges = { search: null };
    } else {
      searchChanges = { search: term || null };
    }
  }
  const nextCity = draft.city.trim() || null;
  const years = orderedYears(draft.yearBuiltMin, draft.yearBuiltMax);
  const mls = isMlsTransaction(draft.transaction);
  return {
    transaction_type: draft.transaction === "sale" ? null : draft.transaction,
    // transaction_type carries Sold; only a non-default status is written.
    status:
      draft.transaction === "sold"
        ? null
        : draft.status && draft.status.toLowerCase() !== "active"
          ? draft.status
          : null,
    price_min: priceMin || null,
    price_max: priceMax || null,
    bedrooms: draft.beds || null,
    beds_min: null,
    bathrooms: draft.baths || null,
    baths_min: null,
    type: null,
    home_type: (() => {
      const types = isMlsTransaction(draft.transaction)
        ? draft.homeTypes
        : allowedHomeTypes(schema, draft.transaction, draft.homeTypes);
      return types.length ? types : null;
    })(),
    sort: draft.sort || null,
    city: nextCity,
    area: draft.area.trim() || null,
    neighbourhood: draft.neighbourhood.trim() || null,
    postal_code: postalCodes.join(",") || null,
    sqft_min: sqftMin || null,
    sqft_max: sqftMax || null,
    lot_size_min: draft.lotSizeMin || null,
    lot_size_max: draft.lotSizeMax || null,
    garages_min: draft.garages || null,
    // Bedrooms+ (the "+1" in 3+1) is an MLS field.
    beds_plus: mls ? draft.bedsPlus || null : null,
    // MLS picks storey types; precon / assignment keep a min-max range.
    stories_min: mls ? null : draft.floors || null,
    stories_max: mls ? null : draft.floorsMax || null,
    storeys: mls ? draft.storeys || null : null,
    unit_floor: mls ? draft.unitFloors || null : null,
    units: mls ? draft.units || null : null,
    lot_acres: mls ? draft.lotAcres || null : null,
    basement: draft.basement || null,
    year_built_min: years.yearBuiltMin || null,
    year_built_max: years.yearBuiltMax || null,
    maintenance_fee_min: draft.feeMin || null,
    maintenance_fee_max: draft.feeMax || null,
    listed_since:
      draft.transaction === "sold" || !isMlsTransaction(draft.transaction)
        ? null
        : draft.listedSince || null,
    structure_type: isMlsTransaction(draft.transaction)
      ? draft.building || null
      : null,
    common_interest: draft.ownership || null,
    keywords:
      draft.keywords
        .split(",")
        .map((word) => word.trim())
        .filter(Boolean)
        .join(",") || null,
    sold_within_days:
      draft.transaction === "sold" ? draft.soldWithinDays || null : null,
    // Sold date range (close date), inclusive. Sold transaction only.
    sold_from: draft.transaction === "sold" ? isoDayOrEmpty(draft.soldFrom) || null : null,
    sold_to: draft.transaction === "sold" ? isoDayOrEmpty(draft.soldTo) || null : null,
    sales_stage:
      draft.transaction === "precon" ? draft.salesStage || null : null,
    developer_name:
      draft.transaction === "precon"
        ? draft.developerName.trim() || null
        : null,
    precon_property:
      draft.transaction === "assignment" ? draft.preconProperty || null : null,
    builder_name: draft.builderName.trim() || null,
    occupancy_year_min: draft.occupancyYearMin || null,
    occupancy_year_max: draft.occupancyYearMax || null,
    has_parking: draft.hasParking ? "1" : null,
    has_locker: draft.hasLocker ? "1" : null,
    has_open_house:
      !isMlsTransaction(draft.transaction) ||
      draft.transaction === "sold" ||
      draft.event !== "openHouse"
        ? null
        : "1",
    has_livestream:
      !isMlsTransaction(draft.transaction) ||
      draft.transaction === "sold" ||
      draft.event !== "livestream"
        ? null
        : "1",
    ...hiddenUrlClears(
      schema,
      draft.transaction,
      draft.homeTypes,
      mls ? null : availableFields,
    ),
    ...searchChanges,
  };
}
