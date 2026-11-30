import { Skeleton } from "@/components/ui/States";

/** One row matching `<MapListingCard>` / `MapListingSkeletons`. */
function ListingRowSkeleton() {
  return (
    <div className="flex gap-3 border-b border-line-soft px-5 py-3" aria-hidden="true">
      <Skeleton className="h-21 w-28 shrink-0" />
      <div className="min-w-0 flex-1 space-y-2 py-0.5">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-3 w-3/5" />
        <Skeleton className="h-3 w-2/5" />
      </div>
      <div className="flex shrink-0 flex-col gap-2">
        <Skeleton className="h-8 w-8 rounded-full" />
        <Skeleton className="h-8 w-8 rounded-full" />
      </div>
    </div>
  );
}

/**
 * Full-bleed placeholder for `/map-search` while the route or Leaflet chunk
 * loads. Mirrors the live shell: map on the left (full on mobile), results
 * column on the right (~40% desktop / bottom sheet peek on mobile). The map
 * layout already renders the navbar, so this fills only `<main>`.
 */
export function MapSearchSkeleton({
  label = "Loading map search",
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className="relative flex h-full min-h-0 flex-col lg:flex-row"
    >
      <div className="relative min-h-0 flex-1 bg-surface-alt">
        <Skeleton className="h-full w-full rounded-none opacity-50" />
        <div
          className="absolute left-1/2 top-4 hidden -translate-x-1/2 lg:block"
          aria-hidden="true"
        >
          <Skeleton className="h-10 w-72 max-w-[70vw]" />
        </div>
        <div className="absolute right-3 top-3 hidden flex-col gap-2 lg:flex" aria-hidden="true">
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-10 w-10" />
        </div>
      </div>

      <div className="flex max-h-[28vh] min-h-0 w-full shrink-0 flex-col border-t border-line bg-surface lg:max-h-none lg:w-[40%] lg:border-l lg:border-t-0">
        <div className="shrink-0 border-b border-line px-4 py-3 sm:px-5" aria-hidden="true">
          <div className="mb-1 flex justify-center lg:hidden">
            <span className="h-1.5 w-11 rounded-full bg-ink-subtle/80" />
          </div>
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 space-y-2 pt-0.5">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-3 w-44" />
            </div>
            <Skeleton className="hidden h-10 w-10 lg:block" />
            <Skeleton className="h-10 w-20" />
            <Skeleton className="h-10 w-24" />
          </div>
          <Skeleton className="mt-2.5 hidden h-9 w-full lg:block" />
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          {Array.from({ length: 6 }, (_, index) => (
            <ListingRowSkeleton key={index} />
          ))}
        </div>
      </div>

      <span className="sr-only">{label}…</span>
    </div>
  );
}
