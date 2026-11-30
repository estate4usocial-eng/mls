"use client";

/**
 * Filter-search controls for Studio keyword pages — mirrors the public
 * listings filter sheet (transaction-aware visibility + option sets).
 */

import { TextControl } from "@/components/studio/site/fields";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { ChipToggle } from "@/components/ui/Field";
import { formatCuratedPostal } from "@/lib/seo/curatedPages";
import {
  DEFAULT_FILTER_SCHEMA,
  TRANSACTION_OPTIONS,
  isPriceAllowed,
  isSheetFieldVisible,
  priceOptionsForTransaction,
  type FilterSchema,
} from "@/lib/search/filterSchema";
import {
  BASEMENT_OPTIONS,
  BUILDING_OPTIONS,
  FLOOR_OPTIONS,
  GARAGE_OPTIONS,
  KEYWORD_OPTIONS,
  OWNERSHIP_OPTIONS,
  PROPERTY_AGE_OPTIONS,
  matchKeywordOption,
  matchPropertyAgePreset,
  propertyAgeToYears,
  type PropertyAgeId,
} from "@/lib/search/listingFilterOptions";
import {
  SEARCH_PROPERTY_TYPES,
  type ListingQuery,
  type ListingTransaction,
} from "@/lib/types/domain";
import type { FieldErrors } from "@/lib/site/validate";
import { parsePostalList } from "@/lib/utils/postal";

const SCHEMA: FilterSchema = DEFAULT_FILTER_SCHEMA;

const UI_TO_HOME_TYPE: Record<string, string> = {
  Detached: "detached",
  "Semi-Detached": "semi",
  Townhome: "townhouse",
  Condo: "condo",
};

const EVENT_OPTIONS = [
  { value: "", label: "Any" },
  { value: "openHouse", label: "Open houses only" },
  { value: "livestream", label: "Livestreams only" },
] as const;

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

function keywordsJoined(query: Partial<ListingQuery>): string {
  return (query.keywords ?? []).join(",");
}

