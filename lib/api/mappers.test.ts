import { describe, expect, it, vi } from "vitest";
import { mapAvmDetails } from "./valuation";
import {
  statusLabel,
  approximateAgeLabel,
  bathsLabelFrom,
  listingDataSource,
  yearBuiltFromAgeBand,
  bedsLabelFrom,
  deriveCondoLevel,
  deriveDaysOnMarket,
  deriveLocker,
  deriveRentalItems,
  deriveRoomSignals,
  deriveUnitNumber,
  collectFeatures,
  collectInclusions,
  deriveWashrooms,
  deriveYearBuiltFromRemarks,
  validYearBuilt,
  formatRoomDimensions,
  mapPropertyDetail,
  mapWashroomInfo,
  mapWashrooms,
  mapPropertySummary,
  normalizeStatus,
  parseCityAndCommunity,
  resolvePropertyType,
  resolveSqft,
} from "./mappers";
import type { BackendPropertyDetail, BackendPropertySummary } from "@/lib/types/backend";

const row = (overrides: Partial<BackendPropertySummary>) =>
  ({
    listing_key: "k",
    list_price: null,
    lease_amount: null,
    standard_status: "Active",
    ...overrides,
  }) as unknown as BackendPropertySummary;

describe("mapPropertySummary rent", () => {
  it("reads the rent from total_actual_rent, where most DDF rentals keep it", () => {
    const summary = mapPropertySummary(row({ total_actual_rent: "1500.00" }));
    expect(summary.isLease).toBe(true);
    expect(summary.price).toBe(1500);
  });

  it("prefers lease_amount when both are set", () => {
    const summary = mapPropertySummary(row({ lease_amount: "2800.00", total_actual_rent: "1500.00" }));
    expect(summary.isLease).toBe(true);
    expect(summary.price).toBe(2800);
  });

  it("treats rentals with both list_price and total_actual_rent as leases", () => {
    const summary = mapPropertySummary(
      row({ list_price: "3100.00", total_actual_rent: "3250.00", standard_status: "Active" }),
    );
    expect(summary.isLease).toBe(true);
    expect(summary.price).toBe(3250);
  });

  it("keeps a sale listing as a sale", () => {
    const summary = mapPropertySummary(row({ list_price: "899000" }));
    expect(summary.isLease).toBe(false);
    expect(summary.price).toBe(899000);
  });
});

describe("mapPropertySummary lot and garage", () => {
  const lot = (dimensions: string | null, area: string | null = null, units: string | null = null) =>
    mapPropertySummary(
      row({ lot_size_dimensions: dimensions, lot_size_area: area, lot_size_units: units }),
    ).lotSizeLabel;

  it("reads the lot size the way boards write it", () => {
    expect(lot("49.2 x 101.7 FT")).toBe("49.2 x 101.7 ft");
    expect(lot("50 x 114.8 FT ; Premium lot backing  onto wooded area")).toBe("50 x 114.8 ft");
    expect(lot("144 X 253 / 0.52 AC")).toBe("144 x 253 / 0.52 acres");
    expect(lot(null, "0.41", "acres")).toBe("0.41 acres");
    expect(lot(null)).toBeNull();
    expect(lot("0 x 0 FT")).toBeNull();
  });

  it("counts garages, never parking spots", () => {
    expect(mapPropertySummary(row({ garages: 2, garage_yn: true })).garageSpaces).toBe(2);
    expect(mapPropertySummary(row({ garages: 0, garage_yn: false })).garageSpaces).toBe(0);
    expect(mapPropertySummary(row({ garages: 0, garage_yn: true })).garageSpaces).toBeNull();
    expect(mapPropertySummary(row({ parking_total: 4 })).garageSpaces).toBeNull();
  });
});

describe("mapPropertySummary inventory kinds", () => {
  it("maps precon rows to project cards", () => {
    const summary = mapPropertySummary(
      row({
        inventory_kind: "precon",
        id: 42,
        listing_key: "precon-42",
        slug: "sky-tower",
        title: "Sky Tower",
        list_price: "750000",
        sales_stage: "now_selling",
        developer_name: "Acme",
        featured_image_url: "https://cdn.example/precon.jpg",
        latitude: "43.7",
        longitude: "-79.4",
      }),
    );
    expect(summary.inventoryKind).toBe("precon");
    expect(summary.entityId).toBe(42);
    expect(summary.title).toBe("Sky Tower");
    expect(summary.developerName).toBe("Acme");
    expect(summary.badge).toEqual({ label: "Now Selling", tone: "precon" });
    expect(summary.image).toBe("https://cdn.example/precon.jpg");
    expect(summary.latitude).toBe(43.7);
    expect(summary.mls).toBe("HA142");
  });

  it("prefers precon max beds/baths and size range on cards", () => {
    const summary = mapPropertySummary(
      row({
        inventory_kind: "precon",
        id: 1,
        listing_key: "precon-1",
        title: "Lakeview",
        list_price: "900000",
        bedrooms_total: 2,
        bathrooms_total_integer: 2,
        bedrooms_max: 4,
        bathrooms_max: 3,
        living_area_minimum: "1200",
        living_area_maximum: "1800",
        living_area: "1200",
      }),
    );
    expect(summary.mls).toBe("HA101");
    expect(summary.beds).toBe(4);
    expect(summary.baths).toBe(3);
    expect(summary.sqftIsRange).toBe(true);
    expect(summary.sqftLabel).toBe("1200-1800 sq ft");
  });

  it("maps assignment rows without fabricating coordinates", () => {
    const summary = mapPropertySummary(
      row({
        inventory_kind: "assignment",
        id: 9,
        listing_key: "assignment-9",
        title: "Queen Condo",
        project_name: "Queen Condo",
        builder_name: "Builder Co",
        asking_price: "899000",
        list_price: "899000",
        city: "Toronto",
        latitude: null,
        longitude: null,
      }),
    );
    expect(summary.inventoryKind).toBe("assignment");
    expect(summary.entityId).toBe(9);
    expect(summary.projectName).toBe("Queen Condo");
    expect(summary.builderName).toBe("Builder Co");
    expect(summary.badge?.tone).toBe("assignment");
    expect(summary.latitude).toBeNull();
    expect(summary.longitude).toBeNull();
  });
});

