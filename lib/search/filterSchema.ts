/**
 * Listings filter schema — option sets + which sheet fields show per
 * transaction_type. Prefer GET /api/mls/properties/filter-schema/ (v4);
 * fall back to these defaults when the endpoint is missing or still on v1-v3.
 */

import { PRECON_OWNERSHIP_VALUES, PRECON_SALES_STAGES } from "@/lib/precon/stages";
import { MLS_TYPE_FIELDS, mlsFieldApplies } from "@/lib/search/mlsFilters";
import type { HomeTypeKey, ListingTransaction } from "@/lib/types/domain";

export type FilterSchemaPriceOption = { value: number; label: string };
export type FilterSchemaSelectOption = { value: string; label: string };

/**
 * FE sheet field keys. Backend schema uses RESO/param ids
 * (`property_type_group`, `building_area_min`, …); `normalizeFilterSchema`
 * maps those onto these keys.
 */
export type SheetFieldKey =
  | "property_type"
  | "sqft"
  | "land"
  | "listed_since"
  | "building_type"
  | "storeys"
  | "ownership"
  | "maintenance"
  | "tax"
  | "year_built"
  | "open_houses"
  | "keywords"
  | "sold_within_days"
  | "sold_date"
  | "basement"
  | "garages"
  | "city"
  | "neighbourhood"
  | "postal_code"
  | "sales_stage"
  | "developer_name"
  | "builder_name"
  | "precon_property"
  | "occupancy_year"
  | "has_parking"
  | "has_locker"
  | "unit_floor"
  | "units"
  | "lot_acres";

export const ALL_SHEET_FIELDS: readonly SheetFieldKey[] = [
  "property_type",
  "sqft",
  "land",
  "listed_since",
  "building_type",
  "storeys",
  "ownership",
  "maintenance",
  "tax",
  "year_built",
  "open_houses",
  "keywords",
  "sold_within_days",
  "sold_date",
  "basement",
  "garages",
  "city",
  "neighbourhood",
  "postal_code",
  "sales_stage",
  "developer_name",
  "builder_name",
  "precon_property",
  "occupancy_year",
  "has_parking",
  "has_locker",
  "unit_floor",
  "units",
  "lot_acres",
] as const;

export const ALL_HOME_TYPES: readonly HomeTypeKey[] = [
  "detached",
  "semi",
  "townhouse",
  "condo",
] as const;

/** Pre-construction home types, in the client's form order (Condo = Condo Apartment). */
export const PRECON_HOME_TYPES: readonly HomeTypeKey[] = [
  "detached",
  "semi",
  "townhouse",
  "freehold_townhouse",
  "condo_townhouse",
  "stacked_townhouse",
  "condo",
] as const;

export type PropertyTypeFilterMap = Partial<Record<HomeTypeKey, SheetFieldKey[]>>;

export type TransactionSheetVisibility = {
  property_type_applicable?: boolean;
  common_filters?: SheetFieldKey[];
  property_type_filters?: PropertyTypeFilterMap;
  supported_property_types?: HomeTypeKey[];
  show?: SheetFieldKey[];
  hide?: SheetFieldKey[];
  price_options?: "price_sale" | "price_rent" | string;
  price_label?: string;
  inventory_kind?: "mls" | "precon" | "assignment" | string;
};

export interface AdvancedPanelField {
  id: string;
  type?: string;
  param?: string;
  label?: string;
  visible_when?: {
    transaction_type?: ListingTransaction | ListingTransaction[];
  };
}

export interface AdvancedPanelSection {
  id: string;
  label?: string;
  fields: AdvancedPanelField[];
}

export interface FilterSchema {
  version?: number;
  option_sets: {
    price_sale: FilterSchemaPriceOption[];
    price_rent: FilterSchemaPriceOption[];
    bedrooms: number[];
    bathrooms: number[];
    sold_within_days: number[];
    assignment_property_types: string[];
    assignment_ownership_titles: string[];
    precon_ownership_titles: string[];
    precon_basement: FilterSchemaSelectOption[];
    occupancy_years: number[];
  };
  sheet_visibility_by_transaction: Record<
    ListingTransaction,
    TransactionSheetVisibility
  >;
  advanced_panel?: {
    title?: string;
    sections: AdvancedPanelSection[];
  };
  /** From filter-schema `ui.sold_login_required` — sold search needs auth. */
  ui?: {
    sold_login_required?: boolean;
  };
}

function price(value: number, label: string): FilterSchemaPriceOption {
  return { value, label };
}

