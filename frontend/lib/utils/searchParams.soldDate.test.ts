import { describe, expect, it } from "vitest";
import { buildListingQueryString, hasActiveFilters, parseListingSearch } from "@/lib/utils/searchParams";

describe("sold date range in the URL", () => {
  it("reads sold_from / sold_to and writes them back", () => {
    const query = parseListingSearch("transaction_type=sold&sold_from=2026-01-01&sold_to=2026-06-30");
    expect(query.soldFrom).toBe("2026-01-01");
    expect(query.soldTo).toBe("2026-06-30");
    expect(hasActiveFilters(query)).toBe(true);
    const qs = buildListingQueryString(query);
    expect(qs).toContain("sold_from=2026-01-01");
    expect(qs).toContain("sold_to=2026-06-30");
  });

  it("drops a malformed date", () => {
    expect(parseListingSearch("transaction_type=sold&sold_from=01/02/2026").soldFrom).toBeUndefined();
  });
});
