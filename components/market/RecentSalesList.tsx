"use client";

import { SoldDataNotice } from "@/components/legal/ListingNotice";
import { SoldUnlockButtons } from "@/components/sold/SoldUnlockButtons";
import { canViewSold } from "@/lib/sold/gate";
import Link from "next/link";
import { useAuth } from "@/components/providers/AuthProvider";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { RECENT_SALES_DAYS, type RecentSale, type RecentSalesSummary } from "@/lib/api/market";
import { useRecentSales } from "@/lib/queries/market";
import { recentSalePath } from "@/lib/seo/urls";
import { EMPTY, formatDate, formatNumber, formatPrice } from "@/lib/utils/format";

/**
 * The Recently Sold list (scope #7). Rendered in the browser because sale
 * figures are sign-in gated and signing in does not re-render server
 * components; the query key is per-user, so signing out drops the cached sold
 * prices. Signed out, the rows still show, locked: no price, date or days on
 * market.
 */
export function RecentSalesList({ city, days, page }: { city: string; days: number; page: number }) {
  const { user } = useAuth();
  const query = useRecentSales(city, days, page);

  if (query.isPending) return <RecentSalesSkeleton />;
  if (query.isError) {
    return (
      <ErrorState
        title="Sold data is temporarily unavailable"
        description={query.error.message}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data = query.data;
  const longest = RECENT_SALES_DAYS[RECENT_SALES_DAYS.length - 1];
  if (data.count === 0) {
    return (
      <EmptyState
        title={`No recorded sales in ${city}`}
        description={
          days < longest
            ? `No closed sales were found for ${city} in the last ${days} days. A longer period may have some.`
            : `No closed sales were found for ${city} in the last ${days} days.`
        }
        action={
          days < longest
            ? {
                label: `Show the last ${longest} days`,
                href: `/recently-sold?${new URLSearchParams({ city, days: String(longest) })}`,
              }
            : undefined
        }
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(data.count / data.pageSize));
  const buildHref = (next: number) =>
    `/recently-sold?${new URLSearchParams({ city, days: String(days), ...(next > 1 ? { page: String(next) } : {}) })}`;
  const first = (page - 1) * data.pageSize + 1;
  const last = Math.min(data.count, first + data.results.length - 1);

  return (
    <div className={query.isPlaceholderData ? "opacity-60 transition-opacity" : undefined}>
      {data.soldLocked && !canViewSold(user) ? (
        <div
          role="status"
          className="mb-6 flex flex-col gap-3 rounded-control border border-line bg-surface-alt px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-caption text-ink">
            <span className="font-semibold">Sold prices are hidden.</span> MLS® rules require a free
            account before sold prices, dates and days on market can be shown.
          </p>
          <SoldUnlockButtons />
        </div>
      ) : null}
      <SummaryTiles summary={data.summary} count={data.matches} truncated={data.truncated} />

      <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h3 text-ink">
          Sales in {city}, last {days} days
        </h2>
        <p className="text-small text-ink-muted">
          {formatNumber(first)}–{formatNumber(last)} of {data.truncated ? "more than " : ""}
          {formatNumber(data.count)}, newest first
          {data.matches > data.count
            ? `. MLS® rules limit a search to ${formatNumber(data.count)} sales; choose fewer days to see others.`
            : ""}
        </p>
      </div>

      {/* Table from md up; stacked cards below, where 7 columns cannot fit. */}
      <div className="mt-4 hidden overflow-hidden rounded-surface border border-line md:block">
        <table className="w-full text-left text-small">
          <thead className="bg-surface-alt text-caption uppercase tracking-wide text-ink-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Address</th>
              <th scope="col" className="px-4 py-3 font-medium">Type</th>
              <th scope="col" className="px-4 py-3 font-medium">Beds / baths</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Sold for</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">vs. asking</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Days on market</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Sold on</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-surface">
            {data.results.map((sale) => (
              <tr key={sale.listingKey || `${sale.address}-${sale.closeDate}`} className="hover:bg-surface-alt/60">
                <td className="px-4 py-3 text-ink">
                  {sale.address || sale.city ? (
                    <Link href={recentSalePath(sale)} className="font-medium hover:text-navy hover:underline">
                      {shortAddress(sale)}
                    </Link>
                  ) : (
                    shortAddress(sale)
                  )}
                  {sale.city ? <span className="block text-caption text-ink-subtle">{sale.city}</span> : null}
                  {sale.listingBrokerage ? <span className="block">Listed by {sale.listingBrokerage}</span> : null}
                </td>
                <td className="px-4 py-3 text-ink-muted">{sale.propertyType ?? EMPTY}</td>
                <td className="px-4 py-3 text-ink-muted">{bedsBaths(sale)}</td>
                <td className="px-4 py-3 text-right font-semibold text-ink">
                  {sale.soldLocked ? <LockedValue /> : formatPrice(sale.closePrice)}
                </td>
                <td className="px-4 py-3 text-right"><AskingDelta sale={sale} /></td>
                <td className="px-4 py-3 text-right text-ink-muted">{sale.soldLocked ? EMPTY : (sale.daysOnMarket ?? EMPTY)}</td>
                <td className="px-4 py-3 text-right text-ink-muted">{sale.soldLocked ? EMPTY : formatDate(sale.closeDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-4 space-y-3 md:hidden">
        {data.results.map((sale) => {
          const card = (
            <>
              <div className="flex items-start justify-between gap-3">
                <p className="text-small font-medium text-ink">{shortAddress(sale)}</p>
                <AskingDelta sale={sale} />
              </div>
              <p className="mt-1 text-h3 text-ink">
                {sale.soldLocked ? <LockedValue /> : formatPrice(sale.closePrice)}
              </p>
              <p className="mt-1 text-caption text-ink-muted">
                {[sale.propertyType, bedsBaths(sale), sale.soldLocked ? null : `Sold ${formatDate(sale.closeDate)}`]
                  .filter((part) => part && part !== EMPTY)
                  .join(" · ")}
              </p>
              {sale.listingBrokerage ? <p className="mt-1 text-small text-ink">Listed by {sale.listingBrokerage}</p> : null}
            </>
          );
          return (
            <li key={sale.listingKey || `${sale.address}-${sale.closeDate}`}>
              {sale.address || sale.city ? (
                <Link
                  href={recentSalePath(sale)}
                  className="block rounded-surface border border-line bg-surface p-4 transition-shadow hover:shadow-card-hover"
                >
                  {card}
                </Link>
              ) : (
                <div className="rounded-surface border border-line bg-surface p-4">{card}</div>
              )}
            </li>
          );
        })}
      </ul>

      {totalPages > 1 && (
        <div className="mt-8">
          <Pagination page={page} totalPages={totalPages} buildHref={buildHref} />
        </div>
      )}
      <p className="mt-6 text-caption text-ink-muted">
        Source: PropTx MLS® / TRREB closed sales, residential only. Sold prices are shown to signed-in users only.
      </p>
      <SoldDataNotice className="mt-2" />
    </div>
  );
}

/** The feed's UnparsedAddress repeats city, province and postal code. */
function shortAddress(sale: RecentSale): string {
  return sale.address.split(",")[0]?.trim() || sale.address || EMPTY;
}

function bedsBaths(sale: RecentSale): string {
  if (sale.beds === null && sale.baths === null) return EMPTY;
  return `${sale.beds ?? EMPTY} bd / ${sale.baths ?? EMPTY} ba`;
}

/** In place of a sale figure the viewer must sign in to see. */
function LockedValue() {
  return (
    <span className="inline-flex items-center gap-1 text-small font-medium text-ink-muted">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="11" width="18" height="11" rx="2" stroke="currentColor" strokeWidth="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      Sign in to see
    </span>
  );
}

function AskingDelta({ sale }: { sale: RecentSale }) {
  const pct = sale.overUnderAskingPct;
  if (pct === null) return <span className="text-ink-subtle">{EMPTY}</span>;
  if (pct === 0) return <Badge tone="neutral">At asking</Badge>;
  return (
    <Badge tone={pct > 0 ? "positive" : "negative"}>
      {pct > 0 ? "+" : ""}
      {pct}%
    </Badge>
  );
}

/** Headline figures for the whole period (every page, not just this one). */
function SummaryTiles({
  summary,
  count,
  truncated,
}: {
  summary: RecentSalesSummary | null;
  count: number;
  truncated: boolean;
}) {
  const delta = summary?.avgOverUnderAskingPct ?? null;
  const dom = summary?.medianDaysOnMarket ?? null;
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile label="Homes sold" value={`${truncated ? "> " : ""}${formatNumber(count)}`} />
      <Tile label="Median sold price" value={formatPrice(summary?.medianClosePrice ?? null)} />
      <Tile
        label="Sold vs. asking"
        value={delta === null ? EMPTY : `${delta > 0 ? "+" : ""}${delta}%`}
        tone={delta === null || delta === 0 ? undefined : delta > 0 ? "positive" : "negative"}
        note={summary?.overAskingShare != null ? `${summary.overAskingShare}% sold over asking` : undefined}
      />
      <Tile
        label="Median days on market"
        value={dom === null ? EMPTY : `${Math.round(dom)} ${Math.round(dom) === 1 ? "day" : "days"}`}
      />
    </dl>
  );
}

function Tile({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "positive" | "negative";
}) {
  return (
    <div className="flex flex-col rounded-surface border border-line bg-surface px-4 py-4 sm:px-5">
      <dt className="order-2 mt-1 text-caption text-ink-muted">{label}</dt>
      <dd
        className={
          "order-1 text-h3 font-semibold " +
          (tone === "positive" ? "text-positive" : tone === "negative" ? "text-negative" : "text-ink")
        }
      >
        {value}
      </dd>
      {note ? <dd className="order-3 mt-0.5 text-caption text-ink-subtle">{note}</dd> : null}
    </div>
  );
}

export function RecentSalesSkeleton() {
  return (
    <div role="status" aria-label="Loading recent sales">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-21 w-full rounded-surface" />
        ))}
      </div>
      <Skeleton className="mt-8 h-6 w-64" />
      <div className="mt-4 space-y-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    </div>
  );
}
