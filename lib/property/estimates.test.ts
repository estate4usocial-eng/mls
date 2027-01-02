import { describe, expect, it } from "vitest";
import { summarizeEstimates } from "./estimates";

const estimate = (over: Record<string, unknown> = {}) =>
  ({
    sparse: false,
    market: 801_234,
    low: 705_086,
    high: 897_382,
    confidence: "medium",
    rent: { monthly: 3204, low: 3000, high: 3400, count: 12 },
    valuation: { subjectType: "Condo townhouse", marketMovementPct: -4.6, summary: { count: 9 } },
    ...over,
  }) as unknown as Parameters<typeof summarizeEstimates>[1];
const sale = { isLease: false, price: 789_000 };

describe("summarizeEstimates", () => {
  it("rounds to what an estimate can claim", () => {
    const view = summarizeEstimates(sale, estimate());
    expect(view.value).toEqual({ amount: 801_000, low: 705_000, high: 897_000, sales: 9, confidence: "medium" });
    expect(view.rent?.amount).toBe(3200);
    expect(view.yieldPct).toBeCloseTo(4.79, 1);
    expect(view.growthPct).toBe(-4.6);
  });

  it("says nothing rather than guess", () => {
    const view = summarizeEstimates(sale, estimate({ sparse: true, rent: null, valuation: null }));
    expect(view).toMatchObject({ value: null, rent: null, yieldPct: null, growthPct: null });
    expect(summarizeEstimates(sale, null).value).toBeNull();
  });

  it("uses the asking price for the yield when there is no value, and says so", () => {
    const view = summarizeEstimates(sale, estimate({ sparse: true }));
    expect(view.yieldBasis).toBe("asking price");
    expect(view.yieldPct).toBeCloseTo(4.87, 1);
  });

  it("values a rental only when the whole home is usually leased", () => {
    const lease = { isLease: true, price: 2500 };
    expect(summarizeEstimates(lease, estimate()).value?.amount).toBe(801_000);
    expect(summarizeEstimates(lease, estimate()).rent?.amount).toBe(2500);
    const house = estimate({ valuation: { subjectType: "Detached", marketMovementPct: null, summary: { count: 9 } } });
    expect(summarizeEstimates(lease, house)).toMatchObject({ value: null, yieldPct: null });
  });
});
