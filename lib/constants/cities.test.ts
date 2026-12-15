import { describe, expect, it } from "vitest";
import { cityFromPlaceLabel, matchKnownCity } from "@/lib/constants/cities";
import { SITE_COMMUNITIES } from "@/lib/constants/communities";

describe("matchKnownCity", () => {
  it("recognizes every city the site covers, in any case", () => {
    for (const city of SITE_COMMUNITIES) {
      expect(matchKnownCity(city.toLowerCase())).toBe(city);
      expect(matchKnownCity(`  ${city.toUpperCase()} `)).toBe(city);
    }
  });

  it("recognizes Ottawa and cities outside the original GTA list", () => {
    expect(matchKnownCity("ottawa")).toBe("Ottawa");
    expect(matchKnownCity("Kingston")).toBe("Kingston");
    expect(matchKnownCity("ottawa, on")).toBe("Ottawa");
  });

  it("accepts common spellings", () => {
    expect(matchKnownCity("st catharines")).toBe("St. Catharines");
    expect(matchKnownCity("niagara on the lake")).toBe("Niagara-on-the-Lake");
    expect(matchKnownCity("stouffville")).toBe("Whitchurch-Stouffville");
  });

  it("leaves addresses and keywords as free text", () => {
    expect(matchKnownCity("12 Main St")).toBeNull();
    expect(matchKnownCity("pool")).toBeNull();
    expect(matchKnownCity("")).toBeNull();
  });
});

describe("cityFromPlaceLabel", () => {
  it("finds the city part of a geocoder label", () => {
    expect(cityFromPlaceLabel("Ottawa, ON, Canada")).toBe("Ottawa");
    expect(cityFromPlaceLabel("12 Main St, Kingston, ON")).toBe("Kingston");
    expect(cityFromPlaceLabel("Brampton Rd, Somewhere")).toBeNull();
  });
});
