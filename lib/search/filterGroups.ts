/**
 * Grouping for the "More details" part of every filter panel (listings, map,
 * Studio keyword pages). Membership is fixed; which fields — and therefore
 * which groups — appear is decided per transaction + home type by the filter
 * schema, so the same groups work for every transaction.
 */

import { SALES_STAGE_OPTIONS, type SheetFieldKey } from "@/lib/search/filterSchema";
import { KEYWORD_OPTIONS, matchPropertyAgePreset, ownershipLabel } from "@/lib/search/listingFilterOptions";
import {
  lotAcresSummary,
  storeysSummary,
  unitFloorSummary,
  unitsSummary,
} from "@/lib/search/mlsFilters";

export type FilterGroupId =
  | "location"
  | "size"
  | "building"
  | "project"
  | "listing"
  | "keywords";

export interface FilterGroupDef {
  id: FilterGroupId;
  title: string;
  fields: readonly SheetFieldKey[];
}

/** Display order of groups, and of fields inside each group. */
export const FILTER_GROUPS: readonly FilterGroupDef[] = [
  { id: "location", title: "Location", fields: ["city", "neighbourhood", "postal_code"] },
  {
    id: "size",
    title: "Size & layout",
    fields: ["sqft", "land", "lot_acres", "storeys", "unit_floor", "units", "garages", "basement"],
  },
  {
    id: "building",
    title: "Building & fees",
    fields: [
      "building_type",
      "ownership",
      "year_built",
      "maintenance",
      "has_parking",
      "has_locker",
    ],
  },
  {
    id: "project",
    title: "Project",
    fields: ["sales_stage", "occupancy_year", "developer_name", "builder_name", "precon_property"],
  },
  {
    id: "listing",
    title: "Listing activity",
    fields: ["listed_since", "sold_within_days", "sold_date", "open_houses"],
  },
  { id: "keywords", title: "Keywords", fields: ["keywords"] },
];

/** Fields that take the full row inside a group (ranges, chip rows, pickers). */
export const WIDE_FIELDS: ReadonlySet<SheetFieldKey> = new Set<SheetFieldKey>([
  "sqft",
  "land",
  "storeys",
  "unit_floor",
  "units",
  "lot_acres",
  "basement",
  "year_built",
  "maintenance",
  "sold_date",
  "occupancy_year",
  "has_parking",
  "has_locker",
  "keywords",
]);

/** Collapsed-group hint: what a group contains when nothing is set yet. */
export const FIELD_SHORT_LABELS: Record<SheetFieldKey, string> = {
  property_type: "Home type",
  city: "City",
  neighbourhood: "Neighbourhood",
  postal_code: "Postal code",
  sqft: "Size",
  land: "Lot size",
  storeys: "Storeys",
  unit_floor: "Unit floor",
  units: "Units",
  lot_acres: "Lot size",
  garages: "Garages",
  basement: "Basement",
  building_type: "Building type",
  ownership: "Ownership",
  year_built: "Age",
  maintenance: "Fees",
  has_parking: "Parking",
  has_locker: "Locker",
  tax: "Tax",
  sales_stage: "Sales stage",
  occupancy_year: "Occupancy",
  developer_name: "Developer",
  builder_name: "Builder",
  precon_property: "Project ID",
  listed_since: "Listed since",
  sold_within_days: "Sold in last",
  sold_date: "Sold date",
  open_houses: "Events",
  keywords: "Keywords",
};

export const EVENT_OPTIONS = [
  { value: "", label: "Any" },
  { value: "openHouse", label: "Open houses only" },
  { value: "livestream", label: "Livestreams only" },
] as const;

type Num = number | string | null | undefined;

function toNum(value: Num): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const plain = (n: number) => String(n);
const grouped = (n: number) => n.toLocaleString("en-CA");
const money = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;

/** "1,500–3,000 sq ft", "1,500+ sq ft", "Up to 3,000 sq ft", or null. */
export function rangeSummary(
  min: Num,
  max: Num,
  format: (value: number) => string = grouped,
  unit = "",
): string | null {
  const lo = toNum(min);
  const hi = toNum(max);
  if (lo !== null && hi !== null) return `${format(lo)}–${format(hi)}${unit}`;
  if (lo !== null) return `${format(lo)}+${unit}`;
  if (hi !== null) return `Up to ${format(hi)}${unit}`;
  return null;
}

