import { describe, expect, it } from "vitest";
import { toBackendParams } from "@/lib/api/properties";
import { fromBackendParams, toSavedFilters } from "@/lib/api/savedSearches";
import {
  DEFAULT_FILTER_SCHEMA,
  normalizeFilterSchema,
  visibleFieldsFor,
} from "@/lib/search/filterSchema";
import { buildListingQueryString, parseListingParams } from "@/lib/utils/searchParams";

const S = DEFAULT_FILTER_SCHEMA;

function defined(params: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined));
}

describe("visibleFieldsFor (v4)", () => {
  it("precon with no home type shows common filters only", () => {
    const v = visibleFieldsFor(S, "precon", []);
    expect(v.has("land")).toBe(false);
    expect(v.has("garages")).toBe(false);
    expect(v.has("city")).toBe(true);
    expect(v.has("occupancy_year")).toBe(true);
  });

  it("precon detached adds garages, lot size, stories, basement", () => {
    const v = visibleFieldsFor(S, "precon", ["detached"]);
    for (const f of ["garages", "land", "storeys", "basement"] as const) {
      expect(v.has(f)).toBe(true);
    }
  });

  it("hides lot size when facets available_fields lacks it", () => {
    const v = visibleFieldsFor(S, "precon", ["detached"], [
      "city",
      "garages_min",
      "stories_min",
      "basement",
    ]);
    expect(v.has("land")).toBe(false);
    expect(v.has("garages")).toBe(true);
    // Every field is gated, keywords included.
    expect(v.has("keywords")).toBe(false);
  });

  it("shows keywords when available_fields lists them", () => {
    const v = visibleFieldsFor(S, "precon", [], ["city", "keywords"]);
    expect(v.has("keywords")).toBe(true);
  });

  it("precon detached + condo is the intersection (no lot frontage / stories)", () => {
    const v = visibleFieldsFor(S, "precon", ["detached", "condo"]);
    expect(v.has("land")).toBe(false);
    expect(v.has("storeys")).toBe(false);
    // Both home type cards ask for garage and parking.
    expect(v.has("garages")).toBe(true);
    expect(v.has("has_parking")).toBe(true);
    expect(v.has("has_locker")).toBe(false);
  });

  it("assignment condo: fees + parking + locker, no stories", () => {
    const v = visibleFieldsFor(S, "assignment", ["condo"]);
    expect(v.has("maintenance")).toBe(true);
    expect(v.has("has_parking")).toBe(true);
    expect(v.has("has_locker")).toBe(true);
    expect(v.has("storeys")).toBe(false);
  });

  it("parses a v4 payload's property_type_filters and new option sets", () => {
    const schema = normalizeFilterSchema({
      version: 4,
      option_sets: {
        assignment_property_types: ["Condo apartment"],
        precon_basement: [{ value: "finished", label: "Finished" }],
        occupancy_years: [2027, 2028],
      },
      sheet_visibility_by_transaction: {
        precon: {
          property_type_applicable: false,
          common_filters: ["city", "building_area_min"],
          property_type_filters: { detached: ["lot_size_min"] },
        },
      },
    });
    expect(schema.version).toBe(4);
    expect(schema.option_sets.assignment_property_types).toEqual(["Condo apartment"]);
    expect(schema.option_sets.occupancy_years).toEqual([2027, 2028]);
    const rules = schema.sheet_visibility_by_transaction.precon;
    expect(rules.property_type_applicable).toBe(false);
    expect(rules.common_filters).toEqual(["city", "sqft"]);
    expect(rules.property_type_filters?.detached).toEqual(["land"]);
  });
});

