"use client";

import { EstateListingCard } from "@/components/property/EstateListingCard";
import { ScrollRail } from "@/components/ui/ScrollRail";
import { Section } from "@/components/ui/Section";
import { listPublicEstateListings, type StudioListingSummary } from "@/lib/api/estateListings";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";

const RAIL_LIMIT = 10;

export const BROKERAGE_LISTINGS_HREF = "/brokerage-listings";

/**
 * Homepage "Brokerage listings" rail: published listings the team adds under
 * Studio → Brokerage listings (not the MLS® feed). Featured ones lead, then
 * the most recently updated. Hidden when there are none.
 */
export function BrokerageListings({ content }: { content?: Record<string, unknown> }) {
  const { data, isPending } = useMlsQuery<StudioListingSummary[] | null>(
    ["home", "brokerage-listings"],
    async () => {
      const page = await listPublicEstateListings({ sort: "newest", pageSize: 40 }, { cache: "no-store" }).catch(
        () => null,
      );
      if (!page?.items.length) return null;
      // Stable: featured first, each group keeps newest-first order.
      return [...page.items].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured)).slice(0, RAIL_LIMIT);
    },
    null,
  );

  if (isPending && data === undefined) return null;
  if (!data || data.length === 0) return null;

  return (
    <Section
      eyebrow={textOf(content, "eyebrow", "Exclusive to HomeAtlas")}
      title={textOf(content, "title", "Brokerage Listings")}
      action={{
        label: textOf(content, "actionLabel", "View all"),
        href: textOf(content, "actionHref", BROKERAGE_LISTINGS_HREF),
      }}
    >
      <ScrollRail label="Brokerage listings" listClassName="gap-5 pb-2">
        {data.map((listing) => (
          <li key={listing.id} className="w-[280px] shrink-0 snap-start sm:w-[300px]">
            <EstateListingCard listing={listing} headingLevel="h3" />
          </li>
        ))}
      </ScrollRail>
    </Section>
  );
}
