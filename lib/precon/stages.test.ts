import { describe, expect, it } from "vitest";
import { savedSearchQuery, type SavedSearch } from "@/lib/api/savedSearches";
import {
  DEFAULT_FILTER_SCHEMA,
  DEFAULT_PRECON_OWNERSHIP_TITLES,
  SALES_STAGE_OPTIONS,
  allowedHomeTypes,
  normalizeFilterSchema,
  supportedPropertyTypesFor,
} from "@/lib/search/filterSchema";
import { homeTypeLabel } from "@/lib/search/homeTypeValue";
import { isPreconSalesStage, salesStageLabel } from "@/lib/precon/stages";

describe("pre-construction form vocabulary", () => {
  it("has the client's seven sales stages, older keys unchanged", () => {
    expect(SALES_STAGE_OPTIONS.map((s) => s.label)).toEqual([
      "Coming Soon",
      "Registering Now",
      "VIP Launch",
      "Now Selling",
      "Under Construction",
      "Move-in Ready",
      "Sold Out",
    ]);
    expect(salesStageLabel("vip_release")).toBe("VIP Launch");
    expect(isPreconSalesStage("move_in_ready")).toBe(true);
    expect(isPreconSalesStage("launching")).toBe(false);
  });

  it("uses the form's ownership values", () => {
    expect(DEFAULT_PRECON_OWNERSHIP_TITLES).toEqual(["Freehold", "Condominium", "Leasehold", "POTL"]);
  });

  it("offers the townhome kinds for precon only", () => {
    const precon = supportedPropertyTypesFor(DEFAULT_FILTER_SCHEMA, "precon");
    expect(precon).toEqual(
      expect.arrayContaining(["freehold_townhouse", "condo_townhouse", "stacked_townhouse"]),
    );
    expect(supportedPropertyTypesFor(DEFAULT_FILTER_SCHEMA, "assignment")).not.toContain("freehold_townhouse");
    expect(allowedHomeTypes(DEFAULT_FILTER_SCHEMA, "assignment", ["freehold_townhouse", "condo"])).toEqual(["condo"]);
    expect(homeTypeLabel("stacked_townhouse")).toBe("Stacked Townhome");
  });

  it("keeps the backend's precon type list", () => {
    const schema = normalizeFilterSchema({
      ...DEFAULT_FILTER_SCHEMA,
      sheet_visibility_by_transaction: {
        ...DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction,
        precon: {
          ...DEFAULT_FILTER_SCHEMA.sheet_visibility_by_transaction.precon,
          supported_property_types: ["detached", "condo_townhouse", "unknown"],
        },
      },
    });
    expect(supportedPropertyTypesFor(schema, "precon")).toEqual(["detached", "condo_townhouse"]);
  });

  it("restores a saved precon search with a townhome kind", () => {
    const saved: SavedSearch = {
      id: 1,
      name: "Freehold towns",
      filters: { home_type: "freehold_townhouse", sales_stage: "registering_now" },
      inventoryKind: "precon",
      alertCadence: "daily",
      lastRunAt: null,
      lastResultCount: null,
      createdAt: null,
      updatedAt: null,
    };
    const query = savedSearchQuery(saved);
    expect(query.homeTypes).toEqual(["freehold_townhouse"]);
    expect(query.salesStage).toBe("registering_now");
  });
});
