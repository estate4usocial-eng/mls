"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { qk } from "@/lib/queries/keys";
import {
  getRecentSales,
  normalizeRecentSalesPropertyType,
  type RecentSalesFilters,
  type RecentSalesPage,
} from "@/lib/api/market";

export type { RecentSalesFilters };

/**
 * Recently sold homes. Signed out, the rows are locked (no sale figures).
 * Hits mls-backend `GET /api/mls/market/recent-sales/` via the same-origin
 * proxy (session cookie attached server-side).
 */
export function useRecentSales(
  city: string,
  days: number,
  page: number,
  filters: RecentSalesFilters = {},
) {
  // Signed out (user 0) the rows come back locked; signing in changes the key,
  // so the full figures load then.
  const keys = useUserKeys() ?? qk.me(0);
  const propertyType =
    normalizeRecentSalesPropertyType(filters.propertyType) ||
    filters.propertyType?.trim() ||
    "";
  const bedsMin = filters.bedsMin;
  const bathsMin = filters.bathsMin;
  const garagesMin = filters.garagesMin;
  const garagesMax = filters.garagesMax;
  const lotWidthMin = filters.lotWidthMin;

  return useQuery({
    queryKey: keys.recentSales(city, days, page, {
      propertyType: propertyType || undefined,
      bedsMin,
      bathsMin,
      garagesMin,
      garagesMax,
      lotWidthMin,
    }),
    queryFn: () =>
      getRecentSales("", {
        city,
        days,
        page,
        propertyType: propertyType || undefined,
        bedsMin,
        bathsMin,
        garagesMin,
        garagesMax,
        lotWidthMin,
      }),
    enabled: Boolean(city),
    placeholderData: keepPreviousData,
    staleTime: 10 * 60_000,
  });
}

export type { RecentSalesPage };
