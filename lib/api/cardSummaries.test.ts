import { describe, expect, it } from "vitest";
import { assignmentPath, type PublicListing } from "@/lib/api/assignments";
import { assignmentToSummary, preconToSummary } from "@/lib/api/cardSummaries";
import type { PreconProject } from "@/lib/api/preconstruction";
import { propertySummaryHref } from "@/lib/seo/urls";

describe("card summaries", () => {
  it("draws a pre-con project as a listing card row", () => {
    const project: PreconProject = {
      id: 12,
      publicId: "HA112",
      title: "Harbour Towers",
      slug: "harbour-towers",
      address: "1 Lake St, Toronto",
      developer: "Acme Homes",
      salesStage: "now_selling",
      price: 650000,
      bedrooms: 2,
      bedroomsMax: 4,
      bathrooms: 2,
      bathroomsMax: 3,
      area: 900,
      areaMin: 900,
      areaMax: 1400,
      image: "https://example.com/a.jpg",
      latitude: 43.6,
      longitude: -79.4,
    };
    const card = preconToSummary(project);
    expect(card).toMatchObject({
      id: "precon-12",
      entityId: 12,
      inventoryKind: "precon",
      title: "Harbour Towers",
      address: "1 Lake St, Toronto",
      developerName: "Acme Homes",
      price: 650000,
      beds: 4,
      baths: 3,
      type: "Preconstruction",
      image: "https://example.com/a.jpg",
      status: "active",
      mls: "HA112",
    });
    expect(card.sqftIsRange).toBe(true);
    expect(card.sqftLabel).toBe("900–1,400 sq ft");
    expect(card.badge?.tone).toBe("precon");
    expect(propertySummaryHref(card)).toContain("12");
  });

  it("draws an assignment as a listing card row", () => {
    const listing = {
      id: 7, addressLine1: "88 King St", addressLine2: "Unit 1203", city: "Toronto", postalCode: "M5V",
      propertyType: "Condo", beds: 1, baths: 1, sqft: 610, askingPrice: 599000, projectName: "",
      builderName: "Builder Co", photos: ["https://example.com/p.jpg"], latitude: null, longitude: null,
    } as unknown as PublicListing;
    const card = assignmentToSummary(listing);
    expect(card).toMatchObject({
      id: "assignment-7", entityId: 7, inventoryKind: "assignment", title: "88 King St, Unit 1203, Toronto",
      address: "88 King St, Unit 1203, Toronto", price: 599000, sqft: 610,
      type: "Assignment", image: "https://example.com/p.jpg",
    });
    expect(card.builderName).toBeNull();
    expect(card.badge).toEqual({ label: "Assignment", tone: "assignment" });
  });
});

describe("assignment card links", () => {
  it("open the canonical URL, so the detail page never redirects", () => {
    const listing = {
      id: 3, addressLine1: "123 Banana Street", addressLine2: "", city: "Brampton", postalCode: "",
      propertyType: "Detached", beds: 4, baths: 3, sqft: 2200, askingPrice: 1100000, projectName: "Avalon",
      builderName: "", photos: [], latitude: null, longitude: null,
    } as unknown as PublicListing;
    expect(propertySummaryHref(assignmentToSummary(listing))).toBe(assignmentPath(listing));
  });
});
