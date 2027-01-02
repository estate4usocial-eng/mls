import { describe, expect, it } from "vitest";
import { otherTypesMessage, otherTypesSearch } from "./otherTypes";

const none = { sale: 0, rent: 0, sold: 0 };

describe("otherTypesMessage", () => {
  it("says a sold MLS number searched under For sale is sold", () => {
    const message = otherTypesMessage({ search: "x12027878", priceMax: 500000 }, { ...none, sold: 1 });
    expect(message?.title).toBe("This home is sold, not for sale");
    expect(message?.description).toContain("X12027878");
    expect(message?.links).toHaveLength(1);
    const url = new URL(message!.links[0].href, "https://x.test");
    expect(url.searchParams.get("transaction_type")).toBe("sold");
    expect(url.searchParams.get("search")).toBe("x12027878");
    expect([...url.searchParams.keys()].some((key) => /price/i.test(key))).toBe(false);
  });

  it("works in the other directions", () => {
    expect(otherTypesMessage({ search: "W14275048", transaction: "sold" }, { ...none, sale: 1 })?.title).toBe(
      "This home is for sale, not sold",
    );
    expect(otherTypesMessage({ search: "30569784", transaction: "rent" }, { ...none, sale: 1 })?.title).toBe(
      "This home is for sale, not for rent",
    );
  });

  it("counts address matches per tab", () => {
    const message = otherTypesMessage({ search: "82 Eaton Street" }, { sale: 0, rent: 1, sold: 2 });
    expect(message?.title).toBe("No homes for sale match “82 Eaton Street”");
    expect(message?.description).toContain("1 under For rent and 2 under Sold");
    expect(message?.links.map((link) => link.label)).toEqual(["See For rent", "See Sold"]);
  });

  it("stays quiet when nothing matches, nothing was typed, or a filter hides it here", () => {
    expect(otherTypesMessage({ search: "X1" }, none)).toBeNull();
    expect(otherTypesMessage({}, { ...none, sold: 5 })).toBeNull();
    expect(otherTypesMessage({ search: "X12027878" }, { ...none, sale: 1, sold: 1 })).toBeNull();
    expect(otherTypesMessage({ search: "X12027878" }, null)).toBeNull();
    expect(otherTypesMessage({ search: "King", transaction: "precon" }, { ...none, sold: 1 })).toBeNull();
  });
});

describe("otherTypesSearch", () => {
  it("keeps the text and place, drops the filters", () => {
    const params = new URLSearchParams(
      otherTypesSearch({ search: "King St", city: "Toronto", bedsMin: 3, priceMax: 1, status: "Sold" })!,
    );
    expect(params.get("search")).toBe("King St");
    expect(params.get("city")).toBe("Toronto");
    expect(params.has("bedrooms")).toBe(false);
  });
  it("is null without typed text", () => {
    expect(otherTypesSearch({ city: "Toronto" })).toBeNull();
  });
});
