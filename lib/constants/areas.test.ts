import { describe, expect, it } from "vitest";
import { SITE_COMMUNITIES } from "@/lib/constants/communities";
import { areaByKey, areaOfCity, boundarySlug, cityParamFor, SEARCH_AREAS } from "@/lib/constants/areas";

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