function withPrefix(prefix: string, value: string | null): string | null {
  return value ? `${prefix}${value}` : null;
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function clip(labels: string[], keep: number): string | null {
  if (!labels.length) return null;
  return labels.length > keep
    ? `${labels.slice(0, keep).join(", ")} +${labels.length - keep}`
    : labels.join(", ");
}

/** Preset labels + custom words, matching what the keyword picker selects. */
export function keywordSummary(value: string | null | undefined): string | null {
  const tokens = splitList(value ?? "");
  if (!tokens.length) return null;
  const lower = new Set(tokens.map((token) => token.toLowerCase()));
  const presetTokens = (option: { value: string }) =>
    splitList(option.value).map((token) => token.toLowerCase());
  const presets = KEYWORD_OPTIONS.filter((option) =>
    presetTokens(option).every((token) => lower.has(token)),
  );
  const covered = new Set(presets.flatMap(presetTokens));
  return clip(
    [
      ...presets.map((option) => option.label),
      ...tokens.filter((token) => !covered.has(token.toLowerCase())),
    ],
    3,
  );
}

/**
 * Plain values a panel holds for summaries — each panel maps its own draft /
 * query shape onto this, so wording stays identical everywhere.
 */
export interface FilterSummaryValues {
  city?: string;
  neighbourhood?: string;
  postal?: string | string[];
  sqftMin?: Num;
  sqftMax?: Num;
  lotSizeMin?: Num;
  lotSizeMax?: Num;
  /** Precon: the lot filter is frontage in feet, not area. */
  lotFrontage?: boolean;
  garages?: Num;
  floorsMin?: Num;
  floorsMax?: Num;
  /** MLS storey labels ("2", "1.5", "split"); precon uses floorsMin / floorsMax. */
  storeys?: readonly string[];
  /** MLS condo unit floor buckets ("21-30", "ph"). */
  unitFloors?: readonly string[];
  units?: readonly string[];
  lotAcres?: readonly string[];
  /** Label already resolved by the panel (MLS vs precon option lists differ). */
  basementLabel?: string;
  yearBuiltMin?: Num;
  yearBuiltMax?: Num;
  building?: string;
  ownership?: string;
  feeMin?: Num;
  feeMax?: Num;
  hasParking?: boolean;
  hasLocker?: boolean;
  salesStage?: string;
  developerName?: string;
  builderName?: string;
  preconProperty?: Num;
  occupancyYearMin?: Num;
  occupancyYearMax?: Num;
  listedSince?: string;
  soldWithinDays?: Num;
  soldFrom?: string;
  soldTo?: string;
  event?: string;
  keywords?: string;
}

/** One-line value for a set field, or null when it is empty. */
export function summarizeFilterField(
  field: SheetFieldKey,
  v: FilterSummaryValues,
): string | null {
  const text = (value: string | undefined) => value?.trim() || null;
  switch (field) {
    case "city":
      return text(v.city);
    case "neighbourhood":
      return text(v.neighbourhood);
    case "postal_code":
      return clip(Array.isArray(v.postal) ? v.postal : splitList(v.postal ?? ""), 2);
    case "sqft":
      return rangeSummary(v.sqftMin, v.sqftMax, grouped, " sq ft");
    case "land":
      return v.lotFrontage
        ? withPrefix("Lot frontage ", rangeSummary(v.lotSizeMin, v.lotSizeMax, grouped, " ft"))
        : withPrefix("Lot ", rangeSummary(v.lotSizeMin, v.lotSizeMax, grouped, " sq ft"));
    case "garages":
      return toNum(v.garages) !== null ? `${toNum(v.garages)}+ garages` : null;
    case "storeys":
      return storeysSummary(v.storeys) ?? rangeSummary(v.floorsMin, v.floorsMax, plain, " storeys");
    case "unit_floor":
      return unitFloorSummary(v.unitFloors);
    case "units":
      return unitsSummary(v.units);
    case "lot_acres":
      return lotAcresSummary(v.lotAcres);
    case "basement":
      return v.basementLabel ? `Basement: ${v.basementLabel}` : null;
    case "year_built": {
      const min = toNum(v.yearBuiltMin);
      const max = toNum(v.yearBuiltMax);
      const preset = matchPropertyAgePreset(min, max);
      if (preset) return `Age ${preset.label}`;
      if (min !== null && max !== null) return `Built ${Math.min(min, max)}–${Math.max(min, max)}`;
      if (max !== null) return `Built ${max} or earlier`;
      if (min !== null) return `Built ${min} or later`;
      return null;
    }
    case "building_type":
      return text(v.building);
    case "ownership":
      return v.ownership ? ownershipLabel(v.ownership) : text(v.ownership);
    case "maintenance":
      return withPrefix("Fees ", rangeSummary(v.feeMin, v.feeMax, money));
    case "has_parking":
      return v.hasParking ? "Parking" : null;
    case "has_locker":
      return v.hasLocker ? "Locker" : null;
    case "sales_stage": {
      const stage = text(v.salesStage);
      if (!stage) return null;
      return (
        SALES_STAGE_OPTIONS.find((option) => option.value.toLowerCase() === stage.toLowerCase())
          ?.label ?? stage
      );
    }
    case "developer_name":
      return text(v.developerName);
    case "builder_name":
      return text(v.builderName);
    case "precon_property":
      return toNum(v.preconProperty) !== null ? `Project #${toNum(v.preconProperty)}` : null;
    case "occupancy_year":
      return withPrefix(
        "Occupancy ",
        rangeSummary(v.occupancyYearMin, v.occupancyYearMax, plain),
      );
    case "listed_since":
      return v.listedSince ? `Listed since ${v.listedSince}` : null;
    case "sold_within_days":
      return toNum(v.soldWithinDays) !== null
        ? `Sold in last ${toNum(v.soldWithinDays)} days`
        : null;
    case "sold_date":
      if (v.soldFrom && v.soldTo) return `Sold ${v.soldFrom} to ${v.soldTo}`;
      if (v.soldFrom) return `Sold from ${v.soldFrom}`;
      if (v.soldTo) return `Sold until ${v.soldTo}`;
      return null;
    case "open_houses":
      return v.event
        ? (EVENT_OPTIONS.find((option) => option.value === v.event)?.label ?? null)
        : null;
    case "keywords":
      return keywordSummary(v.keywords);
    default:
      return null;
  }
}
