import { describe, expect, it } from "vitest";
import {
  depositTotalPercent,
  emptyHomeType,
  emptyInstallment,
  floorPlanTitle,
  parseDepositPlans,
  parseHomeTypes,
  serializeDepositPlans,
  serializeHomeTypes,
} from "@/lib/precon/form";

describe("home types meta", () => {
  it("round-trips without empty values", () => {
    const record = {
      ...emptyHomeType("36' Detached Homes", "Detached"),
      starting_price: "1499990",
      closing: "Spring 2028",
      incentives: ["Free upgrades", "", "  "],
      key_features: [],
    };
    const raw = serializeHomeTypes([record]);
    expect(JSON.parse(raw)).toEqual([
      {
        name: "36' Detached Homes",
        home_type: "Detached",
        starting_price: "1499990",
        closing: "Spring 2028",
        incentives: ["Free upgrades"],
      },
    ]);
    expect(parseHomeTypes(raw)[0].incentives).toEqual(["Free upgrades"]);
  });

  it("reads older records and bad JSON leniently", () => {
    const [old] = parseHomeTypes('[{"name":"Towns","bedrooms":3,"price":"x"}]');
    expect(old.name).toBe("Towns");
    expect(old.bedrooms).toBe("3");
    expect(parseHomeTypes("not json")).toEqual([]);
    expect(parseHomeTypes('{"name":"A"}')).toEqual([]);
  });

  it("clears the key when nothing is left", () => {
    expect(serializeHomeTypes([emptyHomeType()])).toBe("");
  });

  it("names floor plans so they stay gated", () => {
    expect(floorPlanTitle("Urban Towns")).toBe("Urban Towns Floor Plans");
    expect(floorPlanTitle("")).toMatch(/floor plans$/i);
  });
});

describe("deposit plans meta", () => {
  it("drops empty rows and titles untitled plans", () => {
    const raw = serializeDepositPlans([
      { title: "", installments: [{ ...emptyInstallment(), percentage: "5" }, emptyInstallment()] },
      { title: "", installments: [emptyInstallment()] },
    ]);
    expect(JSON.parse(raw)).toEqual([{ title: "Deposit structure 1", installments: [{ percentage: "5" }] }]);
  });

  it("accepts the legacy percent key and totals percentages", () => {
    const [plan] = parseDepositPlans(
      '[{"title":"All homes","installments":[{"milestone":"Signing","percent":"5"},{"percentage":"2.5%"}]}]',
    );
    expect(plan.installments[0].percentage).toBe("5");
    expect(depositTotalPercent(plan)).toBe(7.5);
  });
});
