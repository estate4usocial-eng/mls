import { describe, expect, it } from "vitest";
import { activityRows, isCompleteMonth, niceMax } from "./activity";

const now = new Date(2026, 11, 6); // 6 Dec 2026

describe("activityRows", () => {
  it("merges counted months and leaves out the running month", () => {
    const rows = activityRows(
      [
        { month: "2026-10", newListings: 6100 },
        { month: "2026-11", newListings: 4476 },
        { month: "2026-12", newListings: 900 },
      ],
      [
        { month: "2026-10-01", unitsSold: 2400 },
        { month: "2026-11-01", unitsSold: 2100 },
        { month: "2026-12-01", unitsSold: 300 },
      ],
      12,
      now,
    );
    expect(rows).toEqual([
      { month: "2026-10", sold: 2400, newListings: 6100 },
      { month: "2026-11", sold: 2100, newListings: 4476 },
    ]);
  });

  it("marks a missing source as null, not zero", () => {
    const rows = activityRows([{ month: "2026-11", newListings: 10 }], null, 12, now);
    expect(rows).toEqual([{ month: "2026-11", sold: null, newListings: 10 }]);
  });

  it("keeps the last window of months", () => {
    const months = Array.from({ length: 14 }, (_, i) => ({
      month: `2025-${String(i + 1).padStart(2, "0")}`.replace(/2025-1([3-4])/, "2026-0$1"),
      newListings: i,
    }));
    expect(activityRows(months, null, 12, now)).toHaveLength(12);
  });
});

describe("helpers", () => {
  it("knows complete months", () => {
    expect(isCompleteMonth("2026-11", now)).toBe(true);
    expect(isCompleteMonth("2026-12-01", now)).toBe(false);
  });

  it("rounds axis maxima", () => {
    expect(niceMax(1941)).toBe(2000);
    expect(niceMax(6024)).toBe(8000);
    expect(niceMax(2400)).toBe(2500);
    expect(niceMax(0)).toBe(1);
  });
});
