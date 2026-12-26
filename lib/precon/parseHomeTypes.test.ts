import { describe, expect, it } from "vitest";
import {
  compareDepositScheduleLabels,
  groupByHomeType,
  parseDepositPlans,
  parseHomeCollections,
} from "@/lib/precon/parse";

const TYPES = JSON.stringify([
  {
    name: "Urban Towns",
    home_type: "Townhome",
    starting_price: "779990",
    bedrooms_min: "3",
    bathrooms_min: "1.5",
    bathrooms_max: "2.5",
    area_min: "1495",
    area_max: "1995",
    closing: "2028",
    ownership: "Freehold",
    incentives: ["Free upgrades"],
    key_features: ["9' ceilings"],
    floor_plan: "Urban Towns Floor Plans",
  },
  { name: "Singles", bedrooms: "4", incentives: ["Free upgrades"] },
]);

describe("per-type home records on the public page", () => {
  it("reads the client's form fields: beds/baths and size ranges as entered", () => {
    const [towns, singles] = parseHomeCollections(TYPES);
    expect(towns.bedrooms).toBe("3");
    expect(towns.bathrooms).toBe("1.5–2.5");
    expect(towns.area).toBe("1495–1995 sq ft");
    expect(towns.closing).toBe("2028");
    expect(towns.floorPlan).toBe("Urban Towns Floor Plans");
    expect(towns.keyFeatures).toEqual(["9' ceilings"]);
    // Older single values still work.
    expect(singles.bedrooms).toBe("4");
    expect(singles.floorPlan).toBeNull();
  });

  it("shows identical incentives once, and project-only ones first", () => {
    const types = parseHomeCollections(TYPES);
    expect(groupByHomeType(["Free upgrades", "Capped levies"], types, (t) => t.incentives)).toEqual([
      { heading: "All homes", items: ["Capped levies"] },
      { heading: "All home types", items: ["Free upgrades"] },
    ]);
    expect(groupByHomeType([], types, (t) => t.keyFeatures)).toEqual([{ heading: "Urban Towns", items: ["9' ceilings"] }]);
    expect(groupByHomeType(["9' ceilings", "Quartz counters"], types, (t) => t.keyFeatures)).toEqual([
      { heading: "All homes", items: ["Quartz counters"] },
      { heading: "Urban Towns", items: ["9' ceilings"] },
    ]);
    expect(groupByHomeType(["A"], [], (t) => t.incentives)).toEqual([{ items: ["A"] }]);
  });

  it("keeps deposit timing", () => {
    const [plan] = parseDepositPlans('[{"title":"All","installments":[{"milestone":"Balance to 5%","timing":"30 days","percentage":"2.5"}]}]');
    expect(plan.installments[0]).toEqual({ milestone: "Balance to 5%", timing: "30 days", amount: null, percentage: "2.5%" });
  });

  it("orders deposit rows signing, then firming, then ascending days", () => {
    const labels = [
      "Balance to 10% · 90 days",
      "On occupancy",
      "Balance to 2.5% on firming",
      "With signing",
      "In 30 days",
      "Balance to 5% · 60 days",
    ];
    expect([...labels].sort(compareDepositScheduleLabels)).toEqual([
      "With signing",
      "Balance to 2.5% on firming",
      "In 30 days",
      "Balance to 5% · 60 days",
      "Balance to 10% · 90 days",
      "On occupancy",
    ]);
  });
});
