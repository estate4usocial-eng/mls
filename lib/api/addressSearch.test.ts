import { describe, expect, it } from "vitest";
import { mapPhotonAddresses, mergeSuggestions, splitUnit } from "@/lib/api/addressSearch";
import { subjectFromPlace, type AddressSuggestion } from "@/lib/api/valuation";

type Feature = Parameters<typeof mapPhotonAddresses>[0][number];
const at = (properties: Feature["properties"]): Feature => ({
  geometry: { coordinates: [-79.7, 43.7] },
  properties: { state: "Ontario", ...properties },
});
const house = (housenumber: string, street: string, city: string, extra = {}) =>
  at({ type: "house", housenumber, street, city, postcode: "L6T 2Y9", ...extra });

describe("splitUnit", () => {
  it.each([
    ["1203 - 100 Harbour St, Toronto", "1203", "100 Harbour St, Toronto"],
    ["1203-100 Harbour St", "1203", "100 Harbour St"],
    ["100 Harbour St Unit 1203, Toronto", "1203", "100 Harbour St, Toronto"],
    ["#1203 100 Harbour St", "1203", "100 Harbour St"],
    ["1203 100 harbour street", "1203", "100 harbour street"],
    ["84 Dorset Drive", null, "84 Dorset Drive"],
    ["15 16th Avenue", null, "15 16th Avenue"],
    ["9999 5 Sideroad", null, "9999 5 Sideroad"],
  ])("%s", (typed, unit, address) => {
    expect(splitUnit(typed)).toEqual({ unit, address });
  });
});

describe("mapPhotonAddresses", () => {
  it("returns the address with city, postal code and pin", () => {
    const [row] = mapPhotonAddresses([house("84", "Dorset Drive", "Brampton")], "84 dorset dr");
    expect(row).toMatchObject({
      label: "84 Dorset Drive, Brampton, L6T 2Y9",
      listingKey: null,
      latitude: 43.7,
      longitude: -79.7,
      place: { address: "84 Dorset Drive", city: "Brampton", exact: true },
    });
    expect(subjectFromPlace(row)).toMatchObject({ address: "84 Dorset Drive", city: "Brampton", bedroomsTotal: null });
  });

  it("drops other provinces and other house numbers", () => {
    const rows = mapPhotonAddresses(
      [house("84", "Dorset Drive", "Tonawanda", { state: "New York" }), house("222", "King Street", "Ajax")],
      "84 dorset",
    );
    expect(rows).toEqual([]);
  });

  it("keeps the typed number when only the street is mapped", () => {
    const street = at({ type: "street", name: "Dorset Drive", city: "Brampton", postcode: "L6T 1H0" });
    const rows = mapPhotonAddresses([street, street], "9999 Dorset Drive Brampton");
    expect(rows).toHaveLength(1);
    expect(rows[0].place).toMatchObject({ address: "9999 Dorset Drive", postalCode: "L6T", exact: false });
  });

  it("files a town under its MLS municipality and carries the unit", () => {
    expect(mapPhotonAddresses([house("15", "The Queensway", "Keswick")], "15 the queensway")[0].place?.city).toBe("Georgina");
    expect(mapPhotonAddresses([house("100", "Harbour Street", "Toronto")], "1203 - 100 harbour st")[0].place).toMatchObject({
      address: "1203 - 100 Harbour Street",
      propertySubType: "Condo Apartment",
    });
  });
});

describe("mergeSuggestions", () => {
  const listing = (label: string): AddressSuggestion => ({ label, listingKey: "W1", latitude: null, longitude: null, fsa: null });
  const [dorset] = mapPhotonAddresses([house("84", "Dorset Drive", "Brampton")], "84 dorset");

  it("shows a listed home once, and keeps homes we don't have", () => {
    const listed = listing("84 DORSET DR, Brampton, ON L6T 2Y9, Brampton");
    expect(mergeSuggestions([listed], [dorset])).toEqual([listed]);
    expect(mergeSuggestions([listing("84 Dorset Drive, Barrie")], [dorset])).toHaveLength(2);
    expect(mergeSuggestions([], [dorset])).toEqual([dorset]);
  });
});
