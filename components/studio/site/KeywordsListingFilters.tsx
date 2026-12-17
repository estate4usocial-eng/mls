"use client";

/**
 * Filter-search controls for Studio keyword pages — mirrors the public
 * listings filter sheet (transaction-aware visibility + option sets).
 */

import { useState, type ReactNode } from "react";
import { FilterGroups } from "@/components/search/FilterGroups";
import { AreaCityFields } from "@/components/search/filterPanel/AreaCityFields";
import { useTransactionFacets } from "@/components/search/filterPanel/FilterPanel";
import { areaByKey, citiesLabel, splitCities } from "@/lib/constants/areas";
import { KeywordPicker, splitKeywords } from "@/components/search/KeywordPicker";
import { TextControl } from "@/components/studio/site/fields";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { ChipToggle } from "@/components/ui/Field";
import { MultiChipField } from "@/components/search/MultiChipField";
import { getFilterSchema } from "@/lib/api/properties";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { parseBasements } from "@/lib/search/basement";
import {
  LOT_ACRE_OPTIONS,
  MLS_HOME_TYPES,
  MLS_NON_HOME_TYPES,
  UNIT_FLOOR_OPTIONS,
  UNIT_OPTIONS,
} from "@/lib/search/mlsFilters";
import { HOME_TYPE_TO_UI } from "@/lib/search/panelDraft";
import { formatCuratedPostal } from "@/lib/seo/curatedPages";
import {
  DEFAULT_FILTER_SCHEMA,
  TRANSACTION_OPTIONS,
  isPriceAllowed,
  SALES_STAGE_OPTIONS,
  allowedHomeTypes,
  isMlsTransaction,
  isPropertyTypeApplicable,
  panelVisibleFields,
  priceOptionsForTransaction,
  supportedPropertyTypesFor,
  type FilterSchema,
  type SheetFieldKey,
} from "@/lib/search/filterSchema";
import {
  EVENT_OPTIONS,
  summarizeFilterField,
  type FilterSummaryValues,
} from "@/lib/search/filterGroups";
import {
  BASEMENT_OPTIONS,
  BUILDING_OPTIONS,
  FLOOR_OPTIONS,
  GARAGE_OPTIONS,
  OWNERSHIP_OPTIONS,
  PROPERTY_AGE_OPTIONS,
  matchPropertyAgePreset,
  propertyAgeToYears,
  type PropertyAgeId,
} from "@/lib/search/listingFilterOptions";
import {
  type ListingQuery,
  type ListingTransaction,
} from "@/lib/types/domain";
import type { FieldErrors } from "@/lib/site/validate";
import { parsePostalList } from "@/lib/utils/postal";


const UI_TO_HOME_TYPE: Record<string, string> = {
  Detached: "detached",
  "Semi-Detached": "semi",
  Townhome: "townhouse",
  Condo: "condo",
};


/** Detail fields the Studio editor offers — the same set as the listings sheet. */
const STUDIO_FIELDS: readonly SheetFieldKey[] = [
  "city",
  "neighbourhood",
  "postal_code",
  "sqft",
  "land",
  "garages",
  "storeys",
  "basement",
  "year_built",
  "building_type",
  "ownership",
  "maintenance",
  "has_parking",
  "has_locker",
  "sales_stage",
  "occupancy_year",
  "developer_name",
  "builder_name",
  "precon_property",
  "listed_since",
  "sold_within_days",
  "sold_date",
  "unit_floor",
  "units",
  "lot_acres",
  "open_houses",
  "keywords",
];

/** Query keys each field writes — cleared when the field stops applying. */
const FIELD_QUERY_KEYS: Partial<Record<SheetFieldKey, ReadonlyArray<keyof ListingQuery>>> = {
  city: ["city", "area"],
  neighbourhood: ["neighbourhood"],
  postal_code: ["postalCodes"],
  sqft: ["sqftMin", "sqftMax"],
  land: ["lotSizeMin", "lotSizeMax"],
  garages: ["garagesMin"],
  storeys: ["storiesMin", "storiesMax"],
  basement: ["basement"],
  year_built: ["yearBuiltMin", "yearBuiltMax"],
  building_type: ["buildingType"],
  ownership: ["ownership"],
  maintenance: ["feeMin", "feeMax"],
  has_parking: ["hasParking"],
  has_locker: ["hasLocker"],
  sales_stage: ["salesStage"],
  occupancy_year: ["occupancyYearMin", "occupancyYearMax"],
  developer_name: ["developerName"],
  builder_name: ["builderName"],
  precon_property: ["preconPropertyId"],
  listed_since: ["listedSince"],
  sold_within_days: ["soldWithinDays"],
  sold_date: ["soldFrom", "soldTo"],
  unit_floor: ["unitFloors"],
  units: ["units"],
  lot_acres: ["lotAcres"],
  open_houses: ["openHouse", "livestream"],
  keywords: ["keywords"],
};

