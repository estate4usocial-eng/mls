"use client";

import { useMemo, useState } from "react";
import { FilterPanel } from "@/components/search/filterPanel/FilterPanel";
import { SaveSearchButton } from "@/components/search/SaveSearchButton";
import type { ListingQuery } from "@/lib/types/domain";
import { buildListingQueryString, parseListingSearch } from "@/lib/utils/searchParams";

/**
 * Map search filters — same panel UX as listings: Filters | AI Search pills,
 * draft-until-Show-homes, dialog on md+, sheet on phone.
 */

type OnQueryChange = (next: ListingQuery) => void;
function countSheetFilters(query: ListingQuery): number {
  return [
    query.search,
    query.semantic,
    query.type,
    query.homeTypes?.length,
    query.transaction && query.transaction !== "sale" ? query.transaction : null,
    query.salesStage,
    query.developerName,
    query.preconPropertyId,
    query.priceMin,
    query.priceMax,
    query.city,
    query.area,
    ...(query.postalCodes ?? []),
    query.bedsMin,
    query.bathsMin,
    query.sqftMin,
    query.sqftMax,
    query.garagesMin,
    query.storiesMin,
    query.storiesMax,
    query.storeys?.length,
    query.unitFloors?.length,
    query.lotSizeMin,
    query.lotSizeMax,
    query.basement?.length,
    query.yearBuiltMin,
    query.yearBuiltMax,
    query.status,
    query.openHouse,
    query.livestream,
    query.neighbourhood,
    query.builderName,
    query.occupancyYearMin,
    query.occupancyYearMax,
    query.hasParking,
    query.hasLocker,
    query.keywords?.length,
    query.feeMin,
    query.feeMax,
    query.ownership,
    query.polygon?.length,
  ].filter(Boolean).length;
}

/** Compact Filters control for the map sidebar header — sheet holds the rest. */
export function MapFilters({
  query,
  onChange,
  onOpenChange,
}: {
  query: ListingQuery;
  onChange: OnQueryChange;
  /** Lets the map collapse the listings sheet while filters are open. */
  onOpenChange?: (open: boolean) => void;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const qs = buildListingQueryString({ ...query, page: undefined, view: undefined });
  const params = useMemo(() => new URLSearchParams(qs), [qs]);
  const sheetFilterCount = countSheetFilters(query);

  const setOpen = (open: boolean) => {
    setSheetOpen(open);
    onOpenChange?.(open);
  };

  return (
    <>
      <button
        type="button"
        aria-label={sheetFilterCount > 0 ? `Filters, ${sheetFilterCount} active` : "Filters"}
        aria-expanded={sheetOpen}
        aria-controls="map-filter-sheet"
        onClick={() => setOpen(true)}
        className={
          sheetFilterCount > 0
            ? "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-navy px-3.5 text-caption font-semibold text-white transition-colors hover:bg-navy-deep"
            : "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-caption font-semibold text-ink transition-colors hover:border-navy hover:text-navy"
        }
      >
        <FilterIcon />
        Filters
        {sheetFilterCount > 0 && (
          <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-white px-1.5 text-[10px] font-bold text-navy">
            {sheetFilterCount}
          </span>
        )}
      </button>
      <SaveSearchButton
        query={query}
        variant="quiet"
        className="h-9 w-auto shrink-0 gap-1.5 px-3.5 text-caption sm:h-9 sm:w-auto sm:px-3.5 sm:text-caption"
      />

      {/* Same panel as /listings; the map keeps its own search box inside it. */}
      <FilterPanel
        open={sheetOpen}
        onClose={() => setOpen(false)}
        params={params}
        onApply={(next) => {
          setOpen(false);
          onChange(parseListingSearch(next));
        }}
        idBase="map"
        showSearch
        aiBasePath="/map-search"
        aiCurrent={query}
      />
    </>
  );
}

function FilterIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 6h16M7 12h10M10 18h4"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
    </svg>
  );
}
