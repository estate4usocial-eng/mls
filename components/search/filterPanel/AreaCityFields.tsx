"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { Field, Input, Select } from "@/components/ui/Field";
import { areaByKey, areaOfCity, citiesToTotal, SEARCH_AREAS } from "@/lib/constants/areas";
import { getSiteCommunityReport } from "@/lib/api/market";
import type { CityCatalogStat, ListingTransaction } from "@/lib/types/domain";
import { formatNumber } from "@/lib/utils/format";

type Bucket = { value: string; count: number };

/** Live count per community for the listing type the panel is set to. */
function countOf(row: CityCatalogStat | undefined, transaction: ListingTransaction): number | null {
  if (!row) return null;
  if (transaction === "sale") return row.activeCount;
  if (transaction === "rent") return row.rentCount ?? null;
  if (transaction === "sold") return row.soldCount90d ?? null;
  return null;
}

/**
 * Area, then City. Picking an area searches all its communities; the City
 * list then narrows to that area's communities, each with its live count for
 * the chosen listing type, so the filter shows what each choice would return.
 * With no area, City stays the free-text box (or the pre-con city facets).
 */
export function AreaCityFields({
  area,
  city,
  transaction,
  cityFacets,
  onChange,
}: {
  area: string;
  city: string;
  transaction: ListingTransaction;
  /** Pre-con / assignment city counts, used when no area is chosen. */
  cityFacets?: readonly Bucket[] | null;
  onChange: (next: { area: string; city: string }) => void;
}) {
  const { user } = useAuth();
  const mls = transaction === "sale" || transaction === "rent" || transaction === "sold";
  // Same query key as the Communities page, so the two share one request.
  const report = useQuery({
    queryKey: ["communities", "site-report", user?.id ?? "anon"],
    queryFn: getSiteCommunityReport,
    enabled: mls,
    staleTime: 5 * 60_000,
  });
  const rows = new Map((report.data?.rows ?? []).map((row) => [row.city.toLowerCase(), row]));
  const count = (name: string) => (mls ? countOf(rows.get(name.toLowerCase()), transaction) : null);
  const label = (name: string, value: number | null) => (value === null ? name : `${name} (${formatNumber(value)})`);

  const selectedArea = areaByKey(area);
  const areaTotal = (cities: readonly string[]) => {
    if (!mls || !report.data) return null;
    let total = 0;
    for (const name of citiesToTotal(cities)) {
      const value = count(name);
      if (value === null) return null;
      total += value;
    }
    return total;
  };

  return (
    <>
      <Field label="Area" htmlFor="sheet-area" hint={selectedArea ? `${selectedArea.cities.length} communities` : undefined}>
        <Select
          id="sheet-area"
          value={selectedArea?.key ?? ""}
          onChange={(event) => {
            const nextArea = areaByKey(event.target.value);
            // Keep the city only when it lies in the new area.
            const keepCity = nextArea && areaOfCity(city)?.key === nextArea.key ? city : "";
            onChange({ area: nextArea?.key ?? "", city: nextArea ? keepCity : city });
          }}
        >
          <option value="">All areas</option>
          {SEARCH_AREAS.map((entry) => (
            <option key={entry.key} value={entry.key}>
              {label(entry.label, areaTotal(entry.cities))}
            </option>
          ))}
        </Select>
      </Field>

      {selectedArea ? (
        <Field label="City" htmlFor="sheet-city">
          <Select id="sheet-city" value={city} onChange={(event) => onChange({ area: selectedArea.key, city: event.target.value })}>
            <option value="">{label(`All of ${selectedArea.label}`, areaTotal(selectedArea.cities))}</option>
            {city && !selectedArea.cities.some((name) => name.toLowerCase() === city.toLowerCase()) ? (
              <option value={city}>{city}</option>
            ) : null}
            {selectedArea.cities.map((name) => (
              <option key={name} value={name}>
                {label(name, count(name))}
              </option>
            ))}
          </Select>
        </Field>
      ) : cityFacets?.length ? (
        <Field label="City" htmlFor="sheet-city">
          <Select id="sheet-city" value={city} onChange={(event) => onChange({ area: "", city: event.target.value })}>
            <option value="">Any</option>
            {city && !cityFacets.some((bucket) => bucket.value.toLowerCase() === city.toLowerCase()) ? (
              <option value={city}>{city}</option>
            ) : null}
            {cityFacets.map((bucket) => (
              <option key={bucket.value} value={bucket.value}>
                {label(bucket.value, bucket.count)}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <Field label="City" htmlFor="sheet-city">
          <Input
            id="sheet-city"
            placeholder="e.g. Toronto"
            value={city}
            onChange={(event) => onChange({ area: "", city: event.target.value })}
          />
        </Field>
      )}
    </>
  );
}
