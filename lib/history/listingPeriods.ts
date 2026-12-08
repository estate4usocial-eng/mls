import type { PriceSnapshot } from "@/lib/api/neighbourhood";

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