/** Home-type chips the public sheet offers for this transaction, in its order. */
function homeTypeOptionsFor(schema: FilterSchema, transaction: ListingTransaction): readonly string[] {
  return isMlsTransaction(transaction)
    ? [...MLS_HOME_TYPES, ...MLS_NON_HOME_TYPES]
    : supportedPropertyTypesFor(schema, transaction);
}

/** Picked home types that still apply to the transaction (MLS keeps its full list). */
function studioHomeTypes(
  schema: FilterSchema,
  transaction: ListingTransaction,
  homeTypes: readonly string[],
): string[] {
  if (!isMlsTransaction(transaction)) return allowedHomeTypes(schema, transaction, homeTypes);
  const offered = new Set(homeTypeOptionsFor(schema, transaction));
  return homeTypes.filter((type) => offered.has(type));
}

function basementOptionsFor(
  schema: FilterSchema,
  transaction: ListingTransaction,
): ReadonlyArray<{ value: string; label: string }> {
  return isMlsTransaction(transaction) ? BASEMENT_OPTIONS : schema.option_sets.precon_basement;
}

function ownershipOptionsFor(schema: FilterSchema, transaction: ListingTransaction): readonly string[] {
  if (transaction === "assignment") return schema.option_sets.assignment_ownership_titles;
  if (transaction === "precon") return schema.option_sets.precon_ownership_titles;
  return OWNERSHIP_OPTIONS;
}

function visibleStudioFields(
  schema: FilterSchema,
  transaction: ListingTransaction,
  homeTypes: readonly string[],
): SheetFieldKey[] {
  const visible = panelVisibleFields(
    schema,
    transaction,
    studioHomeTypes(schema, transaction, homeTypes),
  );
  return STUDIO_FIELDS.filter(
    (field) => visible.has(field) && !(field === "open_houses" && transaction === "sold"),
  );
}

/**
 * Patch that clears every value the next transaction + home types no longer
 * show (and option values the new transaction does not offer), so a saved
 * keyword page never carries hidden filters.
 */
function clearHiddenPatch(
  schema: FilterSchema,
  query: Partial<ListingQuery>,
  transaction: ListingTransaction,
  homeTypes: readonly string[],
): Partial<ListingQuery> {
  const visible = new Set(visibleStudioFields(schema, transaction, homeTypes));
  const patch: Partial<Record<keyof ListingQuery, undefined>> = {};
  for (const field of STUDIO_FIELDS) {
    if (visible.has(field)) continue;
    for (const key of FIELD_QUERY_KEYS[field] ?? []) patch[key] = undefined;
  }
  if (query.basement?.length) {
    // Drop kinds the new transaction doesn't offer (e.g. "apartment" on precon).
    const allowed = new Set(basementOptionsFor(schema, transaction).map((option) => option.value));
    const kept = query.basement.filter((kind) => allowed.has(kind));
    if (kept.length !== query.basement.length) {
      (patch as Partial<ListingQuery>).basement = kept.length ? kept : undefined;
    }
  }
  if (query.ownership && !ownershipOptionsFor(schema, transaction).includes(query.ownership)) {
    patch.ownership = undefined;
  }
  return patch as Partial<ListingQuery>;
}

/** Validation error key (after the prefix) to the field whose group must open. */
const ERROR_KEY_TO_FIELD: Record<string, SheetFieldKey> = {
  city: "city",
  area: "city",
  postalCodes: "postal_code",
  sqftMin: "sqft",
  sqftMax: "sqft",
  basement: "basement",
  yearBuiltMin: "year_built",
  yearBuiltMax: "year_built",
  feeMin: "maintenance",
  feeMax: "maintenance",
  garagesMin: "garages",
  storiesMin: "storeys",
  storiesMax: "storeys",
  lotSizeMin: "land",
  lotSizeMax: "land",
  occupancyYearMin: "occupancy_year",
  occupancyYearMax: "occupancy_year",
  preconPropertyId: "precon_property",
  keywords: "keywords",
  soldWithinDays: "sold_within_days",
  listedSince: "listed_since",
  soldFrom: "sold_date",
  soldTo: "sold_date",
  unitFloors: "unit_floor",
  units: "units",
  lotAcres: "lot_acres",
  buildingType: "building_type",
  ownership: "ownership",
};

