"use client";

import { ListingBrokerage } from "@/components/property/ListingBrokerage";
import Link from "next/link";
import { SafeImage } from "@/components/ui/SafeImage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/States";
import { similarQuery } from "@/lib/queries/propertyDetail";
import { propertyPath } from "@/lib/seo/urls";
import type { PropertyDetail, PropertySummary } from "@/lib/types/domain";
import { EMPTY, formatLeasePrice, formatPrice } from "@/lib/utils/format";

/**
 * Aside rail of similar homes — client fetch so Network shows `/api/mls/…` JSON.
 */
export function SimilarHomes({ property }: { property: PropertyDetail }) {
  const client = useQueryClient();
  const { data: similar, isPending } = useQuery(similarQuery(property, client));

  if (isPending) {
    return (
      <section className="rounded-2xl border border-line p-4 sm:p-5" role="status" aria-label="Loading similar homes">
        <Skeleton className="mb-4 h-5 w-40" />
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="h-12 w-16 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }
  if (!similar || similar.length === 0) return null;

  const city = property.community;
  return (
    <section className="rounded-2xl border border-line p-4 sm:p-5">
      <h2 className="mb-4 text-[15px] font-semibold text-ink">
        Similar{city ? ` in ${city}` : " nearby"}
      </h2>
      <ul className="space-y-1">
        {similar.slice(0, 3).map((item) => (
          <li key={item.id}>
            <CompactSimilar property={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CompactSimilar({ property }: { property: PropertySummary }) {
  const price =
    property.price === null
      ? EMPTY
      : property.isLease
        ? formatLeasePrice(property.price)
        : formatPrice(property.price);
  return (
    <div className="relative -mx-2 flex gap-3 rounded-xl p-2 hover:bg-surface-alt">
      <Link
        href={propertyPath(property.id, property.address, property.community)}
        aria-label={property.address}
        className="absolute inset-0 z-[1] rounded-xl"
      />
      <SafeImage
        src={property.image}
        alt=""
        width={64}
        height={48}
        className="h-12 w-16 shrink-0 rounded-lg object-cover"
      />
      <div className="min-w-0">
        <span className="block text-[13px] font-semibold text-ink">{price}</span>
        <span className="block truncate text-[11px] text-ink-muted">{property.address}</span>
        <span className="block text-[11px] text-ink-muted">
          {property.bedsLabel ?? property.beds ?? EMPTY}bd · {property.bathsLabel ?? property.baths ?? EMPTY}ba
          {property.type ? ` · ${property.type}` : ""}
        </span>
        <ListingBrokerage name={property.listingBrokerage} realtorUrl={property.realtorUrl} className="mt-1" />
      </div>
    </div>
  );
}
