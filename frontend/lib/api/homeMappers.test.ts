import { describe, expect, it } from "vitest";
import {
  connectionIconFor,
  formatDay,
  dealHref,
  isOptimizableImage,
  mapCommunityImages,
  mapDeals,
  mapIncentives,
  mapInvestorPicks,
  mapMarketSnapshot,
  mapPartners,
  mapProfitableInvestments,
  mapSoldBelow,
  safeUrl,
  selectHomeIncentives,
  selectHomePartners,
  snapshotStats,
} from "./homeMappers";

describe("mapInvestorPicks", () => {
  it("maps rows to camelCase and keeps the basis note", () => {
    const feed = mapInvestorPicks({
      results: [
        {
          listing_key: "X1",
          address: "1 Main St",
          city: "Toronto",
          bedrooms: 2,
          bathrooms: "2",
          list_price: "650000.00",
          image_url: "https://ddfcdn.realtor.ca/a.jpg",
          estimated_monthly_rent: 2900,
          gross_yield_pct: 5.35,
          cap_rate_pct: 3.1,
          comps_used: 7,
        },
        { listing_key: "", list_price: 1 },
        { listing_key: "X2", list_price: null },
      ],
      calc_basis: { note: "Estimates from asking rents; excludes financing." },
      generated_at: "2026-09-24T10:00:00Z",
      pinned_count: 1,
    });
    expect(feed.picks).toHaveLength(1);
    expect(feed.picks[0]).toMatchObject({
      listingKey: "X1",
      bathrooms: 2,
      listPrice: 650000,
      grossYieldPct: 5.35,
      estimatedMonthlyRent: 2900,
      compsUsed: 7,
    });
    expect(feed.pinnedCount).toBe(1);
    expect(feed.basisNote).toBe(
      "Estimates from asking rents; excludes financing.",
    );
  });

  it("tolerates garbage", () => {
    expect(mapInvestorPicks(null)).toEqual({
      picks: [],
      pinnedCount: 0,
      basisNote: null,
      generatedAt: null,
    });
    expect(mapInvestorPicks({ results: "nope" }).picks).toEqual([]);
  });
});

describe("mapDeals / dealHref", () => {
  const row = {
    mls_number: "W123",
    address: "5 King St W",
    city: "Toronto",
    property_sub_type: "Detached",
    bedrooms: 3,
    bathrooms: 2,
    list_price: 900000,
    original_price: 1000000,
    drop_amount: 100000,
    drop_pct: 10,
    changed_on: "2026-09-20",
    listing_key: null,
    image_url: null,
  };

  it("keeps real drops and drops rows that are not", () => {
    const deals = mapDeals({
      results: [row, { ...row, mls_number: "W9", list_price: 1000000 }],
    });
    expect(deals).toHaveLength(1);
    expect(deals[0]).toMatchObject({
      mlsNumber: "W123",
      dropPct: 10,
      listingKey: null,
      imageUrl: null,
    });
  });

  it("derives the drop when the backend omits it", () => {
    const [deal] = mapDeals({
      results: [{ ...row, drop_amount: null, drop_pct: null }],
    });
    expect(deal.dropAmount).toBe(100000);
    expect(deal.dropPct).toBe(10);
  });

  it("links to the property when matched, else to an address search", () => {
    expect(dealHref({ listingKey: "K 1", address: "x", mlsNumber: "m" })).toBe(
      "/property/K%201",
    );
    expect(
      dealHref({ listingKey: null, address: "5 King St W", mlsNumber: "m" }),
    ).toBe("/listings?search=5%20King%20St%20W");
    expect(dealHref({ listingKey: null, address: "", mlsNumber: "W1" })).toBe(
      "/listings?search=W1",
    );
  });
});

describe("mapSoldBelow", () => {
  const valid = {
    listing_key: "S1",
    address: "9 Elm",
    city: "Vaughan",
    close_price: 1000000,
    close_date: "2026-09-01",
    previous_close_price: 1100000,
    previous_close_date: "2021-04-01",
    loss_amount: 100000,
  };

  it("maps complete rows and skips incomplete ones", () => {
    const feed = mapSoldBelow({
      results: [
        valid,
        { listing_key: "S2", close_price: null, previous_close_price: 5 },
        { ...valid, listing_key: "S3", address: "" },
        { ...valid, listing_key: "S4", loss_amount: 0 },
        { ...valid, listing_key: "S5", previous_close_price: 900000 },
      ],
      count: 5,
      empty: false,
      computed_at: null,
    });
    expect(feed.rows).toHaveLength(1);
    expect(feed.soldLocked).toBe(false);
    expect(feed.rows[0]).toMatchObject({
      listingKey: "S1",
      lossAmount: 100000,
      previousCloseDate: "2021-04-01",
      imageUrl: null,
      soldLocked: false,
    });
  });

  it("returns no rows when the envelope is empty", () => {
    expect(mapSoldBelow({ results: [], count: 0, empty: true, source: "none" })).toEqual({
      soldLocked: false,
      rows: [],
    });
    expect(mapSoldBelow({ results: [valid], count: 0, empty: false })).toEqual({
      soldLocked: false,
      rows: [],
    });
    expect(mapSoldBelow({ empty: true, results: [valid], count: 1 })).toEqual({
      soldLocked: false,
      rows: [],
    });
  });

  it("keeps locked stubs when sold_locked is set", () => {
    const feed = mapSoldBelow({
      sold_locked: true,
      count: 1,
      empty: false,
      results: [
        {
          listing_key: "S9",
          address: "1 Locked St",
          city: "Toronto",
          close_price: null,
          sold_locked: true,
          image_url: "https://cdn.example/s9.jpg",
        },
      ],
    });
    expect(feed.soldLocked).toBe(true);
    expect(feed.rows).toHaveLength(1);
    expect(feed.rows[0].soldLocked).toBe(true);
    expect(feed.rows[0].closePrice).toBe(0);
  });
});

