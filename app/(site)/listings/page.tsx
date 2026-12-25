import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { PendingContent, PendingNavigationProvider } from "@/components/navigation/PendingNavigation";
import { ListingFiltersChrome } from "@/components/property/ListingFiltersChrome";
import { ListingsResults } from "@/components/property/ListingsResults";
import { ListingsScrollRestore } from "@/components/property/ListingsScrollRestore";
import { PropertyGridSkeleton } from "@/components/ui/States";
import { getCurrentUser } from "@/lib/auth/session";
import { getQueryClient, getServerSession, prefetchListingsSearch } from "@/lib/queries/server";
import { matchKnownCity } from "@/lib/constants/cities";
import type { ListingQuery, ListingTransaction } from "@/lib/types/domain";
import { backendStatusGroup } from "@/lib/utils/status";
import {
  buildListingHref,
  parseListingParams,
} from "@/lib/utils/searchParams";

const PAGE_META: Record<ListingTransaction, { title: string; description: string }> = {
  all: {
    title: "All listings",
    description:
      "Every listing across the Greater Toronto Area in one search: for sale, for rent, sold, preconstruction and assignments.",
  },
  sale: {
    title: "Homes for sale",
    description:
      "Browse active MLS® listings across the Greater Toronto Area with live filters for price, type and bedrooms.",
  },
  rent: {
    title: "Homes for rent",
    description: "Browse MLS® rentals across the Greater Toronto Area by rent, type and bedrooms.",
  },
  sold: {
    title: "Sold homes",
    description: "Recent MLS® sales across the Greater Toronto Area by price, type and bedrooms.",
  },
  precon: {
    title: "Preconstruction homes",
    description:
      "New-construction projects across the Greater Toronto Area by price, home type, developer and occupancy.",
  },
  assignment: {
    title: "Assignment sales",
    description:
      "Preconstruction assignments across the Greater Toronto Area by asking price, home type and occupancy.",
  },
};

export async function generateMetadata({
  searchParams,
}: PageProps<"/listings">): Promise<Metadata> {
  const { transaction } = parseListingParams(await searchParams);
  const meta = PAGE_META[transaction ?? "sale"] ?? PAGE_META.sale;
  return {
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical:
        transaction === "sale" ? "/listings" : `/listings?transaction_type=${transaction}`,
    },
  };
}

export default async function ListingsPage({ searchParams }: PageProps<"/listings">) {
  const params = await searchParams;
  await stripDelistedForPublic(params);
  const user = await getCurrentUser();
  const isStaff = Boolean(user?.isStaff);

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

async function stripDelistedForPublic(
  params: Record<string, string | string[] | undefined>,
) {
  const query = listingQuery(params);
  if (backendStatusGroup(query.status) !== "de-listed") return;
  const user = await getCurrentUser();
  if (user?.isStaff) return;
  redirect(
    buildListingHref({
      ...query,
      status: undefined,
      page: undefined,
    }),
  );
}

function listingQuery(params: Record<string, string | string[] | undefined>): ListingQuery {
  const parsed = parseListingParams(params);
  const cityFromSearch =
    !parsed.city && parsed.search ? matchKnownCity(parsed.search) : null;
  const query = cityFromSearch
    ? { ...parsed, city: cityFromSearch, search: undefined }
    : parsed;
  // "All" mixes every inventory (active, sold, pre-con, assignments): a default
  // Active status would narrow it back to active MLS homes only.
  return query.status || query.openHouse || query.transaction === "all"
    ? query
    : { ...query, status: "Active" };
}
