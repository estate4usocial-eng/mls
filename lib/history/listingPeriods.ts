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

const ON_MARKET = new Set(["for sale", "for lease"]);

export interface AskingPriceChange {
  date: string | null;
  from: number;
  to: number;
}

/**
 * Changes of this listing's asking price while it was on the market. A sale
 * price, or another listing of the home, is not a price change. Rows come
 * oldest first; the result is oldest first too.
 */
export function askingPriceChanges(rows: PriceSnapshot[], listingId: string): AskingPriceChange[] {
  const asking = rows.filter(
    (row) =>
      !row.fromAddress &&
      (!row.listingId || !listingId || row.listingId === listingId) &&
      ON_MARKET.has((row.event ?? row.status ?? "").trim().toLowerCase()) &&
      row.listPrice != null,
  );
  const changes: AskingPriceChange[] = [];
  asking.forEach((row, index) => {
    const previous = asking[index - 1];
    if (previous && previous.listPrice !== row.listPrice) {
      changes.push({
        date: row.dateStart ?? row.recordedAt,
        from: previous.listPrice as number,
        to: row.listPrice as number,
      });
    }
  });
  return changes;
}
