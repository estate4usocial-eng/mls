/**
 * Listings filter schema — option sets + which sheet fields show per
 * transaction_type. Prefer GET /api/mls/properties/filter-schema/ (v2+);
 * fall back to these defaults when the endpoint is missing or still on v1.
 */

import type { ListingTransaction } from "@/lib/types/domain";

export type FilterSchemaPriceOption = { value: number; label: string };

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
  | "basement"
  | "garages"
  | "city"
  | "postal_code"
  | "sales_stage"
  | "developer_name"
  | "precon_property";

export type TransactionSheetVisibility = {
  show?: SheetFieldKey[];
  hide?: SheetFieldKey[];
  price_options?: "price_sale" | "price_rent" | string;
  price_label?: string;
  inventory_kind?: "mls" | "precon" | "assignment" | string;
};

export interface FilterSchema {
  version?: number;
  option_sets: {
    price_sale: FilterSchemaPriceOption[];
    price_rent: FilterSchemaPriceOption[];
    bedrooms: number[];
    bathrooms: number[];
    sold_within_days: number[];
  };
  sheet_visibility_by_transaction: Record<
    ListingTransaction,
    TransactionSheetVisibility
  >;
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

const MLS_HIDE_FOR_NON_MLS: SheetFieldKey[] = [
  "land",
  "listed_since",
  "building_type",
  "storeys",
  "ownership",
  "maintenance",
  "tax",
  "year_built",
  "open_houses",
  "sold_within_days",
  "basement",
  "garages",
  "postal_code",
];

export const DEFAULT_FILTER_SCHEMA: FilterSchema = {
  version: 2,
  option_sets: {
    price_sale: DEFAULT_PRICE_SALE,
    price_rent: DEFAULT_PRICE_RENT,
    bedrooms: [1, 2, 3, 4, 5],
    bathrooms: [1, 2, 3, 4],
    sold_within_days: [7, 30, 90, 180, 365],
  },
  ui: {
    sold_login_required: true,
  },
  sheet_visibility_by_transaction: {
    sale: {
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
      hide: ["sold_within_days", "sales_stage", "developer_name", "precon_property"],
      price_options: "price_sale",
      price_label: "Price",
      inventory_kind: "mls",
    },
    rent: {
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
        "tax",
        "land",
        "sales_stage",
        "developer_name",
        "precon_property",
      ],
      price_options: "price_rent",
      price_label: "Rent",
      inventory_kind: "mls",
    },
    sold: {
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
      ],
      hide: [
        "open_houses",
        "listed_since",
        "sales_stage",
        "developer_name",
        "precon_property",
      ],
      price_options: "price_sale",
      price_label: "Sold Price",
      inventory_kind: "mls",
    },
    precon: {
      show: ["sqft", "sales_stage", "developer_name", "keywords", "city"],
      hide: [
        ...MLS_HIDE_FOR_NON_MLS,
        "property_type",
        "precon_property",
      ],
      price_options: "price_sale",
      price_label: "Price",
      inventory_kind: "precon",
    },
    assignment: {
      show: ["property_type", "precon_property", "keywords", "city"],
      hide: [
        ...MLS_HIDE_FOR_NON_MLS.filter((key) => key !== "postal_code"),
        "sqft",
        "sales_stage",
        "developer_name",
        "postal_code",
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
  { value: "sale", label: "For sale" },
  { value: "rent", label: "For rent" },
  { value: "sold", label: "Sold" },
  { value: "precon", label: "Preconstruction" },
  { value: "assignment", label: "Assignments" },
];

export const SALES_STAGE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "coming_soon", label: "Coming Soon" },
  { value: "vip_release", label: "VIP Release" },
  { value: "now_selling", label: "Now Selling" },
  { value: "sold_out", label: "Sold Out" },
];