/** Sale / sold / precon / assignment price presets (CAD). */
export const DEFAULT_PRICE_SALE: FilterSchemaPriceOption[] = [
  price(100_000, "$100,000"),
  price(200_000, "$200,000"),
  price(300_000, "$300,000"),
  price(400_000, "$400,000"),
  price(500_000, "$500,000"),
  price(600_000, "$600,000"),
  price(700_000, "$700,000"),
  price(800_000, "$800,000"),
  price(900_000, "$900,000"),
  price(1_000_000, "$1,000,000"),
  price(1_250_000, "$1,250,000"),
  price(1_500_000, "$1,500,000"),
  price(1_750_000, "$1,750,000"),
  price(2_000_000, "$2,000,000"),
  price(2_500_000, "$2,500,000"),
  price(3_000_000, "$3,000,000"),
  price(4_000_000, "$4,000,000"),
  price(5_000_000, "$5,000,000"),
];

/** Monthly rent presets. */
export const DEFAULT_PRICE_RENT: FilterSchemaPriceOption[] = [
  price(500, "$500"),
  price(1_000, "$1,000"),
  price(1_500, "$1,500"),
  price(2_000, "$2,000"),
  price(2_500, "$2,500"),
  price(3_000, "$3,000"),
  price(3_500, "$3,500"),
  price(4_000, "$4,000"),
  price(5_000, "$5,000"),
  price(6_000, "$6,000"),
  price(7_500, "$7,500"),
  price(10_000, "$10,000"),
];

export const DEFAULT_ASSIGNMENT_PROPERTY_TYPES: string[] = [
  "Detached home",
  "Semi-detached home",
  "Townhouse",
  "Condo apartment",
  "Condo townhouse",
  "Multiplex",
  "Vacant land",
  "Commercial",
  "Other",
];

export const DEFAULT_ASSIGNMENT_OWNERSHIP_TITLES: string[] = [
  "Freehold",
  "Condo / Strata",
  "Leasehold",
  "Other",
];

export const DEFAULT_PRECON_OWNERSHIP_TITLES: string[] = [...PRECON_OWNERSHIP_VALUES];

export const DEFAULT_PRECON_BASEMENT: FilterSchemaSelectOption[] = [
  { value: "yes", label: "Yes" },
  { value: "finished", label: "Finished" },
  { value: "unfinished", label: "Unfinished" },
  { value: "none", label: "None" },
];

export const DEFAULT_OCCUPANCY_YEARS: number[] = [
  2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032,
];

const MLS_HIDE_FOR_NON_MLS: SheetFieldKey[] = [
  "listed_since",
  "building_type",
  "tax",
  "year_built",
  "open_houses",
  "sold_within_days",
  "sold_date",
];

