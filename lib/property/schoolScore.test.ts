import { describe, expect, it } from "vitest";
import { schoolScore } from "./schoolScore";

const school = (id: string, eqaoPercent: number | null, distanceKm: number | null) => ({ id, eqaoPercent, distanceKm });
const zoned = (...ids: (string | null)[]) => ({ covered: true, schools: ids.map((schoolId) => ({ schoolId })) });

describe("schoolScore", () => {
  const nearby = [school("a", 90, 0.5), school("b", 60, 1), school("c", null, 1.2), school("d", 70, 7)];

  it("uses the assigned schools when the board publishes them", () => {
    expect(schoolScore(nearby, zoned("b", "d", null))).toEqual({ stars: 2, percent: 65, schools: 2, basis: "assigned" });
  });

  it("falls back to the nearest schools within 5 km", () => {
    const nearest = { stars: 4, percent: 75, schools: 2, basis: "nearest" };
    expect(schoolScore(nearby, null)).toEqual(nearest);
    expect(schoolScore(nearby, zoned("c"))).toEqual(nearest);
    expect(schoolScore(nearby, { ...zoned("b"), covered: false })).toEqual(nearest);
  });

  it("gives no score without published results", () => {
    expect(schoolScore([school("c", null, 1), school("d", 70, 7)], null)).toBeNull();
  });
});
