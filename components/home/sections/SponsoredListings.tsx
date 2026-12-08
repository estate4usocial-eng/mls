"use client";

import { PropertyCard } from "@/components/property/PropertyCard";
import { Section } from "@/components/ui/Section";
import { getSponsoredListings } from "@/lib/api/sponsored";
import { HOME_RAIL_LIMIT } from "@/lib/home/rails";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";
import type { PropertySummary } from "@/lib/types/domain";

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

/**
 * Homepage "Sponsored listings" section (3 cards, like Featured homes): listings pinned in Studio → Homepage
 * pins → Sponsored listings first, then the MLS® listings chosen by brokerage,
 * agent or MLS® number. Hidden when there are none.
 */
export function SponsoredListings({ content }: { content?: Record<string, unknown> }) {
  const { data, isPending } = useMlsQuery<PropertySummary[] | null>(
    ["home", "sponsored-listings"],
    async () => {
      const sponsored = await getSponsoredListings({ pageSize: HOME_RAIL_LIMIT }, { cache: "no-store" }).catch(() => null);
      return sponsored?.listings.length ? sponsored.listings : null;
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
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {data.slice(0, HOME_RAIL_LIMIT).map((listing) => (
          <PropertyCard key={listing.id} property={listing} />
        ))}
      </div>
    </Section>
  );
}
