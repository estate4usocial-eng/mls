import { describe, expect, it } from "vitest";
import { DEFAULT_PROPERTY_TILES, propertyTiles, readTileRules, writeTileRules } from "./propertyTiles";

describe("propertyTiles", () => {
  it("shows Studio's cards in Studio's order, six at most", () => {
    const condo = { icon: "condo", label: "Condos", href: "/listings?home_type=condo" };
    const lake = { icon: "lucide:waves", label: "Waterfront", href: "/listings?keywords=lake" };
    expect(propertyTiles({ items: [lake, condo] })).toEqual([lake, condo]);
    expect(propertyTiles({ items: Array.from({ length: 9 }, () => condo) })).toHaveLength(6);
  });

  it("falls back to the usual six, and fills a blank label or link", () => {
    expect(propertyTiles({}).map((tile) => tile.label)).toEqual([
      "Detached", "Semi-Detached", "Townhouse", "Condo", "Luxury", "Open House",
    ]);
    expect(propertyTiles({ items: [{ icon: "openHouse", label: "", href: "" }, null] })).toEqual([
      DEFAULT_PROPERTY_TILES[5],
    ]);
    expect(propertyTiles({ items: [] })).toEqual([]);
  });
});

describe("tile rules", () => {
  it("reads and changes one rule, keeping the rest", () => {
    const luxury = DEFAULT_PROPERTY_TILES[4].href;
    expect(readTileRules(luxury)).toMatchObject({ homeTypes: ["detached"], sqftMin: 3500, garagesMin: 2 });
    const next = writeTileRules(luxury, { priceMin: 3_000_000, garagesMin: undefined });
    expect(readTileRules(next)).toMatchObject({ homeTypes: ["detached"], sqftMin: 3500, priceMin: 3_000_000 });
    expect(next).not.toContain("garages");
  });

  it("leaves every default link as it is when nothing changes", () => {
    for (const { href } of DEFAULT_PROPERTY_TILES) expect(writeTileRules(href, {})).toBe(href);
  });

  it("reads older links and ignores other pages", () => {
    expect(readTileRules("/listings?type=Detached&sqft_min=3500")?.homeTypes).toEqual(["detached"]);
    expect(readTileRules("/listings?openHouse=1")?.openHouse).toBe(true);
    expect(readTileRules("/blog")).toBeNull();
    expect(writeTileRules("/blog", { homeTypes: ["condo"] })).toBe("/listings?transaction_type=sale&home_type=condo");
  });
});