export const DEFAULT_FILTER_SCHEMA: FilterSchema = {
  version: 4,
  option_sets: {
    price_sale: DEFAULT_PRICE_SALE,
    price_rent: DEFAULT_PRICE_RENT,
    bedrooms: [1, 2, 3, 4, 5],
    bathrooms: [1, 2, 3, 4],
    sold_within_days: [7, 30, 90, 180, 365],
    assignment_property_types: DEFAULT_ASSIGNMENT_PROPERTY_TYPES,
    assignment_ownership_titles: DEFAULT_ASSIGNMENT_OWNERSHIP_TITLES,
    precon_ownership_titles: DEFAULT_PRECON_OWNERSHIP_TITLES,
    precon_basement: DEFAULT_PRECON_BASEMENT,
    occupancy_years: DEFAULT_OCCUPANCY_YEARS,
  },
  ui: {
    sold_login_required: true,
  },
  sheet_visibility_by_transaction: {
    sale: {
      property_type_applicable: true,
      supported_property_types: ["detached", "semi", "townhouse", "condo"],
      show: [
        "property_type",
        "sqft",
        "land",
        "listed_since",
        "building_type",
        "storeys",
        "ownership",
        "maintenance",
        "tax",
        "year_built",
        "open_houses",
        "keywords",
        "basement",
        "garages",
        "city",
        "postal_code",
      ],
      hide: [
        "sold_within_days",
        "sold_date",
        "sales_stage",
        "developer_name",
        "builder_name",
        "precon_property",
        "neighbourhood",
        "occupancy_year",
        "has_parking",
        "has_locker",
      ],
      price_options: "price_sale",
      price_label: "Price",
      inventory_kind: "mls",
    },
    rent: {
      property_type_applicable: true,
      supported_property_types: ["detached", "semi", "townhouse", "condo"],
      show: [
        "property_type",
        "sqft",
        "listed_since",
        "building_type",
        "storeys",
        "ownership",
        "maintenance",
        "year_built",
        "open_houses",
        "keywords",
        "basement",
        "garages",
        "city",
        "postal_code",
      ],
      hide: [
        "sold_within_days",
        "sold_date",
        "tax",
        "land",
        "sales_stage",
        "developer_name",
        "builder_name",
        "precon_property",
        "neighbourhood",
        "occupancy_year",
        "has_parking",
        "has_locker",
      ],
      price_options: "price_rent",
      price_label: "Rent",
      inventory_kind: "mls",
    },
    // Every active MLS listing: the filters that apply to both sale and rent
    // (rent's list, which leaves out land and tax). No price filter.
    all: {
      property_type_applicable: true,
      supported_property_types: ["detached", "semi", "townhouse", "condo"],
      show: [
        "property_type",
        "sqft",
        "listed_since",
        "building_type",
        "storeys",
        "ownership",
        "maintenance",
        "year_built",
        "open_houses",
        "keywords",
        "basement",
        "garages",
        "city",
        "postal_code",
      ],
      hide: [
        "sold_within_days",
        "sold_date",
        "tax",
        "land",
        "sales_stage",
        "developer_name",
        "builder_name",
        "precon_property",
        "neighbourhood",
        "occupancy_year",
        "has_parking",
        "has_locker",
      ],
      price_options: "price_sale",
      price_label: "Price",
      inventory_kind: "mls",
    },
    sold: {
      property_type_applicable: true,
      supported_property_types: ["detached", "semi", "townhouse", "condo"],
      show: [
        "property_type",
        "sqft",
        "land",
        "building_type",
        "storeys",
        "ownership",
        "maintenance",
        "tax",
        "year_built",
        "keywords",
        "basement",
        "garages",
        "city",
        "postal_code",
        "sold_within_days",
        "sold_date",
      ],
      hide: [
        "open_houses",
        "listed_since",
        "sales_stage",
        "developer_name",
        "builder_name",
        "precon_property",
        "neighbourhood",
        "occupancy_year",
        "has_parking",
        "has_locker",
      ],
      price_options: "price_sale",
      price_label: "Sold Price",
      inventory_kind: "mls",
    },
    precon: {
      property_type_applicable: true,
      supported_property_types: [...PRECON_HOME_TYPES],
      common_filters: [
        "city",
        "neighbourhood",
        "sales_stage",
        "developer_name",
        "sqft",
        "occupancy_year",
        "ownership",
        "keywords",
      ],
      // The fields of each home type card in the Studio form. "land" is the
      // lot frontage in feet for precon (how projects state lot size).
      property_type_filters: {
        detached: ["land", "garages", "storeys", "basement", "has_parking"],
        semi: ["land", "garages", "storeys", "basement", "has_parking"],
        townhouse: ["land", "garages", "storeys", "basement", "maintenance", "has_parking"],
        freehold_townhouse: ["land", "garages", "storeys", "basement", "maintenance", "has_parking"],
        condo_townhouse: ["land", "garages", "storeys", "basement", "maintenance", "has_parking", "has_locker"],
        stacked_townhouse: ["land", "garages", "storeys", "basement", "maintenance", "has_parking", "has_locker"],
        condo: ["garages", "maintenance", "has_parking", "has_locker"],
      },
      show: [
        "city",
        "neighbourhood",
        "sales_stage",
        "developer_name",
        "sqft",
        "occupancy_year",
        "ownership",
        "keywords",
        "land",
        "garages",
        "storeys",
        "basement",
        "maintenance",
        "has_parking",
        "has_locker",
      ],
      hide: [
        ...MLS_HIDE_FOR_NON_MLS,
        "postal_code",
        "precon_property",
        "builder_name",
      ],
      price_options: "price_sale",
      price_label: "Price",
      inventory_kind: "precon",
    },
    assignment: {
      property_type_applicable: true,
      supported_property_types: [
        "detached",
        "semi",
        "townhouse",
        "condo_townhouse",
        "condo",
        "multiplex",
        "land",
        "commercial",
      ],
      common_filters: [
        "city",
        "postal_code",
        "sqft",
        "builder_name",
        "occupancy_year",
        "precon_property",
        "keywords",
      ],
      property_type_filters: {
        detached: ["storeys", "has_parking"],
        semi: ["storeys", "has_parking"],
        townhouse: ["storeys", "maintenance", "has_parking"],
        condo_townhouse: ["storeys", "maintenance", "has_parking"],
        condo: ["maintenance", "has_parking", "has_locker"],
        multiplex: ["storeys", "has_parking"],
      },
      show: [
        "city",
        "postal_code",
        "sqft",
        "builder_name",
        "occupancy_year",
        "precon_property",
        "keywords",
        "storeys",
        "maintenance",
        "has_parking",
        "has_locker",
      ],
      hide: [
        ...MLS_HIDE_FOR_NON_MLS,
        "land",
        "garages",
        "basement",
        "neighbourhood",
        "sales_stage",
        "developer_name",
        // The assignment form no longer asks for ownership.
        "ownership",
      ],
      price_options: "price_sale",
      price_label: "Asking Price",
      inventory_kind: "assignment",
    },
  },
};

export const TRANSACTION_OPTIONS: ReadonlyArray<{
  value: ListingTransaction;
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "sale", label: "For sale" },
  { value: "rent", label: "For rent" },
  { value: "sold", label: "Sold" },
  { value: "precon", label: "Preconstruction" },
  { value: "assignment", label: "Assignments" },
];

const PROJECT_TRANSACTIONS: ReadonlySet<ListingTransaction> = new Set(["precon", "assignment"]);

