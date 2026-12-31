import { deriveDaysOnMarket } from "@/lib/api/mappers";
import type { PriceSnapshot } from "@/lib/api/neighbourhood";
import { listingPeriods } from "@/lib/history/listingPeriods";

/**
 * A home taken off the market for longer than this starts a new CDOM count
 * when it is listed again (the usual TRREB / PropTx rule). Shorter breaks, a
 * terminate-and-relist to "reset" DOM for example, keep counting.
 */
export const CDOM_RESET_GAP_DAYS = 90;

/** Rents in the GTA stay far below this; sale prices never do. */
const RENT_PRICE_CEILING = 20_000;

function isLeaseListing(row: PriceSnapshot): boolean {
  if (row.lease !== undefined) return row.lease;
  const event = (row.event ?? row.status ?? "").toLowerCase();
  if (/lease|rent/.test(event)) return true;
  return row.listPrice !== null && row.listPrice > 0 && row.listPrice < RENT_PRICE_CEILING;
}

function isClosed(row: PriceSnapshot): boolean {
  if (row.state) return row.state === "sold" || row.state === "leased";
  return /^(sold|leased|rented|closed)$/i.test((row.event ?? row.status ?? "").trim());
}

function time(value: string): number {
  const t = Date.parse(value);
  return Number.isNaN(t) ? NaN : t;
}

/**
 * Cumulative days on market: this listing's DOM plus every earlier listing of
 * the same home that runs into it — each one ended (terminated, expired,
 * suspended) no more than CDOM_RESET_GAP_DAYS before the next began. A sale or
 * lease ends the chain, and so does a listing of the other kind (rent vs sale).
 *
 * `rows` is the Listing History payload (oldest first), which already holds the
 * home's earlier listings at the same address. Returns `daysOnMarket` itself
 * when there is nothing earlier to add, and null when DOM is unknown.
 */
export function cumulativeDaysOnMarket(
  rows: PriceSnapshot[],
  current: {
    listingId: string;
    listedAt: string | null;
    daysOnMarket: number | null;
    isLease: boolean;
  },
): number | null {
  if (current.daysOnMarket === null) return null;
  if (!current.listedAt || Number.isNaN(time(current.listedAt))) return current.daysOnMarket;

  const earlier = listingPeriods(rows, current.listingId)
    .filter(
      (p): p is PriceSnapshot & { dateStart: string; dateEnd: string } =>
        !!p.listingId &&
        p.listingId !== current.listingId &&
        !!p.dateStart &&
        !!p.dateEnd &&
        !Number.isNaN(time(p.dateStart)) &&
        !Number.isNaN(time(p.dateEnd)),
    )
    .sort((a, b) => time(b.dateStart) - time(a.dateStart)); // newest first

  let total = current.daysOnMarket;
  let chainStart = current.listedAt;
  for (const period of earlier) {
    // A twin of a listing already counted (board duplicate) adds nothing.
    if (time(period.dateStart) >= time(chainStart)) continue;
    if (isClosed(period) || isLeaseListing(period) !== current.isLease) break;
    // Overlapping listings give a negative gap: deriveDaysOnMarket returns null.
    const gap = deriveDaysOnMarket(period.dateEnd, chainStart) ?? 0;
    if (gap > CDOM_RESET_GAP_DAYS) break;
    // Count only the days before the later listing began, so overlaps are not doubled.
    const end = time(period.dateEnd) < time(chainStart) ? period.dateEnd : chainStart;
    total += deriveDaysOnMarket(period.dateStart, end) ?? 0;
    chainStart = period.dateStart;
  }
  return total;
}