describe("mapPropertySummary new-listing badge", () => {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

  it("says New today within 24 hours, New for up to 7 days", () => {
    expect(mapPropertySummary(row({ original_entry_timestamp: hoursAgo(3) })).badge).toEqual({
      label: "New today",
      tone: "new",
    });
    expect(mapPropertySummary(row({ original_entry_timestamp: hoursAgo(30) })).badge).toEqual({
      label: "New",
      tone: "new",
    });
    expect(mapPropertySummary(row({ original_entry_timestamp: hoursAgo(24 * 9) })).badge?.tone).not.toBe("new");
  });
});

describe("mapPropertySummary Featured badge", () => {
  it("uses API badge Featured", () => {
    const summary = mapPropertySummary(row({ list_price: "899000", badge: "Featured" }));
    expect(summary.isFeatured).toBe(true);
    expect(summary.badge).toEqual({ label: "Featured", tone: "featured" });
  });

  it("uses is_featured when badge is absent", () => {
    const summary = mapPropertySummary(row({ list_price: "899000", is_featured: true }));
    expect(summary.isFeatured).toBe(true);
    expect(summary.badge).toEqual({ label: "Featured", tone: "featured" });
  });

  it("prefers Featured over New when is_featured", () => {
    const summary = mapPropertySummary(
      row({
        list_price: "899000",
        is_featured: true,
        original_entry_timestamp: new Date().toISOString(),
      }),
    );
    expect(summary.badge?.tone).toBe("featured");
  });

  it("does not invent Featured without API signals", () => {
    const summary = mapPropertySummary(row({ list_price: "899000" }));
    expect(summary.isFeatured).toBe(false);
    expect(summary.badge?.tone === "featured").toBe(false);
  });
});

describe("mapAvmDetails", () => {
  it("maps snake_case, keeps false booleans, nulls blanks", () => {
    const details = mapAvmDetails({
      roll_number: "316030180",
      community: "Lakeshore",
      unit_number: "17",
      locker: true,
      potl_monthly_fees: null,
      maintenance: "170.00",
      maintenance_includes: "Water, Insurance",
      list_price: 935000,
      last_sold_price: 880000,
      days_on_market: 21,
      above_grade_sqft: 1850,
      garage_spaces: 2,
      family_room: false,
      kitchens: 1,
      frontage_ft: "38.93",
      air_conditioning: false,
      pool: null,
      basement: "  ",
      basement_total_sqft: 747,
      basement_finished_sqft: 280,
      structure_condition: "Average",
      garage_type: "Attached Garage",
      garage_area: 480,
      renovation_year: 2015,
      renovation_type: "Exterior",
      year_built: 1995,
    });
    expect(details.rollNumber).toBe("316030180");
    expect(details.community).toBe("Lakeshore");
    expect(details.unitNumber).toBe("17");
    expect(details.locker).toBe(true);
    expect(details.potlMonthlyFees).toBeNull();
    expect(details.maintenance).toBe(170);
    expect(details.maintenanceIncludes).toBe("Water, Insurance");
    expect(details.listPrice).toBe(935000);
    expect(details.lastSoldPrice).toBe(880000);
    expect(details.daysOnMarket).toBe(21);
    expect(details.aboveGradeSqft).toBe(1850);
    expect(details.garageSpaces).toBe(2);
    expect(details.familyRoom).toBe(false);
    expect(details.kitchens).toBe(1);
    expect(details.frontageFt).toBe(38.93);
    expect(details.airConditioning).toBe(false);
    expect(details.pool).toBeNull();
    expect(details.basement).toBeNull();
    expect(details.basementTotalSqft).toBe(747);
    expect(details.basementFinishedSqft).toBe(280);
    expect(details.structureCondition).toBe("Average");
    expect(details.garageType).toBe("Attached Garage");
    expect(details.garageArea).toBe(480);
    expect(details.renovationYear).toBe(2015);
    expect(details.renovationType).toBe("Exterior");
    expect(details.yearBuilt).toBe(1995);
  });

  it("returns an all-null column for a missing payload", () => {
    expect(Object.values(mapAvmDetails(undefined)).every((value) => value === null)).toBe(true);
  });
});