/**
 * Transaction choices shown on a results page: pre-construction and
 * assignments have their own pages, so each page offers only its own group.
 */
export function transactionOptionsFor(current: ListingTransaction | undefined) {
  const project = PROJECT_TRANSACTIONS.has(current ?? "sale");
  return TRANSACTION_OPTIONS.filter((option) => PROJECT_TRANSACTIONS.has(option.value) === project);
}

export const SALES_STAGE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = PRECON_SALES_STAGES;

const API_FIELD_TO_SHEET: Record<string, SheetFieldKey | SheetFieldKey[]> = {
  property_type_group: "property_type",
  property_type: "property_type",
  home_type: "property_type",
  building_area_min: "sqft",
  building_area_max: "sqft",
  sqft_min: "sqft",
  sqft_max: "sqft",
  sqft: "sqft",
  area: "sqft",
  building_area: "sqft",
  association_fee: "maintenance",
  sales_stage_exclude: "sales_stage",
  exclude_stage: "sales_stage",
  lot_size_min: "land",
  lot_size_max: "land",
  lot_size: "land",
  land: "land",
  listed_since: "listed_since",
  structure_type: "building_type",
  building_type: "building_type",
  stories_min: "storeys",
  stories_max: "storeys",
  stories: "storeys",
  storeys: "storeys",
  common_interest: "ownership",
  ownership: "ownership",
  ownership_types: "ownership",
  ownership_title: "ownership",
  association_fee_min: "maintenance",
  association_fee_max: "maintenance",
  maintenance_fee_min: "maintenance",
  maintenance_fee_max: "maintenance",
  maintenance_fee: "maintenance",
  maintenance: "maintenance",
  tax_min: "tax",
  tax_max: "tax",
  tax: "tax",
  year_built_min: "year_built",
  year_built_max: "year_built",
  year_built: "year_built",
  events: "open_houses",
  open_house_only: "open_houses",
  open_houses: "open_houses",
  has_open_house: "open_houses",
  has_livestream: "open_houses",
  keywords: "keywords",
  sold_within_days: "sold_within_days",
  sold_from: "sold_date",
  sold_to: "sold_date",
  sold_date: "sold_date",
  basement: "basement",
  garages: "garages",
  garages_min: "garages",
  city: "city",
  cities: "city",
  neighbourhood: "neighbourhood",
  neighbourhoods: "neighbourhood",
  postal_code: "postal_code",
  sales_stage: "sales_stage",
  sales_stages: "sales_stage",
  developer_name: "developer_name",
  developers: "developer_name",
  builder_name: "builder_name",
  builders: "builder_name",
  precon_property: "precon_property",
  occupancy_year_min: "occupancy_year",
  occupancy_year_max: "occupancy_year",
  occupancy_year: "occupancy_year",
  occupancy_years: "occupancy_year",
  has_parking: "has_parking",
  parking: "has_parking",
  has_locker: "has_locker",
  locker: "has_locker",
};

const VALID_SHEET_FIELDS = new Set<string>(ALL_SHEET_FIELDS);

