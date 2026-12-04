import { describe, expect, it } from "vitest";
import {
  navLinkTransaction,
  withTransactionSectionLinks,
  withUnifiedListingsLink,
} from "@/lib/site/navLinks";
import {
  buildListingQueryString,
  isRedundantStatus,
  parseListingSearch,
} from "@/lib/utils/searchParams";

describe("nav links", () => {
  it("points Preconstruction / Assignments at /listings with the transaction", () => {
    const links = withTransactionSectionLinks(
      withUnifiedListingsLink([
        { label: "Listings", href: "/listings" },
        { label: "Preconstruction", href: "/preconstruction" },
        { label: "Assignments", href: "/assignments/" },
        { label: "Sell", href: "/sell" },
      ]),
    );
    expect(links).toEqual([
      { label: "Homes", href: "/listings" },
      { label: "Preconstruction", href: "/listings?transaction_type=precon" },
      { label: "Assignments", href: "/listings?transaction_type=assignment" },
      { label: "Sell", href: "/sell" },
    ]);
  });

  it("leaves project detail links alone", () => {
    expect(
      withTransactionSectionLinks([{ label: "Project", href: "/preconstruction/the-one" }]),
    ).toEqual([{ label: "Project", href: "/preconstruction/the-one" }]);
  });

  it("reads which transaction a nav href selects", () => {
    expect(navLinkTransaction("/listings")).toBeNull();
    expect(navLinkTransaction("/listings?transaction_type=precon")).toBe("precon");
    expect(navLinkTransaction("/listings?transaction_type=assignment")).toBe("assignment");
    expect(navLinkTransaction("/listings?transaction_type=rent")).toBeNull();
  });
});

describe("sold URLs use transaction_type only", () => {
  it("treats status as redundant when it repeats the transaction", () => {
    expect(isRedundantStatus("sold", "Sold")).toBe(true);
    expect(isRedundantStatus("sale", "Active")).toBe(true);
    expect(isRedundantStatus(undefined, "active")).toBe(true);
    expect(isRedundantStatus("sale", "Expired")).toBe(false);
  });

  it("drops status=Sold and keeps transaction_type=sold", () => {
    const query = parseListingSearch("status=Sold&transaction_type=sold");
    expect(query.transaction).toBe("sold");
    expect(query.status).toBeUndefined();
    expect(buildListingQueryString(query)).toBe("transaction_type=sold");
  });

  it("opens Sold for legacy ?status=Sold links", () => {
    const query = parseListingSearch("status=Sold");
    expect(query.transaction).toBe("sold");
    expect(buildListingQueryString(query)).toBe("transaction_type=sold");
  });

  it("never writes status=Sold from a sold query", () => {
    expect(buildListingQueryString({ transaction: "sold", status: "Sold" })).toBe(
      "transaction_type=sold",
    );
  });
});