describe("resolvePropertyType", () => {
  it("uses structure type over the generic Single Family sub-type", () => {
    expect(resolvePropertyType("Single Family", "Apartment", true).uiType).toBe("Condo");
    expect(resolvePropertyType("Single Family", "Row / Townhouse", true).uiType).toBe("Townhome");
    expect(resolvePropertyType("Single Family", "House", false).uiType).toBe("Detached");
    expect(resolvePropertyType("Single Family", "House", true).uiType).toBe("Semi-Detached");
  });

  it("uses the backend's type when Single Family has no clear structure", () => {
    expect(resolvePropertyType("Single Family", null, null, "condo").uiType).toBe("Condo");
    expect(resolvePropertyType("Single Family", "Other", null, "semi").uiType).toBe("Semi-Detached");
    expect(resolvePropertyType("Single Family", "House", false, "condo").uiType).toBe("Condo");
    expect(resolvePropertyType("Single Family", "", null, "other").label).toBe("Other");
    expect(resolvePropertyType("Single Family", null, null).uiType).toBe("Detached");
  });

  it("falls back to the sub-type when structure is missing", () => {
    expect(resolvePropertyType("Condo Apartment", null, null).uiType).toBe("Condo");
  });
});

describe("resolveSqft", () => {
  it("ignores a building size that is really the lot in acres", () => {
    expect(resolveSqft({ building_area_total: "0.41", living_area: "0.00" }).sqft).toBeNull();
    expect(resolveSqft({ building_area_total: "0.41", living_area: "1200" }).sqft).toBe(1200);
    const land = { property_sub_type: "Vacant Land", public_remarks: "Up to 54,540 SQFT of GFA" };
    expect(resolveSqft(land).sqft).toBeNull();
  });

  it("uses the DDF living-area band when exact sqft is missing", () => {
    expect(
      resolveSqft({ living_area_minimum: "800", living_area_maximum: "899" }),
    ).toEqual({ sqft: 800, sqftLabel: "800-899 sq ft", isRange: true });
  });

  it("treats living_area equal to the band floor as a band, not a measurement", () => {
    // The backend copies the floor into living_area for valuation.
    expect(
      resolveSqft({
        living_area: "1500.00",
        living_area_minimum: "1500.00",
        living_area_maximum: "2000.00",
      }),
    ).toEqual({ sqft: 1500, sqftLabel: "1500-2000 sq ft", isRange: true });
  });

  it("keeps an exact living area", () => {
    expect(
      resolveSqft({ living_area: "1640", living_area_minimum: "1500", living_area_maximum: "2000" }),
    ).toEqual({ sqft: 1640, sqftLabel: "1,640 sq ft", isRange: false });
  });

  it("reads sqft from public remarks as a last resort", () => {
    expect(
      resolveSqft({ public_remarks: "One Bedroom + 1 Locker, 560 Sqft Condo With Balcony" }),
    ).toEqual({ sqft: 560, sqftLabel: "560 sq ft", isRange: false });
  });
});

describe("normalizeStatus", () => {
  it("treats terminated and expired as off-market", () => {
    expect(normalizeStatus("Terminated")).toBe("other");
    expect(normalizeStatus("Expired")).toBe("other");
    expect(normalizeStatus("Active")).toBe("active");
  });
});

describe("listing key-fact helpers", () => {
  it("derives kitchens and family room from room rows", () => {
    expect(
      deriveRoomSignals([
        { room_type: "Kitchen", room_level: "Main", room_length: null, room_width: null, room_dimensions: null },
        { room_type: "Family Room", room_level: "Main", room_length: null, room_width: null, room_dimensions: null },
        { room_type: "Kitchen", room_level: "Basement", room_length: null, room_width: null, room_dimensions: null },
      ]),
    ).toEqual({ kitchens: 2, familyRoom: true });
    expect(
      deriveRoomSignals([
        { room_type: "Kitchen", room_level: "Main", room_length: null, room_width: null, room_dimensions: null },
      ]),
    ).toEqual({ kitchens: 1, familyRoom: false });
    expect(deriveRoomSignals([])).toEqual({ kitchens: null, familyRoom: null });
  });

  it("derives condo level and skips house-style room levels", () => {
    expect(
      deriveCondoLevel([
        { room_type: "Kitchen", room_level: "Main", room_length: null, room_width: null, room_dimensions: null },
        { room_type: "Bedroom", room_level: "12", room_length: null, room_width: null, room_dimensions: null },
      ]),
    ).toBe("12");
    expect(
      deriveCondoLevel([
        { room_type: "Kitchen", room_level: "Main", room_length: null, room_width: null, room_dimensions: null },
      ]),
    ).toBeNull();
  });

  it("detects locker from building/parking text", () => {
    expect(deriveLocker("Balcony, Locker", null)).toBe(true);
    expect(deriveLocker("Storage - Locker, Party Room", null)).toBe(true);
    expect(deriveLocker("Balcony", "Underground")).toBe(false);
    expect(deriveLocker("No locker", null)).toBe(false);
    expect(deriveLocker("Without locker", "Underground")).toBe(false);
    expect(deriveLocker(null, null)).toBeNull();
  });

  it("splits City (Community) for municipality / community Key Facts", () => {
    expect(parseCityAndCommunity("Toronto (Casa Loma)", null, null)).toEqual({
      municipality: "Toronto",
      community: "Casa Loma",
    });
    expect(parseCityAndCommunity("Toronto (Lambton Baby Point)", "Lambton Baby Point", null)).toEqual({
      municipality: "Toronto",
      community: "Lambton Baby Point",
    });
    expect(parseCityAndCommunity("Ingersoll", null, "Ingersoll - South")).toEqual({
      municipality: "Ingersoll",
      community: "Ingersoll - South",
    });
    expect(parseCityAndCommunity("Burlington", null, null)).toEqual({
      municipality: "Burlington",
      community: null,
    });
  });

  it("derives unit number from address when the column is empty", () => {
    expect(deriveUnitNumber("1217", "700 Dynes")).toBe("1217");
    expect(deriveUnitNumber(null, "507 - 2450 BLOOR STREET W")).toBe("507");
    expect(deriveUnitNumber("", "700 DYNES Road Unit# 1217")).toBe("1217");
    expect(deriveUnitNumber(null, "11 ELLINGTON DRIVE")).toBeNull();
  });

  it("counts Toronto calendar days on market (not elapsed 24h chunks)", () => {
    vi.useFakeTimers();
    // 12:00 UTC = 08:00 EDT → still Oct 28 in Toronto.
    vi.setSystemTime(new Date("2026-10-28T12:00:00Z"));
    // Listed Oct 7 00:00 UTC = Oct 6 20:00 EDT → Toronto calendar day Oct 6.
    expect(deriveDaysOnMarket("2026-10-07T00:00:00Z", null)).toBe(22);
    // Afternoon list → morning "today" still counts full calendar span.
    expect(deriveDaysOnMarket("2026-10-07T20:00:00Z", null)).toBe(21);
    expect(deriveDaysOnMarket("2026-10-01", "2026-10-11")).toBe(10);
    // Same calendar day in Toronto = 0 (listed today), not under-counted forever.
    expect(deriveDaysOnMarket("2026-10-28T18:00:00Z", null)).toBe(0);
    expect(deriveDaysOnMarket(null, null)).toBeNull();
    vi.useRealTimers();
  });

  it("prefers OtherEquipment for rental items under contract", () => {
    expect(deriveRentalItems("Hot Water Tank", "Fridge, Stove")).toBe("Hot Water Tank");
    expect(deriveRentalItems(null, "Fridge, Stove")).toBeNull();
    expect(deriveRentalItems(null, "HWT rental")).toMatch(/hwt rental/i);
  });
});