export function mapApiFieldsToSheet(fields: readonly string[]): SheetFieldKey[] {
  const out: SheetFieldKey[] = [];
  const seen = new Set<SheetFieldKey>();
  for (const raw of fields) {
    if (typeof raw !== "string") continue;
    const mapped = API_FIELD_TO_SHEET[raw] ?? (VALID_SHEET_FIELDS.has(raw) ? (raw as SheetFieldKey) : null);
    if (!mapped) continue;
    const keys = Array.isArray(mapped) ? mapped : [mapped];
    for (const key of keys) {
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

export function isHomeTypeKey(value: string): value is HomeTypeKey {
  return (
    value === "detached" ||
    value === "semi" ||
    value === "townhouse" ||
    value === "condo" ||
    value === "freehold_townhouse" ||
    value === "condo_townhouse" ||
    value === "stacked_townhouse" ||
    value === "multiplex" ||
    value === "land" ||
    value === "commercial" ||
    value === "other"
  );
}

export function isPropertyTypeApplicable(
  schema: FilterSchema,
  transaction: ListingTransaction,
): boolean {
  const rules = schema.sheet_visibility_by_transaction[transaction];
  if (typeof rules?.property_type_applicable === "boolean") {
    return rules.property_type_applicable;
  }
  return true;
}

export function supportedPropertyTypesFor(
  schema: FilterSchema,
  transaction: ListingTransaction,
): HomeTypeKey[] {
  const rules = schema.sheet_visibility_by_transaction[transaction];
  if (rules?.supported_property_types?.length) {
    return rules.supported_property_types;
  }
  return [...ALL_HOME_TYPES];
}

/**
 * Sheet fields that only exist for precon / assignment. MLS never renders or
 * sends them, even if a sparse/legacy schema lists them in `show`.
 */
export const NON_MLS_ONLY_FIELDS: ReadonlySet<SheetFieldKey> = new Set<SheetFieldKey>([
  "neighbourhood",
  "builder_name",
  "occupancy_year",
  "sales_stage",
  "developer_name",
  "precon_property",
]);

/**
 * Home types a transaction accepts, or [] when Level 2 is not applicable.
 * Used to drop stale `home_type` values on transaction change.
 */
export function allowedHomeTypes(
  schema: FilterSchema,
  transaction: ListingTransaction,
  homeTypes: readonly string[],
): HomeTypeKey[] {
  if (!isPropertyTypeApplicable(schema, transaction)) return [];
  // "other" is always valid: it holds the listings no listed type fits.
  const supported = new Set<HomeTypeKey>([...supportedPropertyTypesFor(schema, transaction), "other"]);
  return homeTypes.filter(isHomeTypeKey).filter((type) => supported.has(type));
}

/**
 * Visible advanced filters for a transaction + selected home types:
 * - MLS (sale / rent / sold): unchanged from today's `show` / `hide` rules.
 * - Non-MLS (precon / assignment):
 *     `common_filters` UNION intersection(`property_type_filters[t]` for t in homeTypes)
 *     (0 selected = `common_filters` only), then intersected with facet
 *     `available_fields` when present so empty filters never show.
 */
export function visibleFieldsFor(
  schema: FilterSchema,
  transaction: ListingTransaction,
  homeTypes: readonly string[] = [],
  availableFields?: readonly string[] | null,
): Set<SheetFieldKey> {
  const rules =
    schema.sheet_visibility_by_transaction[transaction] ??
    schema.sheet_visibility_by_transaction.sale;

  if (isMlsTransaction(transaction)) {
    const visible = new Set<SheetFieldKey>();
    const base = rules.show?.length ? rules.show : ALL_SHEET_FIELDS;
    for (const field of base) {
      if (!rules.hide?.includes(field)) visible.add(field);
    }
    return visible;
  }

  const visible = new Set<SheetFieldKey>(
    rules.common_filters ?? rules.show ?? [],
  );

  const selected = homeTypes.filter(isHomeTypeKey);
  if (selected.length > 0 && rules.property_type_filters) {
    const sets = selected.map(
      (type) => new Set<SheetFieldKey>(rules.property_type_filters?.[type] ?? []),
    );
    const [first, ...rest] = sets;
    for (const field of first) {
      if (rest.every((set) => set.has(field))) {
        visible.add(field);
      }
    }
  }

  if (Array.isArray(availableFields)) {
    const available = new Set<SheetFieldKey>(mapApiFieldsToSheet(availableFields));
    for (const field of Array.from(visible)) {
      if (!available.has(field)) {
        visible.delete(field);
      }
    }
  }

  return visible;
}

/**
 * Fields a filter panel shows (listings, map, Studio). Same as
 * visibleFieldsFor, plus for MLS:
 * - never precon/assignment-only fields or lot size;
 * - home-type fields (unit floor, storeys, fees, ...) only once a home type
 *   they belong to is picked (lib/search/mlsFilters.ts);
 * - `availableFields` (sheet keys from GET facets?v=2 `visible_fields`)
 *   hides home-type fields with no data for this search.
 */
export function panelVisibleFields(
  schema: FilterSchema,
  transaction: ListingTransaction,
  homeTypes: readonly string[],
  availableFields?: readonly string[] | null,
): Set<SheetFieldKey> {
  if (!isMlsTransaction(transaction)) {
    return visibleFieldsFor(schema, transaction, homeTypes, availableFields);
  }
  const visible = visibleFieldsFor(schema, transaction, homeTypes);
  for (const field of NON_MLS_ONLY_FIELDS) visible.delete(field);
  visible.delete("land");
  const available = Array.isArray(availableFields) ? new Set(availableFields) : null;
  for (const key of Object.keys(MLS_TYPE_FIELDS) as SheetFieldKey[]) {
    const keep = mlsFieldApplies(key, homeTypes) && (!available || available.has(key));
    if (keep) visible.add(key);
    else visible.delete(key);
  }
  return visible;
}

export function isMlsTransaction(transaction: ListingTransaction): boolean {
  return transaction === "all" || transaction === "sale" || transaction === "rent" || transaction === "sold";
}

/**
 * False for "all": sale prices and monthly rents can't share one price range,
 * so the price filter (and price sorting) is offered only once For sale or
 * For rent is chosen.
 */
export function hasPriceFilter(transaction: ListingTransaction): boolean {
  return transaction !== "all";
}

export function priceOptionsKeyForTransaction(
  schema: FilterSchema,
  transaction: ListingTransaction,
): string {
  const rules = schema.sheet_visibility_by_transaction[transaction];
  if (rules?.price_options) return rules.price_options;
  return transaction === "rent" ? "price_rent" : "price_sale";
}

export function priceOptionsForTransaction(
  schema: FilterSchema,
  transaction: ListingTransaction,
): FilterSchemaPriceOption[] {
  const key = priceOptionsKeyForTransaction(schema, transaction);
  if (key === "price_rent") return schema.option_sets.price_rent;
  return schema.option_sets.price_sale;
}

export function priceLabelForTransaction(
  schema: FilterSchema,
  transaction: ListingTransaction,
): string {
  return (
    schema.sheet_visibility_by_transaction[transaction]?.price_label ??
    (transaction === "rent"
      ? "Rent"
      : transaction === "sold"
        ? "Sold Price"
        : transaction === "assignment"
          ? "Asking Price"
          : "Price")
  );
}

export function isPriceAllowed(
  schema: FilterSchema,
  transaction: ListingTransaction,
  value: number | undefined,
): boolean {
  if (value == null || !Number.isFinite(value) || value <= 0) return true;
  if (!hasPriceFilter(transaction)) return false;
  const options = priceOptionsForTransaction(schema, transaction);
  if (options.length === 0) return true;
  if (options.some((option) => option.value === value)) return true;
  // Custom typed amounts are OK inside the preset band (sale ↔ rent switch
  // still clears e.g. $800k when moving to rent).
  const min = Math.min(...options.map((option) => option.value));
  const max = Math.max(...options.map((option) => option.value));
  return value >= min / 2 && value <= max * 2;
}

export function isSheetFieldVisible(
  schema: FilterSchema,
  transaction: ListingTransaction,
  field: SheetFieldKey,
): boolean {
  const rules =
    schema.sheet_visibility_by_transaction[transaction] ??
    schema.sheet_visibility_by_transaction.sale;
  if (rules.hide?.includes(field)) return false;
  if (rules.show?.length) return rules.show.includes(field);
  return true;
}

/** Sheet fields that should be cleared when switching into `transaction`. */
export function hiddenSheetFieldsForTransaction(
  schema: FilterSchema,
  transaction: ListingTransaction,
): SheetFieldKey[] {
  const rules =
    schema.sheet_visibility_by_transaction[transaction] ??
    schema.sheet_visibility_by_transaction.sale;
  if (rules.hide?.length) return rules.hide;
  return ALL_SHEET_FIELDS.filter(
    (field) => !isSheetFieldVisible(schema, transaction, field),
  );
}

function asPriceOptions(raw: unknown): FilterSchemaPriceOption[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: FilterSchemaPriceOption[] = [];
  for (const item of raw) {
    if (typeof item === "number" && Number.isFinite(item) && item > 0) {
      out.push({
        value: item,
        label: item >= 1000 ? `$${item.toLocaleString("en-CA")}` : `$${item}`,
      });
      continue;
    }
    if (item && typeof item === "object") {
      const value = Number(
        (item as { value?: unknown; min?: unknown }).value ??
          (item as { min?: unknown }).min,
      );
      const label = (item as { label?: unknown }).label;
      if (!Number.isFinite(value) || value <= 0) continue;
      out.push({
        value,
        label:
          typeof label === "string" && label.trim()
            ? label.trim()
            : `$${value.toLocaleString("en-CA")}`,
      });
    }
  }
  return out.length ? out : null;
}

function asNumberList(raw: unknown, fallback: number[]): number[] {
  if (!Array.isArray(raw)) return fallback;
  const nums = raw
    .map((item) => Number(item))
    .filter((n) => Number.isFinite(n) && n > 0);
  return nums.length ? nums : fallback;
}

function asStringList(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      out.push(item.trim());
    } else if (item && typeof item === "object") {
      const value = (item as { value?: unknown; label?: unknown }).value ??
        (item as { label?: unknown }).label;
      if (typeof value === "string" && value.trim()) out.push(value.trim());
    }
  }
  return out.length ? out : fallback;
}

function asSelectOptions(
  raw: unknown,
  fallback: FilterSchemaSelectOption[],
): FilterSchemaSelectOption[] {
  if (!Array.isArray(raw)) return fallback;
  const out: FilterSchemaSelectOption[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      const value = item.trim();
      out.push({ value, label: value.charAt(0).toUpperCase() + value.slice(1) });
    } else if (item && typeof item === "object") {
      const value = (item as { value?: unknown }).value;
      const label = (item as { label?: unknown }).label;
      if (typeof value !== "string" || !value.trim()) continue;
      out.push({
        value: value.trim(),
        label:
          typeof label === "string" && label.trim()
            ? label.trim()
            : value.trim(),
      });
    }
  }
  return out.length ? out : fallback;
}

