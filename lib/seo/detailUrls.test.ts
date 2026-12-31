import { describe, expect, it } from "vitest";
import { addressPath, detailKind, preconPath, propertyPath, propertySummaryHref } from "@/lib/seo/urls";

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

describe("MLS listing links", () => {
  it("use the listing key while address links are off", () => {
    expect(propertyPath("W12345678", "84 Dorset Drive", "Brampton")).toBe("/property/W12345678");
  });
});

describe("address form of MLS listing URLs", () => {
  const tail = (path: string) => path.replace("/property/", "");

  it("uses the address and city, never the MLS number", () => {
    const path = addressPath("W12345678", "84 Dorset Drive, Brampton, ON L6T 2Y9", "Brampton");
    expect(path).toMatch(/^\/property\/84-dorset-drive-brampton-[a-z0-9]{6,10}$/);
    expect(path).not.toContain("12345678");
    expect(addressPath("W12345678", "9 Elm Street", "Toronto C01")).toMatch(/\/9-elm-street-toronto-[a-z0-9]+$/);
  });

  it("opens the same listing again, for every key shape the feeds use", () => {
    for (const key of ["W12345678", "C5000000", "X9999999", "28712345", "40712345", "H4201234", "SK123456", "ZZ9999999"]) {
      expect(detailKind(tail(addressPath(key, "1203 - 100 Harbour Street", "Toronto")))).toEqual({
        kind: "mls",
        segment: key,
      });
    }
  });

  it("keeps two listings at one address apart", () => {
    expect(addressPath("W12345678", "9 Elm St", "Ajax")).not.toBe(addressPath("W12345679", "9 Elm St", "Ajax"));
  });

  it("falls back to the key without a usable address or key shape", () => {
    expect(addressPath("W12345678")).toBe("/property/W12345678");
    expect(addressPath("W12345678", "Address not disclosed", "Ajax")).toBe("/property/W12345678");
    expect(addressPath("K 1", "9 Elm St", "Ajax")).toBe("/property/K%201");
  });

  it("does not read ordinary words as a listing code", () => {
    for (const slug of ["84-dorset-drive-hamilton", "9-elm-st-brampton", "1-main-st-toronto", "5-king-oakville", "2-a-mississauga"]) {
      expect(detailKind(slug)).toEqual({ kind: "mls", segment: slug });
    }
  });
});
