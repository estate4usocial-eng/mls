"use client";

import { useQuery } from "@tanstack/react-query";
import { SchoolsSection } from "@/components/property/Neighbourhood";
import { PanelError, PanelSkeleton } from "@/components/property/PanelStates";
import { schoolsQuery } from "@/lib/queries/propertyDetail";

/** Schools tab: skeleton while loading, retry on failure. */
export function SchoolsPanel({ latitude, longitude }: { latitude: number; longitude: number }) {
  const query = useQuery(schoolsQuery(latitude, longitude));
  if (query.isPending) return <PanelSkeleton title="Schools near this home" rows={4} />;
  if (query.isError) {
    return (
      <PanelError title="Schools near this home" onRetry={() => void query.refetch()} retrying={query.isFetching} />
    );
  }
  return <SchoolsSection schools={query.data} />;
}