function asHomeTypeList(
  raw: unknown,
  fallback: HomeTypeKey[] | undefined,
): HomeTypeKey[] | undefined {
  if (!Array.isArray(raw)) return fallback;
  const out = raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().toLowerCase())
    .filter(isHomeTypeKey);
  return out.length ? Array.from(new Set(out)) : fallback;
}

function asPropertyTypeFilterMap(
  raw: unknown,
  fallback: PropertyTypeFilterMap | undefined,
): PropertyTypeFilterMap | undefined {
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Record<string, unknown>;
  const out: PropertyTypeFilterMap = {};
  let hasAny = false;
  for (const key of ALL_HOME_TYPES) {
    const val = obj[key];
    if (Array.isArray(val)) {
      out[key] = mapApiFieldsToSheet(
        val.filter((item): item is string => typeof item === "string"),
      );
      hasAny = true;
    }
  }
  return hasAny ? out : fallback;
}

function asAdvancedPanel(raw: unknown): FilterSchema["advanced_panel"] {
  if (!raw || typeof raw !== "object") return undefined;
  const panel = raw as { title?: unknown; sections?: unknown };
  if (!Array.isArray(panel.sections)) return undefined;
  const sections: AdvancedPanelSection[] = [];
  for (const sec of panel.sections) {
    if (!sec || typeof sec !== "object") continue;
    const s = sec as { id?: unknown; label?: unknown; fields?: unknown };
    if (typeof s.id !== "string" || !Array.isArray(s.fields)) continue;
    const fields: AdvancedPanelField[] = [];
    for (const fld of s.fields) {
      if (!fld || typeof fld !== "object") continue;
      const f = fld as {
        id?: unknown;
        type?: unknown;
        param?: unknown;
        label?: unknown;
        visible_when?: unknown;
      };
      if (typeof f.id !== "string") continue;
      let visible_when: AdvancedPanelField["visible_when"];
      if (f.visible_when && typeof f.visible_when === "object") {
        const vw = (f.visible_when as { transaction_type?: unknown }).transaction_type;
        if (typeof vw === "string") {
          visible_when = { transaction_type: vw as ListingTransaction };
        } else if (Array.isArray(vw)) {
          visible_when = {
            transaction_type: vw.filter(
              (item): item is ListingTransaction => typeof item === "string",
            ),
          };
        }
      }
      fields.push({
        id: f.id,
        type: typeof f.type === "string" ? f.type : undefined,
        param: typeof f.param === "string" ? f.param : undefined,
        label: typeof f.label === "string" ? f.label : undefined,
        visible_when,
      });
    }
    sections.push({
      id: s.id,
      label: typeof s.label === "string" ? s.label : undefined,
      fields,
    });
  }
  return {
    title: typeof panel.title === "string" ? panel.title : undefined,
    sections,
  };
}

