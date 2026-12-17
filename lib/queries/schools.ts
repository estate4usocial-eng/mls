"use client";

import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import {
  SCHOOL_SEARCH_MIN_CHARS,
  searchSchools,
  type SchoolSearchHit,
} from "@/lib/api/schools";
import {
  getCatchmentsInBounds,
  getSchoolDetail,
  getSchoolsInBounds,
  type MapBounds,
} from "@/lib/api/schoolBoundaries";
import { qk } from "@/lib/queries/keys";

export function schoolSearchQuery(q: string) {
  const term = q.trim();
  return queryOptions({
    queryKey: qk.schools.search(term),
    queryFn: () => searchSchools(term, { cache: "no-store" }),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}

/**
 * School name suggestions. Pass an already-debounced value; prior hits stay
 * visible while the next set loads.
 */
export function useSchoolSearch(q: string) {
  return useQuery({
    ...schoolSearchQuery(q),
    enabled: q.trim().length >= SCHOOL_SEARCH_MIN_CHARS,
    placeholderData: keepPreviousData,
  });
}

/** Snap a viewport outward to 3 decimals (~100 m) so small pans reuse the cache. */
export function snapBounds(bounds: MapBounds): MapBounds {
  return {
    south: Math.floor(bounds.south * 1000) / 1000,
    west: Math.floor(bounds.west * 1000) / 1000,
    north: Math.ceil(bounds.north * 1000) / 1000,
    east: Math.ceil(bounds.east * 1000) / 1000,
  };
}

function boundsKey(bounds: MapBounds): string {
  return [bounds.south, bounds.west, bounds.north, bounds.east].map((n) => n.toFixed(3)).join(",");
}

/** School pins in a (snapped) viewport. */
export function schoolPinsQuery(bounds: MapBounds) {
  return queryOptions({
    queryKey: qk.schools.mapPins(boundsKey(bounds)),
    queryFn: ({ signal }) => getSchoolsInBounds(bounds, { signal, cache: "no-store" }),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}

/** Official catchment polygons in a (snapped) viewport. */
export function catchmentsQuery(bounds: MapBounds) {
  return queryOptions({
    queryKey: qk.schools.catchments(boundsKey(bounds)),
    queryFn: ({ signal }) => getCatchmentsInBounds(bounds, { signal, cache: "no-store" }),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}

export function schoolDetailQuery(id: string) {
  return queryOptions({
    queryKey: qk.schools.detail(id),
    queryFn: ({ signal }) => getSchoolDetail(id, { signal, cache: "no-store" }),
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
  });
}

export type { SchoolSearchHit };