describe("toBackendParams (v4)", () => {
  it("sale still sends home_type and MLS params, never non-MLS ones", () => {
    const p = defined(
      toBackendParams(
        parseListingParams({
          home_type: ["detached", "condo"],
          city: "Toronto",
          lot_size_min: "5000",
          occupancy_year_min: "2027",
          has_parking: "1",
        }),
      ),
    );
    expect(p.home_type).toEqual(["detached", "condo"]);
    expect(p.status_group).toBe("active");
    expect(p.allow_fallback).toBe("false");
    for (const key of ["lot_size_min", "occupancy_year_min", "has_parking", "neighbourhood"]) {
      expect(p).not.toHaveProperty(key);
    }
  });

  it("precon sends home_type and strips params outside the visible set", () => {
    const p = defined(
      toBackendParams(
        parseListingParams({
          transaction_type: "precon",
          home_type: ["detached", "condo"],
          lot_size_min: "4000",
          stories_min: "2",
          garages_min: "1",
          neighbourhood: "Leslieville",
          builder_name: "X",
          has_locker: "1",
          status: "Sold",
        }),
      ),
    );
    expect(p.home_type).toEqual(["detached", "condo"]);
    expect(p.neighbourhood).toBe("Leslieville");
    expect(p.garages_min).toBe(1);
    for (const key of [
      "lot_size_min",
      "stories_min",
      "builder_name",
      "has_locker",
      "status",
      "status_group",
    ]) {
      expect(p).not.toHaveProperty(key);
    }
    expect(p.allow_fallback).toBe("false");
  });

  it("precon detached sends lot size, garages, basement", () => {
    const p = defined(
      toBackendParams(
        parseListingParams({
          transaction_type: "precon",
          home_type: "detached",
          lot_size_min: "4000",
          garages_min: "2",
          basement: "finished",
          occupancy_year_max: "2028",
        }),
      ),
    );
    expect(p).toMatchObject({
      lot_size_min: 4000,
      garages_min: 2,
      basement: "finished",
      occupancy_year_max: 2028,
    });
  });

  it("assignment condo sends association fee + parking/locker, not stories", () => {
    const p = defined(
      toBackendParams(
        parseListingParams({
          transaction_type: "assignment",
          home_type: "condo",
          maintenance_fee_max: "700",
          has_parking: "1",
          has_locker: "1",
          stories_min: "2",
        }),
      ),
    );
    expect(p).toMatchObject({
      association_fee_max: 700,
      has_parking: "1",
      has_locker: "1",
      home_type: ["condo"],
    });
    expect(p).not.toHaveProperty("stories_min");
    expect(p).not.toHaveProperty("maintenance_fee_max");
  });

  it.each(["Condo", "Condo / Strata"])("passes ownership %s through untouched", (value) => {
    const p = toBackendParams(
      parseListingParams({ transaction_type: "precon", common_interest: value }),
    );
    expect(p.common_interest).toBe(value);
  });
});

describe("URL + saved search round-trip", () => {
  it("round-trips new params through the URL", () => {
    const q = parseListingParams({
      transaction_type: "assignment",
      home_type: "condo",
      occupancy_year_min: "2027",
      has_parking: "1",
      builder_name: "Mattamy",
    });
    const again = parseListingParams(
      Object.fromEntries(new URLSearchParams(buildListingQueryString(q))),
    );
    expect(again.occupancyYearMin).toBe(2027);
    expect(again.hasParking).toBe(true);
    expect(again.builderName).toBe("Mattamy");
    expect(again.transaction).toBe("assignment");
  });

  it("saves and replays transaction_type, home_type and new params", () => {
    const q = parseListingParams({
      transaction_type: "precon",
      home_type: ["detached", "semi"],
      neighbourhood: "Riverdale",
      occupancy_year_min: "2027",
    });
    const saved = toSavedFilters(q);
    expect(saved.transaction_type).toBe("precon");
    expect(saved.home_type).toBe("detached,semi");
    const back = fromBackendParams(saved);
    expect(back.transaction).toBe("precon");
    expect(back.homeTypes).toEqual(["detached", "semi"]);
    expect(back.neighbourhood).toBe("Riverdale");
    expect(back.occupancyYearMin).toBe(2027);
  });

  it("loads an old saved search with no new params", () => {
    const back = fromBackendParams({ city: "Toronto", status_group: "active", home_type: "condo" });
    expect(back.city).toBe("Toronto");
    expect(back.homeTypes).toEqual(["condo"]);
    expect(back.occupancyYearMin).toBeUndefined();
  });
});
