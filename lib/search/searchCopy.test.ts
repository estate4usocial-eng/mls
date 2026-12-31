import { describe, expect, it } from "vitest";
import { searchCopy } from "@/lib/search/searchCopy";

describe("searchCopy", () => {
  it("offers the HA number, never MLS, for precon and assignments", () => {
    expect(searchCopy("precon").placeholder).toContain("precon number (HA101)");
    expect(searchCopy("assignment").placeholder).toContain("assignment number (HAA101)");
    for (const kind of ["precon", "assignment"] as const) {
      expect(JSON.stringify(searchCopy(kind))).not.toContain("MLS");
    }
    expect(searchCopy("sale").placeholder).toContain("MLS");
  });
});