function keywordSelectValue(query: Partial<ListingQuery>): string {
  const joined = keywordsJoined(query);
  if (!joined) return "";
  if (KEYWORD_OPTIONS.some((option) => option.value === joined)) return joined;
  const matched = matchKeywordOption(joined);
  if (matched) return matched.value;
  return "__custom__";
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
  const transaction: ListingTransaction = query.transaction ?? "sale";
  const isRent = transaction === "rent";
  const isSold = transaction === "sold";
  const show = (field: Parameters<typeof isSheetFieldVisible>[2]) =>
    isSheetFieldVisible(SCHEMA, transaction, field);

  const priceOptions = priceOptionsForTransaction(SCHEMA, transaction);
  const bedOptions = SCHEMA.option_sets.bedrooms;
  const bathOptions = SCHEMA.option_sets.bathrooms;
  const homeTypes = resolveHomeTypes(query);
  const floorsMinNum = query.storiesMin ?? null;
  const floorsMaxNum = query.storiesMax ?? null;
  const age = matchPropertyAgePreset(query.yearBuiltMin, query.yearBuiltMax);
  const eventValue = query.livestream ? "livestream" : query.openHouse ? "openHouse" : "";
  const kwSelect = keywordSelectValue(query);

  function setTransaction(next: ListingTransaction) {
    if (next === transaction) return;
    const keepMin = isPriceAllowed(SCHEMA, next, query.priceMin);
    const keepMax = isPriceAllowed(SCHEMA, next, query.priceMax);
    onChange({
      transaction: next,
      priceMin: keepMin ? query.priceMin : undefined,
      priceMax: keepMax ? query.priceMax : undefined,
      status: next === "sold" ? "Sold" : "Active",
      openHouse: next === "sold" ? undefined : query.openHouse,
      livestream: next === "sold" ? undefined : query.livestream,
      soldWithinDays: next === "sold" ? query.soldWithinDays : undefined,
      listedSince: next === "sold" ? undefined : query.listedSince,
    });
  }

  function toggleHomeType(backendValue: string) {
    const next = homeTypes.includes(backendValue)
      ? homeTypes.filter((value) => value !== backendValue)
      : [...homeTypes, backendValue];
    onChange({
      homeTypes: next.length ? next : undefined,
      type: undefined,
    });
  }

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

      <section className="space-y-2 border-t border-line pt-4">
        <span className="block text-caption font-medium text-ink">Home type</span>
        <div className="flex flex-wrap gap-2">
          <ChipToggle
            active={homeTypes.length === 0}
            onClick={() => onChange({ homeTypes: undefined, type: undefined })}
          >
            All
          </ChipToggle>
          {SEARCH_PROPERTY_TYPES.map((type) => {
            const backend = UI_TO_HOME_TYPE[type];
            return (
              <ChipToggle
                key={type}
                active={homeTypes.includes(backend)}
                onClick={() => toggleHomeType(backend)}
              >
                {type}
              </ChipToggle>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 border-t border-line pt-4">
        <div>
          <h3 className="text-caption font-medium text-ink">More details</h3>
          <p className="mt-1 text-caption text-ink-muted">
            City, size, parking, basement
            {isSold ? ", sold within" : ", listed since, events"} and more.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextControl
            label="City"
            value={query.city ?? ""}
            max={80}
            error={errors[`${errorPrefix}.city`]}
            onChange={(city) => onChange({ city: city.trim() || undefined })}
          />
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

          <ChipField
            label="Garages"
            value={query.garagesMin != null ? String(query.garagesMin) : ""}
            options={GARAGE_OPTIONS}
            suffix="+"
            onChange={(garages) =>
              onChange({ garagesMin: garages ? Number(garages) : undefined })
            }
          />

          {show("storeys") ? (
            <div className="space-y-3 sm:col-span-2">
              <span className="block text-caption text-ink-muted">Floors</span>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ChipField
                  label="Min"
                  value={query.storiesMin != null ? String(query.storiesMin) : ""}
                  options={FLOOR_OPTIONS}
                  isDisabled={(option) => floorsMaxNum !== null && option > floorsMaxNum}
                  onChange={(floors) => {
                    const nextMin = floors ? Number(floors) : undefined;
                    if (
                      nextMin != null &&
                      floorsMaxNum != null &&
                      nextMin > floorsMaxNum
                    ) {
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
                    if (
                      nextMax != null &&
                      floorsMinNum != null &&
                      nextMax < floorsMinNum
                    ) {
                      onChange({ storiesMin: nextMax, storiesMax: nextMax });
                      return;
                    }
                    onChange({ storiesMax: nextMax });
                  }}
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5 sm:col-span-2">
            <span className="block text-caption text-ink-muted">Basement</span>
            <div className="flex flex-wrap gap-2">
              {BASEMENT_OPTIONS.map((option) => (
                <ChipToggle
                  key={option.value || "any"}
                  active={(query.basement ?? "") === option.value}
                  onClick={() =>
                    onChange({
                      basement: option.value
                        ? (option.value as NonNullable<ListingQuery["basement"]>)
                        : undefined,
                    })
                  }
                >
                  {option.label}
                </ChipToggle>
              ))}
            </div>
            {errors[`${errorPrefix}.basement`] ? (
              <span className="block text-red-700">{errors[`${errorPrefix}.basement`]}</span>
            ) : null}
          </div>

          <label className="block space-y-1.5">
            <span className="block text-caption text-ink-muted">Property age</span>
            <StudioSelect
              value={age?.id ?? ""}
              onChange={(event) => {
                const years = propertyAgeToYears(event.target.value as PropertyAgeId | "");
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

          <TextControl
            label="Built in or before"
            value={age ? "" : query.yearBuiltMax != null ? String(query.yearBuiltMax) : ""}
            max={4}
            hint={
              age
                ? "Clear property age to set a specific year."
                : "Few listings publish a year built."
            }
            error={errors[`${errorPrefix}.yearBuiltMax`]}
            onChange={(value) =>
              onChange({
                yearBuiltMin: undefined,
                yearBuiltMax: positiveOrUndefined(value),
              })
            }
          />

          {show("maintenance") ? (
            <>
              <TextControl
                label={
                  isRent ? "Min rent extras / fees (monthly)" : "Min maintenance fee / month"
                }
                value={query.feeMin != null ? String(query.feeMin) : ""}
                max={8}
                error={errors[`${errorPrefix}.feeMin`]}
                onChange={(value) => onChange({ feeMin: positiveOrUndefined(value) })}
              />
              <TextControl
                label={
                  isRent ? "Max rent extras / fees (monthly)" : "Max maintenance fee / month"
                }
                value={query.feeMax != null ? String(query.feeMax) : ""}
                max={8}
                error={errors[`${errorPrefix}.feeMax`]}
                onChange={(value) => onChange({ feeMax: positiveOrUndefined(value) })}
              />
            </>
          ) : null}

          {show("listed_since") ? (
            <label className="block text-caption text-ink-muted">
              Listed since
              <input
                type="date"
                className="mt-1 block h-10 w-full rounded-control border border-line bg-surface px-3 text-small text-ink"
                value={query.listedSince ?? ""}
                onChange={(event) =>
                  onChange({ listedSince: event.target.value || undefined })
                }
              />
              {errors[`${errorPrefix}.listedSince`] ? (
                <span className="mt-1 block text-red-700">
                  {errors[`${errorPrefix}.listedSince`]}
                </span>
              ) : null}
            </label>
          ) : null}

          {show("sold_within_days") ? (
            <label className="block text-caption text-ink-muted">
              Sold in last
              <StudioSelect
                className="mt-1"
                value={query.soldWithinDays != null ? String(query.soldWithinDays) : ""}
                onChange={(event) =>
                  onChange({
                    soldWithinDays: positiveOrUndefined(event.target.value),
                  })
                }
              >
                <option value="">Any time</option>
                {SCHEMA.option_sets.sold_within_days.map((days) => (
                  <option key={days} value={String(days)}>
                    {days} days
                  </option>
                ))}
              </StudioSelect>
            </label>
          ) : null}

          {show("building_type") ? (
            <label className="block text-caption text-ink-muted">
              Building type
              <StudioSelect
                className="mt-1"
                value={query.buildingType ?? ""}
                onChange={(event) =>
                  onChange({ buildingType: event.target.value || undefined })
                }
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
          ) : null}

          {show("ownership") ? (
            <label className="block text-caption text-ink-muted">
              Ownership / title
              <StudioSelect
                className="mt-1"
                value={query.ownership ?? ""}
                onChange={(event) =>
                  onChange({ ownership: event.target.value || undefined })
                }
              >
                <option value="">Any</option>
                {OWNERSHIP_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </StudioSelect>
              {errors[`${errorPrefix}.ownership`] ? (
                <span className="mt-1 block text-red-700">
                  {errors[`${errorPrefix}.ownership`]}
                </span>
              ) : null}
            </label>
          ) : null}

          {show("keywords") ? (
            <label className="block text-caption text-ink-muted sm:col-span-2">
              Keywords
              <StudioSelect
                className="mt-1"
                value={kwSelect}
                onChange={(event) => {
                  const next = event.target.value;
                  if (next === "__custom__") return;
                  if (!next) {
                    onChange({ keywords: undefined });
                    return;
                  }
                  const keywords = next
                    .split(",")
                    .map((part) => part.trim())
                    .filter(Boolean);
                  onChange({ keywords: keywords.length ? keywords : undefined });
                }}
              >
                <option value="">Any</option>
                {KEYWORD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
                {kwSelect === "__custom__" ? (
                  <option value="__custom__">
                    Custom: {(query.keywords ?? []).slice(0, 2).join(", ")}
                    {(query.keywords?.length ?? 0) > 2
                      ? ` +${(query.keywords?.length ?? 0) - 2}`
                      : ""}
                  </option>
                ) : null}
              </StudioSelect>
              <span className="mt-1 block text-caption text-ink-muted">
                Matches the listing description. Pick a preset, or clear for any.
              </span>
              {errors[`${errorPrefix}.keywords`] ? (
                <span className="mt-1 block text-red-700">
                  {errors[`${errorPrefix}.keywords`]}
                </span>
              ) : null}
            </label>
          ) : null}

          {!isSold ? (
            <label className="block text-caption text-ink-muted sm:col-span-2">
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
          ) : null}
        </div>
      </section>
    </div>
  );
}