describe("mapProfitableInvestments", () => {
  const valid = {
    listing_key: "P1",
    address: "12 Oak",
    city: "Oakville",
    close_price: 1_200_000,
    close_date: "2026-08-01",
    previous_close_price: 1_000_000,
    previous_close_date: "2022-03-01",
    gain_amount: 200_000,
    image_url: "https://cdn.example/p1.jpg",
  };

  it("maps complete gain rows and skips losses or incomplete rows", () => {
    const feed = mapProfitableInvestments({
      results: [
        valid,
        { ...valid, listing_key: "P2", gain_amount: 0 },
        { ...valid, listing_key: "P3", close_price: 900_000, gain_amount: 100_000 },
        { ...valid, listing_key: "P4", address: "" },
      ],
      count: 4,
      empty: false,
    });
    expect(feed.rows).toHaveLength(1);
    expect(feed.soldLocked).toBe(false);
    expect(feed.rows[0]).toMatchObject({
      listingKey: "P1",
      gainAmount: 200_000,
      previousClosePrice: 1_000_000,
      imageUrl: "https://cdn.example/p1.jpg",
      soldLocked: false,
    });
  });

  it("returns no rows when the envelope is empty", () => {
    expect(
      mapProfitableInvestments({ results: [], count: 0, empty: true, source: "none" }),
    ).toEqual({ soldLocked: false, rows: [] });
    expect(mapProfitableInvestments({ empty: true, results: [valid], count: 1 })).toEqual({
      soldLocked: false,
      rows: [],
    });
  });
});

describe("mapMarketSnapshot / snapshotStats", () => {
  const payload = {
    window_days: 30,
    median_sold_price: 1_050_000,
    median_sold_price_change_pct: -1.2,
    avg_days_on_market: 21.4,
    sale_to_list_ratio: 1.0234,
    over_asking_share: 0.41,
    units_sold: 5123,
    units_sold_change_pct: 4.5,
    active_listings: 20000,
    scope: "gta",
    as_of: "2026-09-24T06:00:00Z",
    stale: false,
  };

  it("maps and formats stats", () => {
    const snap = mapMarketSnapshot(payload);
    expect(snap).not.toBeNull();
    const stats = snapshotStats(snap!);
    expect(stats.map((s) => s.value)).toEqual([
      "$1.05M",
      "21 days",
      "102.3%",
      "41%",
      "5,123",
    ]);
    expect(stats[0]).toMatchObject({ change: "-1.2% MoM", up: false });
    expect(stats[4]).toMatchObject({
      label: "Sold (30 days)",
      change: "+4.5% MoM",
      up: true,
    });
  });

  it("omits missing stats and returns null for an empty window", () => {
    const partial = mapMarketSnapshot({
      ...payload,
      sale_to_list_ratio: null,
      median_sold_price_change_pct: null,
    });
    const stats = snapshotStats(partial!);
    expect(stats.find((s) => s.label === "Sale-to-List")).toBeUndefined();
    expect(stats[0].change).toBeUndefined();
    expect(
      mapMarketSnapshot({ median_sold_price: null, units_sold: 0 }),
    ).toBeNull();
    expect(mapMarketSnapshot(null)).toBeNull();
  });
});

