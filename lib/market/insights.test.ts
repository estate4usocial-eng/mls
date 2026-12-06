import { describe, expect, it } from "vitest";
import type { SoldTrendPoint } from "@/lib/api/market";
import { balanceKind, monthName, readMarket } from "./insights";

const sold = (month: string, units: number, price: number, ratio = 0.98, dom = 24): SoldTrendPoint => ({
  month,
  medianSoldPrice: price,
  avgDaysOnMarket: dom,
  avgPropertyDaysOnMarket: null,
  saleToListRatio: ratio,
  unitsSold: units,
});

describe("readMarket", () => {
  it("reads public figures only when sold data is locked", () => {
    const reading = readMarket({
      place: "Toronto",
      activity: [
        { month: "2026-10", newListings: 6100 },
        { month: "2026-11", newListings: 4476 },
      ],
      activeNow: 10453,
      sold: null,
    });
    expect(reading.newChangePct).toBeCloseTo(-26.6, 1);
    expect(reading.balance).toBeNull();
    expect(reading.insights.map((i) => i.text)).toEqual([
      "4,476 homes were newly listed for sale in November, 27% fewer than October.",
      "10,453 homes are for sale right now.",
    ]);
  });

  it("adds prices, balance and supply when sold data is available", () => {
    const reading = readMarket({
      place: "Toronto",
      activity: [
        { month: "2026-10", newListings: 6100 },
        { month: "2026-11", newListings: 4000 },
      ],
      activeNow: 9000,
      sold: [sold("2026-09", 2000, 1_000_000), sold("2026-10", 2500, 1_020_000), sold("2026-11", 2000, 1_050_000, 1.01)],
    });
    expect(reading.priceChangePct).toBeCloseTo(5, 5);
    expect(reading.balance).toMatchObject({ kind: "balanced", snlr: 0.5 });
    expect(reading.balance?.monthsOfInventory).toBeCloseTo(9000 / ((2000 + 2500 + 2000) / 3), 5);
    expect(reading.insights[0]?.text).toBe(
      "The median home in Toronto sold for $1.05M in November, up 5.0% from September 2026.",
    );
    expect(reading.insights[1]?.text).toContain("101% of their asking price");
  });

  it("skips balance when the months do not line up", () => {
    const reading = readMarket({
      place: "X",
      activity: [{ month: "2026-10", newListings: 100 }],
      activeNow: null,
      sold: [sold("2026-11", 50, 500_000)],
    });
    expect(reading.balance).toBeNull();
  });
});

describe("helpers", () => {
  it("classifies balance", () => {
    expect(balanceKind(0.3)).toBe("buyers");
    expect(balanceKind(0.5)).toBe("balanced");
    expect(balanceKind(0.7)).toBe("sellers");
  });
  it("names months", () => {
    expect(monthName("2026-11")).toBe("November 2026");
    expect(monthName("2026-11-01", true)).toBe("November");
  });
});