describe("mapPropertyDetail listing fields", () => {
  it("surfaces Level, Unit #, Locker, taxes, fees, DOM, and rental items", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-28T12:00:00Z"));
    const detail = mapPropertyDetail({
      listing_key: "X123",
      listing_id: "W1234567",
      list_price: "750000",
      lease_amount: null,
      standard_status: "Active",
      property_sub_type: "Condo Apartment",
      structure_type: "Apartment",
      city: "Toronto (CityPlace)",
      city_region: "",
      unparsed_address: "100 Harbour St",
      unit_number: "1712",
      building_features: "Locker, Party Room",
      parking_features: null,
      appliances: "Fridge, Stove",
      tax_annual_amount: "3200.00",
      association_fee: "650.00",
      association_fee_frequency: "Monthly",
      association_fee_includes: "Heat, Water, Insurance",
      other_equipment: "Hot Water Tank",
      original_entry_timestamp: "2026-10-14T00:00:00Z",
      media: [],
      rooms: [
        {
          room_type: "Living",
          room_level: "17",
          room_length: null,
          room_width: null,
          room_dimensions: null,
        },
      ],
    } as unknown as BackendPropertyDetail);

    const facts = Object.fromEntries(
      detail.factGroups.flatMap((g) => g.facts.map((f) => [f.label, f.value])),
    );
    expect(detail.community).toBe("Toronto");
    expect(detail.neighbourhood).toBe("CityPlace");
    expect(facts["Municipality"]).toBe("Toronto");
    expect(facts["Community"]).toBe("CityPlace");
    expect(facts["Level"]).toBe("17");
    expect(facts["Unit #"]).toBe("1712");
    expect(facts["Locker"]).toBe("Yes");
    expect(facts["Property tax/year"]).toBe("$3,200");
    expect(facts["Maintenance"]).toMatch(/\$650/);
    expect(facts["Included in maintenance cost"]).toMatch(/Heat/i);
    // Listed 2026-10-14T00:00Z = Oct 13 evening Toronto → 15 calendar days to Oct 28.
    expect(facts["CDOM"]).toBe("15 days");
    expect(facts["Under contract"]).toBe("Hot Water Tank");
    expect(detail.rentalItems).toBe("Hot Water Tank");
    // Features come from features[] / interior_features — not building/appliances.
    expect(detail.features).toEqual([]);
    expect(detail.inclusionsList).toEqual(expect.arrayContaining(["Fridge", "Stove"]));
    expect(detail.propertySubType).toBe("Condo Apartment");
    // Fields the feed does not carry are left out, not shown as "-".
    expect(facts).not.toHaveProperty("POTL monthly fee");
    expect(facts).not.toHaveProperty("Lot depth");
    expect(facts).not.toHaveProperty("Listing brokerage");
    expect(Object.values(facts)).not.toContain("-");
    vi.useRealTimers();
  });

  it("never invents a year built from remarks when YearBuilt is blank", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-28T12:00:00Z"));
    expect(deriveYearBuiltFromRemarks("stunning 4-year-new executive home")).toBe(2022);
    const detail = mapPropertyDetail({
      listing_key: "R1",
      listing_id: "40872102",
      list_price: null,
      total_actual_rent: "3099",
      standard_status: "Active",
      property_sub_type: "Single Family",
      structure_type: "House",
      city: "Caledonia",
      unparsed_address: "35 SANTOS Drive",
      public_remarks: "stunning 4-year-new executive detached home",
      media: [],
      rooms: [],
    } as unknown as BackendPropertyDetail);
    const facts = Object.fromEntries(
      detail.factGroups.flatMap((g) => g.facts.map((f) => [f.label, f.value])),
    );
    expect(facts).not.toHaveProperty("Year built");
    expect(detail.yearBuilt).toBeNull();
    expect(facts).not.toHaveProperty("Approx. age");
    expect(validYearBuilt(2026)).toBe(2026);
    expect(validYearBuilt(0)).toBeNull();
    expect(validYearBuilt(9999)).toBeNull();
    expect(validYearBuilt("1998")).toBe(1998);
    expect(facts).not.toHaveProperty("Unit #");
    expect(facts).not.toHaveProperty("Maintenance");
    vi.useRealTimers();
  });

  it("formats room dimensions in metres (never invents feet/inches)", () => {
    expect(
      formatRoomDimensions({
        room_type: "Living",
        room_level: "Main",
        room_length: "5.40",
        room_width: "5.10",
        room_dimensions: null,
        dimensions_m: "5.4 × 5.1 m",
        dimensions_ft: `17'9" × 16'9"`,
      }),
    ).toBe("5.4 × 5.1 m");
    expect(
      formatRoomDimensions({
        room_type: "Dining",
        room_level: "Main",
        room_length: "5.4",
        room_width: "5.1",
        room_dimensions: null,
        room_length_width_units: "Meters",
      }),
    ).toBe("5.4 × 5.1 m");
    expect(
      formatRoomDimensions({
        room_type: "Bedroom",
        room_level: "2nd",
        room_length: "4.2",
        room_width: "3.5",
        room_dimensions: null,
      }),
    ).toBe("4.2 × 3.5 m");
  });

  it("maps Key Facts aliases for brokerage, garage, style, exterior, size", () => {
    const detail = mapPropertyDetail({
      listing_key: "30292595",
      listing_id: "X13796598",
      list_price: "1899000",
      lease_amount: null,
      standard_status: "Active",
      property_sub_type: "Detached",
      structure_type: "House",
      city: "Mississauga",
      unparsed_address: "123 Sample Rd",
      listing_brokerage: "Royal LePage Sample",
      garage_spaces: 2,
      garage_type: "Attached",
      style: "2-Storey",
      exterior: "Brick",
      original_list_price: "1999000",
      living_area_range: "2500-3000",
      square_feet_above_ground: 2750,
      media: [],
      rooms: [
        {
          room_type: "Living",
          room_level: "Main",
          room_length: "5.40",
          room_width: "5.10",
          room_dimensions: null,
          room_length_width_units: "Meters",
          dimensions_m: "5.4 × 5.1 m",
          dimensions_display: "5.4 × 5.1 m",
          dimensions_ft: `17'9" × 16'9"`,
        },
      ],
    } as unknown as BackendPropertyDetail);
    const facts = Object.fromEntries(
      detail.factGroups.flatMap((g) => g.facts.map((f) => [f.label, f.value])),
    );
    expect(facts["Listing brokerage"]).toBe("Royal LePage Sample");
    expect(facts["Garage parking spaces"]).toBe("2");
    expect(facts["Garage type"]).toBe("Attached");
    expect(facts["Style"]).toBe("2-Storey");
    expect(facts["Exterior"]).toBe("Brick");
    expect(facts["Original list price"]).toBe("$1,999,000");
    expect(facts["Size"]).toBe("2500-3000 sq ft");
    expect(facts["Square feet above ground"]).toBe("2,750 sq ft");
    expect(detail.rooms[0]?.dimensionsM).toBe("5.4 × 5.1 m");
    expect(detail.rooms[0]?.dimensionsFt).toBe(`17'9" × 16'9"`);
    expect(detail.rooms[0]?.dimensionsDisplay).toBe("5.4 × 5.1 m");
  });

  it("maps washroom_info count/pieces/level and washrooms[] room rows", () => {
    expect(
      mapWashroomInfo([
        { count: 1, pieces: 2, level: "Main" },
        { count: 2, pieces: "4", level: "2nd" },
      ]),
    ).toEqual([
      { count: 1, pieces: "2", level: "Main" },
      { count: 2, pieces: "4", level: "2nd" },
    ]);
    const fromApi = mapWashrooms(
      [
        {
          room_type: "Bathroom",
          room_level: "Main",
          room_description: "2 Pc",
          dimensions_m: "1.5 × 1.2 m",
          dimensions_ft: `4'11" × 3'11"`,
        },
        {
          room_type: "Bathroom",
          room_level: "2nd",
          room_description: "4 Pc",
          dimensions_m: "2.4 × 1.8 m",
          dimensions_ft: null,
        },
      ],
      [],
    );
    expect(fromApi).toHaveLength(2);
    expect(fromApi[0]).toMatchObject({
      type: "Bathroom",
      level: "Main",
      description: "2 Pc",
      dimensionsM: "1.5 × 1.2 m",
      dimensionsFt: `4'11" × 3'11"`,
    });
    expect(mapWashrooms(null, null)).toEqual([]);
    expect(mapWashrooms([], [])).toEqual([]);
  });

  it("falls back to bath/washroom room rows when washrooms[] is empty", () => {
    expect(
      deriveWashrooms([
        {
          room_type: "Bathroom",
          room_level: "Main",
          room_length: null,
          room_width: null,
          room_dimensions: null,
          room_description: "2 Pc",
        },
        {
          room_type: "5 Pc Bath",
          room_level: "2nd",
          room_length: null,
          room_width: null,
          room_dimensions: null,
        },
        {
          room_type: "Bedroom",
          room_level: "2nd",
          room_length: null,
          room_width: null,
          room_dimensions: null,
        },
      ]),
    ).toEqual([
      expect.objectContaining({ type: "Bathroom", level: "Main", description: "2 Pc" }),
      expect.objectContaining({ type: "5 Pc Bath", level: "2nd", description: "5 Pc" }),
    ]);
  });

  it("prefers features[] and inclusions_list over mixed RESO columns", () => {
    const raw = {
      listing_key: "F1",
      listing_id: "X1",
      list_price: "1",
      lease_amount: null,
      standard_status: "Active",
      property_sub_type: "Detached",
      city: "Toronto",
      unparsed_address: "1 Main",
      features: ["Family Room", "Fireplace/Stove"],
      interior_features: "Should Not Win",
      interior_features_list: ["Should Not Win Either"],
      building_features: "Locker",
      appliances: "Fridge, Stove",
      inclusions_list: ["Washer", "Dryer"],
      inclusions: "Washer, Refrigerator, Water softener.",
      media: [],
      rooms: [],
      bathrooms_total_integer: 3,
      bathrooms_partial: 1,
      bathrooms_full: 2,
      washroom_info: [{ count: 1, pieces: 2, level: "Main" }],
    } as unknown as BackendPropertyDetail;
    expect(collectFeatures(raw)).toEqual(["Family Room", "Fireplace/Stove"]);
    expect(collectInclusions(raw)).toEqual(["Washer", "Dryer"]);
    const detail = mapPropertyDetail(raw);
    expect(detail.features).toEqual(["Family Room", "Fireplace/Stove"]);
    expect(detail.inclusionsList).toEqual(["Washer", "Dryer"]);
    expect(detail.inclusionsText).toBe("Washer, Refrigerator, Water softener.");
    expect(detail.washroomInfo).toEqual([{ count: 1, pieces: "2", level: "Main" }]);
    expect(detail.washrooms).toEqual([]);
    expect(detail.bathroomsTotal).toBe(3);
    expect(detail.bathroomsPartial).toBe(1);
    expect(detail.bathroomsFull).toBe(2);
  });

  it("falls back features to interior_features_list then interior_features", () => {
    expect(
      collectFeatures({
        interior_features_list: ["Open Concept", "Pot Lights"],
        interior_features: "Ignore",
        appliances: "Fridge",
      } as unknown as BackendPropertyDetail),
    ).toEqual(["Open Concept", "Pot Lights"]);
    expect(
      collectFeatures({
        interior_features: "Open Concept, Pot Lights",
        appliances: "Fridge, Stove",
      } as unknown as BackendPropertyDetail),
    ).toEqual(["Open Concept", "Pot Lights"]);
    expect(
      collectInclusions({
        appliances: "Fridge, Stove",
      } as unknown as BackendPropertyDetail),
    ).toEqual(["Fridge", "Stove"]);
  });

  it("binds REALM-style Key Facts aliases for X13796598-like payload", () => {
    const detail = mapPropertyDetail({
      listing_key: "30292595",
      listing_id: "X13796598",
      list_price: "930000",
      lease_amount: null,
      standard_status: "Active",
      property_sub_type: "Detached",
      structure_type: "House",
      city: "Brant",
      city_region: "Paris",
      unparsed_address: "15 Moriarity Drive",
      style: "2-Storey",
      exterior: "Stucco, Vinyl siding",
      fronting_on: "North",
      living_area_range: "3000-3500",
      square_feet_above_ground: 3000,
      garage_yn: true,
      garage_type: "Attached",
      garage_spaces: 2,
      parking_drive_spaces: 2,
      parking_total: 4,
      family_room: true,
      fireplace_yn: true,
      link: false,
      laundry_level: "Main",
      locker: false,
      rooms_count: 10,
      kitchens: 1,
      listing_brokerage: "Royal LePage",
      original_list_price: "949000",
      lot_size_dimensions: "40 x 98.5 FT",
      frontage_length_numeric: "40.00",
      cross_street: "Rest Acres Rd",
      possession: "Immediate",
      tax_legal_description: "PLAN 123 LOT 4",
      parcel_number: "12345-6789",
      features: ["Family Room", "Fireplace/Stove"],
      inclusions: "Washer, Refrigerator, Dishwasher, Stove, Dryer.",
      media: [],
      rooms: [
        {
          room_type: "Living room",
          room_level: "Main level",
          room_length: "5.40",
          room_width: "5.10",
          room_dimensions: null,
          room_description: "Laminate",
          dimensions_m: "5.4 × 5.1 m",
          dimensions_ft: `17'9" × 16'9"`,
        },
      ],
      washroom_info: [
        { count: 1, pieces: 2, level: "Main" },
        { count: 3, pieces: 4, level: "2nd" },
      ],
    } as unknown as BackendPropertyDetail);
    const facts = Object.fromEntries(
      detail.factGroups.flatMap((g) => g.facts.map((f) => [f.label, f.value])),
    );
    expect(facts["Style"]).toBe("2-Storey");
    expect(facts["Exterior"]).toBe("Stucco, Vinyl siding");
    expect(facts["Fronting on"]).toBe("North");
    expect(facts["Size"]).toBe("3000-3500 sq ft");
    expect(facts["Garage"]).toBe("Yes");
    expect(facts["Garage type"]).toBe("Attached");
    expect(facts["Garage parking spaces"]).toBe("2");
    expect(facts["Parking drive spaces"]).toBe("2");
    expect(facts["Total parking spaces"]).toBe("4");
    expect(facts["Family room"]).toBe("Yes");
    expect(facts["Fireplace"]).toBe("Yes");
    expect(facts["Link"]).toBe("No");
    expect(facts["Laundry level"]).toBe("Main");
    expect(facts["Locker"]).toBe("No");
    expect(facts["Rooms"]).toBe("10");
    expect(facts["Number of kitchens"]).toBe("1");
    expect(facts["Listing brokerage"]).toBe("Royal LePage");
    expect(facts["Original list price"]).toBe("$949,000");
    // Hidden on every listing type by request.
    expect(facts["Lot"]).toBeUndefined();
    expect(facts["Cross street"]).toBeUndefined();
    expect(facts["Possession"]).toBeUndefined();
    expect(facts["Legal description"]).toBeUndefined();
    expect(facts["PIN"]).toBeUndefined();
    expect(detail.features).toEqual(["Family Room", "Fireplace/Stove"]);
    expect(detail.inclusionsText).toMatch(/Washer/);
    expect(detail.rooms[0]?.notes).toBe("Laminate");
    expect(detail.rooms[0]?.dimensionsM).toBe("5.4 × 5.1 m");
    expect(detail.washroomInfo).toHaveLength(2);
  });

  it("hides lot, cross street, possession, legal description and PIN on rentals too", () => {
    const detail = mapPropertyDetail({
      listing_key: "30292596",
      listing_id: "C1234567",
      list_price: null,
      lease_amount: "2800",
      transaction_type: "For Lease",
      standard_status: "Active",
      property_sub_type: "Condo Apartment",
      city: "Toronto",
      unparsed_address: "1 Example Street",
      lot_size: "40 x 98.5 FT",
      cross_street: "Yonge / Bloor",
      possession: "Immediate",
      tax_legal_description: "PLAN 123 LOT 4",
      parcel_number: "123450001",
      media: [],
      rooms: [],
    } as unknown as BackendPropertyDetail);
    const labels = detail.factGroups.flatMap((g) => g.facts.map((f) => f.label));
    for (const label of ["Lot", "Cross street", "Possession", "Legal description", "PIN"]) {
      expect(labels).not.toContain(label);
    }
  });

  it("derives living_area_range from min/max when alias is blank", () => {
    const detail = mapPropertyDetail({
      listing_key: "30292595",
      listing_id: "X13796598",
      list_price: "930000",
      lease_amount: null,
      standard_status: "Active",
      property_sub_type: "Detached",
      city: "Brant",
      unparsed_address: "15 Moriarity Drive",
      living_area_minimum: "3000.00",
      living_area_maximum: "3500.00",
      media: [],
      rooms: [],
    } as unknown as BackendPropertyDetail);
    const facts = Object.fromEntries(
      detail.factGroups.flatMap((g) => g.facts.map((f) => [f.label, f.value])),
    );
    expect(facts["Size"]).toBe("3000-3500 sq ft");
  });
});

