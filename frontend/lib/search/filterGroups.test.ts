import { describe, expect, it } from "vitest";
import { orderedYears } from "@/components/search/YearBuiltFields";
import { summarizeFilterField } from "@/lib/search/filterGroups";

describe("year built range", () => {
  it("summarizes a from–to range", () => {
    expect(summarizeFilterField("year_built", { yearBuiltMin: 1990, yearBuiltMax: 2005 })).toBe(
      "Built 1990–2005",
    );
    expect(summarizeFilterField("year_built", { yearBuiltMin: 1990 })).toBe("Built 1990 or later");
    expect(summarizeFilterField("year_built", { yearBuiltMax: 1990 })).toBe(
      "Built 1990 or earlier",
    );
  });

  it("swaps years entered backwards", () => {
    expect(orderedYears("2005", "1990")).toEqual({ yearBuiltMin: "1990", yearBuiltMax: "2005" });
    expect(orderedYears("1990", "")).toEqual({ yearBuiltMin: "1990", yearBuiltMax: "" });
  });
});
