import { matchKnownCity } from "@/lib/constants/cities";
import type { ListingQuery } from "@/lib/types/domain";
import { parseListingSearch } from "@/lib/utils/searchParams";

/**
 * `/listings` URL params → the ListingQuery the listings search runs.
 * Shared by `/api/properties/search` and anything that must report the same
 * total as the listings page (e.g. the homepage property-type tiles).
 */
export function listingQueryFromParams(params: URLSearchParams | string): ListingQuery {
  const parsed = parseListingSearch(params);
  const cityFromSearch =
    !parsed.city && parsed.search ? matchKnownCity(parsed.search) : null;
  const query = cityFromSearch
    ? { ...parsed, city: cityFromSearch, search: undefined }
    : parsed;
  return query.status || query.openHouse || query.livestream
    ? query
    : { ...query, status: "Active" };
}