describe("mapPropertyDetail listing details coverage", () => {
  it("keeps every mapped field, marking the ones the feed left out", () => {
    const detail = mapPropertyDetail({
      listing_key: "1",
      listing_id: "C1",
      list_price: "500000",
      standard_status: "Active",
      city: "Toronto",
      unparsed_address: "1 Example Street",
      media: [],
      rooms: [],
    } as unknown as BackendPropertyDetail);
    const rows = detail.factGroups.flatMap((g) => [...g.left, ...g.right]);
    const heating = rows.find((row) => row.label === "Heating");
    expect(heating).toEqual({ label: "Heating", value: "—", missing: true });
    expect(rows.find((row) => row.label === "Municipality")?.missing).toBeUndefined();
    const provided = detail.factGroups.flatMap((g) => g.facts);
    expect(provided.every((row) => !row.missing)).toBe(true);
    expect(provided.length).toBeLessThan(rows.length);
  });
});

describe("bed and bath labels", () => {
  it("shows beds as above+below grade, as the listing states them", () => {
    expect(bedsLabelFrom(5, 3, 2)).toBe("3+2");
    expect(bedsLabelFrom(5, null, 2)).toBe("3+2");
    expect(bedsLabelFrom(3, 3, 0)).toBe("3");
    expect(bedsLabelFrom(3, null, null)).toBe("3");
    expect(bedsLabelFrom(null, null, null)).toBeNull();
  });

  it("shows baths as one total, never full+partial", () => {
    expect(bathsLabelFrom(4)).toBe("4");
    expect(bathsLabelFrom(2)).toBe("2");
    expect(bathsLabelFrom(null)).toBeNull();
  });

  it("puts the labels on MLS cards", () => {
    const card = mapPropertySummary({
      listing_key: "K1",
      list_price: "999000",
      lease_amount: null,
      bedrooms_total: 5,
      bedrooms_above_grade: 3,
      bedrooms_below_grade: 2,
      bathrooms_total_integer: 4,
      bathrooms_partial: 1,
      living_area_minimum: "1200",
      living_area_maximum: "1399",
      media: [],
    } as unknown as Parameters<typeof mapPropertySummary>[0]);
    expect(card.beds).toBe(5);
    expect(card.bedsLabel).toBe("3+2");
    expect(card.bathsLabel).toBe("4");
    expect(card.sqftLabel).toBe("1200-1399 sq ft");
  });
});

