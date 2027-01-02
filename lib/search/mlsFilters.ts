/**
 * MLS (For sale / For rent / Sold) filter rules shared by every filter panel
 * (listings, map, Studio). The backend applies the same rules in
 * mls/services/listing_search.py, so what a panel shows is what is filtered.
 *
 * 1. Some filters belong to home types: unit floor, parking and locker to
 *    condos; storeys, basement and garages to houses; maintenance fees to
 *    condos and townhouses. They appear once a matching home type is picked.
 * 2. With several home types picked, such a filter narrows only its own types
 *    ("Unit floor 20+" with Condo + Detached keeps every detached house), and
 *    the panel labels it ("condos only").
 * 3. Unpicking a home type removes the filters that no longer apply.
 */

import type { SheetFieldKey } from "@/lib/search/filterSchema";
import { homeTypeGroup, homeTypeLabel } from "@/lib/search/homeTypeValue";
import type { HomeTypeKey, ListingQuery } from "@/lib/types/domain";

const HOUSES: readonly HomeTypeKey[] = ["detached", "semi", "townhouse", "multiplex"];

/** Home types the MLS search offers, in chip order. */
export const MLS_HOME_TYPES: readonly HomeTypeKey[] = [
  "detached",
  "semi",
  "townhouse",
  "condo",
  "multiplex",
  "land",
];
/** Not homes: left out of "All" and offered on their own. */
export const MLS_NON_HOME_TYPES: readonly HomeTypeKey[] = ["commercial"];

/** Sheet fields that belong to some home types only (MLS). */
export const MLS_TYPE_FIELDS: Partial<
  Record<SheetFieldKey, readonly HomeTypeKey[]>
> = {
  storeys: HOUSES,
  basement: HOUSES,
  garages: HOUSES,
  unit_floor: ["condo"],
  has_parking: ["condo"],
  has_locker: ["condo"],
  maintenance: ["condo", "townhouse"],
  units: ["multiplex"],
  lot_acres: ["land"],
};

/** Backend facet group (listing_search.FILTER_GROUPS) → sheet field. */
export const FACET_GROUP_TO_FIELD: Record<string, SheetFieldKey> = {
  storeys: "storeys",
  basement: "basement",
  garages: "garages",
  unit_floor: "unit_floor",
  parking: "has_parking",
  locker: "has_locker",
  maintenance_fee: "maintenance",
  units: "units",
  lot_acres: "lot_acres",
  common_interest: "ownership",
};

/** True when `field` applies to at least one picked home type (rule 1). */
export function mlsFieldApplies(
  field: SheetFieldKey,
  homeTypes: readonly string[],
): boolean {
  const owners = MLS_TYPE_FIELDS[field];
  if (!owners) return true;
  return homeTypes.some((type) => owners.includes(homeTypeGroup(type) as HomeTypeKey));
}

const TYPE_NOUNS: Record<HomeTypeKey, string> = {
  detached: "detached",
  semi: "semi-detached",
  townhouse: "townhouses",
  condo: "condos",
  freehold_townhouse: "freehold townhomes",
  condo_townhouse: "condo townhomes",
  stacked_townhouse: "stacked townhomes",
  multiplex: "multiplexes",
  land: "land",
  commercial: "commercial",
  other: "other",
};

/**
 * "condos only" / "detached & townhouses only" when the picked home types
 * include some the field does not narrow (rule 2); null otherwise.
 */
export function mlsFieldScopeNote(
  field: SheetFieldKey,
  homeTypes: readonly string[],
): string | null {
  const owners = MLS_TYPE_FIELDS[field];
  if (!owners) return null;
  const own = homeTypes.filter((type) =>
    owners.includes(homeTypeGroup(type) as HomeTypeKey),
  );
  if (own.length === 0 || own.length === homeTypes.length) return null;
  return `${own.map((type) => TYPE_NOUNS[type as HomeTypeKey] ?? homeTypeLabel(type)).join(" & ")} only`;
}

export const STOREY_OPTIONS = [
  { value: "1", label: "Bungalow" },
  { value: "1.5", label: "1.5 storey" },
  { value: "2", label: "2 storey" },
  { value: "2.5", label: "2.5 storey" },
  { value: "3+", label: "3+ storey" },
  { value: "split", label: "Split level" },
] as const;

export const UNIT_FLOOR_OPTIONS = [
  { value: "1-5", label: "1–5" },
  { value: "6-10", label: "6–10" },
  { value: "11-20", label: "11–20" },
  { value: "21-30", label: "21–30" },
  { value: "31+", label: "31+" },
  { value: "ph", label: "Penthouse" },
] as const;

export const UNIT_OPTIONS = [
  { value: "2", label: "Duplex" },
  { value: "3", label: "Triplex" },
  { value: "4", label: "Fourplex" },
  { value: "5+", label: "5+ units" },
] as const;

export const LOT_ACRE_OPTIONS = [
  { value: "0-1", label: "Under 1 acre" },
  { value: "1-5", label: "1–5 acres" },
  { value: "5-10", label: "5–10 acres" },
  { value: "10-50", label: "10–50 acres" },
  { value: "50+", label: "50+ acres" },
] as const;

