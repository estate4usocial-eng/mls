"use client";

import { useState, type ComponentType } from "react";
import { Building2, Store, Trees, type LucideIcon } from "lucide-react";
import Link from "next/link";
import {
  IconCondo,
  IconDetached,
  IconLuxury,
  IconOpenHouse,
  IconRental,
  IconSemi,
  IconTownhome,
} from "@/components/home/icons";
import { Section } from "@/components/ui/Section";
import { Skeleton } from "@/components/ui/States";
import { searchProperties } from "@/lib/api/properties";
import { isLibraryIcon } from "@/lib/icons/library";
import { usePropertyTypes } from "@/lib/queries/properties";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { propertyTypeChoices } from "@/lib/search/facetChoices";
import { homeTypeGroup } from "@/lib/search/homeTypeValue";
import { listingQueryFromParams } from "@/lib/search/listingQueryFromParams";
import { extraPropertyTiles } from "@/lib/site/propertyTiles";
import { textOf } from "@/lib/site/read";
import type { HomeTypeKey } from "@/lib/types/domain";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";
import { SiteIcon } from "./SiteIcon";

type Glyph = ComponentType<{ className?: string }>;

/** A library icon drawn like the homepage's own: 24px, gold. */
const gold = (Icon: LucideIcon): Glyph =>
  function GoldIcon({ className }) {
    return <Icon size={24} strokeWidth={1.75} aria-hidden className={cn("shrink-0 text-gold", className)} />;
  };

/** A new type the board adds gets its group's icon. */
const GROUP_ICONS: Partial<Record<HomeTypeKey, Glyph>> = {
  detached: IconDetached,
  semi: IconSemi,
  townhouse: IconTownhome,
  condo: IconCondo,
  multiplex: gold(Building2),
  land: gold(Trees),
  commercial: gold(Store),
};

/** Built-in icons Studio can pick for the tiles it adds. */
const STUDIO_ICONS: Record<string, Glyph> = {
  detached: IconDetached,
  semiDetached: IconSemi,
  semi: IconSemi,
  townhome: IconTownhome,
  condo: IconCondo,
  luxury: IconLuxury,
  openHouse: IconOpenHouse,
  rental: IconRental,
};

/** Two full rows on a desktop, Studio's tiles included; the rest opens on request. */
const FIRST_TILES = 12;

interface Tile {
  key: string;
  label: string;
  href: string;
  Icon: Glyph;
  glyph: string | null;
  count: number | undefined;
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
async function countTileHrefs(hrefs: string[]): Promise<Record<string, number>> {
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
  return out;
}

/**
 * Every property type the for-sale listings have, straight from the database
 * and with the same names, counts and links as the Home type dropdown, then
 * the tiles Studio adds (Luxury, Open Houses).
 */
export function PropertyTypes({ content }: { content?: Record<string, unknown> }) {
  const [showAll, setShowAll] = useState(false);
  const types = usePropertyTypes("transaction_type=sale");

  // Each added tile is counted with the exact search its link opens.
  const extras = extraPropertyTiles(content);
  const { data: hrefCounts } = useMlsQuery<Record<string, number>>(
    ["home", "property-type-counts", extras.map((tile) => tile.href).join("|")],
    () => countTileHrefs(extras.map((tile) => tile.href)),
    {},
  );

  const typeTiles: Tile[] = propertyTypeChoices(types.data ?? null, ["detached", "semi", "townhouse", "condo"], []).map(
    ({ value, label, count }) => ({
      key: value,
      label,
      href: `/listings?${new URLSearchParams({ transaction_type: "sale", home_type: value })}`,
      Icon: GROUP_ICONS[homeTypeGroup(value) ?? "other"] ?? IconDetached,
      glyph: null,
      count,
    }),
  );
  // Homes first: businesses and offices follow every type people live in.
  const isCommercial = (tile: Tile) => homeTypeGroup(tile.key) === "commercial";
  const ordered = [...typeTiles.filter((tile) => !isCommercial(tile)), ...typeTiles.filter(isCommercial)];
  const extraTiles: Tile[] = extras.map((tile) => ({
    key: `${tile.href}|${tile.label}`,
    label: tile.label,
    href: tile.href,
    Icon: STUDIO_ICONS[tile.icon] ?? IconDetached,
    glyph: isLibraryIcon(tile.icon) ? tile.icon : null,
    count: hrefCounts?.[tile.href],
  }));
  const room = Math.max(0, FIRST_TILES - extraTiles.length);
  const hidden = typeTiles.length > room;
  const tiles = [...(showAll ? ordered : ordered.slice(0, room)), ...extraTiles];

  return (
    <Section
      tone="alt"
      title={textOf(content, "title", "Explore by Property Type")}
      className="border-y border-line"
    >
      <ul id="property-type-tiles" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {types.isPending
          ? Array.from({ length: FIRST_TILES }, (_, index) => (
              <li key={index}>
                <Skeleton className="h-[7.5rem] w-full rounded-control" />
              </li>
            ))
          : tiles.map(({ key, label, href, Icon, glyph, count }) => (
              <li key={key} className="h-full">
                <Link
                  href={href}
                  className="group flex h-full flex-col items-start gap-5 rounded-control border border-transparent bg-surface p-5 shadow-card transition-all hover:border-gold/20 hover:shadow-card-hover focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-navy/40"
                >
                  <SiteIcon icon={glyph} Fallback={Icon} className="transition-transform group-hover:scale-110" />
                  <span className="mt-auto flex w-full flex-wrap items-baseline justify-between gap-x-2">
                    <span className="min-w-0 break-words text-small font-medium text-ink">{label}</span>
                    {count !== undefined && (
                      <span className="text-caption text-ink-muted">{formatNumber(count)}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
      </ul>
      {!types.isPending && hidden ? (
        <div className="mt-6 text-center">
          <button
            type="button"
            aria-expanded={showAll}
            aria-controls="property-type-tiles"
            onClick={() => setShowAll((open) => !open)}
            className="rounded-control border border-line bg-surface px-5 py-2.5 text-small font-medium text-ink transition-colors hover:border-gold/40 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-navy/40"
          >
            {showAll ? "Show fewer property types" : `Show all ${typeTiles.length} property types`}
          </button>
        </div>
      ) : null}
    </Section>
  );
}
