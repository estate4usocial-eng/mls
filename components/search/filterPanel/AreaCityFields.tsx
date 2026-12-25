"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, X } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Field, Select } from "@/components/ui/Field";
import {
  areaByKey,
  areaOfCity,
  citiesToTotal,
  joinCities,
  regionCities,
  SEARCH_AREAS,
  splitCities,
} from "@/lib/constants/areas";
import { getAllCityCounts, getSiteCommunityReport } from "@/lib/api/market";
import type { CityCatalogStat, ListingTransaction } from "@/lib/types/domain";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";

type Bucket = { value: string; count: number };
type Option = { name: string; count: number | null; group: string };

/** Live count per city for the listing type the panel is set to. */
function countOf(row: CityCatalogStat | undefined, transaction: ListingTransaction): number | null {
  if (!row) return null;
  if (transaction === "all") return row.rentCount == null ? row.activeCount : row.activeCount + row.rentCount;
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
 * The list offers every city with listings, not only the 86 site
 * communities: mapped ones under their region, the rest under "Other cities".
 * A name typed into the box can be added as a city even when it is not listed
 * (Enter, or the "Search" row).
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
  const mls = transaction === "all" || transaction === "sale" || transaction === "rent" || transaction === "sold";
  // Same query key as the Cities page, so the two share one request.
  const report = useQuery({
    queryKey: ["communities", "site-report", user?.id ?? "anon"],
    queryFn: getSiteCommunityReport,
    enabled: mls,
    staleTime: 5 * 60_000,
  });
  // Every city with listings and its count per tab: the cities beyond the 86.
  // Keyed on the viewer, like the report, since sold counts need a sign-in.
  const allCities = useQuery({
    queryKey: ["communities", "city-counts", user?.id ?? "anon"],
    queryFn: () => getAllCityCounts(),
    enabled: mls,
    staleTime: 15 * 60_000,
  });

  const selectedArea = areaByKey(area);
  const chosen = splitCities(city);
  const isChosen = (name: string) => chosen.some((item) => same(item, name));

  const counts = useMemo(() => {
    const out = new Map<string, number | null>();
    if (mls) {
      for (const row of allCities.data ?? []) {
        const value =
          transaction === "all"
            ? row.sale + row.rent
            : transaction === "sale"
              ? row.sale
              : transaction === "rent"
                ? row.rent
                : row.sold;
        out.set(row.city.toLowerCase(), value);
      }
      for (const row of report.data?.rows ?? []) out.set(row.city.toLowerCase(), countOf(row, transaction));
    } else {
      for (const bucket of cityFacets ?? []) out.set(bucket.value.toLowerCase(), bucket.count);
    }
    return out;
  }, [mls, report.data, allCities.data, transaction, cityFacets]);
  // The city-counts list covers every city with a listing, so a city missing
  // from it has none. Sold counts are null for a signed-out viewer.
  // Pre-con / assignment facets list every city with a project the same way.
  const soldHidden = transaction === "sold" && allCities.data?.some((row) => row.sold === null);
  const fullCounts = mls ? Boolean(allCities.data) && !soldHidden : Boolean(cityFacets);
  const countFor = (name: string) => {
    const value = counts.get(name.toLowerCase());
    return value === undefined ? (fullCounts ? 0 : null) : value;
  };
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

  // Every offered city, grouped by region: the region's site communities
  // always, its other municipalities when they have listings (or before the
  // counts load). Cities with listings but no region go under "Other cities".
  const options = useMemo<Option[]>(() => {
    const names = mls ? (allCities.data ?? []).map((row) => row.city) : (cityFacets ?? []).map((bucket) => bucket.value);
    const known = new Set(names.map((name) => name.toLowerCase()));
    const listed = (name: string) => !known.size || known.has(name.toLowerCase());
    const regions = selectedArea ? [selectedArea] : SEARCH_AREAS;
    const out: Option[] = regions.flatMap((region) =>
      regionCities(region)
        .filter((name) => region.cities.includes(name) || listed(name))
        .map((name) => ({ name, count: counts.get(name.toLowerCase()) ?? null, group: region.label })),
    );
    if (!selectedArea) {
      const extra = mls
        ? (allCities.data ?? []).map((row) => ({ name: row.city, count: counts.get(row.city.toLowerCase()) ?? null }))
        : (cityFacets ?? []).map((bucket) => ({ name: bucket.value, count: bucket.count }));
      const others = extra
        .filter((item) => !areaOfCity(item.name))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((item) => ({ ...item, group: "Other cities" }));
      out.push(...others);
    }
    return out;
  }, [selectedArea, counts, mls, allCities.data, cityFacets]);

  const typed = filter.trim();
  const needle = typed.toLowerCase();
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

  // A typed name that is not offered can still be searched: the backend
  // matches any city name, and its communities too.
  const exact = options.find((option) => same(option.name, typed));
  const canAddTyped = typed.length >= 2 && !exact && !isChosen(typed);
  const addTyped = () => {
    const name = exact?.name ?? typed;
    if (name.length < 2) return;
    if (!isChosen(name)) setCities([...chosen, name]);
    setFilter("");
  };
  const onFilterKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    // Enter must not submit the filter form.
    event.preventDefault();
    if (exact || canAddTyped) addTyped();
    else if (shown.length === 1 && !isChosen(shown[0].name)) {
      toggle(shown[0].name);
      setFilter("");
    }
  };

  const pickArea = (key: string) => {
    const nextArea = areaByKey(key);
    // Ticked cities outside the new region would make the search say one
    // thing and do another: drop them.
    const kept = nextArea ? chosen.filter((name) => regionCities(nextArea).some((item) => same(item, name))) : chosen;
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
      const all = regionCities(selectedArea);
      const sum = total(all);
      return `Searching all ${all.length} cities in ${selectedArea.label}${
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
            const sum = total(regionCities(entry));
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
            onKeyDown={onFilterKey}
            placeholder={selectedArea ? `Find a city in ${selectedArea.label}` : "Find or type a city"}
            aria-controls={listId}
            aria-describedby={summaryId}
            autoComplete="off"
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-small text-ink outline-none placeholder:text-ink-muted focus:border-navy"
          />
        </div>

        <div id={listId} className="max-h-64 overflow-y-auto rounded-lg border border-line" role="group" aria-label="Cities">
          {canAddTyped && (
            <button
              type="button"
              onClick={addTyped}
              className="flex w-full items-center gap-2.5 border-b border-line px-3 py-2 text-left text-small font-medium text-navy hover:bg-surface-alt"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">Search “{typed}”</span>
            </button>
          )}
          {groups.length === 0 ? (
            !canAddTyped && <p className="px-3 py-4 text-caption text-ink-muted">No city matches “{typed}”.</p>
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
