import { describe, expect, it } from "vitest";
import { orderCommunities, readCityOrder } from "@/lib/home/communityOrder";

const rows = [
  { city: "Toronto", activeCount: 900 },
  { city: "Mississauga", activeCount: 400 },
  { city: "Markham", activeCount: 200 },
  { city: "Oakville", activeCount: 0 },
  { city: "Vaughan", activeCount: 300 },
];

describe("trending communities order", () => {
  it("is automatic (most active first) with no order set", () => {
    expect(orderCommunities(rows, []).map((r) => r.city)).toEqual(["Toronto", "Mississauga", "Vaughan", "Markham"]);
  });

  it("puts chosen cities first, case-insensitively, then fills automatically", () => {
    expect(orderCommunities(rows, ["markham", "Vaughan"]).map((r) => r.city)).toEqual([
      "Markham",
      "Vaughan",
      "Toronto",
      "Mississauga",
    ]);
  });

  it("skips chosen cities with no listings or no data, and respects the limit", () => {
    expect(orderCommunities(rows, ["Oakville", "Nowhere", "Markham"], 2).map((r) => r.city)).toEqual(["Markham", "Toronto"]);
  });

  it("shows every chosen city when more than 8 are chosen, then no auto-fill past them", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ city: `City ${i}`, activeCount: 100 - i }));
    const chosen = many.slice(0, 10).map((r) => r.city).reverse();
    expect(orderCommunities(many, chosen).map((r) => r.city)).toEqual(chosen);
    expect(orderCommunities(many, []).length).toBe(8);
  });

  it("cleans the stored list", () => {
    expect(readCityOrder({ cityOrder: [" Toronto ", "toronto", "", 4, "Markham"] })).toEqual(["Toronto", "Markham"]);
    expect(readCityOrder({})).toEqual([]);
  });
});
