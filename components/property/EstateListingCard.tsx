import Link from "next/link";
import { SafeImage } from "@/components/ui/SafeImage";
import type { StudioListingSummary } from "@/lib/api/estateListings";
import { estateListingPath } from "@/lib/seo/urls";
import { EMPTY, formatNumber, formatPrice } from "@/lib/utils/format";

/** Card for brokerage (non-MLS®) listings: the homepage Sponsored rail and /sponsored-listings. */
export function EstateListingCard({
  listing,
  headingLevel = "h2",
}: {
  listing: StudioListingSummary;
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  const facts = [
    listing.propertyType,
    listing.bedrooms !== null ? `${formatNumber(listing.bedrooms)} bd` : null,
    listing.bathrooms !== null ? `${formatNumber(listing.bathrooms)} ba` : null,
  ].filter(Boolean);
  const place = [listing.address, listing.city].filter(Boolean).join(", ");
  const sold = listing.standardStatus && !/^active$/i.test(listing.standardStatus);

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-surface border border-line bg-surface shadow-card transition-shadow hover:shadow-card-hover has-[a:focus-visible]:border-navy">
      <div className="relative h-[190px] overflow-hidden bg-surface-alt">
        <p className="absolute left-3 top-3 z-10 rounded-full bg-navy px-3 py-1 text-caption font-medium text-white">
          Brokerage
        </p>
        {listing.isFeatured ? (
          <p className="absolute right-3 top-3 z-10 rounded-full bg-gold px-3 py-1 text-caption font-medium text-ink">
            Featured
          </p>
        ) : null}
        <SafeImage
          src={listing.image}
          alt={`${listing.title} photo`}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
          unoptimized
        />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-h3 text-ink">{formatPrice(listing.listPrice)}</p>
        <Heading className="mt-1 line-clamp-2 text-small font-semibold text-ink">
          <Link
            href={estateListingPath(listing.id)}
            className="outline-none before:absolute before:inset-0 before:rounded-surface group-hover:text-navy"
          >
            {listing.title}
          </Link>
        </Heading>
        <p className="mt-1 line-clamp-1 text-caption text-ink-muted">{place || EMPTY}</p>
        {facts.length > 0 || sold ? (
          <p className="mt-auto flex flex-wrap items-center gap-x-2 pt-3 text-caption text-ink-muted">
            {facts.length > 0 ? <span>{facts.join(" · ")}</span> : null}
            {sold ? (
              <span className="rounded-full bg-surface-alt px-2 py-0.5 font-medium text-ink-soft">
                {listing.standardStatus}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </article>
  );
}
