import { describe, expect, it } from "vitest";
import { mapPreconDetail } from "@/lib/api/preconstruction";
import {
  formatRange,
  getOverviewHtml,
  parseDepositPlans,
  parseDocumentEntries,
  parseDocuments,
  parseHomeCollections,
  parseJsonArray,
  parseLabelValues,
  parseNearbyPlaces,
  parsePreconMeta,
  parseStringList,
  splitAttachments,
  splitHighlight,
  splitList,
  toMeta,
} from "./parse";

describe("JSON meta never throws", () => {
  const junk = ["", "   ", "{", "null", "42", '"text"', '{"a":1}', "[null, {}, []]", undefined, null];
  it.each(junk)("tolerates %s", (value) => {
    expect(() => parseJsonArray(value as string)).not.toThrow();
    expect(parseStringList(value as string)).toEqual([]);
    expect(parseNearbyPlaces(value as string)).toEqual([]);
    expect(parseLabelValues(value as string)).toEqual([]);
    expect(parseHomeCollections(value as string)).toEqual([]);
    expect(parseDepositPlans(value as string)).toEqual([]);
  });
});

describe("lists", () => {
  it("splits, trims and dedupes delimited meta", () => {
    expect(splitList(" Pool | Gym || Pool ", "|")).toEqual(["Pool", "Gym"]);
    expect(splitList("Condo, Townhouse", ",")).toEqual(["Condo", "Townhouse"]);
    expect(splitList(undefined, ",")).toEqual([]);
  });
  it("keeps only non-empty strings (numbers coerced)", () => {
    expect(parseStringList('["Quartz counters", "", 9, null, "Quartz counters"]')).toEqual([
      "Quartz counters",
      "9",
    ]);
  });
  it("coerces meta values to strings", () => {
    expect(toMeta({ a: "x", b: 2, c: null, d: { x: 1 } })).toEqual({ a: "x", b: "2" });
    expect(toMeta(null)).toEqual({});
    expect(toMeta(["x"])).toEqual({});
  });
});

describe("deposit plans", () => {
  it("parses JSON plans and moves a bare % out of amount", () => {
    const plans = parseDepositPlans(
      JSON.stringify([
        {
          title: "Standard",
          installments: [
            { milestone: "On signing", amount: "$5,000" },
            { milestone: "In 30 days", amount: "5%" },
            { milestone: "In 90 days", amount: "$10,000", percentage: 2.5 },
            { amount: "no milestone" },
          ],
        },
        { title: "Broken" },
      ]),
    );
    expect(plans).toEqual([
      {
        title: "Standard",
        installments: [
          { milestone: "On signing", timing: null, amount: "$5,000", percentage: null },
          { milestone: "In 30 days", timing: null, amount: null, percentage: "5%" },
          { milestone: "In 90 days", timing: null, amount: "$10,000", percentage: "2.5%" },
        ],
      },
    ]);
  });
  it("falls back to deposit_structure split on ;", () => {
    expect(parseDepositPlans("{bad", "$5,000 on signing; 5% in 30 days;")).toEqual([
      {
        title: "Deposit structure",
        installments: [
          { milestone: "$5,000 on signing", timing: null, amount: null, percentage: null },
          { milestone: "5% in 30 days", timing: null, amount: null, percentage: null },
        ],
      },
    ]);
  });
});

describe("structured rows", () => {
  it("nearby places need a name; other fields optional", () => {
    expect(
      parseNearbyPlaces('[{"name":"GO Station","category":"Transit","travel_time":"5 min"},{"category":"x"}]'),
    ).toEqual([{ name: "GO Station", category: "Transit", travelTime: "5 min" }]);
  });
  it("home collections accept numeric fields", () => {
    expect(parseHomeCollections('[{"name":"The Oak","home_type":"Townhome","bedrooms":3,"starting_price":"$899,900"}]')).toEqual([
      expect.objectContaining({
        name: "The Oak",
        homeType: "Townhome",
        bedrooms: "3",
        bathrooms: null,
        area: null,
        startingPrice: "$899,900",
        closing: null,
        incentives: [],
        floorPlan: null,
      }),
    ]);
  });
  it("buyer information needs label and value", () => {
    expect(parseLabelValues('[{"label":"Assignment","value":"Free"},{"label":"x"}]')).toEqual([
      { label: "Assignment", value: "Free" },
    ]);
  });
});

