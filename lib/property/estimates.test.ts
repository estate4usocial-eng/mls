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
    expect(view.yieldPct).toBeCloseTo(4.87, 2);
    expect(view.yieldNet).toBe(false);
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

  it("takes property tax and condo fees off the yield when both are known", () => {
    const costs = { property_tax: 3000, condo_fee: 6000 };
    const view = summarizeEstimates(sale, estimate({ yearlyCosts: costs }));
    expect(view.yieldNet).toBe(true);
    expect(view.yieldPct).toBeCloseTo(((3200 * 12 - 9000) / 789_000) * 100, 5);
    expect(summarizeEstimates(sale, estimate({ yearlyCosts: { ...costs, condo_fee: null } })).yieldNet).toBe(false);
  });

  it("shows a recent sale of the home itself and uses it for the yield", () => {
    const history = (date: string) =>
      estimate({
        valuation: {
          subjectType: "Detached",
          marketMovementPct: -8.1,
          summary: { count: 8 },
          historical: { purchasePrice: 1_139_700, purchaseDate: date },
        },
      });
    const lastWeek = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
    const sold = { isLease: false, price: 1_187_700, status: "sold" as const };
    expect(summarizeEstimates(sold, history(lastWeek))).toMatchObject({
      sold: { amount: 1_139_700, date: lastWeek },
      yieldBasis: "sold price",
    });
    expect(summarizeEstimates(sold, history("2019-05-01")).sold).toBeNull();
    expect(summarizeEstimates({ ...sold, status: "active" }, history(lastWeek)).sold).toBeNull();
  });

  it("says how long similar homes take to lease", () => {
    const rent = { monthly: 3204, low: 3000, high: 3400, count: 12, days_to_lease: 24 };
    expect(summarizeEstimates(sale, estimate({ rent })).daysToLease).toBe(24);
    expect(summarizeEstimates(sale, estimate()).daysToLease).toBeNull();
  });

  it("values a rental only when the whole home is usually leased", () => {
    const lease = { isLease: true, price: 2500 };
    expect(summarizeEstimates(lease, estimate()).value?.amount).toBe(801_000);
    expect(summarizeEstimates(lease, estimate()).rent?.amount).toBe(2500);
    const house = estimate({ valuation: { subjectType: "Detached", marketMovementPct: null, summary: { count: 9 } } });
    expect(summarizeEstimates(lease, house)).toMatchObject({ value: null, yieldPct: null });
  });
});