const STOREY_VALUES = new Set<string>(
  STOREY_OPTIONS.map((option) => option.value),
);
const UNIT_FLOOR_VALUES = new Set<string>(
  UNIT_FLOOR_OPTIONS.map((option) => option.value),
);

function parseList(
  values: readonly string[],
  allowed: ReadonlySet<string>,
): string[] | undefined {
  const out = Array.from(
    new Set(
      values
        .flatMap((value) => value.split(","))
        .map((value) => value.trim().toLowerCase())
        .filter((value) => allowed.has(value)),
    ),
  );
  return out.length ? out : undefined;
}

export const parseStoreys = (values: readonly string[]) =>
  parseList(values, STOREY_VALUES);

const STOREY_NUMBERS: Record<string, number> = {
  "1": 1,
  "1.5": 1.5,
  "2": 2,
  "2.5": 2.5,
  "3+": 3,
};

/** Old `stories_min` / `stories_max` links as storey types ("2" -> 2, 2.5, 3+). */
export function storeysFromRange(
  min?: number | null,
  max?: number | null,
): string[] {
  if (min == null && max == null) return [];
  return Object.entries(STOREY_NUMBERS)
    .filter(([, n]) => (min == null || n >= min) && (max == null || n <= max))
    .map(([value]) => value);
}
export const parseUnitFloors = (values: readonly string[]) =>
  parseList(values, UNIT_FLOOR_VALUES);
const UNIT_VALUES = new Set<string>(UNIT_OPTIONS.map((option) => option.value));
const LOT_ACRE_VALUES = new Set<string>(LOT_ACRE_OPTIONS.map((option) => option.value));
export const parseUnits = (values: readonly string[]) => parseList(values, UNIT_VALUES);
export const parseLotAcres = (values: readonly string[]) => parseList(values, LOT_ACRE_VALUES);

function labelList(
  values: readonly string[] | undefined,
  options: readonly { value: string; label: string }[],
) {
  if (!values?.length) return null;
  const labels = values.map(
    (value) => options.find((option) => option.value === value)?.label ?? value,
  );
  return labels.length > 2
    ? `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`
    : labels.join(", ");
}

export const storeysSummary = (values?: readonly string[]) =>
  labelList(values, STOREY_OPTIONS);
export const unitsSummary = (values?: readonly string[]) => labelList(values, UNIT_OPTIONS);
export const lotAcresSummary = (values?: readonly string[]) =>
  labelList(values, LOT_ACRE_OPTIONS);
export function unitFloorSummary(values?: readonly string[]) {
  const text = labelList(values, UNIT_FLOOR_OPTIONS);
  return text ? `Floor ${text}` : null;
}

/**
 * Backend filter group (facets `empty_hint.remove`) → its label and the
 * query fields to clear to remove it.
 */
export const FILTER_GROUP_REMOVAL: Record<
  string,
  { label: string; clear: (keyof ListingQuery)[] }
> = {
  price: { label: "price", clear: ["priceMin", "priceMax"] },
  beds: { label: "bedrooms", clear: ["bedsMin"] },
  beds_plus: { label: "bedrooms+", clear: ["bedsPlusMin"] },
  baths: { label: "bathrooms", clear: ["bathsMin"] },
  sqft: { label: "size", clear: ["sqftMin", "sqftMax"] },
  storeys: { label: "storeys", clear: ["storeys", "storiesMin", "storiesMax"] },
  basement: { label: "basement", clear: ["basement"] },
  garages: { label: "garages", clear: ["garagesMin"] },
  unit_floor: { label: "unit floor", clear: ["unitFloors"] },
  units: { label: "units", clear: ["units"] },
  lot_acres: { label: "lot size", clear: ["lotAcres"] },
  parking: { label: "parking", clear: ["hasParking"] },
  locker: { label: "locker", clear: ["hasLocker"] },
  maintenance_fee: { label: "maintenance fee", clear: ["feeMin", "feeMax"] },
  year_built: { label: "year built", clear: ["yearBuiltMin", "yearBuiltMax"] },
  listed_since: { label: "listed since", clear: ["listedSince"] },
  keywords: { label: "keywords", clear: ["keywords"] },
  open_house: { label: "open house", clear: ["openHouse", "livestream"] },
  structure_type: { label: "building type", clear: ["buildingType"] },
  common_interest: { label: "ownership", clear: ["ownership"] },
  sold_within_days: { label: "sold within", clear: ["soldWithinDays"] },
  sold_date: { label: "sold date", clear: ["soldFrom", "soldTo"] },
};

/** `query` without the filter group the empty-result hint names; null if unknown. */
export function queryWithoutGroup(
  query: ListingQuery,
  group: string,
): ListingQuery | null {
  const removal = FILTER_GROUP_REMOVAL[group];
  if (!removal) return null;
  const next: ListingQuery = {
    ...query,
    page: undefined,
    view: undefined,
  } as ListingQuery;
  for (const key of removal.clear) delete next[key];
  return next;
}
