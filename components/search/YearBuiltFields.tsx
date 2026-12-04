"use client";

import { useState } from "react";
import { Field, NumericInput, Select } from "@/components/ui/Field";
import {
  PROPERTY_AGE_OPTIONS,
  matchPropertyAgePreset,
  propertyAgeToYears,
  type PropertyAgeId,
} from "@/lib/search/listingFilterOptions";

export interface YearBuiltValue {
  yearBuiltMin: string;
  yearBuiltMax: string;
}

/**
 * Property age presets, or a "Year built" from–to range. The two are
 * either/or: picking an age fills both years and locks the range; choosing
 * "Any" frees the range for typed years.
 */
export function YearBuiltFields({
  yearBuiltMin,
  yearBuiltMax,
  onChange,
  idPrefix = "sheet",
}: YearBuiltValue & {
  onChange: (next: YearBuiltValue) => void;
  idPrefix?: string;
}) {
  const min = yearBuiltMin ? Number(yearBuiltMin) : null;
  const max = yearBuiltMax ? Number(yearBuiltMax) : null;
  const preset = matchPropertyAgePreset(min, max);
  // Remember which control owns the years, so a typed range that happens to
  // equal a preset (e.g. "2021" → 0-5) doesn't lock the inputs mid-typing.
  const [mode, setMode] = useState<"age" | "range">(preset ? "age" : "range");
  const ageActive = mode === "age" && preset !== null;

  const ageId = `${idPrefix}-property-age`;
  const fromId = `${idPrefix}-year-built-min`;
  const toId = `${idPrefix}-year-built-max`;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
      <Field label="Property age" htmlFor={ageId}>
        <Select
          id={ageId}
          value={ageActive ? preset.id : ""}
          onChange={(event) => {
            const id = event.target.value as PropertyAgeId | "";
            const years = propertyAgeToYears(id);
            setMode(id ? "age" : "range");
            onChange({
              yearBuiltMin: years.min != null ? String(years.min) : "",
              yearBuiltMax: years.max != null ? String(years.max) : "",
            });
          }}
        >
          <option value="">Any</option>
          {PROPERTY_AGE_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>

      <fieldset>
        <legend className="text-small font-medium text-ink">Year built</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-3">
          <NumericInput
            id={fromId}
            aria-label="Built from year"
            min={1800}
            max={2100}
            placeholder="From"
            value={ageActive ? "" : yearBuiltMin}
            disabled={ageActive}
            onChange={(event) => {
              setMode("range");
              onChange({ yearBuiltMin: event.target.value, yearBuiltMax: ageActive ? "" : yearBuiltMax });
            }}
          />
          <NumericInput
            id={toId}
            aria-label="Built to year"
            min={1800}
            max={2100}
            placeholder="To"
            value={ageActive ? "" : yearBuiltMax}
            disabled={ageActive}
            onChange={(event) => {
              setMode("range");
              onChange({ yearBuiltMin: ageActive ? "" : yearBuiltMin, yearBuiltMax: event.target.value });
            }}
          />
        </div>
        <p className="mt-1.5 text-caption text-ink-muted">
          {ageActive
            ? "Set property age to Any to enter a range."
            : "Few listings publish a year built."}
        </p>
      </fieldset>
    </div>
  );
}

/** [min, max] with the two swapped when entered backwards. */
export function orderedYears(min: string, max: string): YearBuiltValue {
  const lo = min ? Number(min) : null;
  const hi = max ? Number(max) : null;
  return lo !== null && hi !== null && lo > hi
    ? { yearBuiltMin: max, yearBuiltMax: min }
    : { yearBuiltMin: min, yearBuiltMax: max };
}