function positiveOrUndefined(value: string): number | undefined {
  const digits = value.replace(/\D/g, "");
  if (!digits) return undefined;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function resolveHomeTypes(query: Partial<ListingQuery>): string[] {
  if (query.homeTypes?.length) return query.homeTypes;
  if (query.type && UI_TO_HOME_TYPE[query.type]) return [UI_TO_HOME_TYPE[query.type]];
  return [];
}

function ChipField({
  label,
  value,
  options,
  suffix = "",
  isDisabled,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly number[];
  suffix?: string;
  isDisabled?: (option: number) => boolean;
  onChange: (next: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="block text-caption text-ink-muted">{label}</span>
      <div className="flex flex-wrap gap-2">
        <ChipToggle active={!value} onClick={() => onChange("")}>
          Any
        </ChipToggle>
        {options.map((option) => (
          <ChipToggle
            key={option}
            active={value === String(option)}
            onClick={() => {
              if (isDisabled?.(option)) return;
              onChange(value === String(option) ? "" : String(option));
            }}
            className={
              isDisabled?.(option)
                ? "cursor-not-allowed opacity-50 hover:border-line hover:text-ink-muted"
                : undefined
            }
          >
            {option}
            {suffix}
          </ChipToggle>
        ))}
      </div>
    </div>
  );
}

export function KeywordsListingFilters({
  query,
  errors,
  errorPrefix,
  onChange,
}: {
  query: Partial<ListingQuery>;
  errors: FieldErrors;
  errorPrefix: string;
  onChange: (patch: Partial<ListingQuery>) => void;
}) {
  // The live schema the public filter sheet uses, so Studio offers exactly the
  // filters (and option sets) the site does.
  const { data: schema = DEFAULT_FILTER_SCHEMA } = useMlsQuery<FilterSchema>(
    ["listings", "filter-schema"],
    () => getFilterSchema(),
    DEFAULT_FILTER_SCHEMA,
  );
  const transaction: ListingTransaction = query.transaction ?? "sale";
  const isRent = transaction === "rent";

  const priceOptions = priceOptionsForTransaction(schema, transaction);
  const bedOptions = schema.option_sets.bedrooms;
  const bathOptions = schema.option_sets.bathrooms;
  const homeTypes = resolveHomeTypes(query);
  const floorsMinNum = query.storiesMin ?? null;
  const floorsMaxNum = query.storiesMax ?? null;
  const age = matchPropertyAgePreset(query.yearBuiltMin, query.yearBuiltMax);
  // Which control owns the years, so a typed range equal to a preset
  // (e.g. 2021 → 0-5) doesn't flip to the age dropdown mid-typing.
  const [yearMode, setYearMode] = useState<"age" | "range">(age ? "age" : "range");
  const ageActive = yearMode === "age" && age !== null;
  const eventValue = query.livestream ? "livestream" : query.openHouse ? "openHouse" : "";

  function setTransaction(next: ListingTransaction) {
    if (next === transaction) return;
    const keepMin = isPriceAllowed(schema, next, query.priceMin);
    const keepMax = isPriceAllowed(schema, next, query.priceMax);
    const nextHomeTypes = studioHomeTypes(schema, next, homeTypes);
    onChange({
      ...clearHiddenPatch(schema, query, next, nextHomeTypes),
      transaction: next,
      homeTypes: nextHomeTypes.length ? nextHomeTypes : undefined,
      type: undefined,
      priceMin: keepMin ? query.priceMin : undefined,
      priceMax: keepMax ? query.priceMax : undefined,
      status: next === "sold" ? "Sold" : "Active",
      openHouse: next === "sold" ? undefined : query.openHouse,
      livestream: next === "sold" ? undefined : query.livestream,
    });
  }

  function toggleHomeType(backendValue: string) {
    const next = homeTypes.includes(backendValue)
      ? homeTypes.filter((value) => value !== backendValue)
      : [...homeTypes, backendValue];
    onChange({
      ...clearHiddenPatch(schema, query, transaction, next),
      homeTypes: next.length ? next : undefined,
      type: undefined,
    });
  }

  // Schema-driven, same as the public listings sheet: transaction + home types.
  const fields = visibleStudioFields(schema, transaction, homeTypes);
  const basementOptions = basementOptionsFor(schema, transaction);
  const ownershipOptions = ownershipOptionsFor(schema, transaction);
  const occupancyYears = schema.option_sets.occupancy_years;
  // Pre-con / assignment city counts, as the public sheet shows them (null for MLS).
  const cityFacets = useTransactionFacets(transaction)?.cities ?? null;

  const errorFields = new Set<SheetFieldKey>(
    Object.entries(ERROR_KEY_TO_FIELD)
      .filter(([key]) => Boolean(errors[`${errorPrefix}.${key}`]))
      .map(([, field]) => field),
  );

  const renderField = (field: SheetFieldKey): ReactNode => {
    switch (field) {
      case "city":
        // Region, then any number of cities — the public sheet's own control.
        return (
          <div>
            <AreaCityFields
              area={query.area ?? ""}
              city={query.city ?? ""}
              transaction={transaction}
              cityFacets={cityFacets}
              onChange={({ area, city }) =>
                onChange({ area: area || undefined, city: city.trim() || undefined })
              }
            />
            {errors[`${errorPrefix}.city`] || errors[`${errorPrefix}.area`] ? (
              <span className="mt-1 block text-caption text-red-700">
                {errors[`${errorPrefix}.city`] || errors[`${errorPrefix}.area`]}
              </span>
            ) : null}
          </div>
        );
      case "postal_code":
        return (
          <TextControl
            label="Postal code"
            value={formatCuratedPostal(query.postalCodes)}
            max={120}
            hint="L7A or L7A 3K9 — separate several with commas"
            error={errors[`${errorPrefix}.postalCodes`]}
            onChange={(value) => {
              const { codes } = parsePostalList(value);
              onChange({ postalCodes: codes.length ? codes : undefined });
            }}
          />
        );
      case "sqft":
        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextControl
              label="Min sq ft"
              value={query.sqftMin != null ? String(query.sqftMin) : ""}
              max={8}
              error={errors[`${errorPrefix}.sqftMin`]}
              onChange={(value) => onChange({ sqftMin: positiveOrUndefined(value) })}
            />
            <TextControl
              label="Max sq ft"
              value={query.sqftMax != null ? String(query.sqftMax) : ""}
              max={8}
              error={errors[`${errorPrefix}.sqftMax`]}
              onChange={(value) => onChange({ sqftMax: positiveOrUndefined(value) })}
            />
          </div>
        );
      case "garages":
        return (
          <ChipField
            label="Garages"
            value={query.garagesMin != null ? String(query.garagesMin) : ""}
            options={GARAGE_OPTIONS}
            suffix="+"
            onChange={(garages) =>
              onChange({ garagesMin: garages ? Number(garages) : undefined })
            }
          />
        );
      case "storeys":
        return (
          <div className="space-y-3">
            <span className="block text-caption text-ink-muted">Floors</span>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ChipField
                label="Min"
                value={query.storiesMin != null ? String(query.storiesMin) : ""}
                options={FLOOR_OPTIONS}
                isDisabled={(option) => floorsMaxNum !== null && option > floorsMaxNum}
                onChange={(floors) => {
                  const nextMin = floors ? Number(floors) : undefined;
                  if (nextMin != null && floorsMaxNum != null && nextMin > floorsMaxNum) {
                    onChange({ storiesMin: nextMin, storiesMax: nextMin });
                    return;
                  }
                  onChange({ storiesMin: nextMin });
                }}
              />
              <ChipField
                label="Max"
                value={query.storiesMax != null ? String(query.storiesMax) : ""}
                options={FLOOR_OPTIONS}
                isDisabled={(option) => floorsMinNum !== null && option < floorsMinNum}
                onChange={(floorsMax) => {
                  const nextMax = floorsMax ? Number(floorsMax) : undefined;
                  if (nextMax != null && floorsMinNum != null && nextMax < floorsMinNum) {
                    onChange({ storiesMin: nextMax, storiesMax: nextMax });
                    return;
                  }
                  onChange({ storiesMax: nextMax });
                }}
              />
            </div>
          </div>
        );
      case "basement":
        return (
          <div className="space-y-1.5">
            <MultiChipField
              label="Basement"
              options={basementOptions}
              value={query.basement?.join(",") ?? ""}
              counts={null}
              onChange={(next) => onChange({ basement: parseBasements(next) })}
            />
            {errors[`${errorPrefix}.basement`] ? (
              <span className="block text-red-700">{errors[`${errorPrefix}.basement`]}</span>
            ) : null}
          </div>
        );
      case "year_built":
        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="block text-caption text-ink-muted">Property age</span>
              <StudioSelect
                value={ageActive && age ? age.id : ""}
                onChange={(event) => {
                  const id = event.target.value as PropertyAgeId | "";
                  const years = propertyAgeToYears(id);
                  setYearMode(id ? "age" : "range");
                  onChange({
                    yearBuiltMin: years.min,
                    yearBuiltMax: years.max,
                  });
                }}
              >
                <option value="">Any</option>
                {PROPERTY_AGE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </StudioSelect>
            </label>
            {ageActive ? (
              <p className="self-end text-caption text-ink-muted sm:pb-2.5">
                Set property age to Any to enter a year-built range.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <TextControl
                  label="Built from (year)"
                  value={query.yearBuiltMin != null ? String(query.yearBuiltMin) : ""}
                  max={4}
                  error={errors[`${errorPrefix}.yearBuiltMin`]}
                  onChange={(value) => {
                    setYearMode("range");
                    onChange({ yearBuiltMin: positiveOrUndefined(value) });
                  }}
                />
                <TextControl
                  label="Built to (year)"
                  value={query.yearBuiltMax != null ? String(query.yearBuiltMax) : ""}
                  max={4}
                  error={errors[`${errorPrefix}.yearBuiltMax`]}
                  onChange={(value) => {
                    setYearMode("range");
                    onChange({ yearBuiltMax: positiveOrUndefined(value) });
                  }}
                />
              </div>
            )}
          </div>
        );
      case "maintenance":
        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextControl
              label={isRent ? "Min rent extras / fees (monthly)" : "Min maintenance fee / month"}
              value={query.feeMin != null ? String(query.feeMin) : ""}
              max={8}
              error={errors[`${errorPrefix}.feeMin`]}
              onChange={(value) => onChange({ feeMin: positiveOrUndefined(value) })}
            />
            <TextControl
              label={isRent ? "Max rent extras / fees (monthly)" : "Max maintenance fee / month"}
              value={query.feeMax != null ? String(query.feeMax) : ""}
              max={8}
              error={errors[`${errorPrefix}.feeMax`]}
              onChange={(value) => onChange({ feeMax: positiveOrUndefined(value) })}
            />
          </div>
        );
      case "listed_since":
        return (
          <label className="block text-caption text-ink-muted">
            Listed since
            <input
              type="date"
              className="mt-1 block h-10 w-full rounded-control border border-line bg-surface px-3 text-small text-ink"
              value={query.listedSince ?? ""}
              onChange={(event) => onChange({ listedSince: event.target.value || undefined })}
            />
            {errors[`${errorPrefix}.listedSince`] ? (
              <span className="mt-1 block text-red-700">
                {errors[`${errorPrefix}.listedSince`]}
              </span>
            ) : null}
          </label>
        );
      case "sold_date": {
        const dateError = errors[`${errorPrefix}.soldFrom`] || errors[`${errorPrefix}.soldTo`];
        return (
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-caption text-ink-muted">Sold date</legend>
            <div className="grid grid-cols-2 gap-3">
              {(["soldFrom", "soldTo"] as const).map((key) => (
                <label key={key} className="block text-caption text-ink-muted">
                  {key === "soldFrom" ? "From" : "To"}
                  <input
                    type="date"
                    className="mt-1 block h-10 w-full rounded-control border border-line bg-surface px-3 text-small text-ink"
                    value={query[key] ?? ""}
                    min={key === "soldTo" ? query.soldFrom || undefined : undefined}
                    max={key === "soldFrom" ? query.soldTo || undefined : undefined}
                    onChange={(event) => onChange({ [key]: event.target.value || undefined })}
                  />
                </label>
              ))}
            </div>
            {dateError ? <span className="mt-1 block text-caption text-red-700">{dateError}</span> : null}
          </fieldset>
        );
      }
      case "unit_floor":
      case "units":
      case "lot_acres": {
        const config = {
          unit_floor: { label: "Unit floor", key: "unitFloors", options: UNIT_FLOOR_OPTIONS },
          units: { label: "Units", key: "units", options: UNIT_OPTIONS },
          lot_acres: { label: "Lot size", key: "lotAcres", options: LOT_ACRE_OPTIONS },
        }[field];
        return (
          <MultiChipField
            label={config.label}
            options={config.options}
            value={(query[config.key as "unitFloors" | "units" | "lotAcres"] ?? []).join(",")}
            counts={null}
            onChange={(next) => {
              const values = next.split(",").filter(Boolean);
              onChange({ [config.key]: values.length ? values : undefined });
            }}
          />
        );
      }
      case "sold_within_days":
        return (
          <label className="block text-caption text-ink-muted">
            Sold in last
            <StudioSelect
              className="mt-1"
              value={query.soldWithinDays != null ? String(query.soldWithinDays) : ""}
              onChange={(event) =>
                onChange({ soldWithinDays: positiveOrUndefined(event.target.value) })
              }
            >
              <option value="">Any time</option>
              {schema.option_sets.sold_within_days.map((days) => (
                <option key={days} value={String(days)}>
                  {days} days
                </option>
              ))}
            </StudioSelect>
          </label>
        );
      case "building_type":
        return (
          <label className="block text-caption text-ink-muted">
            Building type
            <StudioSelect
              className="mt-1"
              value={query.buildingType ?? ""}
              onChange={(event) => onChange({ buildingType: event.target.value || undefined })}
            >
              <option value="">Any</option>
              {BUILDING_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </StudioSelect>
            {errors[`${errorPrefix}.buildingType`] ? (
              <span className="mt-1 block text-red-700">
                {errors[`${errorPrefix}.buildingType`]}
              </span>
            ) : null}
          </label>
        );
      case "ownership":
        return (
          <label className="block text-caption text-ink-muted">
            Ownership / title
            <StudioSelect
              className="mt-1"
              value={query.ownership ?? ""}
              onChange={(event) => onChange({ ownership: event.target.value || undefined })}
            >
              <option value="">Any</option>
              {ownershipOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </StudioSelect>
            {errors[`${errorPrefix}.ownership`] ? (
              <span className="mt-1 block text-red-700">{errors[`${errorPrefix}.ownership`]}</span>
            ) : null}
          </label>
        );
      case "open_houses":
        return (
          <label className="block text-caption text-ink-muted">
            Events
            <StudioSelect
              className="mt-1"
              value={eventValue}
              onChange={(event) => {
                const next = event.target.value;
                onChange({
                  openHouse: next === "openHouse" ? true : undefined,
                  livestream: next === "livestream" ? true : undefined,
                });
              }}
            >
              {EVENT_OPTIONS.map((option) => (
                <option key={option.value || "any"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </StudioSelect>
          </label>
        );
      case "land":
        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextControl
              label={transaction === "precon" ? "Min lot frontage (ft)" : "Min lot size (sq ft)"}
              value={query.lotSizeMin != null ? String(query.lotSizeMin) : ""}
              max={9}
              error={errors[`${errorPrefix}.lotSizeMin`]}
              onChange={(value) => onChange({ lotSizeMin: positiveOrUndefined(value) })}
            />
            <TextControl
              label={transaction === "precon" ? "Max lot frontage (ft)" : "Max lot size (sq ft)"}
              value={query.lotSizeMax != null ? String(query.lotSizeMax) : ""}
              max={9}
              error={errors[`${errorPrefix}.lotSizeMax`]}
              onChange={(value) => onChange({ lotSizeMax: positiveOrUndefined(value) })}
            />
          </div>
        );
      case "neighbourhood":
        return (
          <TextControl
            label="Neighbourhood"
            value={query.neighbourhood ?? ""}
            max={80}
            error={errors[`${errorPrefix}.neighbourhood`]}
            onChange={(value) => onChange({ neighbourhood: value.trim() || undefined })}
          />
        );
      case "developer_name":
        return (
          <TextControl
            label="Developer"
            value={query.developerName ?? ""}
            max={80}
            error={errors[`${errorPrefix}.developerName`]}
            onChange={(value) => onChange({ developerName: value.trim() || undefined })}
          />
        );
      case "builder_name":
        return (
          <TextControl
            label="Builder"
            value={query.builderName ?? ""}
            max={80}
            error={errors[`${errorPrefix}.builderName`]}
            onChange={(value) => onChange({ builderName: value.trim() || undefined })}
          />
        );
      case "sales_stage":
        return (
          <label className="block text-caption text-ink-muted">
            Sales stage
            <StudioSelect
              className="mt-1"
              value={query.salesStage ?? ""}
              onChange={(event) => onChange({ salesStage: event.target.value || undefined })}
            >
              <option value="">Any</option>
              {SALES_STAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </StudioSelect>
          </label>
        );
      case "precon_property":
        return (
          <TextControl
            label="Project ID"
            value={query.preconPropertyId != null ? String(query.preconPropertyId) : ""}
            max={7}
            hint="Linked precon project id"
            error={errors[`${errorPrefix}.preconPropertyId`]}
            onChange={(value) => onChange({ preconPropertyId: positiveOrUndefined(value) })}
          />
        );
      case "occupancy_year":
        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-caption text-ink-muted">
              Earliest occupancy year
              <StudioSelect
                className="mt-1"
                value={query.occupancyYearMin != null ? String(query.occupancyYearMin) : ""}
                onChange={(event) =>
                  onChange({ occupancyYearMin: positiveOrUndefined(event.target.value) })
                }
              >
                <option value="">No min</option>
                {occupancyYears.map((year) => (
                  <option key={year} value={String(year)}>
                    {year}
                  </option>
                ))}
              </StudioSelect>
            </label>
            <label className="block text-caption text-ink-muted">
              Latest occupancy year
              <StudioSelect
                className="mt-1"
                value={query.occupancyYearMax != null ? String(query.occupancyYearMax) : ""}
                onChange={(event) =>
                  onChange({ occupancyYearMax: positiveOrUndefined(event.target.value) })
                }
              >
                <option value="">No max</option>
                {occupancyYears.map((year) => (
                  <option key={year} value={String(year)}>
                    {year}
                  </option>
                ))}
              </StudioSelect>
            </label>
          </div>
        );
      case "has_parking":
      case "has_locker":
        return (
          <div className="space-y-1.5">
            <span className="block text-caption text-ink-muted">Includes</span>
            <div className="flex flex-wrap gap-2">
              {fields.includes("has_parking") ? (
                <ChipToggle
                  active={query.hasParking === true}
                  onClick={() => onChange({ hasParking: query.hasParking ? undefined : true })}
                >
                  Parking
                </ChipToggle>
              ) : null}
              {fields.includes("has_locker") ? (
                <ChipToggle
                  active={query.hasLocker === true}
                  onClick={() => onChange({ hasLocker: query.hasLocker ? undefined : true })}
                >
                  Locker
                </ChipToggle>
              ) : null}
            </div>
          </div>
        );
      case "keywords":
        return (
          <div className="space-y-1.5">
            <span className="block text-caption text-ink-muted">Keywords</span>
            <KeywordPicker
              id={`${errorPrefix}-keywords`}
              value={(query.keywords ?? []).join(",")}
              onChange={(next) => {
                const words = splitKeywords(next);
                onChange({ keywords: words.length ? words : undefined });
              }}
            />
            <span className="block text-caption text-ink-muted">
              Matches the description, address, features and appliances — any selected keyword.
            </span>
            {errors[`${errorPrefix}.keywords`] ? (
              <span className="block text-red-700">{errors[`${errorPrefix}.keywords`]}</span>
            ) : null}
          </div>
        );
      default:
        return null;
    }
  };

  const summaryValues: FilterSummaryValues = {
    city: citiesLabel(splitCities(query.city ?? "")) || areaByKey(query.area ?? "")?.label,
    postal: query.postalCodes,
    sqftMin: query.sqftMin,
    sqftMax: query.sqftMax,
    garages: query.garagesMin,
    floorsMin: query.storiesMin,
    floorsMax: query.storiesMax,
    basementLabel:
      query.basement
        ?.map((kind) => basementOptions.find((option) => option.value === kind)?.label ?? kind)
        .join(", ") || undefined,
    yearBuiltMin: query.yearBuiltMin,
    yearBuiltMax: query.yearBuiltMax,
    building: query.buildingType,
    ownership: query.ownership,
    feeMin: query.feeMin,
    feeMax: query.feeMax,
    listedSince: query.listedSince,
    soldWithinDays: query.soldWithinDays,
    soldFrom: query.soldFrom,
    soldTo: query.soldTo,
    unitFloors: query.unitFloors,
    units: query.units,
    lotAcres: query.lotAcres,
    event: eventValue,
    lotSizeMin: query.lotSizeMin,
    lotSizeMax: query.lotSizeMax,
    lotFrontage: transaction === "precon",
    neighbourhood: query.neighbourhood,
    developerName: query.developerName,
    builderName: query.builderName,
    salesStage: query.salesStage,
    preconProperty: query.preconPropertyId,
    occupancyYearMin: query.occupancyYearMin,
    occupancyYearMax: query.occupancyYearMax,
    hasParking: query.hasParking,
    hasLocker: query.hasLocker,
    keywords: (query.keywords ?? []).join(","),
  };

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextControl
            label="Search (address, city, postal code or MLS®)"
            value={query.search ?? ""}
            max={120}
            error={errors[`${errorPrefix}.search`]}
            onChange={(search) => onChange({ search: search.trim() ? search : undefined })}
          />
        </div>
        <label className="block text-caption text-ink-muted">
          Transaction type
          <StudioSelect
            className="mt-1"
            value={transaction}
            onChange={(event) => setTransaction(event.target.value as ListingTransaction)}
          >
            {TRANSACTION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </StudioSelect>
        </label>

        <label className="block text-caption text-ink-muted">
          {isRent ? "Min rent" : "Min price"}
          <StudioSelect
            className="mt-1"
            value={query.priceMin != null ? String(query.priceMin) : ""}
            onChange={(event) =>
              onChange({ priceMin: positiveOrUndefined(event.target.value) })
            }
          >
            <option value="">No min</option>
            {priceOptions.map((option) => (
              <option key={option.value} value={String(option.value)}>
                {option.label}
              </option>
            ))}
            {query.priceMin != null &&
            !priceOptions.some((option) => option.value === query.priceMin) ? (
              <option value={String(query.priceMin)}>
                ${query.priceMin.toLocaleString("en-CA")}
              </option>
            ) : null}
          </StudioSelect>
        </label>

        <label className="block text-caption text-ink-muted">
          {isRent ? "Max rent" : "Max price"}
          <StudioSelect
            className="mt-1"
            value={query.priceMax != null ? String(query.priceMax) : ""}
            onChange={(event) =>
              onChange({ priceMax: positiveOrUndefined(event.target.value) })
            }
          >
            <option value="">No max</option>
            {priceOptions.map((option) => (
              <option key={option.value} value={String(option.value)}>
                {option.label}
              </option>
            ))}
            {query.priceMax != null &&
            !priceOptions.some((option) => option.value === query.priceMax) ? (
              <option value={String(query.priceMax)}>
                ${query.priceMax.toLocaleString("en-CA")}
              </option>
            ) : null}
          </StudioSelect>
        </label>

        <ChipField
          label="Bedrooms"
          value={query.bedsMin != null ? String(query.bedsMin) : ""}
          options={bedOptions}
          suffix="+"
          onChange={(beds) => onChange({ bedsMin: beds ? Number(beds) : undefined })}
        />
        <ChipField
          label="Bathrooms"
          value={query.bathsMin != null ? String(query.bathsMin) : ""}
          options={bathOptions}
          suffix="+"
          onChange={(baths) => onChange({ bathsMin: baths ? Number(baths) : undefined })}
        />
      </section>

      {isPropertyTypeApplicable(schema, transaction) ? (
      <section className="space-y-2 border-t border-line pt-4">
        <span className="block text-caption font-medium text-ink">Home type</span>
        <div className="flex flex-wrap gap-2">
          <ChipToggle
            active={homeTypes.length === 0}
            onClick={() =>
              onChange({
                ...clearHiddenPatch(schema, query, transaction, []),
                homeTypes: undefined,
                type: undefined,
              })
            }
          >
            All
          </ChipToggle>
          {homeTypeOptionsFor(schema, transaction).map((type) => (
            <ChipToggle
              key={type}
              active={homeTypes.includes(type)}
              onClick={() => toggleHomeType(type)}
            >
              {HOME_TYPE_TO_UI[type] ?? type}
            </ChipToggle>
          ))}
        </div>
      </section>
      ) : null}

      <section className="space-y-4 border-t border-line pt-4">
        <div>
          <h3 className="text-caption font-medium text-ink">More details</h3>
          <p className="mt-1 text-caption text-ink-muted">
            Only filters that apply to this transaction are shown. Groups with a value
            open automatically.
          </p>
        </div>

        <FilterGroups
          fields={fields}
          transaction={transaction}
          renderField={renderField}
          summarize={(field) => summarizeFilterField(field, summaryValues)}
          errorFields={errorFields}
          idPrefix={`${errorPrefix}-group`}
        />
      </section>
    </div>
  );
}
