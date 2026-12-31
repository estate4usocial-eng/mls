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
  const periods = new Map<
    string,
    { merged: PriceSnapshot; latest: PriceSnapshot; priced: PriceSnapshot | null }
  >();
  rows.forEach((row, index) => {
    const id = row.listingId || fallbackListingId || `row-${index}`;
    const found = periods.get(id);
    if (!found) {
      const merged = { ...row, listingId: row.listingId || fallbackListingId || null };
      periods.set(id, { merged, latest: row, priced: row.listPrice != null ? row : null });
      return;
    }
    const { merged } = found;
    // Which row is the listing's latest state is decided by date, not by the
    // order rows arrive in: a sale and the "For Sale" row it ended often
    // start at the same moment.
    const latest = isLaterState(row, found.latest) ? row : found.latest;
    // A result row may carry no price; the last asking price stands in.
    const priced =
      row.listPrice != null && (!found.priced || isLaterState(row, found.priced)) ? row : found.priced;
    periods.set(id, {
      latest,
      priced,
      merged: {
        ...merged,
        // The latest state of the listing: its event, price and end.
        // An ended listing the feed gave no word for stays blank: the word
        // of an earlier row ("Active") would be wrong.
        event: latest.state ? latest.event : (latest.event ?? merged.event),
        status: latest.state ? latest.status : (latest.status ?? merged.status),
        state: latest.state,
        dateEnd: latest.dateEnd,
        listPrice: latest.listPrice ?? priced?.listPrice ?? null,
        dateStart: earliest(merged.dateStart, row.dateStart),
        recordedAt: earliest(merged.recordedAt, row.recordedAt),
      },
    });
  });
  return [...periods.values()].map((period) => period.merged);
}

/** Asking periods: listed (board status New, Price Change, ...) or under a conditional deal. */
const ON_MARKET = new Set([
  "active",
  "active under contract",
  "pending",
  "for sale",
  "for lease",
  "new",
  "price change",
  "extension",
  "deal fell through",
  "sold conditional",
  "sold conditional escape",
  "sold conditional (escape clause)",
  "leased conditional",
  "leased conditional escape",
  "leased conditional (escape clause)",
]);

function isOnMarket(row: PriceSnapshot): boolean {
  if (row.state) return row.state === "on_market";
  return ON_MARKET.has((row.event ?? row.status ?? "").trim().toLowerCase());
}

/** Sortable instant of a date or timestamp ("2026-11-02" and "2026-11-02T15:47Z" compare correctly). */
function instant(value: string | null): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function earliest(a: string | null, b: string | null): string | null {
  const ta = instant(a);
  const tb = instant(b);
  if (ta === null) return a ?? b;
  if (tb === null) return a;
  return tb < ta ? b : a;
}

/**
 * True when `row` is the listing's state after `current`: it ends (or, still
 * open, starts) later; on a tie, a result (Sold, Terminated, Expired, ...)
 * comes after the asking row it closed. Otherwise the later row in the input wins.
 */
function isLaterState(row: PriceSnapshot, current: PriceSnapshot): boolean {
  const at = instant(row.dateEnd ?? row.dateStart ?? row.recordedAt);
  const currentAt = instant(current.dateEnd ?? current.dateStart ?? current.recordedAt);
  if (at !== null && currentAt !== null && at !== currentAt) return at > currentAt;
  const rowFinal = !isOnMarket(row);
  const currentFinal = !isOnMarket(current);
  if (rowFinal !== currentFinal) return rowFinal;
  return true;
}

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
      isOnMarket(row) &&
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
