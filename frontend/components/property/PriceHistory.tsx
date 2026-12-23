"use client";

import { SoldLockedEmptyState } from "@/components/sold/SoldLockedOverlay";
import { useSoldLock } from "@/components/sold/useSoldLock";
import { statusLabel, normalizeStatus } from "@/lib/api/mappers";
import type { PriceSnapshot } from "@/lib/api/neighbourhood";
import { askingPriceChanges, listingPeriods } from "@/lib/history/listingPeriods";
import { EMPTY, formatDate, formatPrice } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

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
  const changes = askingPriceChanges(ordered, listingId).reverse();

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
                        {redactSoldEvents && (isSoldEvent || row.listPrice == null)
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
            {changes.map((change, index) => (
              <li key={`${change.date ?? ""}-${index}`} className="flex justify-between gap-3">
                <span className="text-ink-muted">{formatDate(change.date)}</span>
                <span className="font-medium text-ink">
                  <span className="text-ink-muted line-through">{formatPrice(change.from)}</span>
                  {" → "}
                  {formatPrice(change.to)}
                </span>
              </li>
            ))}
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
  // Board status under a conditional deal ("Sold Conditional", ...).
  const conditional = /\bconditional\b/i.test(event);
  // Board statuses of a listing still for sale or lease.
  const listed = /^(new|price change|extension|deal fell through)$/i.test(event.trim());
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
        conditional && "bg-amber-100 text-amber-800",
        !conditional && normalized === "sold" && "bg-red-100 text-red-600",
        !conditional && (normalized === "active" || listed) && "bg-green-100 text-green-700",
        !conditional && !listed && normalized !== "sold" && normalized !== "active" && "bg-surface-alt text-ink-muted",
      )}
    >
      {display}
    </span>
  );
}
