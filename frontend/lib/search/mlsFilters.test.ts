import { describe, expect, it } from "vitest";
import {
  mlsFieldApplies,
  mlsFieldScopeNote,
  parseStoreys,
  parseUnitFloors,
  queryWithoutGroup,
  storeysFromRange,
  storeysSummary,
  unitFloorSummary,
} from "@/lib/search/mlsFilters";
import { panelVisibleFields } from "@/lib/search/filterSchema";
import { DEFAULT_FILTER_SCHEMA } from "@/lib/search/filterSchema";
import {
  buildListingQueryString,
  parseListingSearch,
} from "@/lib/utils/searchParams";

describe("home-type filters", () => {
  it("shows unit floor for condos and storeys for houses", () => {
    expect(mlsFieldApplies("unit_floor", ["condo"])).toBe(true);
    expect(mlsFieldApplies("unit_floor", ["detached"])).toBe(false);
    expect(mlsFieldApplies("storeys", ["semi"])).toBe(true);
    expect(mlsFieldApplies("storeys", ["condo"])).toBe(false);
    expect(mlsFieldApplies("sqft", [])).toBe(true);
    expect(mlsFieldApplies("unit_floor", [])).toBe(false);
  });

  it("labels a filter that narrows only some picked types", () => {
    expect(mlsFieldScopeNote("unit_floor", ["condo", "detached"])).toBe(
      "condos only",
    );
    expect(mlsFieldScopeNote("unit_floor", ["condo"])).toBeNull();
    expect(
      mlsFieldScopeNote("maintenance", ["condo", "townhouse", "detached"]),
    ).toBe("condos & townhouses only");
  });

  it("panel fields follow the picked home types", () => {
    const condo = panelVisibleFields(DEFAULT_FILTER_SCHEMA, "sale", ["condo"]);
    expect(condo.has("unit_floor")).toBe(true);
    expect(condo.has("storeys")).toBe(false);
    const house = panelVisibleFields(DEFAULT_FILTER_SCHEMA, "sale", [
      "detached",
    ]);
    expect(house.has("storeys")).toBe(true);
    expect(house.has("unit_floor")).toBe(false);
  });
});

describe("parsing", () => {
  it("keeps only known values", () => {
    expect(parseStoreys(["2,1.5", "junk", "SPLIT"])).toEqual([
      "2",
      "1.5",
      "split",
    ]);
    expect(parseUnitFloors(["21-30,ph,99"])).toEqual(["21-30", "ph"]);
    expect(parseStoreys([])).toBeUndefined();
  });

  it("maps old storey ranges", () => {
    expect(storeysFromRange(2, null)).toEqual(["2", "2.5", "3+"]);
    expect(storeysFromRange(null, 1.5)).toEqual(["1", "1.5"]);
    expect(storeysFromRange(null, null)).toEqual([]);
  });

  it("summarizes", () => {
    expect(storeysSummary(["1", "2", "split"])).toBe("Bungalow, 2 storey +1");
    expect(unitFloorSummary(["ph"])).toBe("Floor Penthouse");
    expect(unitFloorSummary([])).toBeNull();
  });
});

describe("URL round-trip", () => {
  it("keeps storeys and unit floor", () => {
    const query = parseListingSearch(
      "home_type=condo&unit_floor=21-30,ph&storeys=2",
    );
    expect(query.unitFloors).toEqual(["21-30", "ph"]);
    expect(query.storeys).toEqual(["2"]);
    const again = parseListingSearch(buildListingQueryString(query));
    expect(again.unitFloors).toEqual(["21-30", "ph"]);
    expect(again.storeys).toEqual(["2"]);
  });

  it("does not write duplicate bedroom params", () => {
    const qs = buildListingQueryString(parseListingSearch("beds=3&baths=2"));
    expect(qs).not.toContain("beds_min");
    expect(qs).not.toContain("baths_min");
  });
});

describe("empty-result hint", () => {
  it("removes the named group only", () => {
    const query = parseListingSearch("home_type=condo&unit_floor=31%2B&beds=2");
    const next = queryWithoutGroup(query, "unit_floor");
    expect(next?.unitFloors).toBeUndefined();
    expect(next?.bedsMin).toBe(2);
    expect(queryWithoutGroup(query, "unknown")).toBeNull();
  });
});
