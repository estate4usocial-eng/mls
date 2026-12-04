import { describe, expect, it } from "vitest";
import { detailKind, preconPath, propertySummaryHref } from "@/lib/seo/urls";

describe("listing detail URLs share /property/", () => {
  it("builds precon and assignment paths like MLS listings", () => {
    expect(preconPath(6, "Dreamfields Bradford")).toBe("/property/precon-6-dreamfields-bradford");
    expect(
      propertySummaryHref({
        id: "assignment-1",
        entityId: 1,
        inventoryKind: "assignment",
        slug: null,
        title: "Avalon",
        projectName: "Avalon",
        address: "123 Banana Street",
      } as Parameters<typeof propertySummaryHref>[0]),
    ).toBe("/property/assignment-1-avalon");
    expect(
      propertySummaryHref({ id: "W123", inventoryKind: "mls" } as Parameters<typeof propertySummaryHref>[0]),
    ).toBe("/property/W123");
  });

  it("routes a /property/ key to the right detail", () => {
    expect(detailKind("precon-6-dreamfields")).toEqual({ kind: "precon", segment: "6-dreamfields" });
    expect(detailKind("assignment-1")).toEqual({ kind: "assignment", segment: "1" });
    expect(detailKind("W1234567")).toEqual({ kind: "mls", segment: "W1234567" });
  });
});
