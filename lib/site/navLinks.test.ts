import { describe, expect, it } from "vitest";
import { withMissingSections } from "@/lib/site/fillDefaults";
import { fillChromeDefaults } from "@/lib/site/fillDefaults";
import {
  currentHref,
  navLinkTransaction,
  transactionActionHref,
  withTransactionSectionLinks,
  withUnifiedListingsLink,
} from "@/lib/site/navLinks";
import {
  buildListingQueryString,
  isRedundantStatus,
  parseListingSearch,
} from "@/lib/utils/searchParams";
import type { SectionId } from "@/lib/site/types";

describe("nav links", () => {
  it("points Preconstruction / Assignments at their own pages", () => {
    const links = withTransactionSectionLinks(
      withUnifiedListingsLink([
        { label: "Listings", href: "/listings" },
        { label: "Preconstruction", href: "/preconstruction" },
        { label: "Assignments", href: "/assignments/" },
        { label: "Sell", href: "/sell" },
      ]),
    );
    expect(links).toEqual([
      { label: "Homes", href: "/listings?transaction_type=sale" },
      { label: "Preconstruction", href: "/pre-construction?transaction_type=precon" },
      { label: "Assignments", href: "/assignments?transaction_type=assignment" },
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
    expect(navLinkTransaction("/pre-construction?transaction_type=precon")).toBe("precon");
    expect(navLinkTransaction("/assignments?transaction_type=assignment")).toBe("assignment");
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
    expect(buildListingQueryString({})).toBe("transaction_type=sale");
    expect(buildListingQueryString({ transaction: "sold", status: "Sold" })).toBe(
      "transaction_type=sold",
    );
  });
});

describe("homepage rail View all links", () => {
  it("maps empty and legacy index links to Homes with the transaction", () => {
    expect(transactionActionHref("", "precon")).toBe("/pre-construction?transaction_type=precon");
    expect(transactionActionHref("/preconstruction", "precon")).toBe(
      "/pre-construction?transaction_type=precon",
    );
    expect(transactionActionHref("/assignments", "assignment")).toBe(
      "/assignments?transaction_type=assignment",
    );
  });

  it("keeps a custom Studio link", () => {
    expect(transactionActionHref("/pre-construction?transaction_type=precon&city=Toronto", "precon")).toBe(
      "/pre-construction?transaction_type=precon&city=Toronto",
    );
  });
});

describe("withMissingSections", () => {
  it("inserts a new section after the nearest earlier one", () => {
    const saved = [{ id: "hero" }, { id: "newPrecon" }, { id: "todaysNew" }] as { id: SectionId }[];
    const filled = withMissingSections(saved, (id) =>
      id === "newAssignments" ? { id } : null,
    );
    expect(filled.map((section) => section.id)).toEqual([
      "hero",
      "newPrecon",
      "newAssignments",
      "todaysNew",
    ]);
  });
});

describe("Studio shows current links", () => {
  it("rewrites legacy hrefs", () => {
    expect(currentHref("/preconstruction")).toBe("/pre-construction?transaction_type=precon");
    expect(currentHref("/assignments/")).toBe("/assignments?transaction_type=assignment");
    expect(currentHref("/listings?status=Active")).toBe("/listings?transaction_type=sale");
    expect(currentHref("/listings")).toBe("/listings?transaction_type=sale");
    expect(currentHref("/listings?tx=rent")).toBe("/listings?transaction_type=rent");
    expect(currentHref("/preconstruction/the-one")).toBe("/preconstruction/the-one");
    expect(currentHref("https://example.com/assignments")).toBe("https://example.com/assignments");
  });

  it("migrates a saved chrome document for the editor", () => {
    const doc = fillChromeDefaults({
      nav: {
        links: [
          { label: "Preconstruction", href: "/preconstruction" },
          { label: "Assignments", href: "/assignments" },
        ],
        ctaLabel: "x",
        ctaHref: "/home-evaluation",
      },
    });
    expect(doc.nav.links.map((link) => link.href)).toEqual([
      "/listings?transaction_type=sale",
      "/pre-construction?transaction_type=precon",
      "/assignments?transaction_type=assignment",
    ]);
  });
});

describe("retired shipped copy", () => {
  it("upgrades the old 12-month Profitable Investments sentence only", async () => {
    const { withCurrentCopy } = await import("@/lib/site/fillDefaults");
    expect(
      withCurrentCopy({
        description:
          "Homes that sold again for more than their previous sale price in the last 12 months.",
      }).description,
    ).toBe("Homes that sold again for more than their previous sale price in the last 24 months.");
    expect(withCurrentCopy({ description: "Our own words." }).description).toBe("Our own words.");
  });

  it("upgrades the old footer banner button label only", () => {
    const doc = fillChromeDefaults({
      nav: {
        links: [
          { label: "Homes", href: "/listings?transaction_type=sale" },
          { label: "Sell", href: "/sell" },
        ],
        ctaLabel: "Home Evaluation",
        ctaHref: "/home-evaluation",
      },
      footer: {
        bannerEyebrow: "Still looking?",
        bannerHeading: "Let our team find your perfect home.",
        bannerLabel: "Browse all homes",
        bannerHref: "/listings?transaction_type=sale",
        blurb: "Blurb",
        socials: [],
        columns: [{ heading: "Explore", links: [{ label: "Buy", href: "/listings" }] }],
      },
      contact: { whatsapp: "14168214200" },
    });
    expect(doc.footer.bannerLabel).toBe("Send us Enquiry");
    expect(
      fillChromeDefaults({
        ...doc,
        footer: { ...doc.footer, bannerLabel: "Talk to us" },
      }).footer.bannerLabel,
    ).toBe("Talk to us");
  });
});
