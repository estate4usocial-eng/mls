import { describe, expect, it } from "vitest";
import { mapSponsoredRows } from "@/lib/api/sponsored";
import type { BackendPropertySummary } from "@/lib/types/backend";

const row = (key: string, extra: Record<string, unknown> = {}) =>
  ({ listing_key: key, unparsed_address: `${key} Main St`, standard_status: "Active", list_price: "900000", ...extra }) as unknown as BackendPropertySummary;

describe("sponsored cards", () => {
  it("keeps the normal card badges and the pin flag", () => {
    const cards = mapSponsoredRows([
      row("A1", { is_pinned: true, is_featured: true, badge: "Sponsored" }),
      row("B2", { badge: "Sponsored" }),
    ]);
    expect(cards.map((card) => [card.id, card.badge?.label ?? null, card.isPinned])).toEqual([
      ["A1", "Featured", true],
      ["B2", null, false],
    ]);
  });

  it("handles a missing list", () => {
    expect(mapSponsoredRows(undefined)).toEqual([]);
  });
});
