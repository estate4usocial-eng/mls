"use client";

import { useQuery } from "@tanstack/react-query";
import { ClimateRisk } from "@/components/property/ClimateRisk";
import { PanelError, PanelSkeleton } from "@/components/property/PanelStates";
import { climateQuery } from "@/lib/queries/propertyDetail";

/** Climate risk block: skeleton while loading, retry on failure. */
export function ClimateRiskPanel({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}) {
  const query = useQuery(climateQuery(latitude, longitude));
  if (query.isPending) return <PanelSkeleton title="Climate Risk" rows={3} />;
  if (query.isError) {
    return (
      <PanelError title="Climate Risk" onRetry={() => void query.refetch()} retrying={query.isFetching} />
    );
  }
  if (!query.data?.risks?.length) return <ClimateRisk risks={[]} unavailable />;
  return <ClimateRisk risks={query.data.risks} source={query.data.source} />;
}
