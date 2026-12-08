import type { Metadata } from "next";
import { PropertyCard } from "@/components/property/PropertyCard";
import { Eyebrow } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { getSponsoredListings, type SponsoredPage } from "@/lib/api/sponsored";
import { formatNumber } from "@/lib/utils/format";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Sponsored listings",
  description: "Homes for sale promoted by brokerages and agents we work with across the GTA.",
  alternates: { canonical: "/sponsored-listings" },
};

const PAGE_SIZE = 24;

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/**
 * Sponsored listings: MLS® listings chosen in Studio → Sponsored listings,
 * pinned ones first.
 */
export default async function SponsoredListingsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const page = Math.max(1, Number(first(params.page)) || 1);

  let sponsored: SponsoredPage | null = null;
  try {
    sponsored = await getSponsoredListings({ page, pageSize: PAGE_SIZE });
  } catch {
    sponsored = null;
  }

  const totalPages = sponsored ? Math.max(1, Math.ceil(sponsored.count / PAGE_SIZE)) : 1;
  const href = (p: number) => (p > 1 ? `/sponsored-listings?page=${p}` : "/sponsored-listings");

  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>Sponsored</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Sponsored listings</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            Homes promoted by brokerages and agents we work with. Sponsored placement is paid; it doesn&apos;t change
            the listing details, which come from the MLS® feed.
          </p>
        </div>
      </header>

      <div className="container-page py-10 sm:py-12">
        {!sponsored ? (
          <ErrorState title="Couldn't load sponsored listings" description="Please refresh the page in a moment." />
        ) : sponsored.listings.length === 0 ? (
          <EmptyState
            title="No sponsored listings right now"
            description="Check back soon, or browse every home for sale."
            action={{ label: "Browse all homes", href: "/listings" }}
          />
        ) : (
          <>
            <p className="mb-6 text-small text-ink-muted" aria-live="polite">
              {formatNumber(sponsored.count)} sponsored {sponsored.count === 1 ? "listing" : "listings"}
            </p>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {sponsored.listings.map((property, index) => (
                <li key={property.id} className="h-full">
                  <PropertyCard property={property} priority={index < 4} />
                </li>
              ))}
            </ul>
            {totalPages > 1 ? (
              <div className="mt-10">
                <Pagination page={page} totalPages={totalPages} buildHref={href} />
              </div>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
