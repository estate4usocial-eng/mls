import { Suspense } from "react";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { PendingContent, PendingNavigationProvider } from "@/components/navigation/PendingNavigation";
import { ListingFiltersChrome } from "@/components/property/ListingFiltersChrome";
import { ListingsResults } from "@/components/property/ListingsResults";
import { ListingsScrollRestore } from "@/components/property/ListingsScrollRestore";
import { PropertyGridSkeleton } from "@/components/ui/States";
import { getQueryClient, getServerSession, prefetchListingsSearch } from "@/lib/queries/server";

type Params = Record<string, string | string[] | undefined>;

/**
 * The listings results page: sticky filters plus the results grid. Shared by
 * /listings (MLS), /pre-construction and /assignments, which differ only in
 * the transaction in the URL (and so in the filters the schema shows).
 */
export function ListingsPageBody({ params, isStaff }: { params: Params; isStaff: boolean }) {
  return (
    <PendingNavigationProvider>
      <ListingsScrollRestore />
      <div className="container-page pb-24 pt-4 sm:pb-8 sm:py-8 md:pb-8">
        {/* Above listing cards / sold overlays (z-10); below site navbar (z-520). */}
        <div className="sticky top-[72px] z-40 -mx-4 border-b border-line bg-surface px-4 py-3 sm:-mx-8 sm:px-8 lg:top-20">
          <Suspense fallback={<div className="h-12" />}>
            <ListingFiltersChrome />
          </Suspense>
        </div>

        <div className="relative z-0 mt-4 isolate sm:mt-6">
          <PendingContent fallback={<PropertyGridSkeleton />}>
            <Suspense fallback={<PropertyGridSkeleton />}>
              <PrefetchedListingsResults params={params} isStaff={isStaff} />
            </Suspense>
          </PendingContent>
        </div>
      </div>
    </PendingNavigationProvider>
  );
}

/**
 * Fetches the first page on the server (inside the Suspense boundary, so the
 * filters and skeleton still stream first) and hands it to the client grid.
 */
async function PrefetchedListingsResults({
  params,
  isStaff,
}: {
  params: Record<string, string | string[] | undefined>;
  isStaff: boolean;
}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((entry) => search.append(key, entry));
    else if (value !== undefined) search.append(key, value);
  }
  const client = getQueryClient();
  const session = await getServerSession();
  await prefetchListingsSearch(client, search.toString(), session?.token ?? null);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <ListingsResults isStaff={isStaff} />
    </HydrationBoundary>
  );
}
