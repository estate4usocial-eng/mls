import { basementChips, parseBasements } from "@/lib/search/basement";
import { areaByKey, citiesLabel, splitCities } from "@/lib/constants/areas";
/**
 * Saved searches (mls-v2 `saved-searches/`, GAP-03).
 *
 * PRODUCT RULE: one saved search per user. The backend cap defaults to 1
 * (MAX_SAVED_SEARCHES_PER_USER), and the UI replaces the existing row with a
 * PUT rather than POSTing a second one into a 429.
 *
 * `filters_json` stores BACKEND params — exactly what `toBackendParams` sends
 * to `properties/filter/`, minus paging — so a future alert job can replay a
 * saved search against the API verbatim. `fromBackendParams` is the inverse
 * that rebuilds the /listings URL; the pair is round-trip tested.
 *
 * Unified inventory: `transaction_type` may be sale|rent|sold|precon|assignment.
 * The API also returns `inventory_kind` (mls|precon|assignment); prefer that
 * when rehydrating sheet visibility / routing.
 *
 * Alerts: `alert_cadence` drives the backend's saved-search email job
 * (mls-v2 services/saved_search_alerts.py), which replays `filters_json`
 * through `properties/filter/` — including precon/assignment — and emails
 * new matches since the last check. The backend also accepts "instant", which
 * it runs as daily; the UI offers only what actually happens.
 */

import {
  lotAcresSummary,
  parseLotAcres,
  parseStoreys,
  parseUnitFloors,
  parseUnits,
  storeysSummary,
  unitFloorSummary,
  unitsSummary,
} from "@/lib/search/mlsFilters";
import { apiFetch } from "@/lib/api/client";
import { SORT_TO_ORDERBY, toBackendParams } from "@/lib/api/properties";
import { matchPropertyAgePreset, ownershipLabel } from "@/lib/search/listingFilterOptions";
import { SALES_STAGE_OPTIONS } from "@/lib/search/filterSchema";
import type {
  InventoryKind,
  ListingQuery,
  ListingSort,
  ListingTransaction,
} from "@/lib/types/domain";
import { formatPriceCompact } from "@/lib/utils/format";
import { formatPostal } from "@/lib/utils/postal";
import { backendStatusGroup, STATUS_TABS, statusParamForGroup } from "@/lib/utils/status";
import { buildListingHref, buildListingQueryString } from "@/lib/utils/searchParams";

const MLS = "/api/mls";

/**
 * The UI property type is matched client-side (see lib/api/properties.ts), so
 * it has no backend param. It rides along under an explicit, non-colliding key
 * that `properties/filter/` ignores.
 */
const UI_TYPE_KEY = "ui_type";

export type SavedFilters = Record<string, string>;

export const ALERT_CADENCES = ["daily", "weekly", "off"] as const;
export type AlertCadence = (typeof ALERT_CADENCES)[number];

export const ALERT_CADENCE_LABELS: Record<AlertCadence, string> = {
  daily: "Email me daily",
  weekly: "Email me weekly",
  off: "No emails",
};

export function isAlertCadence(value: unknown): value is AlertCadence {
  return typeof value === "string" && (ALERT_CADENCES as readonly string[]).includes(value);
}

/** Backend cadence → UI cadence. "instant" runs as daily, so it shows as daily. */
export function toAlertCadence(value: string | undefined): AlertCadence {
  if (value === "instant") return "daily";
  return isAlertCadence(value) ? value : "off";
}