/**
 * When `unionShowWithFallback` is true (MLS sale/rent/sold), union API `show`
 * with FE defaults so a sparse backend list cannot hide core sheet fields.
 * Non-MLS transactions use the API/default v4 lists as-is.
 */
function asVisibility(
  raw: unknown,
  fallback: TransactionSheetVisibility,
  unionShowWithFallback: boolean,
): TransactionSheetVisibility {
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Record<string, unknown>;
  const apiShow = Array.isArray(obj.show)
    ? mapApiFieldsToSheet(
        obj.show.filter((item): item is string => typeof item === "string"),
      )
    : null;
  const show = apiShow
    ? unionShowWithFallback
      ? Array.from(new Set([...(fallback.show ?? []), ...apiShow]))
      : apiShow
    : fallback.show;
  const hide = Array.isArray(obj.hide)
    ? mapApiFieldsToSheet(
        obj.hide.filter((item): item is string => typeof item === "string"),
      )
    : fallback.hide;
  const common_filters = Array.isArray(obj.common_filters)
    ? mapApiFieldsToSheet(
        obj.common_filters.filter(
          (item): item is string => typeof item === "string",
        ),
      )
    : fallback.common_filters;
  const property_type_filters = asPropertyTypeFilterMap(
    obj.property_type_filters,
    fallback.property_type_filters,
  );
  const property_type_applicable =
    typeof obj.property_type_applicable === "boolean"
      ? obj.property_type_applicable
      : fallback.property_type_applicable;
  const supported_property_types = asHomeTypeList(
    obj.supported_property_types,
    fallback.supported_property_types,
  );
  const price_options =
    typeof obj.price_options === "string"
      ? obj.price_options
      : fallback.price_options;
  const price_label =
    typeof obj.price_label === "string"
      ? obj.price_label
      : fallback.price_label;
  const inventory_kind =
    typeof obj.inventory_kind === "string"
      ? obj.inventory_kind
      : fallback.inventory_kind;
  return {
    property_type_applicable,
    common_filters,
    property_type_filters,
    supported_property_types,
    show,
    hide,
    price_options,
    price_label,
    inventory_kind,
  };
}

