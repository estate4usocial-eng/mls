import { describe, expect, it } from "vitest";

import type { PriceSnapshot } from "@/lib/api/neighbourhood";

import { listingPeriods } from "./listingPeriods";

const row = (over: Partial<PriceSnapshot>): PriceSnapshot => ({
  dateStart: null,
  dateEnd: null,
  listPrice: null,
  event: "For Sale",
  listingId: "X14103046",
  status: null,
  recordedAt: null,
  ...over,
});

describe("listingPeriods", () => {
  it("shows a price cut as one listing with its latest price (X14103046)", () => {
    const rows = listingPeriods(
      [
        row({ dateStart: "2026-10-20", dateEnd: "2026-12-08", listPrice: 839000 }),
        row({ dateStart: "2026-12-08", dateEnd: null, listPrice: 799000 }),
      ],
      "X14103046",
    );
    expect(rows).toEqual([row({ dateStart: "2026-10-20", dateEnd: null, listPrice: 799000 })]);
  });

  it("keeps a sale, a termination and another listing as their own rows", () => {
    const rows = listingPeriods(
      [
        row({ listingId: "W1", event: "For Sale", dateStart: "2026-01-01", listPrice: 900000 }),
        row({ listingId: "W1", event: "Terminated", dateStart: "2026-03-01", listPrice: 900000 }),
        row({ listingId: "W2", event: "For Sale", dateStart: "2026-03-02", listPrice: 880000 }),
        row({ listingId: "W2", event: "Sold", dateStart: "2026-04-01", listPrice: 870000 }),
      ],
      "W2",
    );
    expect(rows.map((r) => `${r.listingId} ${r.event}`)).toEqual([
      "W1 For Sale",
      "W1 Terminated",
      "W2 For Sale",
      "W2 Sold",
    ]);
  });
});
