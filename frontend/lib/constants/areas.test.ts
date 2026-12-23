import { describe, expect, it } from "vitest";
import { SITE_COMMUNITIES } from "@/lib/constants/communities";
import {
  areaByKey,
  areaOfCity,
  boundarySlug,
  citiesLabel,
  cityParamFor,
  joinCities,
  SEARCH_AREAS,
  splitCities,
} from "@/lib/constants/areas";

describe("search areas", () => {
  it("put every site community in exactly one area", () => {
    const listed = SEARCH_AREAS.flatMap((area) => area.cities);
    expect([...listed].sort()).toEqual([...SITE_COMMUNITIES].sort());
    expect(new Set(listed).size).toBe(listed.length);
  });

  it("expand an area into its cities, and let a chosen city win", () => {
    expect(cityParamFor({ area: "halton" })).toBe("Oakville,Burlington,Milton,Halton Hills");
    expect(cityParamFor({ area: "halton", city: "Milton" })).toBe("Milton");
    expect(cityParamFor({ area: "nowhere" })).toBeUndefined();
  });

  it("search several chosen cities, narrowing the region", () => {
    expect(cityParamFor({ city: "Mississauga, Brampton" })).toBe("Mississauga,Brampton");
    expect(cityParamFor({ area: "peel", city: "Brampton,Caledon" })).toBe("Brampton,Caledon");
  });

  it("split and join city lists cleanly", () => {
    expect(splitCities(" Ottawa, ,kingston,OTTAWA ")).toEqual(["Ottawa", "kingston"]);
    expect(splitCities(undefined)).toEqual([]);
    expect(joinCities(["Ajax", "Whitby", "ajax"])).toBe("Ajax,Whitby");
    expect(citiesLabel(["Ajax"])).toBe("Ajax");
    expect(citiesLabel(["Ajax", "Whitby"])).toBe("Ajax and Whitby");
    expect(citiesLabel(["Ajax", "Whitby", "Oshawa", "Pickering"])).toBe("Ajax, Whitby +2");
  });

  it("look areas up by key and by city", () => {
    expect(areaByKey("PEEL")?.label).toBe("Peel Region");
    expect(areaOfCity("stoney creek")?.key).toBe("hamilton");
    expect(areaOfCity("Atlantis")).toBeNull();
  });

  it("slug boundary files like the build script", () => {
    expect(boundarySlug("St. Catharines")).toBe("st-catharines");
    expect(boundarySlug("Niagara-on-the-Lake")).toBe("niagara-on-the-lake");
  });
});

describe("area totals", () => {
  it("skip towns already inside a listed parent city", async () => {
    const { citiesToTotal } = await import("@/lib/constants/areas");
    expect(citiesToTotal(["Mississauga", "Brampton", "Caledon", "Bolton"])).toEqual(["Mississauga", "Brampton", "Caledon"]);
    expect(citiesToTotal(["Hamilton", "Stoney Creek", "Ancaster"])).toEqual(["Hamilton"]);
    expect(citiesToTotal(["Bolton"])).toEqual(["Bolton"]);
  });
});

describe("region cities beyond the site communities", () => {
  it("map every city to one region only, and never repeat a site community", async () => {
    const { regionCities } = await import("@/lib/constants/areas");
    const all = SEARCH_AREAS.flatMap((area) => regionCities(area).map((city) => city.toLowerCase()));
    expect(new Set(all).size).toBe(all.length);
  });

  it("search a region's other towns too, and find their region", () => {
    expect(cityParamFor({ area: "quinte" })).toContain("Belleville");
    expect(cityParamFor({ area: "simcoe" })?.startsWith("Barrie,")).toBe(true);
    expect(cityParamFor({ area: "simcoe" })).toContain("Midland");
    expect(areaOfCity("sault ste. marie")?.key).toBe("northern");
    expect(areaOfCity("Windsor")?.key).toBe("windsor-sarnia");
  });
});
