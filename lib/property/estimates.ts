import type { RentEstimate, ValuationResult } from "@/lib/api/valuation";
import type { PropertyDetail } from "@/lib/types/domain";

type Listing = Pick<PropertyDetail, "isLease" | "price"> & { status?: PropertyDetail["status"] };
type Estimate = Pick<ValuationResult, "sparse" | "market" | "low" | "high" | "rent" | "valuation" | "confidence"> &
  Partial<Pick<ValuationResult, "yearlyCosts">>;

export interface EstimatesView {
  value: { amount: number; low: number; high: number; sales: number; confidence: string } | null;
  rent: { amount: number; low: number; high: number; leases: number } | null;
  /** What the home itself sold for, when that sale is recent. */
  sold: { amount: number; date: string } | null;
  /** Typical days to lease a similar home. */
  daysToLease: number | null;
  /** A year's rent, less property tax and condo fee when `yieldNet`, over what a buyer pays. */
  yieldPct: number | null;
  yieldNet: boolean;
  yieldBasis: "sold price" | "asking price" | "estimated value";
  /** Sold prices of this kind of home in the city against a year earlier. */
  growthPct: number | null;
}

/**
 * Rentals of a house are often one floor or the basement, which the feed does
 * not say; only these are leased whole often enough to put a value on.
 */
const LEASED_WHOLE = new Set(["Condo apartment", "Condo townhouse"]);

const RECENT_SALE_MS = 365 * 24 * 60 * 60 * 1000;

const roundTo = (amount: number, step: number) => Math.round(amount / step) * step;

const modelRent = (rent: RentEstimate | null) =>
  rent
    ? {
        amount: roundTo(rent.monthly, 10),
        low: roundTo(rent.low, 10),
        high: roundTo(rent.high, 10),
        leases: rent.count,
      }
    : null;

/** What the Estimates tab may say: a figure it can stand behind, or nothing. */
export function summarizeEstimates(listing: Listing, estimate: Estimate | null): EstimatesView {
  const model = estimate?.valuation ?? null;
  const shown =
    estimate !== null &&
    !estimate.sparse &&
    estimate.market > 0 &&
    (!listing.isLease || LEASED_WHOLE.has(model?.subjectType ?? ""));
  const value = shown
    ? {
        // To the dollar would claim a precision no estimate has.
        amount: roundTo(estimate.market, 1000),
        low: roundTo(estimate.low, 1000),
        high: roundTo(estimate.high, 1000),
        sales: model?.summary.count ?? 0,
        confidence: estimate.confidence ?? "low",
      }
    : null;

  const asking = listing.price && listing.price > 0 ? listing.price : null;
  const rent = listing.isLease
    ? asking && { amount: asking, low: asking, high: asking, leases: 0 }
    : modelRent(estimate?.rent ?? null);

  const history = model?.historical;
  const sold =
    listing.status === "sold" &&
    !listing.isLease &&
    history?.purchasePrice &&
    history.purchaseDate &&
    Date.now() - Date.parse(history.purchaseDate) < RECENT_SALE_MS
      ? { amount: history.purchasePrice, date: history.purchaseDate }
      : null;

  // The return is on what a buyer pays: the real price first, our estimate last.
  const salePrice = listing.isLease ? null : asking;
  const base = sold?.amount ?? salePrice ?? value?.amount ?? null;
  const tax = estimate?.yearlyCosts?.property_tax ?? null;
  const fee = estimate?.yearlyCosts?.condo_fee ?? null;
  const yieldNet = tax !== null && fee !== null;
  const income = rent ? rent.amount * 12 - (yieldNet ? tax + fee : 0) : null;
  return {
    value,
    rent: rent || null,
    sold,
    daysToLease: listing.isLease ? null : (estimate?.rent?.days_to_lease ?? null),
    yieldPct: income !== null && base ? (income / base) * 100 : null,
    yieldNet,
    yieldBasis: sold ? "sold price" : salePrice ? "asking price" : "estimated value",
    growthPct: model?.marketMovementPct ?? null,
  };
}
