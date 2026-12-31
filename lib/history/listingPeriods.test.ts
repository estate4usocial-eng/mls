import { describe, expect, it } from "vitest";

import type { PriceSnapshot } from "@/lib/api/neighbourhood";

import { askingPriceChanges, listingPeriods } from "./listingPeriods";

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

  it("shows a listing that sold as one Sold row from its list date", () => {
    const rows = listingPeriods(
      [
        row({ listingId: "W2", dateStart: "2026-03-02", dateEnd: "2026-03-20", listPrice: 880000 }),
        row({ listingId: "W2", dateStart: "2026-03-20", dateEnd: "2026-04-01", listPrice: 860000 }),
        row({ listingId: "W2", event: "Sold", dateStart: "2026-04-01", dateEnd: "2026-04-01", listPrice: 870000 }),
      ],
      "W2",
    );
    expect(rows).toEqual([
      row({ listingId: "W2", event: "Sold", dateStart: "2026-03-02", dateEnd: "2026-04-01", listPrice: 870000 }),
    ]);
  });

  it("keeps Sold when the sale and its For Sale row start at the same moment (W14138698)", () => {
    const rows = listingPeriods(
      [
        row({ listingId: "W14138698", event: "Sold", dateStart: "2026-11-02T15:47:43Z", dateEnd: "2026-12-10", listPrice: 682000 }),
        row({ listingId: "W14138698", dateStart: "2026-11-02T15:47:43Z", dateEnd: "2026-11-02T15:47:43Z", listPrice: 725000 }),
      ],
      "W14138698",
    );
    expect(rows.map((r) => `${r.event} ${r.dateStart}..${r.dateEnd} ${r.listPrice}`)).toEqual([
      "Sold 2026-11-02T15:47:43Z..2026-12-10 682000",
    ]);
  });

  it("puts a result after the asking row it closed when both share a date", () => {
    const rows = listingPeriods(
      [
        row({ listingId: "W9", event: "Terminated", dateStart: "2026-05-01", dateEnd: "2026-05-01" }),
        row({ listingId: "W9", dateStart: "2026-04-01", dateEnd: "2026-05-01", listPrice: 500000 }),
      ],
      "W9",
    );
    expect(rows.map((r) => `${r.event} ${r.dateStart}..${r.dateEnd} ${r.listPrice}`)).toEqual([
      "Terminated 2026-04-01..2026-05-01 500000",
    ]);
  });

  it("keeps each listing of the home as its own row, even when they overlap", () => {
    const rows = listingPeriods(
      [
        row({ listingId: "W1", dateStart: "2026-01-01", listPrice: 900000 }),
        row({ listingId: "W3", event: "For Lease", dateStart: "2026-02-01", listPrice: 3500 }),
        row({ listingId: "W1", event: "Terminated", dateStart: "2026-03-01", dateEnd: "2026-03-01" }),
        row({ listingId: "W2", dateStart: "2026-03-02", listPrice: 880000 }),
      ],
      "W2",
    );
    expect(rows.map((r) => `${r.listingId} ${r.event} ${r.dateStart}..${r.dateEnd ?? ""} ${r.listPrice}`)).toEqual([
      "W1 Terminated 2026-01-01..2026-03-01 900000",
      "W3 For Lease 2026-02-01.. 3500",
      "W2 For Sale 2026-03-02.. 880000",
    ]);
  });

  it("keeps rows with no listing number apart", () => {
    expect(listingPeriods([row({ listingId: null }), row({ listingId: null })], "")).toHaveLength(2);
  });
});

describe("askingPriceChanges", () => {
  it("lists asking price cuts, not the sale price or other listings", () => {
    const changes = askingPriceChanges(
      [
        row({ listingId: "W0", fromAddress: true, dateStart: "2026-01-01", listPrice: 750000 }),
        row({ listingId: "40864700", dateStart: "2026-09-18", listPrice: 699000 }),
        row({ listingId: "40864700", dateStart: "2026-11-20", listPrice: 679000 }),
        row({ listingId: "40864700", event: "Sold", dateStart: "2026-12-03", listPrice: 665000 }),
      ],
      "40864700",
    );
    expect(changes).toEqual([{ date: "2026-11-20", from: 699000, to: 679000 }]);
  });

  it("counts a cut that led into a conditional sale", () => {
    const changes = askingPriceChanges(
      [
        row({ listingId: "W1", dateStart: "2026-03-19", listPrice: 799000 }),
        row({ listingId: "W1", event: "Sold Conditional", dateStart: "2026-11-02", listPrice: 749000 }),
      ],
      "W1",
    );
    expect(changes).toEqual([{ date: "2026-11-02", from: 799000, to: 749000 }]);
  });

  it("counts a cut on a listing whose event is the board status", () => {
    const changes = askingPriceChanges(
      [
        row({ listingId: "W2", dateStart: "2026-03-19", listPrice: 749900 }),
        row({ listingId: "W2", event: "Price Change", dateStart: "2026-11-05", listPrice: 749000 }),
      ],
      "W2",
    );
    expect(changes).toEqual([{ date: "2026-11-05", from: 749900, to: 749000 }]);
  });

  it("finds none when the asking price never changed", () => {
    expect(
      askingPriceChanges(
        [
          row({ listingId: "X1", dateStart: "2026-09-16", listPrice: 699000 }),
          row({ listingId: "X1", event: "Sold", dateStart: "2026-12-03", listPrice: 665000 }),
        ],
        "X1",
      ),
    ).toEqual([]);
  });
});

describe("feed wording", () => {
  const base = { listPrice: 500000, listingId: "40880046", status: null, recordedAt: null };

  it("leaves the event blank when the feed gave no final status", () => {
    const [row] = listingPeriods(
      [
        { ...base, dateStart: "2026-11-01", dateEnd: "2026-12-01", event: "Active", state: "on_market" },
        { ...base, dateStart: "2026-12-01", dateEnd: "2026-12-01", event: null, state: "ended" },
      ],
      "40880046",
    );
    expect(row.event).toBeNull();
    expect(row.state).toBe("ended");
  });

  it("reads asking prices by state, whatever the wording", () => {
    const changes = askingPriceChanges(
      [
        { ...base, dateStart: "2026-11-01", dateEnd: "2026-12-01", event: "Active", state: "on_market" },
        { ...base, listPrice: 480000, dateStart: "2026-12-01", dateEnd: null, event: "Sold Conditional Escape", state: "on_market" },
        { ...base, listPrice: 470000, dateStart: "2026-12-20", dateEnd: "2026-12-20", event: "Sold", state: "sold" },
      ],
      "40880046",
    );
    expect(changes).toEqual([{ date: "2026-12-01", from: 500000, to: 480000 }]);
  });
});