describe("formatRange", () => {
  it("joins distinct bounds, collapses equal ones, falls back", () => {
    expect(formatRange("1", "3")).toBe("1–3");
    expect(formatRange("2", "2")).toBe("2");
    expect(formatRange("1200", undefined)).toBe("1,200");
    expect(formatRange(undefined, undefined, 4)).toBe("4");
    expect(formatRange("", "", null)).toBeNull();
    expect(formatRange("3+", undefined)).toBe("3+");
  });
});

describe("getOverviewHtml", () => {
  it("cuts the body at the first structured heading", () => {
    expect(getOverviewHtml("<p>Intro</p><h2>Deposit Structure</h2><p>5%</p>")).toBe("<p>Intro</p>");
  });
  it("keeps the body when no heading or heading is first", () => {
    expect(getOverviewHtml("<p>Only prose</p>")).toBe("<p>Only prose</p>");
    expect(getOverviewHtml("<h3>Project Highlights</h3><p>x</p>")).toBe("<h3>Project Highlights</h3><p>x</p>");
    expect(getOverviewHtml(null)).toBe("");
  });
});

describe("splitAttachments", () => {
  it("routes images to the gallery and PDFs to documents", () => {
    const result = splitAttachments([
      { url: "https://x.com/a.jpg", mime_type: "image/jpeg" },
      { url: "https://x.com/b.pdf", mime_type: "application/pdf", title: "Site plan" },
      { url: "https://x.com/c.webp" },
      { url: "" },
      "junk",
    ]);
    expect(result.images).toEqual(["https://x.com/a.jpg", "https://x.com/c.webp"]);
    expect(result.documents).toEqual([
      { url: "https://x.com/b.pdf", title: "Site plan", mimeType: "application/pdf" },
    ]);
    expect(splitAttachments(null)).toEqual({ images: [], documents: [] });
  });
});

describe("parsePreconMeta / parseDocuments", () => {
  it("maps meta with column fallbacks and ignores demo placeholders", () => {
    const fields = parsePreconMeta(
      toMeta({
        occupancy_year: "",
        estimated_completion: "2028",
        bedrooms_min: "1",
        bedrooms_max: "3",
        area_unit: "sq. ft.",
        city: "Vaughan",
        neighbourhood: "VMC",
        province: "ON",
        ownership_type: "Freehold",
        stories: "3",
        basement: "Finished",
        maintenance_fees: "$450/mo",
        signing_amount: "$5,000",
        deposit_total_percentage: "20",
        sales_status: "DEMO",
      }),
      { bathrooms: 2, garages: 1 },
    );
    expect(fields.occupancy).toBe("2028");
    expect(fields.bedroomRange).toBe("1–3");
    expect(fields.bathroomRange).toBe("2");
    expect(fields.garageCount).toBe("1");
    expect(fields.areaUnit).toBe("sq. ft.");
    expect(fields.city).toBe("Vaughan");
    expect(fields.neighbourhood).toBe("VMC");
    expect(fields.ownershipType).toBe("Freehold");
    expect(fields.stories).toBe("3");
    expect(fields.basement).toBe("Finished");
    expect(fields.maintenanceFees).toBe("$450/mo");
    expect(fields.signingAmount).toBe("$5,000");
    expect(fields.location).toBe("VMC, Vaughan, ON");
    expect(fields.depositTotal).toBe("20%");
    expect(fields.incentives).toEqual([]);
    expect(fields.keyFeatures).toEqual([]);
  });

  it("reads project-wide key features from meta", () => {
    const fields = parsePreconMeta(
      toMeta({ key_features: "Modern architecture|Premium finishes|Open concept" }),
    );
    expect(fields.keyFeatures).toEqual(["Modern architecture", "Premium finishes", "Open concept"]);
  });

  it("uses column low + *_max high the way the Studio overview form stores ranges", () => {
    const fields = parsePreconMeta(
      toMeta({
        bedrooms_max: "4",
        bathrooms_max: "3.5",
        area_max: "2068",
        garages_max: "2",
      }),
      { bedrooms: 3, bathrooms: 1.5, area: 1143, garages: 1 },
    );
    expect(fields.bedroomRange).toBe("3–4");
    expect(fields.bathroomRange).toBe("1.5–3.5");
    expect(fields.areaRange).toBe("1,143–2,068");
    expect(fields.garageCount).toBe("1–2");
  });
  it("prefers backend flags, falls back to meta URLs", () => {
    expect(parseDocuments({ has_floor_plan: false }, { floor_plan_url: "https://x" })).toEqual({
      floorPlan: false,
      priceList: false,
      brochure: false,
    });
    expect(parseDocuments({}, { price_list_url: "https://x" }).priceList).toBe(true);
  });
});

