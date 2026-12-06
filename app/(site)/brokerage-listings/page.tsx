import type { Metadata } from "next";
import { NavChip } from "@/components/navigation/NavChip";
import { PendingNavigationProvider } from "@/components/navigation/PendingNavigation";
import { EstateListingCard } from "@/components/property/EstateListingCard";
import { Eyebrow } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState, ErrorState } from "@/components/ui/States";
import {
  listPublicEstateListings,
  type PublicEstateSort,
  type StudioListingPage,
} from "@/lib/api/estateListings";
import { formatNumber } from "@/lib/utils/format";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Brokerage listings",
  description:
    "Homes for sale listed directly with our brokerage across the GTA, including exclusive listings you won't find in the MLS® feed.",
  alternates: { canonical: "/brokerage-listings" },
};

const PAGE_SIZE = 24;

const SORTS: Array<{ id: PublicEstateSort; label: string }> = [
  { id: "newest", label: "Newest" },
  { id: "price_asc", label: "Price: low to high" },
  { id: "price_desc", label: "Price: high to low" },
];

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/**
 * Every published brokerage listing (Studio → Brokerage listings), with search,
 * sort and pages in the URL so results can be shared and crawled.
 */
export default async function BrokerageListingsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const q = first(params.q).trim().slice(0, 80);
  const rawSort = first(params.sort);
  const sort: PublicEstateSort = SORTS.some((s) => s.id === rawSort) ? (rawSort as PublicEstateSort) : "newest";
  const page = Math.max(1, Number(first(params.page)) || 1);

  let result: StudioListingPage | null = null;
  try {
    result = await listPublicEstateListings({ search: q, sort, page, pageSize: PAGE_SIZE });
  } catch {
    result = null;
  }

  const href = (next: { sort?: PublicEstateSort; page?: number }) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    const nextSort = next.sort ?? sort;
    if (nextSort !== "newest") query.set("sort", nextSort);
    const nextPage = next.page ?? 1;
    if (nextPage > 1) query.set("page", String(nextPage));
    const qs = query.toString();
    return qs ? `/brokerage-listings?${qs}` : "/brokerage-listings";
  };

  const totalPages = result ? Math.max(1, Math.ceil(result.count / PAGE_SIZE)) : 1;

  return (
    <PendingNavigationProvider>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>Exclusive to HomeAtlas</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Brokerage listings</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            Homes listed directly with our brokerage. Some of them aren&apos;t in the MLS® feed, so you
            won&apos;t see them on other sites.
          </p>

          <form action="/brokerage-listings" method="get" role="search" className="mt-6 flex max-w-xl gap-2">
            <label htmlFor="brokerage-search" className="sr-only">
              Search brokerage listings
            </label>
            <input
              id="brokerage-search"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="City, address or title"
              className="h-11 min-w-0 flex-1 rounded-control border border-line bg-surface px-4 text-small text-ink placeholder:text-ink-subtle hover:border-ink-subtle focus-visible:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/15"
            />
            {sort !== "newest" ? <input type="hidden" name="sort" value={sort} /> : null}
            <button
              type="submit"
              className="h-11 shrink-0 rounded-control bg-navy px-5 text-small font-semibold text-white transition-colors hover:bg-navy-deep"
            >
              Search
            </button>
          </form>

          <nav aria-label="Sort listings" className="mt-4 flex flex-wrap gap-2">
            {SORTS.map((option) => (
              <NavChip key={option.id} href={href({ sort: option.id })} current={option.id === sort} scroll={false}>
                {option.label}
              </NavChip>
            ))}
          </nav>
        </div>
      </header>

      <div className="container-page py-10 sm:py-12">
        {!result ? (
          <ErrorState
            title="Couldn't load brokerage listings"
            description="Please refresh the page in a moment."
          />
        ) : result.items.length === 0 ? (
          <EmptyState
            title={q ? `No brokerage listings match “${q}”` : "No brokerage listings right now"}
            description={
              q ? "Try a different city or street name." : "New listings appear here as soon as they're published."
            }
            action={q ? { label: "Clear search", href: "/brokerage-listings" } : { label: "Browse all homes", href: "/listings" }}
          />
        ) : (
          <>
            <p className="mb-6 text-small text-ink-muted" aria-live="polite">
              {formatNumber(result.count)} {result.count === 1 ? "listing" : "listings"}
              {q ? ` matching “${q}”` : ""}
            </p>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {result.items.map((listing) => (
                <li key={listing.id} className="h-full">
                  <EstateListingCard listing={listing} />
                </li>
              ))}
            </ul>
            <div className="mt-10">
              <Pagination page={page} totalPages={totalPages} buildHref={(p) => href({ page: p })} />
            </div>
          </>
        )}
      </div>
    </PendingNavigationProvider>
  );
}
