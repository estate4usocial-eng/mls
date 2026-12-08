import { describe, expect, it } from "vitest";
import { parseViewportParams } from "@/lib/map/mapPrefs";
import { parseListingSearch } from "@/lib/utils/searchParams";
import { assignmentMapHref, listingMapHref, mapFocusId, preconMapHref } from "@/lib/map/mapLink";

describe("listing map links", () => {
  it("opens map search on the project, filtered to pre-construction", () => {
    const href = preconMapHref({ id: 7, latitude: 43.966498, longitude: -78.979869 });
    expect(href).not.toBeNull();
    const params = new URL(href!, "https://example.test").searchParams;
    expect(new URL(href!, "https://example.test").pathname).toBe("/map-search");
    expect(parseListingSearch(params).transaction).toBe("precon");
    expect(parseViewportParams(params)).toEqual({ center: [43.966498, -78.979869], zoom: 15 });
    expect(mapFocusId(params)).toBe("precon-7");
  });

  it("is absent without a pin, and ignores odd focus values", () => {
    expect(preconMapHref({ id: 1, latitude: null, longitude: -79 })).toBeNull();
    expect(mapFocusId(new URLSearchParams("focus=<script>"))).toBeNull();
    expect(mapFocusId(new URLSearchParams(""))).toBeNull();
  });

  it("works for assignments and MLS listings", () => {
    const assignment = new URL(assignmentMapHref({ id: 9, latitude: 43.8, longitude: -79.5 })!, "https://x.test").searchParams;
    expect(parseListingSearch(assignment).transaction).toBe("assignment");
    expect(mapFocusId(assignment)).toBe("assignment-9");
    const lease = new URL(
      listingMapHref({ focusId: "W1234567", transaction: "rent", latitude: 43.7, longitude: -79.4 })!,
      "https://x.test",
    ).searchParams;
    expect(parseListingSearch(lease).transaction).toBe("rent");
    expect(mapFocusId(lease)).toBe("W1234567");
    expect(listingMapHref({ focusId: "X", transaction: "sale", latitude: 0, longitude: 0 })).toBeNull();
  });
});
