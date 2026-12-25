import { describe, expect, it } from "vitest";
import { listPageParams } from "@/lib/api/properties";
import { listingQueryFromSearch } from "@/lib/queries/listingsSearch";
import { mapListingsQueryInput } from "@/lib/queries/map";
import { listingQueryFromParams } from "@/lib/search/listingQueryFromParams";

// "All" must reach the backend without a status group, or sold, pre-con and
// assignment listings drop out of the results.
describe("All transaction listings request", () => {
  it("listings page sends no status group", () => {
    const params = listPageParams(listingQueryFromSearch("transaction_type=all"), 12, 0);
    expect(params).toMatchObject({ transaction_type: "all" });
    expect((params as Record<string, unknown>).status_group).toBeUndefined();
  });

  it("search route and map add no default status", () => {
    expect(listingQueryFromParams("transaction_type=all").status).toBeUndefined();
    const map = mapListingsQueryInput({
      bounds: [43.5, -79.6, 43.9, -79.1],
      zoom: 12,
      filters: "transaction_type=all",
    } as Parameters<typeof mapListingsQueryInput>[0]);
    expect(map.status).toBeUndefined();
  });

  it("For sale still defaults to active", () => {
    expect(listingQueryFromSearch("transaction_type=sale").status).toBe("Active");
  });
});