describe("content mappers", () => {
  it("validates incentive icons and URLs", () => {
    const [item] = mapIncentives({
      results: [
        {
          id: 3,
          title: "FHSA",
          label: "TAX",
          icon: "rocket",
          amount_text: "$40K",
          source_url: "javascript:alert(1)",
          reviewed_at: "2026-09-01",
          display_order: 2,
        },
        { id: 4, title: "" },
      ],
    });
    expect(item).toMatchObject({
      id: "3",
      icon: "home",
      sourceUrl: null,
      reviewedAt: "2026-09-01",
      displayOrder: 2,
    });
  });

  it("selects up to three homepage incentives by display order", () => {
    const incentives = mapIncentives({
      results: [
        { id: 1, title: "C", icon: "home", display_order: 3 },
        { id: 2, title: "A", icon: "home", display_order: 1 },
        { id: 3, title: "B", icon: "home", display_order: 2 },
        { id: 4, title: "D", icon: "home", display_order: 4 },
      ],
    });
    expect(selectHomeIncentives(incentives).map((row) => row.title)).toEqual(["A", "B", "C"]);
  });

  it("maps partners and picks a glyph by category", () => {
    const [p] = mapPartners({
      results: [
        {
          id: 1,
          name: "Acme Law",
          category: "Legal",
          website_url: "https://acme.ca",
          display_order: 2,
        },
      ],
    });
    expect(p).toMatchObject({
      name: "Acme Law",
      websiteUrl: "https://acme.ca/",
      logoUrl: null,
      displayOrder: 2,
    });
    expect(connectionIconFor("Mortgage")).toBe("mortgage");
    expect(connectionIconFor("Home Inspection")).toBe("inspection");
    expect(connectionIconFor("Something else")).toBe("planning");
  });

  it("selects up to three homepage partners by pin order 1–3", () => {
    const partners = mapPartners({
      results: [
        { id: 1, name: "C", category: "A", display_order: 3 },
        { id: 2, name: "A", category: "A", display_order: 1 },
        { id: 3, name: "B", category: "A", display_order: 2 },
        { id: 4, name: "D", category: "A", display_order: 4 },
      ],
    });
    expect(selectHomePartners(partners).map((row) => row.name)).toEqual(["A", "B", "C"]);
  });

  it("falls back to lowest orders when nothing is pinned 1–3", () => {
    const partners = mapPartners({
      results: [
        { id: 1, name: "C", category: "A", display_order: 30 },
        { id: 2, name: "A", category: "A", display_order: 10 },
        { id: 3, name: "B", category: "A", display_order: 20 },
        { id: 4, name: "D", category: "A", display_order: 40 },
      ],
    });
    expect(selectHomePartners(partners).map((row) => row.name)).toEqual(["A", "B", "C"]);
  });

  it("keys community images by lower-cased city", () => {
    expect(
      mapCommunityImages({
        results: [
          {
            city_key: "Toronto",
            image_url: "https://images.unsplash.com/t.jpg",
          },
          { city_key: "oakville", image_url: "not a url" },
        ],
      }),
    ).toEqual({ toronto: "https://images.unsplash.com/t.jpg" });
  });
});

describe("url helpers", () => {
  it("accepts only http(s)", () => {
    expect(safeUrl("data:image/png;base64,xx")).toBeNull();
    expect(safeUrl(" https://x.com/a ")).toBe("https://x.com/a");
  });

  it("only optimises Cloudinary / Unsplash / estate hosts — MLS CDNs load raw", () => {
    // ddfcdn goes through the browser directly; the Next optimizer was blanking
    // every listing gallery on Vercel.
    expect(isOptimizableImage("https://ddfcdn.realtor.ca/listings/a.jpg")).toBe(
      false,
    );
    expect(isOptimizableImage("https://res.cloudinary.com/x/a.jpg")).toBe(true);
    expect(isOptimizableImage("https://images.unsplash.com/photo.jpg")).toBe(true);
    expect(
      isOptimizableImage("https://evil-realtor.ca.example.com/a.jpg"),
    ).toBe(false);
    expect(isOptimizableImage("http://ddfcdn.realtor.ca/a.jpg")).toBe(false);
    expect(isOptimizableImage("/images/a.jpg")).toBe(true);
    expect(isOptimizableImage("//evil.com/a.jpg")).toBe(false);
  });
});

describe("formatDay", () => {
  it("keeps date-only values on their calendar day", () => {
    expect(formatDay("2026-09-01")).toMatch(/Sep\.? 1, 2026/);
    expect(formatDay(null)).toBe("—");
  });
});

describe("listing brokerage on feed rows", () => {
  it("maps listing_brokerage on investor, sold-below and profitable rows", () => {
    const picks = mapInvestorPicks({
      results: [{ listing_key: "k1", list_price: 800000, listing_brokerage: "RE/MAX Realty" }],
    });
    expect(picks.picks[0]?.listingBrokerage).toBe("RE/MAX Realty");

    const sold = {
      listing_key: "k2",
      address: "1 Main St",
      city: "Toronto",
      close_date: "2026-01-01",
      previous_close_date: "2020-01-01",
      close_price: 700000,
      previous_close_price: 800000,
      loss_amount: 100000,
      listing_brokerage: "Royal LePage",
    };
    expect(mapSoldBelow({ count: 1, results: [sold] }).rows[0]?.listingBrokerage).toBe(
      "Royal LePage",
    );

    const gain = {
      ...sold,
      close_price: 900000,
      previous_close_price: 800000,
      gain_amount: 100000,
    };
    expect(
      mapProfitableInvestments({ count: 1, results: [gain] }).rows[0]?.listingBrokerage,
    ).toBe("Royal LePage");
  });

  it("is null when the feed has none", () => {
    const picks = mapInvestorPicks({ results: [{ listing_key: "k1", list_price: 800000 }] });
    expect(picks.picks[0]?.listingBrokerage).toBeNull();
  });
});
