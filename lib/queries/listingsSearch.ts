import { matchKnownCity } from "@/lib/constants/cities";
import type { ListingQuery } from "@/lib/types/domain";
import { parseListingSearch } from "@/lib/utils/searchParams";

/*
 * Shared by the client listings hooks (lib/queries/properties.ts) and the
 * server prefetch (lib/queries/server.ts). Not a "use client" module, so a
 * Server Component gets the real functions and builds the same cache key.
 */

/** Stable cache key from a listings URL (or relative search string). */
export function listingsSearchKey(search: string | URLSearchParams): string {
  const params = new URLSearchParams(
    typeof search === "string"
      ? search.startsWith("?")
        ? search.slice(1)
        : search
      : search,
  );
  // Presentation-only — must not bust the search cache or refetch.
  params.delete("view");
  params.sort();
  return params.toString();
}

/** Same defaults as the listings page (For sale when unset). */
export function listingQueryFromSearch(params: URLSearchParams | string): ListingQuery {
  const parsed = parseListingSearch(params);
  const cityFromSearch =
    !parsed.city && parsed.search ? matchKnownCity(parsed.search) : null;
  const query = cityFromSearch
    ? { ...parsed, city: cityFromSearch, search: undefined }
    : parsed;
  const transaction = query.transaction ?? "sale";
  if (transaction === "sold") {
    return {
      ...query,
      transaction: "sold",
      status: query.status ?? "Sold",
      openHouse: undefined,
      livestream: undefined,
    };
  }
  if (query.status || query.openHouse || query.livestream) return { ...query, transaction };
  return { ...query, transaction, status: "Active" };
}

