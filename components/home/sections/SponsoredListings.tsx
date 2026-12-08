"use client";

import { EstateListingCard } from "@/components/property/EstateListingCard";
import { PropertyCard } from "@/components/property/PropertyCard";
import { ScrollRail } from "@/components/ui/ScrollRail";
import { Section } from "@/components/ui/Section";
import { listPublicEstateListings, type StudioListingSummary } from "@/lib/api/estateListings";
import { getSponsoredListings } from "@/lib/api/sponsored";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";
import type { PropertySummary } from "@/lib/types/domain";

const RAIL_LIMIT = 10;

export const SPONSORED_LISTINGS_HREF = "/sponsored-listings";

/**
 * Copy saved while this section was "Brokerage listings". Those values were
 * the old defaults, not choices, so they read as the new defaults.
 */
const LEGACY_COPY: Record<string, string> = {
  "Brokerage Listings": "",
  "Exclusive to HomeAtlas": "",
  "/brokerage-listings": "",
};

function copy(content: Record<string, unknown> | undefined, key: string, fallback: string) {
  const value = textOf(content, key, fallback);
  return value in LEGACY_COPY ? fallback : value;
}

type RailItem = { kind: "mls"; listing: PropertySummary } | { kind: "own"; listing: StudioListingSummary };

/**
 * Homepage "Sponsored listings" rail. Order: listings pinned in Studio →
 * Homepage pins → Sponsored listings, then the team's own brokerage listings
 * (when the Studio setting allows them), then the MLS® listings chosen by
 * brokerage, agent or MLS® number. Hidden when there are none.
 */
export function SponsoredListings({ content }: { content?: Record<string, unknown> }) {
  const { data, isPending } = useMlsQuery<RailItem[] | null>(
    ["home", "sponsored-listings"],
    async () => {
      const sponsored = await getSponsoredListings({ pageSize: RAIL_LIMIT }, { cache: "no-store" }).catch(() => null);
      const own =
        sponsored?.includeBrokerageListings === false
          ? []
          : ((await listPublicEstateListings({ sort: "newest", pageSize: RAIL_LIMIT }, { cache: "no-store" }).catch(
              () => null,
            ))?.items ?? []);
      const mls = sponsored?.listings ?? [];
      const items: RailItem[] = [
        ...mls.filter((listing) => listing.isPinned).map((listing) => ({ kind: "mls" as const, listing })),
        // Featured first, each group keeps newest-first order.
        ...[...own]
          .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
          .map((listing) => ({ kind: "own" as const, listing })),
        ...mls.filter((listing) => !listing.isPinned).map((listing) => ({ kind: "mls" as const, listing })),
      ].slice(0, RAIL_LIMIT);
      return items.length ? items : null;
    },
    null,
  );

  if (isPending && data === undefined) return null;
  if (!data || data.length === 0) return null;

  return (
    <Section
      eyebrow={copy(content, "eyebrow", "Sponsored")}
      title={copy(content, "title", "Sponsored Listings")}
      action={{
        label: textOf(content, "actionLabel", "View all"),
        href: copy(content, "actionHref", SPONSORED_LISTINGS_HREF),
      }}
    >
      <ScrollRail label="Sponsored listings" listClassName="gap-5 pb-2">
        {data.map((item) => (
          <li key={`${item.kind}-${item.listing.id}`} className="w-[280px] shrink-0 snap-start sm:w-[300px]">
            {item.kind === "mls" ? (
              <PropertyCard property={item.listing} />
            ) : (
              <EstateListingCard listing={item.listing} headingLevel="h3" />
            )}
          </li>
        ))}
      </ScrollRail>
    </Section>
  );
}
