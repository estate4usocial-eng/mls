import { describe, expect, it } from "vitest";
import { brokerageName } from "./brokerageName";

describe("brokerageName", () => {
  it("keeps the board's own wording", () => {
    expect(brokerageName("RE/MAX ROUGE RIVER REALTY LTD.")).toBe("RE/MAX ROUGE RIVER REALTY LTD.");
    expect(brokerageName("DESIRE  MORE REALTY INC. ")).toBe("DESIRE MORE REALTY INC.");
    expect(brokerageName(null)).toBe("");
  });
});