const API_FIELD_TO_SHEET: Record<string, SheetFieldKey | SheetFieldKey[]> = {
  property_type_group: "property_type",
  property_type: "property_type",
  building_area_min: "sqft",
  building_area_max: "sqft",
  lot_size_min: "land",
  lot_size_max: "land",
  listed_since: "listed_since",
  structure_type: "building_type",
  stories_min: "storeys",
  stories_max: "storeys",
  common_interest: "ownership",
  association_fee_min: "maintenance",
  association_fee_max: "maintenance",
  tax_min: "tax",
  tax_max: "tax",
  year_built_min: "year_built",
  year_built_max: "year_built",
  events: "open_houses",
  open_house_only: "open_houses",
  keywords: "keywords",
  sold_within_days: "sold_within_days",
  basement: "basement",
  garages: "garages",
  city: "city",
  postal_code: "postal_code",
  sales_stage: "sales_stage",
  developer_name: "developer_name",
  precon_property: "precon_property",
};

function mapApiFieldsToSheet(fields: string[]): SheetFieldKey[] {
  const out: SheetFieldKey[] = [];
  const seen = new Set<SheetFieldKey>();
  for (const raw of fields) {
    if (typeof raw !== "string") continue;
    const mapped = API_FIELD_TO_SHEET[raw] ?? (raw as SheetFieldKey);
    const keys = Array.isArray(mapped) ? mapped : [mapped];
    for (const key of keys) {
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

export function isMlsTransaction(transaction: ListingTransaction): boolean {
  return transaction === "sale" || transaction === "rent" || transaction === "sold";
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
  const all: SheetFieldKey[] = [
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
    "basement",
    "garages",
    "city",
    "postal_code",
    "sales_stage",
    "developer_name",
    "precon_property",
  ];
  return all.filter((field) => !isSheetFieldVisible(schema, transaction, field));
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

/**
 * When `unionShowWithFallback` is true (MLS sale/rent/sold), union API `show`
 * with FE defaults so a sparse backend list cannot hide core sheet fields.
 * Non-MLS transactions use the API/default show list as-is.
 */
function asVisibility(
  raw: unknown,
  fallback: TransactionSheetVisibility,
  unionShowWithFallback: boolean,
): TransactionSheetVisibility {
  if (!raw || typeof raw !== "object") return fallback;
  const apiShow = Array.isArray((raw as { show?: unknown }).show)
    ? mapApiFieldsToSheet(
        (raw as { show: unknown[] }).show.filter(
          (item): item is string => typeof item === "string",
        ),
      )
    : null;
  const show = apiShow
    ? unionShowWithFallback
      ? Array.from(new Set([...(fallback.show ?? []), ...apiShow]))
      : apiShow
    : fallback.show;
  const hide = Array.isArray((raw as { hide?: unknown }).hide)
    ? mapApiFieldsToSheet(
        (raw as { hide: unknown[] }).hide.filter(
          (item): item is string => typeof item === "string",
        ),
      )
    : fallback.hide;
  const price_options =
    typeof (raw as { price_options?: unknown }).price_options === "string"
      ? String((raw as { price_options: string }).price_options)
      : fallback.price_options;
  const price_label =
    typeof (raw as { price_label?: unknown }).price_label === "string"
      ? String((raw as { price_label: string }).price_label)
      : fallback.price_label;
  const inventory_kind =
    typeof (raw as { inventory_kind?: unknown }).inventory_kind === "string"
      ? String((raw as { inventory_kind: string }).inventory_kind)
      : fallback.inventory_kind;
  return { show, hide, price_options, price_label, inventory_kind };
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
  for (const key of ["sale", "rent", "sold", "precon", "assignment"] as ListingTransaction[]) {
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
    },
    ui: {
      sold_login_required:
        typeof uiObj?.sold_login_required === "boolean"
          ? uiObj.sold_login_required
          : DEFAULT_FILTER_SCHEMA.ui?.sold_login_required,
    },
    sheet_visibility_by_transaction: {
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