export interface SavedSearch {
  id: number;
  name: string;
  filters: SavedFilters;
  /**
   * From the API response (`inventory_kind`). Prefer this over inferring from
   * `filters.transaction_type` when restoring UI / routing.
   */
  inventoryKind: InventoryKind;
  alertCadence: AlertCadence;
  lastRunAt: string | null;
  lastResultCount: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface BackendSavedSearch {
  id: number;
  name: string;
  filters_json?: Record<string, unknown> | null;
  inventory_kind?: string | null;
  alert_cadence?: string;
  last_run_at?: string | null;
  last_result_count?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export function inventoryKindFromFilters(
  filters: SavedFilters | Record<string, unknown> | null | undefined,
): InventoryKind {
  const txn = String(
    (filters as SavedFilters | undefined)?.transaction_type ?? "",
  )
    .trim()
    .toLowerCase();
  if (txn === "precon") return "precon";
  if (txn === "assignment") return "assignment";
  return "mls";
}

function parseInventoryKind(raw: unknown): InventoryKind | null {
  const value = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (value === "mls" || value === "precon" || value === "assignment") return value;
  return null;
}

function parseTransactionType(
  raw: string | undefined,
  legacyRent = false,
): ListingTransaction {
  const txn = (raw ?? "").trim().toLowerCase();
  if (txn === "sold") return "sold";
  if (txn === "all") return "all";
  if (txn === "rent" || legacyRent) return "rent";
  if (txn === "precon") return "precon";
  if (txn === "assignment") return "assignment";
  return "sale";
}

/** Map API inventory_kind → ListingQuery.transaction when filters are sparse. */
function transactionFromInventoryKind(
  kind: InventoryKind | null | undefined,
): ListingTransaction | null {
  if (kind === "precon") return "precon";
  if (kind === "assignment") return "assignment";
  return null;
}

function mapSavedSearch(row: BackendSavedSearch): SavedSearch {
  const filters: SavedFilters = {};
  for (const [key, value] of Object.entries(row.filters_json ?? {})) {
    if (value !== null && value !== undefined && value !== "") filters[key] = String(value);
  }
  return {
    id: row.id,
    name: row.name,
    filters,
    inventoryKind:
      parseInventoryKind(row.inventory_kind) ?? inventoryKindFromFilters(filters),
    alertCadence: toAlertCadence(row.alert_cadence),
    lastRunAt: row.last_run_at ?? null,
    lastResultCount: row.last_result_count ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

/* -------------------------------------------------------------------------- */
/* Filters codec                                                               */
/* -------------------------------------------------------------------------- */

/** ListingQuery → `filters_json`. Values are strings, as the backend stores them. */
export function toSavedFilters(query: ListingQuery): SavedFilters {
  const params = toBackendParams({ ...query, bounds: undefined });
  const out: SavedFilters = {};
  for (const [key, value] of Object.entries(params)) {
    if (key === "limit" || key === "offset") continue;
    if (value === null || value === undefined || value === "") continue;
    out[key] = Array.isArray(value) ? value.join(",") : String(value);
  }
  // Always persist transaction_type — including precon/assignment — so alerts
  // and rehydrate hit the same inventory. Never remap non-MLS to sale.
  out.transaction_type = query.transaction ?? "sale";
  // `city` already holds the area's cities (alerts use those); the key
  // reopens the search as the area instead of a long city list.
  if (query.area && !query.city) out.area = query.area;
  // "newest" is the default ordering; storing it would make an otherwise
  // identical search compare unequal to one saved without it.
  if (out.orderby === SORT_TO_ORDERBY.newest) delete out.orderby;
  // With AI preferences, "Best match" is the default instead.
  if (query.semantic && out.orderby === SORT_TO_ORDERBY.relevance) delete out.orderby;
  // MLS-only UI type; precon/assignment do not use home_type chips.
  if (
    query.type &&
    query.transaction !== "precon" &&
    query.transaction !== "assignment"
  ) {
    out[UI_TYPE_KEY] = query.type;
  }
  return out;
}

function intParam(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function parsePolygonJson(raw: string | undefined): ListingQuery["polygon"] {
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return undefined;
    const points = value
      .map((point) => ({ lat: Number(point?.lat), lng: Number(point?.lng) }))
      .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng));
    return points.length >= 3 ? points : undefined;
  } catch {
    return undefined;
  }
}

/** `filters_json` → ListingQuery. Unknown keys are ignored. */
export function fromBackendParams(
  filters: SavedFilters,
  options?: { inventoryKind?: InventoryKind | null },
): ListingQuery {
  const sort = (Object.entries(SORT_TO_ORDERBY).find(([, orderby]) => orderby === filters.orderby)?.[0] ??
    (filters.semantic ? "relevance" : "newest")) as ListingSort;
  const postal = (filters.postal_code ?? "").split(",").map((code) => code.trim()).filter(Boolean);
  const subTypes = (filters.property_sub_type ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  // Rentals were once saved as the UI type "Rental"; they restore as Rent.
  const legacyRent = filters[UI_TYPE_KEY]?.toLowerCase() === "rental";
  const HOME_TYPE_TO_UI: Record<string, string> = {
    detached: "Detached",
    semi: "Semi-Detached",
    townhouse: "Townhome",
    condo: "Condo",
    freehold_townhouse: "Freehold Townhome",
    condo_townhouse: "Condo Townhome",
    stacked_townhouse: "Stacked Townhome",
    multiplex: "Multiplex",
    land: "Land",
    commercial: "Commercial",
    other: "Other",
  };
  const parsedHomeTypes = (filters.home_type ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry in HOME_TYPE_TO_UI);
  const homeTypes =
    parsedHomeTypes.length > 0 ? Array.from(new Set(parsedHomeTypes)) : undefined;
  const homeTypeUi =
    homeTypes?.length === 1 ? HOME_TYPE_TO_UI[homeTypes[0]] : undefined;

  // Prefer API inventory_kind when present; else filters_json.transaction_type.
  const fromKind = transactionFromInventoryKind(options?.inventoryKind);
  const transaction =
    fromKind ?? parseTransactionType(filters.transaction_type, legacyRent);
  const isNonMls = transaction === "precon" || transaction === "assignment";

  return {
    search: filters.search || undefined,
    // An area search stores its cities in `city` too: reopen it as the area.
    city: areaByKey(filters.area) ? undefined : filters.city || undefined,
    area: areaByKey(filters.area)?.key,
    neighbourhood: filters.neighbourhood || undefined,
    transaction,
    salesStage: filters.sales_stage || undefined,
    excludeStage: filters.exclude_stage || undefined,
    developerName: filters.developer_name || undefined,
    builderName: filters.builder_name || undefined,
    preconPropertyId: intParam(filters.precon_property),
    // Status tabs save as `status_group`; searches saved before that kept `status`.
    // Non-MLS inventory ignores MLS status groups. Implicit `active` for
    // sale/rent is the filter default — omit it so URL identity matches
    // searches that never had `?status=`.
    status: isNonMls
      ? undefined
      : filters.status_group === "active" &&
          (transaction === "all" || transaction === "sale" || transaction === "rent")
        ? undefined
        : statusParamForGroup(filters.status_group) ?? (filters.status || undefined),
    type: isNonMls
      ? filters.property_type_group || undefined
      : legacyRent
        ? undefined
        : filters[UI_TYPE_KEY] || homeTypeUi || undefined,
    homeTypes: legacyRent ? undefined : homeTypes,
    hasLease: filters.has_lease === "true" || undefined,
    priceMin: intParam(filters.price_min),
    priceMax: intParam(filters.price_max),
    bedsMin: intParam(filters.bedrooms) ?? intParam(filters.beds_min),
    bedsPlusMin: intParam(filters.beds_plus),
    bathsMin: intParam(filters.bathrooms) ?? intParam(filters.baths_min),
    soldWithinDays: intParam(filters.sold_within_days),
    soldFrom: /^\d{4}-\d{2}-\d{2}$/.test(filters.sold_from ?? "") ? filters.sold_from : undefined,
    soldTo: /^\d{4}-\d{2}-\d{2}$/.test(filters.sold_to ?? "") ? filters.sold_to : undefined,
    sqftMin:
      intParam(filters.sqft_min) ?? intParam(filters.building_area_min),
    sqftMax:
      intParam(filters.sqft_max) ?? intParam(filters.building_area_max),
    lotSizeMin: intParam(filters.lot_size_min),
    lotSizeMax: intParam(filters.lot_size_max),
    occupancyYearMin: intParam(filters.occupancy_year_min),
    occupancyYearMax: intParam(filters.occupancy_year_max),
    hasParking:
      filters.has_parking === "1" ||
      filters.has_parking === "true" ||
      Number(filters.parking_min) > 0 ||
      undefined,
    hasLocker:
      filters.has_locker === "1" || filters.has_locker === "true" || undefined,
    yearBuiltMin: intParam(filters.year_built_min),
    yearBuiltMax: intParam(filters.year_built_max),
    garagesMin: intParam(filters.garages_min),
    storiesMin: intParam(filters.stories_min),
    storiesMax: intParam(filters.stories_max),
    storeys: parseStoreys([filters.storeys ?? ""]),
    unitFloors: parseUnitFloors([filters.unit_floor ?? ""]),
    units: parseUnits([filters.units ?? ""]),
    lotAcres: parseLotAcres([filters.lot_acres ?? ""]),
    basement: parseBasements(filters.basement),
    feeMin:
      intParam(filters.maintenance_fee_min) ??
      intParam(filters.association_fee_min),
    feeMax:
      intParam(filters.maintenance_fee_max) ??
      intParam(filters.association_fee_max),
    listedSince: /^\d{4}-\d{2}-\d{2}$/.test(filters.listed_since ?? "")
      ? filters.listed_since
      : undefined,
    buildingType: filters.structure_type || undefined,
    ownership: filters.common_interest || undefined,
    keywords: (() => {
      const words = (filters.keywords ?? "")
        .split(",")
        .map((word) => word.trim())
        .filter(Boolean);
      return words.length ? words : undefined;
    })(),
    propertySubTypes: subTypes.length ? subTypes : undefined,
    postalCodes: postal.length ? postal : undefined,
    openHouse:
      isNonMls ||
      filters.has_livestream === "1" ||
      filters.has_livestream === "true"
        ? undefined
        : filters.has_open_house === "1" || filters.has_open_house === "true" || undefined,
    livestream: isNonMls
      ? undefined
      : filters.has_livestream === "1" ||
          filters.has_livestream === "true" ||
          filters.livestream === "1" ||
          filters.livestream === "true" ||
          undefined,
    polygon: isNonMls ? undefined : parsePolygonJson(filters.polygon),
    semantic: isNonMls ? undefined : filters.semantic?.trim() || undefined,
    sort: sort === "relevance" && !filters.semantic ? "newest" : sort,
  };
}

/**
 * Rehydrate a saved search into a ListingQuery. Prefers response.inventory_kind
 * so sheet visibility / card routing match the catalogue even if filters_json
 * is sparse.
 */
export function savedSearchQuery(saved: SavedSearch): ListingQuery {
  return fromBackendParams(saved.filters, { inventoryKind: saved.inventoryKind });
}

/**
 * Canonical identity of a search, for "is the current page the saved one?".
 * Compared through the URL serialiser so paging, view and param order never
 * make two equivalent searches look different.
 */
export function searchIdentity(query: ListingQuery): string {
  return buildListingQueryString({ ...query, view: undefined, page: undefined });
}

export function savedSearchIdentity(saved: SavedSearch): string {
  return searchIdentity(savedSearchQuery(saved));
}

/** Where "Run search" goes: the map when the search is a drawn MLS area. */
export function savedSearchHref(saved: SavedSearch): string {
  const query = savedSearchQuery(saved);
  // Assignments are list-first (few/no coordinates). Precon may use the map.
  if (query.transaction === "assignment") {
    return buildListingHref(query, "/listings");
  }
  return buildListingHref(query, query.polygon ? "/map-search" : "/listings");
}

/* -------------------------------------------------------------------------- */
/* Human-readable criteria                                                     */
/* -------------------------------------------------------------------------- */

const TYPE_PLURALS: Record<string, string> = {
  Detached: "Detached homes",
  "Semi-Detached": "Semi-detached homes",
  Townhome: "Townhomes",
  Condo: "Condos",
  Luxury: "Luxury homes",
  Rental: "Rentals",
};

function salesStageChip(stage: string): string {
  const label =
    SALES_STAGE_OPTIONS.find((option) => option.value === stage)?.label ?? stage;
  return label;
}

/** Read-only chips describing a search, in a stable order. */
export function describeCriteria(query: ListingQuery): string[] {
  const chips: string[] = [];
  const isNonMls =
    query.transaction === "precon" || query.transaction === "assignment";
  if (query.search) chips.push(`"${query.search}"`);
  const area = areaByKey(query.area);
  if (area) chips.push(area.label);
  chips.push(...splitCities(query.city));
  if (query.neighbourhood) chips.push(query.neighbourhood);
  if (query.transaction === "all") chips.push("All listings");
  if (query.transaction === "rent") chips.push("For rent");
  if (query.transaction === "sold") chips.push("Sold");
  if (query.transaction === "precon") chips.push("Preconstruction");
  if (query.transaction === "assignment") chips.push("Assignments");
  if (query.salesStage) chips.push(salesStageChip(query.salesStage));
  if (query.developerName) chips.push(query.developerName);
  if (query.builderName) chips.push(query.builderName);
  if (query.preconPropertyId) chips.push(`Project #${query.preconPropertyId}`);
  for (const code of query.postalCodes ?? []) chips.push(formatPostal(code));
  if (query.polygon?.length) {
    chips.push(
      query.schoolLabel
        ? query.schoolBoundary
          ? `Boundary · ${query.schoolLabel}`
          : `Near ${query.schoolLabel}${query.schoolKm ? ` (${query.schoolKm} km)` : ""}`
        : "Drawn area",
    );
  }
  // MLS status chips only — precon/assignment have no Active/Sold status group.
  if (!isNonMls && query.status) {
    const group = backendStatusGroup(query.status);
    chips.push(STATUS_TABS.find((tab) => tab.group === group)?.label ?? query.status);
  }
  if (query.livestream) chips.push("Livestreams only");
  else if (query.openHouse) chips.push("Open houses only");
  if (query.homeTypes?.length) {
    const labels: Record<string, string> = {
      detached: "Detached",
      semi: "Semi-Detached",
      townhouse: "Townhome",
      condo: "Condo",
      multiplex: "Multiplex",
      land: "Land",
      commercial: "Commercial",
    };
    for (const ht of query.homeTypes) chips.push(labels[ht] ?? ht);
  } else if (query.type) {
    chips.push(query.type);
  }
  if (query.priceMin && query.priceMax) {
    chips.push(`${formatPriceCompact(query.priceMin)} – ${formatPriceCompact(query.priceMax)}`);
  } else if (query.priceMin) {
    chips.push(`From ${formatPriceCompact(query.priceMin)}`);
  } else if (query.priceMax) {
    chips.push(`Under ${formatPriceCompact(query.priceMax)}`);
  }
  if (query.bedsMin) chips.push(`${query.bedsMin}+ beds`);
  if (query.bedsPlusMin) chips.push(`+${query.bedsPlusMin} beds below grade`);
  if (query.bathsMin) chips.push(`${query.bathsMin}+ baths`);
  if (query.sqftMin) chips.push(`${query.sqftMin.toLocaleString("en-CA")}+ sq ft`);
  {
    const age = matchPropertyAgePreset(query.yearBuiltMin, query.yearBuiltMax);
    if (age) chips.push(`Age: ${age.label}`);
    else {
      if (query.yearBuiltMin) chips.push(`Built ${query.yearBuiltMin}+`);
      if (query.yearBuiltMax) chips.push(`Built ${query.yearBuiltMax} or earlier`);
    }
  }
  if (query.garagesMin) chips.push(`${query.garagesMin}+ garage`);
  if (query.storiesMin) chips.push(`${query.storiesMin}+ floors`);
  for (const text of [
    storeysSummary(query.storeys),
    unitFloorSummary(query.unitFloors),
    unitsSummary(query.units),
    lotAcresSummary(query.lotAcres),
  ]) {
    if (text) chips.push(text);
  }
  for (const { label } of basementChips(query.basement)) chips.push(label);
  if (query.occupancyYearMin && query.occupancyYearMax) {
    chips.push(`Occupancy ${query.occupancyYearMin}–${query.occupancyYearMax}`);
  } else if (query.occupancyYearMin) {
    chips.push(`Occupancy ${query.occupancyYearMin}+`);
  } else if (query.occupancyYearMax) {
    chips.push(`Occupancy by ${query.occupancyYearMax}`);
  }
  if (query.hasParking) chips.push("Parking");
  if (query.hasLocker) chips.push("Locker");
  if (query.ownership) chips.push(ownershipLabel(query.ownership));
  if (query.semantic) chips.push(`Like: ${query.semantic}`);
  return chips;
}

/** Default name, e.g. "Condos in Vaughan under $900K". Max 120 chars (backend limit). */
export function defaultSearchName(query: ListingQuery): string {
  const subject =
    query.transaction === "precon"
      ? "Preconstruction projects"
      : query.transaction === "assignment"
        ? "Assignments"
        : query.type
          ? (TYPE_PLURALS[query.type] ?? query.type)
          : "Homes";
  const place = query.city
    ? citiesLabel(splitCities(query.city))
    : areaByKey(query.area)
      ? areaByKey(query.area)!.label
    : query.postalCodes?.length
      ? query.postalCodes.map(formatPostal).join(", ")
      : query.polygon?.length
        ? "my drawn area"
        : query.search
          ? `"${query.search}"`
          : query.developerName
            ? query.developerName
            : null;

  let name = place ? `${subject} in ${place}` : subject;
  if (query.salesStage) name += ` · ${salesStageChip(query.salesStage)}`;
  if (query.priceMax) name += ` under ${formatPriceCompact(query.priceMax)}`;
  else if (query.priceMin) name += ` from ${formatPriceCompact(query.priceMin)}`;
  if (query.bedsMin && query.bedsPlusMin) name += `, ${query.bedsMin}+${query.bedsPlusMin} beds`;
  else if (query.bedsMin) name += `, ${query.bedsMin}+ beds`;
  else if (query.bedsPlusMin) name += `, +${query.bedsPlusMin} beds below grade`;
  if (query.livestream) name += " with livestreams";
  else if (query.openHouse) name += " with open houses";
  return name.slice(0, 120);
}

/* -------------------------------------------------------------------------- */
/* Server calls (route handlers attach the user's token)                       */
/* -------------------------------------------------------------------------- */

export async function listSavedSearches(token: string): Promise<SavedSearch[]> {
  const rows = await apiFetch<BackendSavedSearch[] | { results?: BackendSavedSearch[] }>(
    `${MLS}/saved-searches/`,
    { token },
  );
  const list = Array.isArray(rows) ? rows : (rows.results ?? []);
  return list.map(mapSavedSearch);
}

export async function createSavedSearch(
  token: string,
  input: { name: string; filters: SavedFilters; alertCadence?: AlertCadence },
): Promise<SavedSearch> {
  const row = await apiFetch<BackendSavedSearch>(`${MLS}/saved-searches/`, {
    method: "POST",
    token,
    body: {
      name: input.name,
      filters_json: input.filters,
      ...(input.alertCadence ? { alert_cadence: input.alertCadence } : {}),
    },
  });
  return mapSavedSearch(row);
}

export async function updateSavedSearch(
  token: string,
  id: number,
  patch: { name?: string; filters?: SavedFilters; alertCadence?: AlertCadence },
): Promise<SavedSearch> {
  const body: Record<string, unknown> = {};
  if (patch.name !== undefined) body.name = patch.name;
  if (patch.filters !== undefined) body.filters_json = patch.filters;
  if (patch.alertCadence !== undefined) body.alert_cadence = patch.alertCadence;
  const row = await apiFetch<BackendSavedSearch>(`${MLS}/saved-searches/${id}/`, {
    method: "PUT",
    token,
    body,
  });
  return mapSavedSearch(row);
}

export async function deleteSavedSearch(token: string, id: number): Promise<void> {
  await apiFetch<void>(`${MLS}/saved-searches/${id}/`, { method: "DELETE", token });
}
