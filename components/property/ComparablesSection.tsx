"use client";

import { canViewSold } from "@/lib/sold/gate";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ComparablesBoard } from "@/components/property/ComparablesBoard";
import { PanelError } from "@/components/property/PanelStates";
import { useAuth } from "@/components/providers/AuthProvider";
import { PropertyGridSkeleton, Skeleton } from "@/components/ui/States";
import { comparablesQuery } from "@/lib/queries/propertyDetail";
import type { PropertyDetail } from "@/lib/types/domain";

/**
 * Comparables tab: skeleton while loading, retry on failure. Data is usually
 * already prefetched by the time the tab is opened.
 */
export function ComparablesSection({
  property,
  lockSoldComps = false,
}: {
  property: PropertyDetail;
  /** When the parent listing is a locked sold home — hide sold-comp dollars. */
  lockSoldComps?: boolean;
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const query = useQuery(comparablesQuery(property, user?.id ?? "anon", client));

  if (query.isPending) {
    return (
      <div className="space-y-5" role="status" aria-label="Loading comparables">
        <h2 className="text-[20px] font-semibold text-ink">Comparables</h2>
        <Skeleton className="h-9 w-72" />
        <PropertyGridSkeleton count={2} />
      </div>
    );
  }
  if (query.isError) {
    return <PanelError title="Comparables" onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  const data = query.data;

  return (
    <ComparablesBoard
      sale={data.sale}
      sold={data.sold}
      rent={data.rent}
      engagement={data.engagement}
      price={property.price}
      annualTax={property.taxAnnualAmount}
      lockSoldComps={
        lockSoldComps ||
        !canViewSold(user) ||
        property.soldLocked ||
        property.status === "sold" ||
        property.status === "leased"
      }
      subject={{
        address: property.address,
        beds: property.beds,
        baths: property.baths,
        garageSpaces: property.garageSpaces,
        sqft: property.sqft,
        latitude: property.latitude,
        longitude: property.longitude,
        community: property.community,
      }}
    />
  );
}