describe("approximate age and year built", () => {
  const now = new Date("2026-12-13T12:00:00Z");

  it("shows the board's age band as it comes", () => {
    expect(approximateAgeLabel("6-15")).toBe("6-15 years");
    expect(approximateAgeLabel("100+")).toBe("100+ years");
    expect(approximateAgeLabel("New")).toBe("New");
    expect(approximateAgeLabel("1")).toBe("1 year");
    expect(approximateAgeLabel("")).toBeNull();
  });

  it("turns the band into an approximate year range, never one exact year", () => {
    expect(yearBuiltFromAgeBand("6-15", now)).toBe("2011-2020 (approx.)");
    expect(yearBuiltFromAgeBand("100+", now)).toBe("Before 1926 (approx.)");
    expect(yearBuiltFromAgeBand("New", now)).toBe("New construction");
    expect(yearBuiltFromAgeBand(null, now)).toBeNull();
  });
});

describe("listingDataSource", () => {
  it("names the feed the listing came from", () => {
    expect(listingDataSource("30572504", "mls", "Toronto Regional Real Estate Board")).toBe("CREA DDF");
    expect(listingDataSource("W14235618", "mls", "Toronto Regional Real Estate Board")).toBe("TRREB (PropTx)");
    expect(listingDataSource("some-project", "precon", null)).toBeNull();
  });

  it("names CREA for a board-numbered home that CREA's feed also carries", () => {
    const url = "https://www.realtor.ca/real-estate/30613340/some-home";
    expect(listingDataSource("W14275048", "mls", null, url)).toBe("CREA DDF");
  });

  it("names TRREB for a sold home, on its card too", () => {
    const url = "https://www.realtor.ca/real-estate/30613340/some-home";
    expect(listingDataSource("30613340", "mls", null, null, true)).toBe("TRREB (PropTx)");
    expect(mapPropertySummary(row({ standard_status: "Closed", listing_url: url })).realtorUrl).toBeNull();
    expect(mapPropertySummary(row({ standard_status: "Active", listing_url: url })).realtorUrl).toBe(url);
  });
});

