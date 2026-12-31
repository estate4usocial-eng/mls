"use client";

import { PropertyCard } from "@/components/property/PropertyCard";
import { absoluteUrl, JsonLd } from "@/components/seo/JsonLd";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState, ErrorState, PropertyGridSkeleton } from "@/components/ui/States";
import { compareProperties, searchProperties } from "@/lib/api/properties";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { propertyPath } from "@/lib/seo/urls";
import { curatedPath, curatedResultMode, type CuratedPage } from "@/lib/seo/curatedPages";
import type { PropertySummary } from "@/lib/types/domain";

const PAGE_SIZE = 12;

type ResultsPayload = {
  items: PropertySummary[];
  total: number;
  approximate: boolean;
  failed: boolean;
};

/**
 * Curated `/homes/[slug]` results. Depending on the page's mode: live filter
 * results, the admin's pinned MLS® numbers, or pinned homes first followed
 * by filter results. Search / compare fetch in the browser via `/api/mls/…`
 * so Network shows JSON.
 */
export function CuratedResults({
  page,
  pageNumber,
}: {
  page: CuratedPage;
  pageNumber: number;
}) {
  const mode = curatedResultMode(page);
  const listingKeys = mode === "filter" ? [] : (page.listingKeys ?? []);
  const { data, isPending } = useMlsQuery<ResultsPayload>(
    ["homes", page.slug, pageNumber, mode, listingKeys.join(",")],
    async () => {
      const start = (pageNumber - 1) * PAGE_SIZE;
      let pinned: PropertySummary[] = [];
      try {
        pinned = listingKeys.length ? visiblePins(await loadPinnedListings(listingKeys), page) : [];
        if (mode === "pins") {
          return {
            items: pinned.slice(start, start + PAGE_SIZE),
            total: pinned.length,
            approximate: false,
            failed: false,
          };
        }
        // Filter results continue after the pins: page N skips the pins
        // already shown and asks the search for only the remaining slots.
        const pinSlice = pinned.slice(start, start + PAGE_SIZE);
        const slots = PAGE_SIZE - pinSlice.length;
        const result = await searchProperties(
          {
            ...page.query,
            // Still ask for one row when pins fill the page, for the total.
            limit: Math.max(1, slots),
            offset: Math.max(0, start - pinned.length),
          },
          { revalidate: 600 },
        );
        const pinnedIds = new Set(pinned.map((item) => item.id));
        const fill = slots ? result.items.filter((item) => !pinnedIds.has(item.id)).slice(0, slots) : [];
        return {
          items: [...pinSlice, ...fill],
          total: pinned.length + result.total,
          approximate: result.approximate,
          failed: false,
        };
      } catch {
        // Pins + filters: if only the search failed, still show the pins.
        if (pinned.length) {
          return {
            items: pinned.slice(start, start + PAGE_SIZE),
            total: pinned.length,
            approximate: false,
            failed: false,
          };
        }
        return { items: [], total: 0, approximate: false, failed: true };
      }
    },
    { items: [], total: 0, approximate: false, failed: false },
  );

  if (isPending && !data) {
    return <PropertyGridSkeleton count={6} />;
  }

  if (data?.failed) {
    return (
      <ErrorState title="Listings are unavailable" description="Please try again in a moment." />
    );
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const approximate = data?.approximate ?? false;

  if (items.length === 0) {
    return (
      <EmptyState
        title="Nothing matches right now"
        description={
          mode === "pins"
            ? "None of the pinned homes are available right now."
            : page.query.keywords
              ? "No current listings mention this in their description. New listings arrive daily, so check back soon."
              : "No current listings match. Try a nearby search."
        }
        action={{ label: "Browse all homes", href: "/listings?transaction_type=sale" }}
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (next: number) =>
    next > 1 ? `${curatedPath(page)}?page=${next}` : curatedPath(page);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: page.h1,
          itemListElement: items.map((item, index) => ({
            "@type": "ListItem",
            position: (pageNumber - 1) * PAGE_SIZE + index + 1,
            url: absoluteUrl(propertyPath(item.id, item.address, item.community)),
          })),
        }}
      />
      <p className="mb-4 text-small text-ink-muted" aria-live="polite">
        {approximate ? "About " : ""}
        <span className="font-medium text-ink">{total.toLocaleString("en-CA")}</span>{" "}
        {total === 1 ? "home" : "homes"}
        {totalPages > 1 && ` · page ${pageNumber} of ${totalPages}`}
      </p>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((property, index) => (
          <li key={property.id}>
            <PropertyCard property={property} priority={index < 3} />
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <div className="mt-8">
          <Pagination page={pageNumber} totalPages={totalPages} buildHref={pageHref} />
        </div>
      )}
    </>
  );
}

/**
 * How many homes a curated page lists, counted the way `CuratedResults`
 * counts them (pins, filter results, or pins plus filter results), so a link
 * to the page can show the number the page will show.
 */
export async function curatedTotal(page: CuratedPage): Promise<number> {
  const mode = curatedResultMode(page);
  const listingKeys = mode === "filter" ? [] : (page.listingKeys ?? []);
  const pinned = listingKeys.length ? visiblePins(await loadPinnedListings(listingKeys), page).length : 0;
  if (mode === "pins") return pinned;
  const result = await searchProperties({ ...page.query, limit: 1, offset: 0 }, { revalidate: 600 });
  return pinned + result.total;
}

/**
 * Pinned homes that are still on the market. A pinned for-sale home that
 * sells (or a rental that leases) drops off by itself, except on pages that
 * are about sold homes.
 */
export function visiblePins(pinned: PropertySummary[], page: Pick<CuratedPage, "query">): PropertySummary[] {
  if (page.query.transaction === "sold") return pinned;
  return pinned.filter((item) => item.status !== "sold" && item.status !== "leased");
}

/** Fetch pinned MLS® / listing keys and keep the admin's order; drop missing quietly. */
async function loadPinnedListings(listingKeys: string[]): Promise<PropertySummary[]> {
  let details: Awaited<ReturnType<typeof compareProperties>> = [];
  try {
    details = await compareProperties(listingKeys, { revalidate: 600 });
  } catch {
    return [];
  }
  const byKey = new Map<string, PropertySummary>();
  for (const item of details) {
    const summary = item as PropertySummary;
    byKey.set(summary.id.toUpperCase(), summary);
    if (summary.mls) byKey.set(summary.mls.toUpperCase(), summary);
  }
  const ordered: PropertySummary[] = [];
  const seen = new Set<string>();
  for (const key of listingKeys) {
    const hit = byKey.get(key.toUpperCase());
    if (!hit || seen.has(hit.id)) continue;
    seen.add(hit.id);
    ordered.push(hit);
  }
  return ordered;
}
