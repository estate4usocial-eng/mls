import type { RentEstimate, ValuationResult } from "@/lib/api/valuation";
import type { PropertyDetail } from "@/lib/types/domain";

type Listing = Pick<PropertyDetail, "isLease" | "price">;
type Estimate = Pick<ValuationResult, "sparse" | "market" | "low" | "high" | "rent" | "valuation" | "confidence">;

export interface EstimatesView {
  value: { amount: number; low: number; high: number; sales: number; confidence: string } | null;
  rent: { amount: number; low: number; high: number; leases: number } | null;
  /** Gross: a year's rent over the value. */
  yieldPct: number | null;
  yieldBasis: "estimated value" | "asking price";
  /** Sold prices of this kind of home in the city against a year earlier. */
  growthPct: number | null;
}

/**
 * Rentals of a house are often one floor or the basement, which the feed does
 * not say; only these are leased whole often enough to put a value on.
 */
const LEASED_WHOLE = new Set(["Condo apartment", "Condo townhouse"]);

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

  const base = value?.amount ?? (listing.isLease ? null : asking);
  return {
    value,
    rent: rent || null,
    yieldPct: rent && base ? ((rent.amount * 12) / base) * 100 : null,
    yieldBasis: value ? "estimated value" : "asking price",
    growthPct: model?.marketMovementPct ?? null,
  };
}
