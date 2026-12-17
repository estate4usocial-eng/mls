import { describe, expect, it } from "vitest";
import { cleanCommunityName } from "./market";

describe("cleanCommunityName", () => {
  it("drops board codes so one community is listed once", () => {
    expect(cleanCommunityName("4101 - Ottawa Centre")).toBe("Ottawa Centre");
    expect(cleanCommunityName("4102 - Ottawa Centre")).toBe("Ottawa Centre");
    expect(cleanCommunityName("9010 - Kanata - Emerald Meadows/Trailwest")).toBe("Kanata - Emerald Meadows/Trailwest");
  });

  it("leaves ordinary names alone", () => {
    expect(cleanCommunityName(" Annex ")).toBe("Annex");
    expect(cleanCommunityName("Waterfront Communities C1")).toBe("Waterfront Communities C1");
  });
});