describe("mapPreconDetail", () => {
  it("falls back to meta developer and featured image", () => {
    const detail = mapPreconDetail({
      id: 7,
      title: "Skyline",
      slug: "skyline",
      address: null,
      price: "650000",
      bedrooms: null,
      bathrooms: null,
      garages: null,
      area: null,
      lot_size: null,
      latitude: null,
      longitude: null,
      body: "<p>Hi</p>",
      attachments: [{ url: "https://x.com/doc.pdf", mime_type: "application/pdf" }],
      meta: { developer: "Acme Homes", featured_image_url: "https://x.com/hero.jpg" },
      has_floor_plan: true,
    });
    expect(detail.developer).toBe("Acme Homes");
    expect(detail.images).toEqual(["https://x.com/hero.jpg"]);
    expect(detail.attachmentsDocuments).toHaveLength(1);
    expect(detail.documents.floorPlan).toBe(true);
    expect(detail.price).toBe(650000);
  });
});

describe("client form fields on the public page", () => {
  it("lists labelled documents without links and drops bad rows", () => {
    expect(
      parseDocumentEntries([
        { index: 0, group: "plans", label: "Townhome price list", home_type: "Townhomes", kind: "pdf" },
        { index: 1, group: "finishes", label: "", home_type: "", kind: "weird" },
        { index: -1, label: "bad" },
        { label: "no index" },
        "junk",
      ]),
    ).toEqual([
      { index: 0, group: "plans", label: "Townhome price list", homeType: "Townhomes", kind: "pdf" },
      { index: 1, group: "finishes", label: "Document 2", homeType: null, kind: "file" },
    ]);
    expect(parseDocumentEntries(null)).toEqual([]);
  });

  it("splits a location highlight into title and description", () => {
    expect(splitHighlight("Parks & Trails — Nearby green spaces")).toEqual({ title: "Parks & Trails", description: "Nearby green spaces" });
    expect(splitHighlight("GO Station: 5 minutes")).toEqual({ title: "GO Station", description: "5 minutes" });
    expect(splitHighlight("Walk-in closets")).toEqual({ title: "Walk-in closets", description: null });
  });

  it("closing range, garage range, province, postal code and last updated", () => {
    const fields = parsePreconMeta(
      { closing_min: "2027", closing_max: "2028", occupancy_year: "2027", garages_max: "2", province: "Ontario", postal_code: "L0G 1N0", last_updated: "2026-11-24" },
      { garages: 1 },
    );
    expect(fields.occupancy).toBe("2027–2028");
    expect(fields.garageCount).toBe("1–2");
    expect(fields.province).toBe("Ontario");
    expect(fields.postalCode).toBe("L0G 1N0");
    expect(fields.lastUpdated).toBe("2026-11-24");
    expect(parsePreconMeta({ last_updated: "yesterday" }).lastUpdated).toBeNull();
    expect(parsePreconMeta({ occupancy_year: "Spring 2028" }).occupancy).toBe("Spring 2028");
  });
});

describe("overview shown as typed", () => {
  it("prefers the Studio text over the rebuilt range", () => {
    const fields = parsePreconMeta(
      {
        bedrooms_text: "3-5",
        bathrooms_text: "2 - 3.5",
        area_text: "2,060 - 2,689 sq ft",
        garages_text: "1-2",
        bedrooms_max: "5",
      },
      { bedrooms: 2, bathrooms: 2, area: 2060, garages: 1 },
    );
    expect(fields.bedroomRange).toBe("3-5");
    expect(fields.bathroomRange).toBe("2 - 3.5");
    expect(fields.areaRange).toBe("2,060 - 2,689 sq ft");
    expect(fields.garageCount).toBe("1-2");
  });

  it("falls back to the numbers for projects saved before the text was kept", () => {
    const fields = parsePreconMeta({ bedrooms_max: "5" }, { bedrooms: 3 });
    expect(fields.bedroomRange).toBe("3–5");
  });
});
