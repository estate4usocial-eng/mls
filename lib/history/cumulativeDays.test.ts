import { describe, expect, it } from "vitest";
import type { PriceSnapshot } from "@/lib/api/neighbourhood";
import { cumulativeDaysOnMarket } from "@/lib/history/cumulativeDays";

const row = (over: Partial<PriceSnapshot>): PriceSnapshot => ({
  dateStart: null,
  dateEnd: null,
  listPrice: 900000,
  event: "For Sale",
  listingId: null,
  status: null,
  recordedAt: null,
  ...over,
});

const current = {
  listingId: "W3",
  listedAt: "2026-11-01",
  daysOnMarket: 10,
  isLease: false,
};
const own = row({ listingId: "W3", dateStart: "2026-11-01", dateEnd: null });

describe("cumulativeDaysOnMarket", () => {
  it("is DOM when the home has no earlier listing", () => {
    expect(cumulativeDaysOnMarket([own], current)).toBe(10);
  });

  it("adds a terminated listing relisted within 90 days", () => {
    const rows = [
      row({ listingId: "W2", event: "Terminated", dateStart: "2026-09-01", dateEnd: "2026-10-01" }),
      own,
    ];
    // 30 days on W2 + 10 on W3.
    expect(cumulativeDaysOnMarket(rows, current)).toBe(40);
  });

  it("chains several relists and stops at a gap over 90 days", () => {
    const rows = [
      row({ listingId: "W0", event: "Expired", dateStart: "2026-01-01", dateEnd: "2026-02-01" }),
      row({ listingId: "W1", event: "Expired", dateStart: "2026-06-01", dateEnd: "2026-08-01" }),
      row({ listingId: "W2", event: "Terminated", dateStart: "2026-08-15", dateEnd: "2026-10-01" }),
      own,
    ];
    // W2: 47, W1: 61 (14-day gap), W0 off market > 90 days before W1.
    expect(cumulativeDaysOnMarket(rows, current)).toBe(10 + 47 + 61);
  });

  it("starts over after a sale", () => {
    const rows = [
      row({ listingId: "W2", event: "Sold", dateStart: "2026-09-01", dateEnd: "2026-10-01" }),
      own,
    ];
    expect(cumulativeDaysOnMarket(rows, current)).toBe(10);
  });

  it("ignores lease listings when this one is for sale", () => {
    const rows = [
      row({ listingId: "W2", event: "Terminated", listPrice: 3200, dateStart: "2026-09-01", dateEnd: "2026-10-01" }),
      own,
    ];
    expect(cumulativeDaysOnMarket(rows, current)).toBe(10);
  });

  it("does not double count an overlapping listing", () => {
    const rows = [
      row({ listingId: "W2", event: "Terminated", dateStart: "2026-10-20", dateEnd: "2026-11-05" }),
      own,
    ];
    // Only Oct 20 → Nov 1 (12 days) is added.
    expect(cumulativeDaysOnMarket(rows, current)).toBe(22);
  });

  it("is null when DOM is unknown", () => {
    expect(cumulativeDaysOnMarket([own], { ...current, daysOnMarket: null })).toBeNull();
  });
});
