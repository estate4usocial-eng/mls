"use client";

import { useQuery } from "@tanstack/react-query";
import { SchoolsSection } from "@/components/property/Neighbourhood";
import { PanelError, PanelSkeleton } from "@/components/property/PanelStates";
import { schoolsQuery, zonedSchoolsQuery } from "@/lib/queries/propertyDetail";

/** Schools tab: skeleton while loading, retry on failure. */
export function SchoolsPanel({ latitude, longitude }: { latitude: number; longitude: number }) {
  const query = useQuery(schoolsQuery(latitude, longitude));
  // Catchment lookup is a bonus: if it fails the nearby list still shows.
  const zoned = useQuery(zonedSchoolsQuery(latitude, longitude));
  if (query.isPending || zoned.isPending) return <PanelSkeleton title="Schools for this home" rows={4} />;
  if (query.isError) {
    return (
      <PanelError title="Schools near this home" onRetry={() => void query.refetch()} retrying={query.isFetching} />
    );
  }
  return <SchoolsSection schools={query.data} zoned={zoned.data ?? null} />;
}
