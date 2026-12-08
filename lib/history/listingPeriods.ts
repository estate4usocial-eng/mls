import type { PriceSnapshot } from "@/lib/api/neighbourhood";

/**
 * One row per listing (MLS number), as HouseSigma shows Buy/Sell History:
 * from the day it was listed to its final status, at its final price. A price
 * cut, or a listing that later sold, terminated or expired, is one row, not
 * one per change; the cuts are listed under Price Changes.
 *
 * Rows come oldest first; listings stay in the order they started.
 */
export function listingPeriods(rows: PriceSnapshot[], fallbackListingId: string): PriceSnapshot[] {
  const periods = new Map<string, PriceSnapshot>();
  rows.forEach((row, index) => {
    const id = row.listingId || fallbackListingId || `row-${index}`;
    const first = periods.get(id);
    if (!first) {
      periods.set(id, { ...row, listingId: row.listingId || fallbackListingId || null });
      return;
    }
    periods.set(id, {
      ...first,
      // The latest state of the listing: its event, price and end.
      event: row.event ?? first.event,
      status: row.status ?? first.status,
      dateEnd: row.dateEnd,
      listPrice: row.listPrice ?? first.listPrice,
      dateStart: first.dateStart ?? row.dateStart,
      recordedAt: first.recordedAt ?? row.recordedAt,
    });
  });
  return [...periods.values()];
}
