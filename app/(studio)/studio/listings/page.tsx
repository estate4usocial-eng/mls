import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bath, BedDouble, CheckCircle2, ExternalLink, EyeOff, FilePen, Home, ImageOff, Pencil, Plus, Star } from "lucide-react";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { compareNumber, compareText } from "@/components/studio/StudioListControls";
import { StudioNavSelect } from "@/components/studio/StudioNavSelect";
import { StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { Banner } from "@/components/studio/ui/Banner";
import { StatusBadge, type StudioTone } from "@/components/studio/ui/Badge";
import { SearchForm, StatusTabs, ViewToggle, hrefWith } from "@/components/studio/ui/ListToolbar";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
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

const STATUS_TONE: Record<string, StudioTone> = {
  publish: "success",
  draft: "neutral",
  pending: "warning",
  private: "info",
};

const MARKET_TONE: Record<string, StudioTone> = {
  Active: "success",
  Sold: "neutral",
  Pending: "warning",
  Leased: "neutral",
  "Coming Soon": "info",
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const statusLabelOf = (status: string) => LISTING_PUBLISH_STATUSES.find((s) => s.value === status)?.label ?? status;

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

const placeOf = (row: StudioListingSummary) => [row.address, row.city].filter(Boolean).join(", ");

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
  const sort = SORT_OPTIONS.find((option) => option.value === first(params.sort))?.value ?? "title";
  const view = first(params.view) === "grid" ? "grid" : "table";
  const page = Math.max(1, Number(first(params.page)) || 1);

  const state = {
    q: q || undefined,
    status: status || undefined,
    sort: sort !== "title" ? sort : undefined,
    view: view !== "table" ? view : undefined,
  };
  const href = (next: Partial<Record<keyof typeof state | "page", string | number | undefined>>) =>
    hrefWith("/studio/listings", { ...state, ...next });

  // The list, plus one tiny request per visibility for the tab counts (they
  // respect the search so the numbers match what a click would show).
  const [listResult, ...countResults] = await Promise.allSettled([
    listStudioListings(session.token, { search: q, publishStatus: status, page, pageSize: PAGE_SIZE }),
    listStudioListings(session.token, { search: q, pageSize: 1 }),
    ...LISTING_PUBLISH_STATUSES.map((s) => listStudioListings(session.token, { search: q, publishStatus: s.value, pageSize: 1 })),
  ]);

  const error = listResult.status === "rejected" ? "We couldn't load the listings. Refresh to try again." : null;
  const listings = listResult.status === "fulfilled" ? sortListings(listResult.value.items, sort) : [];
  const count = listResult.status === "fulfilled" ? listResult.value.count : 0;
  const countOf = (i: number) => (countResults[i]?.status === "fulfilled" ? countResults[i].value.count : null);
  const total = countOf(0);
  const statusCounts = Object.fromEntries(LISTING_PUBLISH_STATUSES.map((s, i) => [s.value, countOf(i + 1)]));
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const from = count ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(count, page * PAGE_SIZE);
  const filtered = Boolean(q || status);
  const hiddenCount =
    statusCounts.pending == null && statusCounts.private == null
      ? null
      : (statusCounts.pending ?? 0) + (statusCounts.private ?? 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Listings"
        title="Brokerage listings"
        description="Exclusive inventory outside the MLS® feed. Click a listing to edit it."
        actions={
          <StudioLinkButton href="/studio/listings/new" size="md">
            <Plus className="h-4 w-4" aria-hidden />
            New listing
          </StudioLinkButton>
        }
      />

      <StatGrid>
        <StatCard
          label="All listings"
          value={fmt(total)}
          icon={Home}
          href={href({ status: undefined, page: undefined })}
          hint={q ? `Matching “${q}”` : "Every visibility"}
        />
        <StatCard
          label="Published"
          value={fmt(statusCounts.publish)}
          icon={CheckCircle2}
          tone="accent"
          href={href({ status: "publish", page: undefined })}
          hint={total ? `${Math.round(((statusCounts.publish ?? 0) / total) * 100)}% of listings live` : "Live on the site"}
        />
        <StatCard
          label="Drafts"
          value={fmt(statusCounts.draft)}
          icon={FilePen}
          href={href({ status: "draft", page: undefined })}
          hint="Not visible to visitors"
        />
        <StatCard
          label="Pending & private"
          value={fmt(hiddenCount)}
          icon={EyeOff}
          tone="warning"
          href={href({ status: "pending", page: undefined })}
          hint="Awaiting review or hidden"
        />
      </StatGrid>

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="border-b border-studio-line px-2 sm:px-3">
          <StatusTabs
            label="Filter by visibility"
            value={status}
            hrefFor={(value) => href({ status: value || undefined, page: undefined })}
            items={[
              { value: "", label: "All", count: total },
              ...LISTING_PUBLISH_STATUSES.map((s) => ({ value: s.value, label: s.label, count: statusCounts[s.value] })),
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 p-3 sm:px-4">
          <SearchForm
            action="/studio/listings"
            value={q}
            placeholder="Address, title, city, or key"
            label="Search listings"
            keep={{ status: state.status, sort: state.sort, view: state.view }}
            clearHref={href({ q: undefined, page: undefined })}
            className="min-w-[14rem] flex-1 sm:max-w-md"
          />
          <div className="ml-auto flex items-center gap-2">
            <StudioNavSelect
              label="Sort"
              name="sort"
              value={sort}
              pathname="/studio/listings"
              keep={{ q: state.q, status: state.status, view: state.view }}
              options={[...SORT_OPTIONS]}
              allowEmpty={false}
            />
            <ViewToggle value={view} hrefFor={(next) => href({ view: next === "table" ? undefined : next })} />
          </div>
        </div>

        {error ? (
          <div className="p-4 pt-0">
            <Banner tone="critical">{error}</Banner>
          </div>
        ) : listings.length === 0 ? (
          <EmptyState filtered={filtered} q={q} status={status} clearHref="/studio/listings" />
        ) : view === "grid" ? (
          <ul className="grid grid-cols-1 gap-4 border-t border-studio-line-soft p-4 min-[560px]:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {listings.map((row) => (
              <ListingCard key={row.id} row={row} />
            ))}
          </ul>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto border-t border-studio-line-soft md:block">
              <table className="w-full min-w-[52rem] border-collapse text-left text-small">
                <thead>
                  <tr className="bg-studio-soft text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">
                    <th scope="col" className="px-4 py-2.5 font-semibold">Listing</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Visibility</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Market</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Home</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Price</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-studio-line-soft">
                  {listings.map((row) => (
                    <tr key={row.id} className="group relative transition-colors hover:bg-studio-hover/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb src={row.image} className="h-11 w-16" />
                          <div className="min-w-0">
                            <Link
                              href={`/studio/listings/${row.id}`}
                              className="block truncate font-semibold text-studio-ink after:absolute after:inset-0 hover:underline"
                            >
                              {row.title}
                            </Link>
                            <p className="truncate text-caption text-studio-muted">{placeOf(row) || row.listingKey}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge tone={STATUS_TONE[row.publishStatus] ?? "neutral"}>{statusLabelOf(row.publishStatus)}</StatusBadge>
                          {row.isFeatured ? (
                            <span title="Featured in brokerage rails" className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-studio-accent-dark">
                              <Star className="h-3 w-3 fill-current" aria-hidden />
                              Featured
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {row.standardStatus ? (
                          <StatusBadge tone={MARKET_TONE[row.standardStatus] ?? "neutral"} dot={false}>
                            {row.standardStatus}
                          </StatusBadge>
                        ) : (
                          <span className="text-studio-subtle">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-studio-muted">
                        <span className="block truncate text-studio-ink-soft">{row.propertyType || <span className="text-studio-subtle">—</span>}</span>
                        <HomeFacts row={row} className="mt-0.5" />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums text-studio-ink">
                        {row.listPrice !== null ? formatPrice(row.listPrice) : <span className="font-normal text-studio-subtle">—</span>}
                      </td>
                      <td className="relative z-[1] px-4 py-3">
                        <RowActions row={row} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone / small tablet: stacked cards */}
            <ul className="divide-y divide-studio-line-soft border-t border-studio-line-soft md:hidden">
              {listings.map((row) => (
                <li key={row.id} className="relative flex gap-3 p-3">
                  <Thumb src={row.image} className="h-16 w-20" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/studio/listings/${row.id}`} className="block truncate font-semibold text-studio-ink after:absolute after:inset-0">
                      {row.title}
                    </Link>
                    <p className="truncate text-caption text-studio-muted">{placeOf(row) || row.listingKey}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone={STATUS_TONE[row.publishStatus] ?? "neutral"}>{statusLabelOf(row.publishStatus)}</StatusBadge>
                      {row.listPrice !== null ? (
                        <span className="text-caption font-semibold tabular-nums text-studio-ink">{formatPrice(row.listPrice)}</span>
                      ) : null}
                      {row.isFeatured ? <Star className="h-3.5 w-3.5 fill-studio-accent text-studio-accent" aria-label="Featured" /> : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {!error && count > 0 ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-studio-line-soft px-4 py-3">
            <p className="text-caption text-studio-muted">
              Showing <span className="font-semibold tabular-nums text-studio-ink">{from}–{to}</span> of{" "}
              <span className="font-semibold tabular-nums text-studio-ink">{count.toLocaleString("en-CA")}</span>
              {status ? ` ${statusLabelOf(status).toLowerCase()}` : ""} listing{count === 1 ? "" : "s"}
            </p>
            {totalPages > 1 ? (
              <div className="ml-auto">
                <Pagination page={page} totalPages={totalPages} buildHref={(next) => href({ page: next > 1 ? next : undefined })} />
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function fmt(value: number | null | undefined) {
  return typeof value === "number" ? value.toLocaleString("en-CA") : "—";
}

function Thumb({ src, className }: { src: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" className={cn("shrink-0 rounded-lg bg-studio-soft object-cover", className)} />
  ) : (
    <span className={cn("grid shrink-0 place-items-center rounded-lg bg-studio-soft text-studio-subtle", className)} aria-hidden>
      <ImageOff className="h-4 w-4" />
    </span>
  );
}

/** "3 bd · 2 ba" when the listing has them. */
function HomeFacts({ row, className }: { row: StudioListingSummary; className?: string }) {
  if (row.bedrooms === null && row.bathrooms === null) return null;
  return (
    <span className={cn("flex items-center gap-2.5 text-caption tabular-nums text-studio-muted", className)}>
      {row.bedrooms !== null ? (
        <span className="inline-flex items-center gap-1" title="Bedrooms">
          <BedDouble className="h-3 w-3" aria-hidden />
          {row.bedrooms}
          <span className="sr-only"> bedrooms</span>
        </span>
      ) : null}
      {row.bathrooms !== null ? (
        <span className="inline-flex items-center gap-1" title="Bathrooms">
          <Bath className="h-3 w-3" aria-hidden />
          {row.bathrooms}
          <span className="sr-only"> bathrooms</span>
        </span>
      ) : null}
    </span>
  );
}

function RowActions({ row }: { row: StudioListingSummary }) {
  const live = row.publishStatus === "publish";
  return (
    <div className="flex items-center justify-end gap-1">
      <Link
        href={`/studio/listings/${row.id}`}
        className="hidden h-8 items-center gap-1.5 rounded-lg border border-studio-line bg-white px-2.5 text-caption font-semibold text-studio-ink opacity-0 transition-opacity hover:bg-studio-hover focus-visible:opacity-100 group-hover:opacity-100 lg:inline-flex"
      >
        <Pencil className="h-3 w-3" aria-hidden />
        Edit
      </Link>
      {live ? (
        <Link
          href={estateListingPath(row.id)}
          target="_blank"
          aria-label={`View ${row.title} on the site`}
          title="View on site"
          className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ) : null}
      <StudioRowMenu
        label={`Actions for ${row.title}`}
        actions={[
          { type: "link", label: "Edit", href: `/studio/listings/${row.id}` },
          ...(live ? [{ type: "link" as const, label: "View on site", href: estateListingPath(row.id), external: true }] : []),
        ]}
      />
    </div>
  );
}

function ListingCard({ row }: { row: StudioListingSummary }) {
  return (
    <li className="group relative overflow-hidden rounded-[12px] border border-studio-line bg-white transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:border-studio-input hover:shadow-studio">
      <div className="relative aspect-[16/10] bg-studio-soft">
        {row.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.image} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center text-studio-subtle" aria-hidden>
            <ImageOff className="h-6 w-6" />
          </span>
        )}
        <span className="absolute left-2.5 top-2.5 flex gap-1.5">
          <StatusBadge tone={STATUS_TONE[row.publishStatus] ?? "neutral"} className="shadow-sm">
            {statusLabelOf(row.publishStatus)}
          </StatusBadge>
          {row.isFeatured ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-studio-accent px-2 text-[0.6875rem] font-semibold text-studio-ink shadow-sm">
              <Star className="h-3 w-3 fill-current" aria-hidden />
              Featured
            </span>
          ) : null}
        </span>
      </div>
      <div className="p-3.5">
        <Link href={`/studio/listings/${row.id}`} className="block truncate font-semibold text-studio-ink after:absolute after:inset-0">
          {row.title}
        </Link>
        <p className="truncate text-caption text-studio-muted">{placeOf(row) || row.listingKey}</p>
        <div className="mt-2.5 flex items-center gap-2">
          <span className="text-small font-semibold tabular-nums text-studio-ink">
            {row.listPrice !== null ? formatPrice(row.listPrice) : "Price on request"}
          </span>
          {row.standardStatus ? (
            <StatusBadge tone={MARKET_TONE[row.standardStatus] ?? "neutral"} dot={false} className="ml-auto">
              {row.standardStatus}
            </StatusBadge>
          ) : null}
        </div>
        <HomeFacts row={row} className="mt-1.5" />
      </div>
    </li>
  );
}

function EmptyState({ filtered, q, status, clearHref }: { filtered: boolean; q: string; status: string; clearHref: string }) {
  return (
    <div className="border-t border-studio-line-soft px-6 py-14 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-studio-soft text-studio-subtle" aria-hidden>
        <Home className="h-5 w-5" />
      </span>
      <p className="mt-3 text-[1rem] font-semibold text-studio-ink">{filtered ? "No matching listings" : "No brokerage listings yet"}</p>
      <p className="mx-auto mt-1 max-w-sm text-small text-studio-muted">
        {filtered
          ? `Nothing ${status ? `${statusLabelOf(status).toLowerCase()} ` : ""}matches${q ? ` “${q}”` : ""}. Try another search or clear the filters.`
          : "Add your first exclusive home — it stays a draft until you publish it."}
      </p>
      <div className="mt-4 flex justify-center gap-2">
        {filtered ? (
          <StudioLinkButton href={clearHref} variant="secondary">
            Clear filters
          </StudioLinkButton>
        ) : null}
        <StudioLinkButton href="/studio/listings/new">
          <Plus className="h-3.5 w-3.5" aria-hidden />
          New listing
        </StudioLinkButton>
      </div>
    </div>
  );
}
