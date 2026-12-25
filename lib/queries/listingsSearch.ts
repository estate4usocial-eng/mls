import { matchKnownCity } from "@/lib/constants/cities";
import type { ListingQuery, ListingTransaction } from "@/lib/types/domain";
import { parseListingSearch } from "@/lib/utils/searchParams";

/*
 * Shared by the client listings hooks (lib/queries/properties.ts) and the
 * server prefetch (lib/queries/server.ts). Not a "use client" module, so a
 * Server Component gets the real functions and builds the same cache key.
 */

/** Transaction type a listings URL means (`transaction_type`, legacy `tx`, `type=Rental`). */
export function parseTransactionParam(params: URLSearchParams): ListingTransaction {
  const raw = (params.get("transaction_type") || params.get("tx") || "").toLowerCase();
  if (raw === "rent" || params.get("type") === "Rental") return "rent";
  if (raw === "sold") return "sold";
  if (raw === "all") return "all";
  if (raw === "precon") return "precon";
  if (raw === "assignment") return "assignment";
  return "sale";
}

/**
 * The canonical form of a listings URL's params: `transaction_type` always
 * set (a bare /listings means For sale), legacy `tx` dropped. The filters bar
 * rewrites the address bar to this on load, and the search cache key uses it
 * too, so `/listings` and `/listings?transaction_type=sale` share one entry.
 * Without that, the rewrite made the results the server sent look like a
 * different search: the browser fetched them again, and going back to the
 * list from a home waited on the backend.
 */
export function withTransactionType(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  if (!next.get("transaction_type")) next.set("transaction_type", parseTransactionParam(params));
  next.delete("tx");
  return next;
}

/** Stable cache key from a listings URL (or relative search string). */
export function listingsSearchKey(search: string | URLSearchParams): string {
  const params = withTransactionType(new URLSearchParams(
    typeof search === "string"
      ? search.startsWith("?")
        ? search.slice(1)
        : search
      : search,
  ));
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
  // "All" mixes every inventory (active, sold, pre-con, assignments): a default
  // Active status would narrow it back to active MLS homes only.
  if (transaction === "all") return { ...query, transaction };
  return { ...query, transaction, status: "Active" };
}

