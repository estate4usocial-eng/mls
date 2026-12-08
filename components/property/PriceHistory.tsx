"use client";

import { SoldLockedEmptyState } from "@/components/sold/SoldLockedOverlay";
import { useSoldLock } from "@/components/sold/useSoldLock";
import { statusLabel, normalizeStatus } from "@/lib/api/mappers";
import type { PriceSnapshot } from "@/lib/api/neighbourhood";
import { EMPTY, formatDate, formatPrice } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

/**
 * One row per listing period, as HouseSigma shows it: a price cut on the same
 * listing (same MLS number, still For Sale) extends that row and shows the
 * latest price, rather than reading as a second listing. The cuts are listed
 * under Price Changes. Rows come oldest first.
 */
export function listingPeriods(rows: PriceSnapshot[], fallbackListingId: string): PriceSnapshot[] {
  const eventOf = (row: PriceSnapshot) => (row.event ?? row.status ?? "").trim().toLowerCase();
  const periods: PriceSnapshot[] = [];
  for (const row of rows) {
    const last = periods[periods.length - 1];
    const id = row.listingId || fallbackListingId;
    if (
      last &&
      (last.listingId || fallbackListingId) === id &&
      eventOf(last) === eventOf(row) &&
      Boolean(last.fromAddress) === Boolean(row.fromAddress)
    ) {
      periods[periods.length - 1] = {
        ...last,
        dateEnd: row.dateEnd,
        listPrice: row.listPrice ?? last.listPrice,
      };
    } else {
      periods.push(row);
    }
  }
  return periods;
}

/**
 * Buy/Sell history table from HomeAtlasUI.
 * Prefer API history[] fields: date_start, date_end, price, event, listing_id.
 * Never put event/status text in the Date End column.
 * Sold event prices stay hidden for anonymous users.
 */
export function PriceHistory({
  snapshots,
  listingId,
  soldLocked = false,
  status,
}: {
  snapshots: PriceSnapshot[];
  listingId: string;
  /** When the parent listing is a locked sold home. */
  soldLocked?: boolean;
  status?: string;
}) {
  const { user, locked: hideSoldPrices } = useSoldLock({
    soldLocked,
    status,
  });
  // Sold / closed events stay redacted for anonymous users even on active listings.
  const redactSoldEvents = !user;
  const ordered = [...snapshots].sort((a, b) =>
    (a.dateStart ?? a.recordedAt ?? "") < (b.dateStart ?? b.recordedAt ?? "") ? -1 : 1,
  );
  const newestFirst = listingPeriods(ordered, listingId).reverse();
  // Price changes of this listing only; earlier sales of the same home are
  // separate listings, not price changes.
  const ownRows = ordered.filter((row) => !row.fromAddress);
  const changes = ownRows.filter((row, index) => {
    const previous = ownRows[index - 1];
    return previous?.listPrice != null && row.listPrice != null && row.listPrice !== previous.listPrice;
  });

  if (hideSoldPrices && (soldLocked || status === "sold" || status === "leased")) {
    return (
      <div className="space-y-6">
        <div className="overflow-hidden rounded-2xl border border-line">
          <div className="border-b border-line bg-surface-alt px-4 py-4 sm:px-6">
            <h2 className="text-[18px] font-semibold text-ink">Buy/Sell History</h2>
          </div>
          <div className="p-4 sm:p-6">
            <SoldLockedEmptyState
              title="Sign in to view sold history"
              description="Sold prices in this listing’s history are available after you sign in."
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl border border-line">
        <div className="border-b border-line bg-surface-alt px-4 py-4 sm:px-6">
          <h2 className="text-[18px] font-semibold text-ink">Buy/Sell History</h2>
        </div>
        {newestFirst.length === 0 ? (
          <p className="px-4 py-6 text-[13px] text-ink-muted sm:px-6">
            No recorded history for this listing yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead className="border-b border-line bg-surface-alt/60">
                <tr>
                  {["Date Start", "Date End", "Price", "Event", "Listing ID"].map((heading) => (
                    <th key={heading} className="px-4 py-3 text-left font-medium text-ink-muted sm:px-6">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {newestFirst.map((row, index) => {
                  const start = row.dateStart ?? row.recordedAt;
                  const end = row.dateEnd ? formatDate(row.dateEnd) : EMPTY;
                  const eventText = row.event ?? row.status;
                  const rowListingId = row.listingId || listingId || EMPTY;
                  const eventStatus = normalizeStatus(eventText ?? "");
                  const isSoldEvent =
                    eventStatus === "sold" || eventStatus === "leased";
                  return (
                    <tr key={`${start}-${index}`} className="border-b border-line-soft">
                      <td className="px-4 py-4 sm:px-6">{formatDate(start)}</td>
                      <td className="px-4 py-4 text-ink-muted sm:px-6">{end}</td>
                      <td className="px-4 py-4 font-semibold text-navy sm:px-6">
                        {redactSoldEvents && isSoldEvent
                          ? "Sign in to view"
                          : formatPrice(row.listPrice)}
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <EventBadge event={eventText} />
                      </td>
                      <td className="px-4 py-4 text-ink-muted sm:px-6">{rowListingId}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-line p-4 sm:p-6">
        <h3 className="mb-2 text-[16px] font-semibold text-ink">Price Changes ({changes.length})</h3>
        {changes.length === 0 ? (
          <p className="text-[13px] text-ink-muted">No price changes recorded for this listing.</p>
        ) : redactSoldEvents && (soldLocked || status === "sold" || status === "leased") ? (
          <SoldLockedEmptyState
            title="Sign in to view price history"
            description="Previous asking prices on sold homes are available after you sign in."
            className="border-0 bg-transparent px-0 py-6 shadow-none"
          />
        ) : (
          <ul className="space-y-2 text-[13px]">
            {changes.map((row) => {
              const eventStatus = normalizeStatus(row.event ?? row.status ?? "");
              const isSoldEvent =
                eventStatus === "sold" || eventStatus === "leased";
              return (
                <li
                  key={row.dateStart ?? row.recordedAt ?? String(row.listPrice)}
                  className="flex justify-between gap-3"
                >
                  <span className="text-ink-muted">
                    {formatDate(row.dateStart ?? row.recordedAt)}
                  </span>
                  <span className="font-medium text-ink">
                    {redactSoldEvents && isSoldEvent
                      ? "Sign in to view"
                      : formatPrice(row.listPrice)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function EventBadge({ event }: { event: string | null }) {
  if (!event) {
    return <span className="text-ink-muted">{EMPTY}</span>;
  }
  const normalized = normalizeStatus(event);
  const label = statusLabel(normalized);
  // If normalizeStatus collapses unknown strings to "other", keep the feed event text.
  const display = normalized === "other" && event.trim() ? event.trim() : label;
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
        normalized === "sold" && "bg-red-100 text-red-600",
        normalized === "active" && "bg-green-100 text-green-700",
        normalized !== "sold" && normalized !== "active" && "bg-surface-alt text-ink-muted",
      )}
    >
      {display}
    </span>
  );
}
