"use client";

import { useQuery } from "@tanstack/react-query";
import { PanelError, PanelSkeleton } from "@/components/property/PanelStates";
import { PriceHistory } from "@/components/property/PriceHistory";
import { snapshotsQuery } from "@/lib/queries/propertyDetail";

/** Listing History tab: skeleton while loading, retry on failure. */
export function PriceHistorySection({
  listingKey,
  listingId,
  soldLocked = false,
  status,
}: {
  listingKey: string;
  listingId: string;
  soldLocked?: boolean;
  status?: string;
}) {
  const query = useQuery(snapshotsQuery(listingKey));
  if (query.isPending) return <PanelSkeleton title="Buy/Sell History" rows={4} />;
  if (query.isError) {
    return (
      <PanelError title="Buy/Sell History" onRetry={() => void query.refetch()} retrying={query.isFetching} />
    );
  }
  return (
    <PriceHistory snapshots={query.data} listingId={listingId} soldLocked={soldLocked} status={status} />
  );
}
