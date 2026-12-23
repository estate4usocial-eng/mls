"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import {
  IconCondo,
  IconDetached,
  IconLuxury,
  IconOpenHouse,
  IconSemi,
  IconTownhome,
} from "@/components/home/icons";
import { Section } from "@/components/ui/Section";
import { getPropertyTypes, searchProperties } from "@/lib/api/properties";
import { listingQueryFromParams } from "@/lib/search/listingQueryFromParams";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import type { PropertyTypeFacet, UiPropertyType } from "@/lib/types/domain";
import { textOf } from "@/lib/site/read";
import { isLibraryIcon } from "@/lib/icons/library";
import { SiteIcon } from "./SiteIcon";
import { formatNumber } from "@/lib/utils/format";

/** Canonical explore tiles — order matches GET property-types. */
const TILES: Array<{
  icon: string;
  /** Alternate CMS icon keys that map onto this tile. */
  iconAliases?: string[];
  label: string;
  href: string;
  Icon: ComponentType<{ className?: string }>;
  uiType: UiPropertyType;
}> = [
  {
    icon: "detached",
    label: "Detached",
    href: "/listings?type=Detached",
    Icon: IconDetached,
    uiType: "Detached",
  },
  {
    icon: "semiDetached",
    iconAliases: ["semi"],
    label: "Semi-Detached",
    href: "/listings?type=Semi-Detached",
    Icon: IconSemi,
    uiType: "Semi-Detached",
  },
  {
    icon: "townhome",
    label: "Townhomes",
    href: "/listings?type=Townhome",
    Icon: IconTownhome,
    uiType: "Townhome",
  },
  {
    icon: "condo",
    label: "Condos",
    href: "/listings?type=Condo",
    Icon: IconCondo,
    uiType: "Condo",
  },
  {
    icon: "luxury",
    label: "Luxury",
    // For-sale detached, ≥3500 sq ft, 2+ garages.
    href: "/listings?type=Detached&sqft_min=3500&garages_min=2",
    Icon: IconLuxury,
    uiType: "Luxury",
  },
  {
    icon: "openHouse",
    label: "Open Houses",
    href: "/listings?openHouse=1",
    Icon: IconOpenHouse,
    uiType: "Open Houses",
  },
];

function tileKeys(tile: (typeof TILES)[number]): string[] {
  return [tile.icon, ...(tile.iconAliases ?? [])];
}

/** Query string of a `/listings` link, or null for any other destination. */
function listingsSearch(href: string): string | null {
  try {
    const url = new URL(href, "https://local.invalid");
    if (url.origin !== "https://local.invalid" || url.pathname !== "/listings") return null;
    return url.search;
  } catch {
    return null;
  }
}

/** href → listings total, run through the same query path as /listings. */
async function countTileHrefs(hrefs: string[]): Promise<Record<string, number> | null> {
  const unique = Array.from(new Set(hrefs));
  const totals = await Promise.all(
    unique.map(async (href) => {
      const search = listingsSearch(href);
      if (search === null) return [href, undefined] as const;
      try {
        const query = listingQueryFromParams(search);
        const result = await searchProperties({ ...query, limit: 1, offset: 0 });
        // Window-scanned (approximate) totals would undercount; skip them.
        return [href, result.approximate ? undefined : result.total] as const;
      } catch {
        return [href, undefined] as const;
      }
    }),
  );
  const out: Record<string, number> = {};
  for (const [href, total] of totals) {
    if (typeof total === "number") out[href] = total;
  }
  // Every count failed → keep the backend placeholders instead of blanks.
  return Object.keys(out).length ? out : null;
}

export function PropertyTypes({ content }: { content?: Record<string, unknown> }) {
  const { data: facets = [] } = useMlsQuery<PropertyTypeFacet[]>(
    ["home", "property-types"],
    () => getPropertyTypes(),
    [],
  );

  const counts = new Map<string, number>();
  for (const facet of facets) {
    if (!facet.uiType || facet.count <= 0) continue;
    counts.set(facet.uiType, (counts.get(facet.uiType) ?? 0) + facet.count);
  }

  // Studio rows override a tile's label, link and icon. A built-in icon key
  // names its tile; a library icon ("lucide:…") can't, so that row keeps the
  // tile at its own position in the list.
  const custom = Array.isArray(content?.items) ? content.items : [];
  const customByIcon = new Map<string, { label?: string; href?: string; icon?: string }>();
  custom.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const row = item as { icon?: string; label?: string; href?: string };
    const named = row.icon ? TILES.find((tile) => tileKeys(tile).includes(row.icon!)) : undefined;
    const tile = named ?? (isLibraryIcon(row.icon) ? TILES[index] : undefined);
    if (tile && !customByIcon.has(tile.icon)) customByIcon.set(tile.icon, row);
  });

  // Prefer API order when every tile has a matching facet; otherwise keep TILES order.
  const byUiType = new Map(TILES.map((tile) => [tile.uiType, tile]));
  const fromApi = facets
    .map((facet) => (facet.uiType ? byUiType.get(facet.uiType) : undefined))
    .filter((tile): tile is (typeof TILES)[number] => Boolean(tile));
  const ordered =
    fromApi.length === TILES.length
      ? fromApi
      : TILES;

  const tiles = ordered.map((tile) => {
    const override = customByIcon.get(tile.icon);
    // Studio's href wins for every tile (Luxury included); the code default
    // is only the fallback when the admin leaves it blank.
    return {
      ...tile,
      label: override?.label?.trim() || tile.label,
      href: override?.href?.trim() || tile.href,
      glyph: override?.icon && isLibraryIcon(override.icon) ? override.icon : null,
    };
  });

  // Count each tile with the exact search its link opens, so the number matches
  // the total on /listings (and follows Studio href edits). The backend
  // property-types counts use their own fixed rules, so they are only the
  // placeholder until these arrive, and are dropped for a non-/listings link.
  const hrefKey = tiles.map((tile) => tile.href).join("|");
  const { data: hrefCounts } = useMlsQuery<Record<string, number> | null>(
    ["home", "property-type-counts", hrefKey],
    () => countTileHrefs(tiles.map((tile) => tile.href)),
    null,
  );

  return (
    <Section
      tone="alt"
      title={textOf(content, "title", "Explore by Property Type")}
      className="border-y border-line"
    >
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map(({ label, href, Icon, glyph, uiType }) => {
          const count = hrefCounts
            ? hrefCounts[href]
            : listingsSearch(href) !== null
              ? counts.get(uiType)
              : undefined;
          return (
            <li key={uiType} className="h-full">
              <Link
                href={href}
                className="group flex h-full flex-col items-start gap-5 rounded-control border border-transparent bg-surface p-5 shadow-card transition-all hover:border-gold/20 hover:shadow-card-hover focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-navy/40"
              >
                <SiteIcon icon={glyph} Fallback={Icon} className="transition-transform group-hover:scale-110" />
                <span className="flex w-full items-baseline justify-between gap-2">
                  <span className="text-small font-medium text-ink">{label}</span>
                  {count !== undefined && (
                    <span className="text-caption text-ink-muted">{formatNumber(count)}</span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
