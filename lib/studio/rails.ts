/**
 * Homepage rails the team can pin cards to. Pinned cards always lead the rail
 * (in position order); the computed logic only fills the remaining slots.
 *
 * `featured` and `high-return` keep their own Studio screens (MLS® listing
 * search); the other three share the generic rail-pin board, backed by
 * mls-backend `/api/mls/studio/rail-pins/<rail>/`.
 */
export type PinRailId = "new-assignments" | "sold-below" | "profitable" | "sponsored";
export type RailId = "featured" | "high-return" | PinRailId;

export interface RailConfig {
  id: RailId;
  label: string;
  href: string;
  /** What fills the rail when nothing is pinned. */
  fallback: string;
  /** Public page showing the whole rail. */
  publicHref: string;
  searchPlaceholder: string;
  /** What one card is, for copy ("Add sale", "Remove assignment"). */
  noun: string;
  /** Cards the homepage rail shows, when not HOMEPAGE_RAIL_SIZE. */
  homepageSize?: number;
}

export const RAILS: RailConfig[] = [
  {
    id: "featured",
    label: "Featured homes",
    href: "/studio/featured",
    fallback: "listings matching the visitor's last search, then newest",
    publicHref: "/",
    searchPlaceholder: "Address, city, or MLS® number",
    noun: "listing",
  },
  {
    id: "new-assignments",
    label: "New assignments",
    href: "/studio/pins/new-assignments",
    fallback: "the newest approved assignments",
    publicHref: "/listings?transaction_type=assignment",
    searchPlaceholder: "Address, city, project, or submission #",
    noun: "assignment",
    homepageSize: 4,
  },
  {
    id: "high-return",
    label: "High return",
    href: "/studio/high-return",
    fallback: "the highest estimated rental yield",
    publicHref: "/high-return",
    searchPlaceholder: "Address, city, or MLS® number",
    noun: "listing",
  },
  {
    id: "sold-below",
    label: "Sold below last purchase",
    href: "/studio/pins/sold-below",
    fallback: "the most recent repeat sales that closed below their previous price",
    publicHref: "/sold-below-last-purchase",
    searchPlaceholder: "Address, city, or MLS® number",
    noun: "sale",
  },
  {
    id: "sponsored",
    label: "Sponsored listings",
    href: "/studio/pins/sponsored",
    fallback: "the listings chosen under Listings → Sponsored listings",
    publicHref: "/sponsored-listings",
    searchPlaceholder: "Address, city, brokerage, or MLS® number",
    noun: "listing",
    homepageSize: 10,
  },
  {
    id: "profitable",
    label: "Profitable investments",
    href: "/studio/pins/profitable",
    fallback: "the most recent repeat sales that closed above their previous price",
    publicHref: "/profitable-investments",
    searchPlaceholder: "Address, city, or MLS® number",
    noun: "sale",
  },
];

export const PIN_RAILS: PinRailId[] = ["new-assignments", "sold-below", "profitable", "sponsored"];

export function isPinRail(value: string): value is PinRailId {
  return (PIN_RAILS as string[]).includes(value);
}

export function railConfig(id: RailId): RailConfig {
  return RAILS.find((rail) => rail.id === id)!;
}

/** Number of cards each homepage rail shows. */
export const HOMEPAGE_RAIL_SIZE = 3;

/** Row shape returned by every rail-pin endpoint. */
export interface RailPinRow {
  key: string;
  title: string;
  subtitle: string;
  image: string | null;
  pinned: boolean;
  order: number | null;
}

export interface RailPinBody {
  pins: RailPinRow[];
  results: RailPinRow[];
}
