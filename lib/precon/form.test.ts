import { describe, expect, it } from "vitest";
import {
  closingRange,
  closingText,
  highlightsToLines,
  joinRange,
  linesToHighlights,
  parseDocuments,
  serializeDocuments,
  splitLegacyDocuments,
  splitRange,
  depositTotalPercent,
  emptyHomeType,
  emptyInstallment,
  floorPlanTitle,
  parseDepositPlans,
  parseHomeTypes,
  serializeDepositPlans,
  serializeHomeTypes,
} from "@/lib/precon/form";

describe("home types meta", () => {
  it("round-trips without empty values", () => {
    const record = {
      ...emptyHomeType("36' Detached Homes", "Detached"),
      starting_price: "1499990",
      closing: "Spring 2028",
      incentives: ["Free upgrades", "", "  "],
      key_features: [],
    };
    const raw = serializeHomeTypes([record]);
    expect(JSON.parse(raw)).toEqual([
      {
        name: "36' Detached Homes",
        home_type: "Detached",
        starting_price: "1499990",
        closing: "Spring 2028",
        incentives: ["Free upgrades"],
      },
    ]);
    expect(parseHomeTypes(raw)[0].incentives).toEqual(["Free upgrades"]);
  });

  it("reads older records and bad JSON leniently", () => {
    const [old] = parseHomeTypes('[{"name":"Towns","bedrooms":3,"price":"x"}]');
    expect(old.name).toBe("Towns");
    expect(old.bedrooms).toBe("3");
    expect(parseHomeTypes("not json")).toEqual([]);
    expect(parseHomeTypes('{"name":"A"}')).toEqual([]);
  });

  it("clears the key when nothing is left", () => {
    expect(serializeHomeTypes([emptyHomeType()])).toBe("");
  });

  it("names floor plans so they stay gated", () => {
    expect(floorPlanTitle("Urban Towns")).toBe("Urban Towns Floor Plans");
    expect(floorPlanTitle("")).toMatch(/floor plans$/i);
  });
});

describe("deposit plans meta", () => {
  it("drops empty rows and titles untitled plans", () => {
    const raw = serializeDepositPlans([
      { title: "", installments: [{ ...emptyInstallment(), percentage: "5" }, emptyInstallment()] },
      { title: "", installments: [emptyInstallment()] },
    ]);
    expect(JSON.parse(raw)).toEqual([{ title: "Deposit structure 1", installments: [{ percentage: "5" }] }]);
  });

  it("accepts the legacy percent key and totals percentages", () => {
    const [plan] = parseDepositPlans(
      '[{"title":"All homes","installments":[{"milestone":"Signing","percent":"5"},{"percentage":"2.5%"}]}]',
    );
    expect(plan.installments[0].percentage).toBe("5");
    expect(depositTotalPercent(plan)).toBe(7.5);
  });
});

describe("client form: ranges, closing, documents", () => {
  it("reads ranges typed the way the client's form shows them", () => {
    expect(splitRange("3-4")).toEqual(["3", "4"]);
    expect(splitRange("2,060 - 2,689 sq ft")).toEqual(["2060", "2689"]);
    expect(splitRange("2.5–3.5")).toEqual(["2.5", "3.5"]);
    expect(splitRange("3")).toEqual(["3", ""]);
    expect(splitRange("4-4")).toEqual(["4", ""]);
    expect(splitRange("TBD")).toEqual(["", ""]);
    expect(joinRange("3", "4")).toBe("3-4");
    expect(joinRange("3", "")).toBe("3");
    expect(joinRange("3", "3")).toBe("3");
  });

  it("closing range comes from the form fields, else from the Closing text", () => {
    expect(closingRange({ closing_min: "2027", closing_max: "2028" })).toEqual(["2027", "2028"]);
    expect(closingRange({ occupancy_year: "Spring 2028 – Fall 2029" })).toEqual(["2028", "2029"]);
    expect(closingRange({ occupancy_year: "2028" })).toEqual(["2028", ""]);
    expect(closingRange({})).toEqual(["", ""]);
    expect(closingText("2027", "2028")).toBe("2027–2028");
    expect(closingText("2027", "")).toBe("2027");
  });

  it("location highlights are one per line in the form and |-separated in meta", () => {
    const lines = "Parks & Trails — Nearby green spaces\nGO Station";
    expect(linesToHighlights(lines)).toBe("Parks & Trails — Nearby green spaces|GO Station");
    expect(highlightsToLines(linesToHighlights(lines))).toBe(lines);
  });

  it("documents round-trip and rows without a file are dropped", () => {
    const docs = [
      { group: "plans" as const, label: "Townhome price list", homeType: "Townhomes", url: "https://x.test/p.pdf", mimeType: "application/pdf" },
      { group: "finishes" as const, label: "Site plan", homeType: "", url: "", mimeType: "" },
    ];
    const raw = serializeDocuments(docs);
    expect(JSON.parse(raw)).toEqual([
      { group: "plans", label: "Townhome price list", url: "https://x.test/p.pdf", home_type: "Townhomes", mime_type: "application/pdf" },
    ]);
    expect(parseDocuments(raw)).toEqual([docs[0]]);
    expect(serializeDocuments([docs[1]])).toBe("");
  });

  it("moves an older project's gated files and links into the documents list", () => {
    const types = [{ ...emptyHomeType("Singles"), floor_plan: "Singles Floor Plans" }];
    const { photos, documents } = splitLegacyDocuments(
      [
        { url: "https://x.test/cover.jpg", title: "Cover", mimeType: "image/jpeg" },
        { url: "https://x.test/singles.pdf", title: "Singles Floor Plans", mimeType: "application/pdf" },
        { url: "https://x.test/finishes.pdf", title: "Finishes", mimeType: "application/pdf" },
      ],
      { price_list_url: "https://x.test/prices.pdf" },
      types,
    );
    expect(photos.map((p) => p.title)).toEqual(["Cover"]);
    expect(documents).toEqual([
      { group: "plans", label: "Singles Floor Plans", homeType: "Singles", url: "https://x.test/singles.pdf", mimeType: "application/pdf" },
      { group: "finishes", label: "Finishes", homeType: "", url: "https://x.test/finishes.pdf", mimeType: "application/pdf" },
      { group: "plans", label: "Price list", homeType: "", url: "https://x.test/prices.pdf", mimeType: "" },
    ]);
  });
});
