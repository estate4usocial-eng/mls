import { describe, expect, it } from "vitest";
import { brokerageName } from "./brokerageName";

describe("brokerageName", () => {
  it("title-cases shouting names and keeps brand marks", () => {
    expect(brokerageName("RE/MAX ROUGE RIVER REALTY LTD.")).toBe("RE/MAX Rouge River Realty Ltd.");
    expect(brokerageName("RIGHT AT HOME REALTY")).toBe("Right at Home Realty");
    expect(brokerageName("CENTURY 21 PERCY FULTON LTD.")).toBe("Century 21 Percy Fulton Ltd.");
    expect(brokerageName("EXP REALTY")).toBe("eXp Realty");
    expect(brokerageName("DESIRE  MORE REALTY INC.")).toBe("Desire More Realty Inc.");
    expect(brokerageName("CENTURY 21 PEOPLE`S CHOICE REALTY INC.")).toBe("Century 21 People`s Choice Realty Inc.");
  });

  it("leaves mixed-case names and empty values alone", () => {
    expect(brokerageName("Royal Heritage Realty Ltd.")).toBe("Royal Heritage Realty Ltd.");
    expect(brokerageName(null)).toBe("");
    expect(brokerageName("   ")).toBe("");
  });
});
