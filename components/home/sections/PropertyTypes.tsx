"use client";

import type { ComponentType } from "react";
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
import { isLibraryIcon } from "@/lib/icons/library";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { propertyTiles } from "@/lib/site/propertyTiles";
import { textOf } from "@/lib/site/read";
import { countTileHrefs } from "@/lib/site/tileCounts";
import { formatNumber } from "@/lib/utils/format";
import { SiteIcon } from "./SiteIcon";

/** Built-in icons Studio can pick for a card. */
const STUDIO_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  detached: IconDetached,
  semiDetached: IconSemi,
  semi: IconSemi,
  townhome: IconTownhome,
  condo: IconCondo,
  luxury: IconLuxury,
  openHouse: IconOpenHouse,
  rental: IconRental,
};

/** Studio's cards (Detached, Condo, Luxury…), each counted with the exact search it opens. */
export function PropertyTypes({ content }: { content?: Record<string, unknown> }) {
  const tiles = propertyTiles(content);
  const hrefs = tiles.map((tile) => tile.href);
  const { data: counts } = useMlsQuery<Record<string, number>>(
    ["home", "property-type-counts", hrefs.join("|")],
    () => countTileHrefs(hrefs),
    {},
  );

  if (!tiles.length) return null;

  return (
    <Section
      tone="alt"
      title={textOf(content, "title", "Explore by Property Type")}
      className="border-y border-line"
    >
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map(({ icon, label, href }, index) => {
          const count = counts?.[href];
          return (
            <li key={`${index}|${href}`} className="h-full">
              <Link
                href={href}
                className="group flex h-full flex-col items-start gap-5 rounded-control border border-transparent bg-surface p-5 shadow-card transition-all hover:border-gold/20 hover:shadow-card-hover focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-navy/40"
              >
                <SiteIcon
                  icon={isLibraryIcon(icon) ? icon : null}
                  Fallback={STUDIO_ICONS[icon] ?? IconDetached}
                  className="transition-transform group-hover:scale-110"
                />
                <span className="mt-auto flex w-full flex-wrap items-baseline justify-between gap-x-2">
                  <span className="min-w-0 break-words text-small font-medium text-ink">{label}</span>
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
