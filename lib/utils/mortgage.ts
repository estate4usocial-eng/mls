/**
 * Canadian mortgage arithmetic shared by the listing calculator and the
 * compare table. Client-side only; nothing here is a lender quote.
 */

export const DEFAULT_MORTGAGE_RATE = 4.79;
export const DEFAULT_AMORTIZATION_YEARS = 25;
export const AMORTIZATION_MIN = 1;
export const AMORTIZATION_MAX = 30;

/** Homes at or above this price need 20% down and can't be insured. */
const INSURABLE_PRICE_LIMIT = 1_500_000;

/**
 * Monthly payment for a loan at a nominal annual rate.
 *
 * Canadian fixed mortgages compound semi-annually by law, so the nominal rate
 * is converted to an effective monthly rate rather than divided by 12, which
 * would understate the payment.
 */
export function monthlyMortgagePayment(loan: number, ratePct: number, years: number): number {
  if (!Number.isFinite(loan) || loan <= 0) return 0;
  const n = Math.max(1, Math.round(years * 12));
  if (!Number.isFinite(ratePct) || ratePct <= 0) return loan / n;
  const monthlyRate = Math.pow(1 + ratePct / 100 / 2, 2 / 12) - 1;
  return (loan * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -n));
}

/**
 * Smallest down payment allowed in Canada: 5% of the first $500,000, 10% of
 * the rest up to $1.5M, and 20% of the whole price at $1.5M or more.
 */
export function minimumDownPayment(price: number): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  if (price >= INSURABLE_PRICE_LIMIT) return price * 0.2;
  if (price <= 500_000) return price * 0.05;
  return 500_000 * 0.05 + (price - 500_000) * 0.1;
}

/**
 * Mortgage default insurance premium rate (CMHC-style) for a down payment
 * share, as a fraction of the loan. 0 at 20% down or more, or when the home
 * is too expensive to insure.
 */
export function insurancePremiumRate(price: number, downPayment: number): number {
  if (price <= 0 || price >= INSURABLE_PRICE_LIMIT) return 0;
  const share = downPayment / price;
  if (share >= 0.2) return 0;
  if (share >= 0.15) return 0.028;
  if (share >= 0.1) return 0.031;
  return 0.04;
}

export interface MortgageEstimate {
  /** Down payment as a share of price, 0–1. */
  downShare: number;
  minimumDown: number;
  belowMinimum: boolean;
  /** Insurance premium added to the loan (0 when not required). */
  insurance: number;
  /** Amount borrowed, including any insurance premium. */
  loan: number;
  monthly: number;
}

/** One home's estimate from what the visitor typed. */
export function estimateMortgage(
  price: number,
  downPayment: number,
  ratePct: number,
  years: number,
): MortgageEstimate {
  const down = Math.min(Math.max(0, downPayment), price);
  const minimumDown = minimumDownPayment(price);
  const belowMinimum = down + 0.005 < minimumDown;
  const base = Math.max(0, price - down);
  const insurance = belowMinimum ? 0 : base * insurancePremiumRate(price, down);
  const loan = base + insurance;
  return {
    downShare: price > 0 ? down / price : 0,
    minimumDown,
    belowMinimum,
    insurance,
    loan,
    monthly: monthlyMortgagePayment(loan, ratePct, years),
  };
}
