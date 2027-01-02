import { describe, expect, it } from "vitest";
import { toBackendParams } from "@/lib/api/properties";
import { fromBackendParams } from "@/lib/api/savedSearches";
import { mapPropertySummary } from "@/lib/api/mappers";
import { propertyTypeChoices } from "@/lib/search/facetChoices";
import { allowedHomeTypes, DEFAULT_FILTER_SCHEMA } from "@/lib/search/filterSchema";
import { homeTypeGroup, homeTypeLabel, parseHomeTypeValues } from "@/lib/search/homeTypeValue";
import { mlsFieldApplies, mlsFieldScopeNote } from "@/lib/search/mlsFilters";
import { resolveHomeTypesFromParams } from "@/lib/search/panelDraft";
import type { BackendPropertySummary } from "@/lib/types/backend";
import { buildListingQueryString, parseListingSearch } from "@/lib/utils/searchParams";

const MODULAR = "other.Modular Home";
const ROW = "townhouse.Att/Row/Townhouse";

describe("home type values", () => {
  it("keeps a database type's own spelling and drops what is not a type", () => {
    expect(parseHomeTypeValues(["Detached,OTHER.Modular Home", MODULAR, "castle", "castle.Keep", "condo."])).toEqual([
      "detached",
      MODULAR,
    ]);
    expect(parseHomeTypeValues(undefined)).toEqual([]);
  });
  it("names and groups them", () => {
    expect(homeTypeLabel(MODULAR)).toBe("Modular Home");
    expect(homeTypeLabel("other.MobileTrailer")).toBe("Mobile/Trailer");
    expect(homeTypeLabel("semi")).toBe("Semi-Detached");
    expect(homeTypeGroup(ROW)).toBe("townhouse");
    expect(homeTypeGroup("castle.Keep")).toBeNull();
  });
});

describe("a picked property type", () => {
  it("survives the URL and reaches the backend unchanged", () => {
    const url = buildListingQueryString({ transaction: "sale", homeTypes: [MODULAR, ROW] });
    const query = parseListingSearch(url);
    expect(query.homeTypes).toEqual([MODULAR, ROW]);
    expect(resolveHomeTypesFromParams(new URLSearchParams(url))).toEqual([MODULAR, ROW]);
    expect(toBackendParams(query).home_type).toEqual([MODULAR, ROW]);
  });
  it("is filtered by the backend, never again in the browser", () => {
    // `type` would match card labels in the browser and lose homes.
    expect(parseListingSearch(`home_type=${encodeURIComponent(MODULAR)}`).type).toBeUndefined();
    expect(fromBackendParams({ home_type: MODULAR }).type).toBeUndefined();
  });
  it("is restored from a saved search", () => {
    expect(fromBackendParams({ home_type: `${MODULAR},condo` }).homeTypes).toEqual([MODULAR, "condo"]);
  });
  it("shows the filters of its group", () => {
    expect(mlsFieldApplies("unit_floor", ["condo.Condo Apartment"])).toBe(true);
    expect(mlsFieldApplies("unit_floor", ["detached.Detached"])).toBe(false);
    expect(mlsFieldScopeNote("unit_floor", ["condo.Condo Apartment", MODULAR])).toBe("Condo Apartment only");
  });
  it("becomes its group for projects, which know groups only", () => {
    expect(allowedHomeTypes(DEFAULT_FILTER_SCHEMA, "precon", ["condo.Condo Apartment", "condo"])).toEqual(["condo"]);
  });
});

describe("propertyTypeChoices", () => {
  const types = [
    { value: "detached.Detached", label: "Detached", count: 9 },
    { value: MODULAR, label: "Modular Home", count: 2 },
    { value: "land.Farm", label: "Farm", count: 0 },
  ];
  it("offers what the database has, in its order", () => {
    expect(propertyTypeChoices(types, ["condo"], [])).toEqual([
      { value: "detached.Detached", label: "Detached", count: 9 },
      { value: MODULAR, label: "Modular Home", count: 2 },
    ]);
  });
  it("keeps picked values, and tells a whole group from a type", () => {
    const labels = propertyTypeChoices(types, [], ["detached", "land.Farm", "condo.Phased Condo"]).map((c) => c.label);
    expect(labels).toEqual(["Detached (all)", "Phased Condo", "Detached", "Modular Home", "Farm"]);
  });
  it("offers the groups while the types load", () => {
    expect(propertyTypeChoices(null, ["detached", "condo"], ["condo"]).map((c) => c.label)).toEqual(["Detached", "Condo"]);
  });
});

describe("a listing's type on cards", () => {
  const row = { listing_key: "X1", property_sub_type: "Single Family", structure_type: "Modular", home_type: "other" };
  it("is the board's own when it has one", () => {
    const withBoard = { ...row, board_property_type: "Modular Home" } as unknown as BackendPropertySummary;
    expect(mapPropertySummary(withBoard).type).toBe("Modular Home");
  });
});
