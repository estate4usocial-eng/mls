import { HOME_TYPE_PARAM } from "@/lib/api/properties";
import type { ListingQuery } from "@/lib/types/domain";
import { buildListingHref, parseListingSearch } from "@/lib/utils/searchParams";

/** The homepage's "Explore by Property Type" cards, all owned by Studio. */
export interface PropertyTile {
  icon: string;
  label: string;
  /** The search the card opens; its count is that search's total. */
  href: string;
}

/** One row on a desktop. */
export const MAX_PROPERTY_TILES = 6;

export const DEFAULT_PROPERTY_TILES: readonly PropertyTile[] = [
  { icon: "detached", label: "Detached", href: "/listings?transaction_type=sale&home_type=detached" },
  { icon: "semiDetached", label: "Semi-Detached", href: "/listings?transaction_type=sale&home_type=semi" },
  { icon: "townhome", label: "Townhouse", href: "/listings?transaction_type=sale&home_type=townhouse" },
  { icon: "condo", label: "Condo", href: "/listings?transaction_type=sale&home_type=condo" },
  // For-sale detached, 3500+ sq ft, 2+ garages.
  {
    icon: "luxury",
    label: "Luxury",
    href: "/listings?transaction_type=sale&home_type=detached&sqft_min=3500&garages_min=2",
  },
  { icon: "openHouse", label: "Open House", href: "/listings?transaction_type=sale&has_open_house=1" },
];

/** The cards to show: Studio's, in its order. A blank label or link takes the usual one for its icon. */
export function propertyTiles(content: Record<string, unknown> | undefined): PropertyTile[] {
  if (!Array.isArray(content?.items)) return [...DEFAULT_PROPERTY_TILES];
  return content.items
    .flatMap((item: unknown) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Partial<Record<keyof PropertyTile, unknown>>;
      const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
      const usual = DEFAULT_PROPERTY_TILES.find((tile) => tile.icon === row.icon);
      const label = text(row.label) || usual?.label;
      const href = text(row.href) || usual?.href;
      return label && href ? [{ icon: text(row.icon), label, href }] : [];
    })
    .slice(0, MAX_PROPERTY_TILES);
}

/** Query string of a `/listings` link, or null for any other destination. */
export function listingsSearch(href: string): string | null {
  try {
    const url = new URL(href, "https://local.invalid");
    if (url.origin !== "https://local.invalid" || url.pathname !== "/listings") return null;
    return url.search;
  } catch {
    return null;
  }
}

/** The search behind a card's link, for Studio's controls. Null when it opens another page. */
export function readTileRules(href: string): ListingQuery | null {
  const search = listingsSearch(href.trim());
  if (search === null) return null;
  const query = parseListingSearch(new URLSearchParams(search));
  const group = query.type ? HOME_TYPE_PARAM[query.type] : undefined;
  return group && !query.homeTypes?.length ? { ...query, type: undefined, homeTypes: [group] } : query;
}

/** The link after changing some of its rules; every other rule stays. */
export function writeTileRules(href: string, patch: Partial<ListingQuery>): string {
  return buildListingHref({ ...(readTileRules(href) ?? {}), ...patch, page: undefined });
}
