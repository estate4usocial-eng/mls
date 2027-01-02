import { describe, expect, it } from "vitest";
import { DEFAULT_PROPERTY_TILES, extraPropertyTiles } from "./propertyTiles";

describe("extraPropertyTiles", () => {
  it("drops the old broad type tiles and keeps the others in Studio's order", () => {
    const luxury = { icon: "luxury", label: "Luxury", href: "/listings?type=Detached&sqft_min=3500" };
    const lake = { icon: "lucide:waves", label: "Waterfront", href: "/listings?keywords=lake" };
    expect(
      extraPropertyTiles({
        items: [
          { icon: "condo", label: "Condos", href: "/listings?type=Condo" },
          { icon: "detached", label: "Detached", href: "/listings?transaction_type=sale&home_type=detached" },
          lake,
          luxury,
        ],
      }),
    ).toEqual([lake, luxury]);
  });

  it("falls back to the usual tiles, and fills a blank label or link", () => {
    expect(extraPropertyTiles({})).toEqual(DEFAULT_PROPERTY_TILES);
    expect(extraPropertyTiles({ items: [{ icon: "openHouse", label: "", href: "" }, null] })).toEqual([
      DEFAULT_PROPERTY_TILES[1],
    ]);
    expect(extraPropertyTiles({ items: [] })).toEqual([]);
  });
});
