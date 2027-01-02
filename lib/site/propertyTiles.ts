/**
 * The homepage's "Explore by Property Type" tiles that Studio owns. Property
 * types themselves come from the database; Studio adds tiles after them.
 */
export interface PropertyTile {
  icon: string;
  label: string;
  href: string;
}

export const DEFAULT_PROPERTY_TILES: readonly PropertyTile[] = [
  // For-sale detached, 3500+ sq ft, 2+ garages.
  { icon: "luxury", label: "Luxury", href: "/listings?type=Detached&sqft_min=3500&garages_min=2" },
  { icon: "openHouse", label: "Open Houses", href: "/listings?openHouse=1" },
];

/**
 * A link to nothing but one broad type ("/listings?type=Condo", with or without "for sale"): the tiles
 * saved before the types came from the database, which now replace them.
 */
function isBroadTypeLink(href: string): boolean {
  const [path, search = ""] = href.split("?");
  if (path !== "/listings") return false;
  const params = new URLSearchParams(search);
  // The tiles are for-sale homes already, so this adds nothing.
  if (params.get("transaction_type") === "sale") params.delete("transaction_type");
  const keys = [...params.keys()];
  return keys.length === 1 && (keys[0] === "type" || keys[0] === "home_type");
}

export function extraPropertyTiles(content: Record<string, unknown> | undefined): PropertyTile[] {
  if (!Array.isArray(content?.items)) return [...DEFAULT_PROPERTY_TILES];
  return content.items.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Partial<Record<keyof PropertyTile, unknown>>;
    const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
    const usual = DEFAULT_PROPERTY_TILES.find((tile) => tile.icon === row.icon);
    const label = text(row.label) || usual?.label;
    const href = text(row.href) || usual?.href;
    return label && href && !isBroadTypeLink(href) ? [{ icon: text(row.icon), label, href }] : [];
  });
}
