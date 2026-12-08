import { describe, expect, it } from "vitest";
import { basementChips, basementSummary, MLS_BASEMENT_OPTIONS, parseBasements } from "@/lib/search/basement";
import { clearMapChip, mapSearchChips } from "@/lib/map/mapChips";
import { buildListingQueryString, parseListingParams } from "@/lib/utils/searchParams";

describe("basement filter", () => {
  it("offers apartment and walk-out as separate MLS pills", () => {
    expect(MLS_BASEMENT_OPTIONS.map((option) => option.label)).toEqual([
      "Finished",
      "Unfinished",
      "Apartment",
      "Walk-out",
    ]);
  });

  it("parses CSV, repeated values and old single values; drops unknowns", () => {
    expect(parseBasements("finished,walkout")).toEqual(["finished", "walkout"]);
    expect(parseBasements(["apartment", "walkout,apartment"])).toEqual(["apartment", "walkout"]);
    expect(parseBasements("apartment")).toEqual(["apartment"]);
    expect(parseBasements("bogus")).toBeUndefined();
    expect(parseBasements(undefined)).toBeUndefined();
  });

  it("round-trips several kinds through the URL", () => {
    const query = parseListingParams({ basement: "apartment,walkout" });
    expect(query.basement).toEqual(["apartment", "walkout"]);
    expect(buildListingQueryString(query)).toContain("basement=apartment%2Cwalkout");
  });

  it("summarises and chips each kind", () => {
    expect(basementSummary(["finished", "walkout"])).toBe("Finished, Walk-out");
    expect(basementChips(["apartment"])).toEqual([{ kind: "apartment", label: "Basement apartment" }]);
  });

  it("removes one kind from the map chips at a time", () => {
    const query = parseListingParams({ basement: "apartment,walkout" });
    const chips = mapSearchChips(query).filter((chip) => chip.key.startsWith("basement:"));
    expect(chips.map((chip) => chip.label)).toEqual(["Basement apartment", "Walk-out basement"]);
    expect(clearMapChip(query, "basement:walkout").basement).toEqual(["apartment"]);
    expect(clearMapChip(clearMapChip(query, "basement:walkout"), "basement:apartment").basement).toBeUndefined();
  });
});