function readPrimaryPriceOptionsByTransaction(
  raw: unknown,
): Partial<Record<ListingTransaction, string>> {
  if (!raw || typeof raw !== "object") return {};
  const primary = (raw as { primary_bar?: unknown }).primary_bar;
  if (!Array.isArray(primary)) return {};
  const priceMin = primary.find(
    (item) =>
      item &&
      typeof item === "object" &&
      (item as { id?: unknown }).id === "price_min",
  ) as { options_by_transaction?: Record<string, string> } | undefined;
  const map = priceMin?.options_by_transaction;
  if (!map || typeof map !== "object") return {};
  const out: Partial<Record<ListingTransaction, string>> = {};
  for (const key of ["all", "sale", "rent", "sold", "precon", "assignment"] as ListingTransaction[]) {
    if (typeof map[key] === "string") out[key] = map[key];
  }
  return out;
}

/** Merge a live schema payload onto defaults. */
export function normalizeFilterSchema(raw: unknown): FilterSchema {
  if (!raw || typeof raw !== "object") return DEFAULT_FILTER_SCHEMA;
  const optionSets = (raw as { option_sets?: unknown }).option_sets;
  const visibility = (raw as { sheet_visibility_by_transaction?: unknown })
    .sheet_visibility_by_transaction;
  const sets =
    optionSets && typeof optionSets === "object"
      ? (optionSets as Record<string, unknown>)
      : {};
  const vis =
    visibility && typeof visibility === "object"
      ? (visibility as Record<string, unknown>)
      : {};

  const uiRaw = (raw as { ui?: unknown }).ui;
  const uiObj =
    uiRaw && typeof uiRaw === "object" ? (uiRaw as Record<string, unknown>) : null;
  const versionRaw = (raw as { version?: unknown }).version;
  const version =
    typeof versionRaw === "number" && Number.isFinite(versionRaw)
      ? versionRaw
      : DEFAULT_FILTER_SCHEMA.version;

  const priceByTxn = readPrimaryPriceOptionsByTransaction(raw);

  const withPriceKey = (
    rules: TransactionSheetVisibility,
    txn: ListingTransaction,
  ): TransactionSheetVisibility => ({
    ...rules,
    price_options: priceByTxn[txn] ?? rules.price_options,
  });

  return {
    version,
    option_sets: {
      price_sale:
        asPriceOptions(sets.price_sale) ?? DEFAULT_FILTER_SCHEMA.option_sets.price_sale,
      price_rent:
        asPriceOptions(sets.price_rent) ?? DEFAULT_FILTER_SCHEMA.option_sets.price_rent,
      bedrooms: asNumberList(
        sets.bedrooms,
        DEFAULT_FILTER_SCHEMA.option_sets.bedrooms,
      ),
      bathrooms: asNumberList(
        sets.bathrooms,
        DEFAULT_FILTER_SCHEMA.option_sets.bathrooms,
      ),
      sold_within_days: asNumberList(
        sets.sold_within_days,
        DEFAULT_FILTER_SCHEMA.option_sets.sold_within_days,
      ),
      assignment_property_types: asStringList(
        sets.assignment_property_types,
        DEFAULT_FILTER_SCHEMA.option_sets.assignment_property_types,
      ),
      assignment_ownership_titles: asStringList(
        sets.assignment_ownership_titles,
        DEFAULT_FILTER_SCHEMA.option_sets.assignment_ownership_titles,
      ),
      precon_ownership_titles: asStringList(
        sets.precon_ownership_titles,
        DEFAULT_FILTER_SCHEMA.option_sets.precon_ownership_titles,
      ),
      precon_basement: asSelectOptions(
        sets.precon_basement,
        DEFAULT_FILTER_SCHEMA.option_sets.precon_basement,
      ),
      occupancy_years: asNumberList(
        sets.occupancy_years,
        DEFAULT_FILTER_SCHEMA.option_sets.occupancy_years,
      ),
    },
    advanced_panel: asAdvancedPanel(
      (raw as { advanced_panel?: unknown }).advanced_panel,
    ),
    ui: {
      sold_login_required:
        typeof uiObj?.sold_login_required === "boolean"
          ? uiObj.sold_login_required
          : DEFAULT_FILTER_SCHEMA.ui?.sold_login_required,
    },
    sheet_visibility_by_transaction: {
      // "all" follows the live rent rules (fields valid for sale and rent)
      // unless the API sends its own.
      all: vis.all
        ? asVisibility(vis.all, DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction.all, true)
        : {
            ...asVisibility(vis.rent, DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction.rent, true),
            price_options: "price_sale",
            price_label: "Price",
          },
      sale: withPriceKey(
        asVisibility(
          vis.sale,
          DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction.sale,
          true,
        ),
        "sale",
      ),
      rent: withPriceKey(
        asVisibility(
          vis.rent,
          DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction.rent,
          true,
        ),
        "rent",
      ),
      sold: withPriceKey(
        asVisibility(
          vis.sold,
          DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction.sold,
          true,
        ),
        "sold",
      ),
      precon: withPriceKey(
        asVisibility(
          vis.precon,
          DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction.precon,
          false,
        ),
        "precon",
      ),
      assignment: withPriceKey(
        asVisibility(
          vis.assignment,
          DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction.assignment,
          false,
        ),
        "assignment",
      ),
    },
  };
}
