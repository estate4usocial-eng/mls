import { searchProperties } from "@/lib/api/properties";
import { listingQueryFromParams } from "@/lib/search/listingQueryFromParams";
import { listingsSearch } from "@/lib/site/propertyTiles";

/** Homes a card's link finds, run through the same query path as /listings. */
export async function countTileHref(href: string): Promise<number | undefined> {
  const search = listingsSearch(href);
  if (search === null) return undefined;
  try {
    const result = await searchProperties({ ...listingQueryFromParams(search), limit: 1, offset: 0 });
    // Window-scanned (approximate) totals would undercount; skip them.
    return result.approximate ? undefined : result.total;
  } catch {
    return undefined;
  }
}

/** href → listings total. Links without a count are left out. */
export async function countTileHrefs(hrefs: string[]): Promise<Record<string, number>> {
  const unique = Array.from(new Set(hrefs));
  const totals = await Promise.all(unique.map(async (href) => [href, await countTileHref(href)] as const));
  return Object.fromEntries(totals.filter((entry): entry is readonly [string, number] => entry[1] !== undefined));
}
