import { describe, expect, it } from "vitest";
import { parseViewportParams } from "@/lib/map/mapPrefs";
import { parseListingSearch } from "@/lib/utils/searchParams";
import { mapFocusId, preconMapHref } from "@/lib/precon/mapLink";

describe("precon map link", () => {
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
});
