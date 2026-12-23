import { describe, expect, it } from "vitest";
import { geocodeCandidates, isInOntarioArea, preconCity } from "@/lib/precon/geocode";

describe("precon geocode helpers", () => {
  it("reads the city from meta, then from the title", () => {
    expect(preconCity("Barrie", "Terra, Somewhere")).toBe("Barrie");
    expect(preconCity("", "Dreamfields, Bradford")).toBe("Bradford");
    expect(preconCity(undefined, "Dreamfields")).toBe("");
  });

  it("tries the intersection, each street, then the city", () => {
    expect(geocodeCandidates("Langford Blvd & Crossland Blvd,", "Bradford")).toEqual([
      "Langford Blvd & Crossland Blvd, Bradford, Ontario",
      "Langford Blvd, Bradford, Ontario",
      "Crossland Blvd, Bradford, Ontario",
      "Bradford, Ontario",
    ]);
    expect(geocodeCandidates("", "")).toEqual([]);
  });

  it("flags coordinates outside Ontario", () => {
    expect(isInOntarioArea(44.12, -79.59)).toBe(true);
    expect(isInOntarioArea(28.6129, 77.2295)).toBe(false);
    expect(isInOntarioArea(-79.59, 44.12)).toBe(false);
  });
});
