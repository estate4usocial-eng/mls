"use client";

import { useQuery } from "@tanstack/react-query";
import { MarketDemand } from "@/components/property/KeyFacts";
import { PanelSkeleton } from "@/components/property/PanelStates";
import { engagementQuery } from "@/lib/queries/propertyDetail";

/**
 * Market demand strip. A skeleton holds its place while loading; with no
 * engagement data (or a failed call) the optional strip is left out.
 */
export function DemandPanel({ listingKey }: { listingKey: string }) {
  const { data, isPending } = useQuery(engagementQuery(listingKey));
  if (isPending) return <PanelSkeleton title="Market Demand" rows={2} />;
  return <MarketDemand engagement={data ?? null} />;
}
