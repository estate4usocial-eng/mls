import { describe, expect, it } from "vitest";
import { DEFAULT_FILTER_SCHEMA } from "@/lib/search/filterSchema";
import { draftFromParams } from "@/lib/search/panelDraft";
import { curatedDraftToQuery, curatedQueryParams } from "@/lib/site/curatedQueryDraft";
import type { ListingQuery } from "@/lib/types/domain";

/** Saved query → the listings form's draft → saved query, untouched. */
function roundTrip(query: Partial<ListingQuery>) {
  return curatedDraftToQuery(draftFromParams(curatedQueryParams(query)), DEFAULT_FILTER_SCHEMA, null);
}

describe("keyword page query ↔ listings filter form", () => {
  it("keeps a typical for-sale page as saved", () => {
    const query: Partial<ListingQuery> = {
      transaction: "sale",
      priceMax: 1_000_000,
      bedsMin: 3,
      homeTypes: ["detached"],
      area: "peel",
      city: "Mississauga,Brampton",
    };
    expect(roundTrip(query)).toMatchObject(query);
  });

  it("keeps Bedrooms+ for MLS and drops it for pre-construction", () => {
    expect(roundTrip({ transaction: "sale", bedsMin: 3, bedsPlusMin: 1 })).toMatchObject({
      bedsMin: 3,
      bedsPlusMin: 1,
    });
    expect(roundTrip({ transaction: "precon", bedsPlusMin: 1 }).bedsPlusMin).toBeUndefined();
  });

  it("keeps sort, storeys, postal codes and keywords", () => {
    const query: Partial<ListingQuery> = {
      transaction: "sale",
      homeTypes: ["detached"],
      storeys: ["2"],
      sort: "price-asc",
      postalCodes: ["L7A"],
      keywords: ["pool"],
    };
    const out = roundTrip(query);
    expect(out.sort).toBe("price-asc");
    expect(out.storeys).toEqual(["2"]);
    expect(out.postalCodes).toEqual(["L7A"]);
    expect(out.keywords).toEqual(["pool"]);
  });

  it("does not store the default order or paging", () => {
    const out = roundTrip({ transaction: "rent", sort: "newest" });
    expect(out.sort).toBeUndefined();
    expect(out.offset).toBeUndefined();
    expect(out.limit).toBeUndefined();
    expect(out.transaction).toBe("rent");
  });
});