describe("statusLabel", () => {
  it("labels rentals For Rent / Leased, sales For Sale / Sold", () => {
    expect(statusLabel("active", true)).toBe("For Rent");
    expect(statusLabel("sold", true)).toBe("Leased");
    expect(statusLabel("active")).toBe("For Sale");
    expect(statusLabel("sold")).toBe("Sold");
  });
});

describe("board status (TRREB MlsStatus)", () => {
  it("adds the board status to an on-market listing", async () => {
    const { statusLabel } = await import("@/lib/api/mappers");
    expect(statusLabel("active", false, "Price Change")).toBe("For Sale · Price Change");
    expect(statusLabel("active", true, "New")).toBe("For Rent · New");
    expect(statusLabel("active", false, "Extension")).toBe("For Sale · Extension");
    expect(statusLabel("active", false, "Deal Fell Through")).toBe("For Sale · Deal Fell Through");
  });

  it("shows a conditional deal on its own", async () => {
    const { statusLabel } = await import("@/lib/api/mappers");
    expect(statusLabel("active", false, "Sold Conditional")).toBe("Sold Conditional");
    expect(statusLabel("active", false, "sold conditional escape")).toBe("Sold Conditional (Escape Clause)");
    expect(statusLabel("active", true, "Leased Conditional")).toBe("Leased Conditional");
  });

  it("ignores 'not', unknown values, and off-market rows", async () => {
    const { statusLabel } = await import("@/lib/api/mappers");
    expect(statusLabel("active", false, "not")).toBe("For Sale");
    expect(statusLabel("active", false, "Expired")).toBe("For Sale");
    expect(statusLabel("active", false, null)).toBe("For Sale");
    expect(statusLabel("sold", false, "Sold Conditional")).toBe("Sold");
  });
});

describe("rental property type", () => {
  const rental = (extra: object) =>
    mapPropertySummary({
      listing_key: "K1",
      list_price: null,
      lease_amount: "2500",
      txn_type: "rent",
      property_sub_type: "Multi-family",
      ...extra,
    } as Parameters<typeof mapPropertySummary>[0]);

  it("shows the home's type, never the word Rental", () => {
    expect(rental({ structure_type: "Duplex", board_property_type: "Duplex" }).type).toBe("Duplex");
    expect(rental({ structure_type: "Triplex" }).type).toBe("Multi-family");
    expect(rental({ property_sub_type: "Office" }).type).toBe("Office");
    expect(rental({ property_sub_type: "Condo Apartment" })).toMatchObject({ type: "Condo", uiType: "Condo", isLease: true });
  });
});
