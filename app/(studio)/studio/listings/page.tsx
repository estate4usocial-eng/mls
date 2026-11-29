import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  StudioAlert,
  StudioEmpty,
  StudioPage,
  studioTable,
  studioTableWrap,
  studioTd,
  studioTh,
  studioTr,
} from "@/components/studio/chrome";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import {
  compareNumber,
  compareText,
  StudioListControls,
} from "@/components/studio/StudioListControls";
import { ListingStatusPill } from "@/components/studio/StudioPills";
import { StudioMetaTag, StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { Pagination } from "@/components/ui/Pagination";
import {
  LISTING_PUBLISH_STATUSES,
  listStudioListings,
  type StudioListingSummary,
} from "@/lib/api/estateListings";
import { requireStudioAccess } from "@/lib/auth/session";
import { estateListingPath } from "@/lib/seo/urls";
import { cn } from "@/lib/utils/cn";
import { formatPrice } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Brokerage listings" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const SORT_OPTIONS = [
  { value: "title", label: "Title A–Z" },
  { value: "-title", label: "Title Z–A" },
  { value: "price", label: "Price: low to high" },
  { value: "-price", label: "Price: high to low" },
  { value: "status", label: "Visibility" },
] as const;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function listHref(next: { q?: string; status?: string; sort?: string; page?: number }) {
  const query = new URLSearchParams();
  if (next.q) query.set("q", next.q);
  if (next.status) query.set("status", next.status);
  if (next.sort && next.sort !== "title") query.set("sort", next.sort);
  if (next.page && next.page > 1) query.set("page", String(next.page));
  const qs = query.toString();
  return qs ? `/studio/listings?${qs}` : "/studio/listings";
}

function sortListings(items: StudioListingSummary[], sort: string) {
  const next = [...items];
  next.sort((a, b) => {
    switch (sort) {
      case "-title":
        return compareText(b.title, a.title);
      case "price":
        return compareNumber(a.listPrice, b.listPrice);
      case "-price":
        return compareNumber(b.listPrice, a.listPrice);
      case "status":
        return compareText(a.publishStatus, b.publishStatus) || compareText(a.title, b.title);
      case "title":
      default:
        return compareText(a.title, b.title);
    }
  });
  return next;
}

/** Staff list of brokerage-managed homes (not MLS® feed). */
export default async function StudioListingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStudioAccess();
  if (!session || !session.user.isStaff) notFound();

  const params = await searchParams;
  const q = first(params.q)?.trim().slice(0, 120) ?? "";
  const status = LISTING_PUBLISH_STATUSES.find((s) => s.value === first(params.status))?.value ?? "";
  const sort =
    SORT_OPTIONS.find((option) => option.value === first(params.sort))?.value ?? "title";
  const page = Math.max(1, Number(first(params.page)) || 1);
  const statusLabel = LISTING_PUBLISH_STATUSES.find((s) => s.value === status)?.label;

  let listings: StudioListingSummary[] = [];
  let count = 0;
  let error: string | null = null;
  try {
    const result = await listStudioListings(session.token, {
      search: q,
      publishStatus: status,
      page,
      pageSize: PAGE_SIZE,
    });
    listings = sortListings(result.items, sort);
    count = result.count;
  } catch {
    error = "We couldn't load the listings. Refresh to try again.";
  }
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <StudioPage
      title="Brokerage listings"
      description="Exclusive inventory outside the MLS® feed."
      toolbar={<StudioLinkButton href="/studio/listings/new">+ New listing</StudioLinkButton>}
      filters={
        <StudioListControls
          pathname="/studio/listings"
          q={q}
          qPlaceholder="Address, title, city, or key"
          qAriaLabel="Search listings"
          status={status}
          statusLabel={statusLabel}
          statusOptions={LISTING_PUBLISH_STATUSES.map((option) => ({
            value: option.value,
            label: option.label,
          }))}
          sort={sort}
          sortOptions={[...SORT_OPTIONS]}
          resultCount={error ? undefined : count}
          resultLabel="listings"
        />
      }
    >
      {error ? (
        <StudioAlert>{error}</StudioAlert>
      ) : listings.length === 0 ? (
        <StudioEmpty
          title={q || status ? "No listings match" : "No brokerage listings yet"}
          action={
            !q && !status ? (
              <StudioLinkButton href="/studio/listings/new">Add your first listing</StudioLinkButton>
            ) : undefined
          }
        >
          {q || status
            ? "Try another visibility filter or clear the search."
            : "Create a listing with address, price, photos, and publish when it’s ready."}
        </StudioEmpty>
      ) : (
        <>
          <div className={studioTableWrap}>
            <table className={cn(studioTable, "min-w-[40rem]")}>
              <thead>
                <tr>
                  <th scope="col" className={studioTh}>
                    Listing
                  </th>
                  <th scope="col" className={studioTh}>
                    Price
                  </th>
                  <th scope="col" className={studioTh}>
                    Visibility
                  </th>
                  <th scope="col" className={studioTh}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {listings.map((row) => (
                  <tr key={row.id} className={studioTr}>
                    <td className={studioTd}>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-14 shrink-0 overflow-hidden rounded-md bg-[#f6f6f7]">
                          {row.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={row.image} alt="" className="h-full w-full object-cover" />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <Link href={`/studio/listings/${row.id}`} className="studio-cell-title hover:text-navy">
                            {row.title}
                          </Link>
                          <p className="studio-cell-meta">
                            {[row.address, row.city].filter(Boolean).join(", ") || row.listingKey}
                            {row.propertyType ? ` · ${row.propertyType}` : ""}
                            {row.standardStatus ? ` · ${row.standardStatus}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={cn(studioTd, "whitespace-nowrap tabular-nums text-[#202223]")}>
                      {row.listPrice !== null ? formatPrice(row.listPrice) : "—"}
                    </td>
                    <td className={studioTd}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ListingStatusPill status={row.publishStatus} />
                        {row.isFeatured ? <StudioMetaTag>Featured</StudioMetaTag> : null}
                      </div>
                    </td>
                    <td className={studioTd}>
                      <div className="flex items-center justify-end gap-1">
                        <StudioLinkButton href={`/studio/listings/${row.id}`} variant="secondary">
                          Edit
                        </StudioLinkButton>
                        <StudioRowMenu
                          label={`Actions for ${row.title}`}
                          actions={[
                            { type: "link", label: "Edit", href: `/studio/listings/${row.id}` },
                            ...(row.publishStatus === "publish"
                              ? [
                                  {
                                    type: "link" as const,
                                    label: "View on site",
                                    href: estateListingPath(row.id),
                                    external: true,
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 ? (
            <Pagination
              page={page}
              totalPages={totalPages}
              buildHref={(nextPage) => listHref({ q, status, sort, page: nextPage })}
            />
          ) : null}
        </>
      )}
    </StudioPage>
  );
}
