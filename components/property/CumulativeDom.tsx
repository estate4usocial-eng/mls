"use client";

import { useQuery } from "@tanstack/react-query";
import { cumulativeDaysOnMarket } from "@/lib/history/cumulativeDays";
import { snapshotsQuery } from "@/lib/queries/propertyDetail";

export interface CumulativeDomInput {
  listingKey: string;
  listingId: string;
  listedAt: string | null;
  daysOnMarket: number | null;
  isLease: boolean;
}

function daysLabel(days: number): string {
  return `${days} day${days === 1 ? "" : "s"}`;
}

/**
 * The CDOM cell of Listing Details. Shows this listing's DOM until the Listing
 * History (prefetched on mount by PrefetchPropertyTabs) arrives, then adds the
 * earlier listings of the home that run into this one.
 */
export function CumulativeDom({ input, fallback }: { input: CumulativeDomInput; fallback: string }) {
  const query = useQuery(snapshotsQuery(input.listingKey));
  const days = query.data ? cumulativeDaysOnMarket(query.data, input) : input.daysOnMarket;
  return <>{days === null ? fallback : daysLabel(days)}</>;
}
