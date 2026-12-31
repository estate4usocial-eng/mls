import { describe, expect, it } from "vitest";
import { homeTypeChoices, ownershipChoices } from "@/lib/search/facetChoices";

describe("homeTypeChoices", () => {
  it("offers only types with listings, plus picked ones", () => {
    const choices = homeTypeChoices(["detached", "semi", "land"], { detached: 5, semi: 0, land: 0, other: 2 }, ["land"]);
    expect(choices.map((c) => c.value)).toEqual(["detached", "land", "other"]);
    expect(choices[0]).toEqual({ value: "detached", label: "Detached", count: 5 });
    expect(choices[2].label).toBe("Other");
  });
  it("shows the whole list while counts load", () => {
    expect(homeTypeChoices(["detached", "semi"], null, []).map((c) => c.value)).toEqual(["detached", "semi"]);
  });
});

describe("ownershipChoices", () => {
  it("uses the values in the data and names the blank one", () => {
    const choices = ownershipChoices(
      [{ value: "Timeshare/Fractional", count: 3 }, { value: "unspecified", count: 9 }],
      ["Freehold"],
      "",
    );
    expect(choices.map((c) => c.label)).toEqual(["Timeshare/Fractional", "Not specified"]);
  });
  it("falls back to the fixed list and keeps the current value", () => {
    expect(ownershipChoices(null, ["Freehold"], "Leasehold").map((c) => c.value)).toEqual(["Freehold", "Leasehold"]);
  });
});
