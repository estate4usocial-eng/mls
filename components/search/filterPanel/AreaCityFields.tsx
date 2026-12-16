"use client";

import { useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Field, Select } from "@/components/ui/Field";
import {
  areaByKey,
  areaOfCity,
  citiesToTotal,
  joinCities,
  SEARCH_AREAS,
  splitCities,
} from "@/lib/constants/areas";
import { getSiteCommunityReport } from "@/lib/api/market";
import type { CityCatalogStat, ListingTransaction } from "@/lib/types/domain";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";

type Bucket = { value: string; count: number };
type Option = { name: string; count: number | null; group: string };

/** Live count per city for the listing type the panel is set to. */
function countOf(row: CityCatalogStat | undefined, transaction: ListingTransaction): number | null {
  if (!row) return null;
  if (transaction === "sale") return row.activeCount;
  if (transaction === "rent") return row.rentCount ?? null;
  if (transaction === "sold") return row.soldCount90d ?? null;
  return null;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Region, then Cities (any number).
 *
 * - No region, no cities: every city is searched.
 * - A region alone: all of its cities are searched.
 * - Cities ticked: exactly those are searched. With a region chosen the list
 *   only offers that region's cities, so ticking narrows the region.
 * - Choosing a region drops ticked cities that are not in it.
 *
 * A one-line summary under the list always says what will be searched, and
 * each city shows its live count for the chosen listing type.
 */
export function AreaCityFields({
  area,
  city,
  transaction,
  cityFacets,
  onChange,
}: {
  area: string;
  /** One city or several, comma-separated. */
  city: string;
  transaction: ListingTransaction;
  /** Pre-con / assignment city counts (MLS types use the city report). */
  cityFacets?: readonly Bucket[] | null;
  onChange: (next: { area: string; city: string }) => void;
}) {
  const { user } = useAuth();
  const ids = useId();
  const [filter, setFilter] = useState("");
  const mls = transaction === "sale" || transaction === "rent" || transaction === "sold";
  // Same query key as the Cities page, so the two share one request.
  const report = useQuery({
    queryKey: ["communities", "site-report", user?.id ?? "anon"],
    queryFn: getSiteCommunityReport,
    enabled: mls,
    staleTime: 5 * 60_000,
  });

  const selectedArea = areaByKey(area);
  const chosen = splitCities(city);
  const isChosen = (name: string) => chosen.some((item) => same(item, name));

  const counts = useMemo(() => {
    const out = new Map<string, number | null>();
    if (mls) {
      for (const row of report.data?.rows ?? []) out.set(row.city.toLowerCase(), countOf(row, transaction));
    } else {
      for (const bucket of cityFacets ?? []) out.set(bucket.value.toLowerCase(), bucket.count);
    }
    return out;
  }, [mls, report.data, transaction, cityFacets]);
  const countFor = (name: string) => counts.get(name.toLowerCase()) ?? null;
  const countsReady = mls ? Boolean(report.data) : Boolean(cityFacets?.length);

  const total = (cities: readonly string[]) => {
    if (!countsReady) return null;
    let sum = 0;
    for (const name of citiesToTotal(cities)) {
      const value = countFor(name);
      if (value === null) return null;
      sum += value;
    }
    return sum;
  };

  // Every offered city, grouped by region. Pre-con / assignment facets that
  // are not one of the 86 go under "Other".
  const options = useMemo<Option[]>(() => {
    const regions = selectedArea ? [selectedArea] : SEARCH_AREAS;
    const out: Option[] = regions.flatMap((region) =>
      region.cities.map((name) => ({ name, count: counts.get(name.toLowerCase()) ?? null, group: region.label })),
    );
    if (!mls && !selectedArea) {
      for (const bucket of cityFacets ?? []) {
        if (!areaOfCity(bucket.value)) out.push({ name: bucket.value, count: bucket.count, group: "Other" });
      }
    }
    return out;
  }, [selectedArea, counts, mls, cityFacets]);

  const needle = filter.trim().toLowerCase();
  const shown = needle ? options.filter((option) => option.name.toLowerCase().includes(needle)) : options;
  const groups = shown.reduce<Array<{ label: string; items: Option[] }>>((acc, option) => {
    const last = acc.at(-1);
    if (last?.label === option.group) last.items.push(option);
    else acc.push({ label: option.group, items: [option] });
    return acc;
  }, []);

  const setCities = (next: string[]) => onChange({ area: selectedArea?.key ?? "", city: joinCities(next) });
  const toggle = (name: string) =>
    setCities(isChosen(name) ? chosen.filter((item) => !same(item, name)) : [...chosen, name]);

  const pickArea = (key: string) => {
    const nextArea = areaByKey(key);
    // Ticked cities outside the new region would make the search say one
    // thing and do another: drop them.
    const kept = nextArea ? chosen.filter((name) => nextArea.cities.some((item) => same(item, name))) : chosen;
    setFilter("");
    onChange({ area: nextArea?.key ?? "", city: joinCities(kept) });
  };

  const summary = (() => {
    if (chosen.length) {
      const sum = total(chosen);
      const scope = chosen.length === 1 ? chosen[0] : `${chosen.length} cities`;
      return `Searching ${scope}${sum !== null ? ` · ${formatNumber(sum)} listings` : ""}.`;
    }
    if (selectedArea) {
      const sum = total(selectedArea.cities);
      return `Searching all ${selectedArea.cities.length} cities in ${selectedArea.label}${
        sum !== null ? ` · ${formatNumber(sum)} listings` : ""
      }. Tick cities to narrow it.`;
    }
    return "Searching every city. Pick a region or tick cities to narrow it.";
  })();

  const listId = `${ids}-cities`;
  const filterId = `${ids}-city-filter`;
  const summaryId = `${ids}-city-summary`;

  return (
    <div className="min-w-0 space-y-4">
      <Field label="Region" htmlFor="sheet-area">
        <Select id="sheet-area" value={selectedArea?.key ?? ""} onChange={(event) => pickArea(event.target.value)}>
          <option value="">All regions</option>
          {SEARCH_AREAS.map((entry) => {
            const sum = total(entry.cities);
            return (
              <option key={entry.key} value={entry.key}>
                {sum === null ? entry.label : `${entry.label} (${formatNumber(sum)})`}
              </option>
            );
          })}
        </Select>
      </Field>

      <div className="min-w-0 space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={filterId} className="block text-small font-medium leading-snug text-ink">
            {selectedArea ? `Cities in ${selectedArea.label}` : "Cities"}
          </label>
          {chosen.length > 0 && (
            <button
              type="button"
              onClick={() => setCities([])}
              className="text-caption font-medium text-navy underline underline-offset-2 hover:text-ink"
            >
              Clear {chosen.length === 1 ? "city" : `${chosen.length} cities`}
            </button>
          )}
        </div>

        {chosen.length > 0 && (
          <ul aria-label="Chosen cities" className="flex flex-wrap gap-1.5">
            {chosen.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => toggle(name)}
                  className="inline-flex items-center gap-1 rounded-full border border-navy bg-navy/5 py-1 pl-2.5 pr-1.5 text-caption font-medium text-ink hover:bg-navy/10"
                  aria-label={`Remove ${name}`}
                >
                  {name}
                  <X className="h-3.5 w-3.5 text-ink-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input
            id={filterId}
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={selectedArea ? `Find a city in ${selectedArea.label}` : "Find a city"}
            aria-controls={listId}
            aria-describedby={summaryId}
            autoComplete="off"
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-small text-ink outline-none placeholder:text-ink-muted focus:border-navy"
          />
        </div>

        <div id={listId} className="max-h-64 overflow-y-auto rounded-lg border border-line" role="group" aria-label="Cities">
          {groups.length === 0 ? (
            <p className="px-3 py-4 text-caption text-ink-muted">No city matches “{filter.trim()}”.</p>
          ) : (
            groups.map((group) => (
              <div key={group.label}>
                {!selectedArea && (
                  <p className="sticky top-0 z-[1] border-b border-line bg-surface-alt px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                    {group.label}
                  </p>
                )}
                <ul>
                  {group.items.map((option) => {
                    const checked = isChosen(option.name);
                    const empty = countsReady && option.count === 0;
                    return (
                      <li key={`${group.label}-${option.name}`}>
                        <label
                          className={cn(
                            "flex cursor-pointer items-center gap-2.5 px-3 py-2 text-small hover:bg-surface-alt",
                            checked && "bg-navy/5",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggle(option.name)}
                            className="h-4 w-4 shrink-0 accent-navy"
                          />
                          <span className={cn("min-w-0 flex-1 truncate", empty && !checked ? "text-ink-muted" : "text-ink")}>
                            {option.name}
                          </span>
                          {option.count !== null && (
                            <span className="shrink-0 tabular-nums text-caption text-ink-muted">
                              {formatNumber(option.count)}
                            </span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        <p id={summaryId} role="status" className="text-caption text-ink-muted">
          {summary}
        </p>
      </div>
    </div>
  );
}
