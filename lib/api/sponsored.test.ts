import { describe, expect, it } from "vitest";
import { mapSponsoredRows } from "@/lib/api/sponsored";
import type { BackendPropertySummary } from "@/lib/types/backend";

const row = (key: string, extra: Record<string, unknown> = {}) =>
  ({ listing_key: key, unparsed_address: `${key} Main St`, standard_status: "Active", list_price: "900000", ...extra }) as unknown as BackendPropertySummary;

describe("sponsored cards", () => {
  it("labels every card Sponsored and keeps the pin flag", () => {
    const cards = mapSponsoredRows([row("A1", { is_pinned: true, is_featured: true }), row("B2")]);
    expect(cards.map((card) => [card.id, card.badge?.label, card.isPinned])).toEqual([
      ["A1", "Sponsored", true],
      ["B2", "Sponsored", false],
    ]);
  });

  it("handles a missing list", () => {
    expect(mapSponsoredRows(undefined)).toEqual([]);
  });
});
