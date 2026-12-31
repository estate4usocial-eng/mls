/**
 * Address suggestions for homes that are not in our listings.
 *
 * The backend's autocomplete only knows addresses that were listed at some
 * point, and most owners' homes never were. Photon (OpenStreetMap data, built
 * for search-as-you-type) supplies the rest: street address, city, postal
 * code and coordinates, which is all the comparable-sales model needs besides
 * what the owner types in. Server only: called by /api/valuation/autocomplete.
 */

import { TOWN_PARENT } from "@/lib/constants/areas";
import { matchKnownCity } from "@/lib/constants/cities";
import type { AddressSuggestion } from "@/lib/api/valuation";

const PHOTON_URL = "https://photon.komoot.io/api/";
/** Ontario: min lon, min lat, max lon, max lat. Sold records cover Ontario only. */
const ONTARIO_BOX = "-95.5,41.5,-74,57";
const TIMEOUT_MS = 4_000;
const MAX_RESULTS = 5;
const MIN_CHARS = 4;

/**
 * Towns OpenStreetMap names as the city, under the municipality the MLS® feed
 * files them in. Sold comparables are looked up by municipality.
 */
const MUNICIPALITY: Readonly<Record<string, string>> = {
  keswick: "Georgina",
  sutton: "Georgina",
  "jackson's point": "Georgina",
  "mount albert": "East Gwillimbury",
  "holland landing": "East Gwillimbury",
  sharon: "East Gwillimbury",
  queensville: "East Gwillimbury",
  nobleton: "King",
  "king city": "King",
  schomberg: "King",
  courtice: "Clarington",
  bowmanville: "Clarington",
  newcastle: "Clarington",
  orono: "Clarington",
  "port perry": "Scugog",
  georgetown: "Halton Hills",
  acton: "Halton Hills",
  alliston: "New Tecumseth",
  beeton: "New Tecumseth",
  tottenham: "New Tecumseth",
  cookstown: "Innisfil",
  alcona: "Innisfil",
  woodbridge: "Vaughan",
  maple: "Vaughan",
  kleinburg: "Vaughan",
  unionville: "Markham",
  beaverton: "Brock",
  cannington: "Brock",
  sunderland: "Brock",
  "north york": "Toronto",
  scarborough: "Toronto",
  etobicoke: "Toronto",
  "east york": "Toronto",
};

/** What the map says about the building, when it is specific enough to prefill. */
const BUILDING_TYPES: Readonly<Record<string, string>> = {
  detached: "Detached",
  semidetached_house: "Semi-Detached",
  apartments: "Condo Apartment",
};

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    type?: string;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    city?: string;
    district?: string;
    county?: string;
    state?: string;
    postcode?: string;
  };
}

/** "1203 - 100 Harbour St", "100 Harbour St Unit 1203", "#1203 100 Harbour St". */
export function splitUnit(text: string): { unit: string | null; address: string } {
  const clean = text.replace(/\s+/g, " ").trim();
  const labelled = /(?:\bunit\b|\bapt\b\.?|\bapartment\b|\bsuite\b|\bste\b\.?|#)\s*#?\s*([a-z]{0,3}\d+[a-z]?)\b/i.exec(clean);
  if (labelled) {
    const rest = `${clean.slice(0, labelled.index)} ${clean.slice(labelled.index + labelled[0].length)}`
      .replace(/\s+/g, " ")
      .replace(/\s+,/g, ",")
      .replace(/^[\s,-]+|[\s,-]+$/g, "")
      .replace(/,\s*,/g, ",");
    return { unit: labelled[1].toUpperCase(), address: rest };
  }
  const leading =
    /^([a-z]{0,3}\d+[a-z]?)\s*[-–]\s*(\d+[a-z]?\s+.+)$/i.exec(clean) ??
    // Two numbers in a row, unless the second names the road ("9999 5 Sideroad").
    /^(\d+)\s+(\d+\s+(?!side\s?r|line|con|hwy|highway)[a-z].*)$/i.exec(clean);
  if (leading) return { unit: leading[1].toUpperCase(), address: leading[2] };
  return { unit: null, address: clean };
}

const SHORT: Readonly<Record<string, string>> = {
  street: "st", avenue: "ave", road: "rd", drive: "dr", crescent: "cres", court: "crt", ct: "crt",
  boulevard: "blvd", place: "pl", circle: "cir", trail: "trl", lane: "ln", parkway: "pkwy",
  terrace: "terr", square: "sq", heights: "hts", gardens: "gdns", grove: "grv", gate: "gt",
  highway: "hwy", north: "n", south: "s", east: "e", west: "w",
};

const words = (text: string) =>
  (text.toLowerCase().replace(/['’.]/g, "").match(/[a-z0-9]+/g) ?? []).map((word) => SHORT[word] ?? word);

/** "84 Dorset Drive" and "84 DORSET DR" are the same home. */
function homeKey(address: string): string {
  const { unit, address: rest } = splitUnit(address);
  return `${unit ?? ""}|${words(rest.split(",")[0]).join(" ")}`;
}

const municipalityOf = (town: string): string => {
  const key = town.trim().toLowerCase();
  return MUNICIPALITY[key] ?? TOWN_PARENT[key] ?? matchKnownCity(town) ?? town.trim();
};

/** Photon's answer as suggestions, for the text the visitor typed. */
export function mapPhotonAddresses(features: PhotonFeature[], typed: string): AddressSuggestion[] {
  const { unit, address } = splitUnit(typed);
  const number = /^(\d+[a-z]?)\b/i.exec(address)?.[1]?.toUpperCase() ?? null;
  if (!number) return [];
  const typedWords = words(address).slice(1).filter((word) => word.length >= 3);

  const build = (feature: PhotonFeature, house: string, street: string, exact: boolean): AddressSuggestion | null => {
    const place = feature.properties ?? {};
    const [longitude, latitude] = feature.geometry?.coordinates ?? [];
    const town = place.city ?? place.district;
    if (place.state !== "Ontario" || !town || latitude === undefined || longitude === undefined) return null;
    const city = municipalityOf(town);
    // A street's pin is somewhere along it: only its postal area is certain.
    const postalCode = (exact ? place.postcode : place.postcode?.slice(0, 3)) ?? "";
    const line = `${unit ? `${unit} - ` : ""}${house} ${street}`;
    return {
      label: [line, city, postalCode].filter(Boolean).join(", "),
      listingKey: null,
      latitude,
      longitude,
      fsa: postalCode.slice(0, 3) || null,
      place: {
        address: line,
        city,
        postalCode,
        propertySubType: unit
          ? "Condo Apartment"
          : exact && place.osm_key === "building"
            ? (BUILDING_TYPES[place.osm_value ?? ""] ?? "")
            : "",
        exact,
      },
    };
  };

  const houses: AddressSuggestion[] = [];
  const streets: AddressSuggestion[] = [];
  for (const feature of features) {
    const place = feature.properties ?? {};
    if (place.housenumber && place.street) {
      if (!place.housenumber.toUpperCase().startsWith(number)) continue;
      const row = build(feature, place.housenumber, place.street, true);
      if (row) houses.push(row);
    } else if (place.type === "street" && place.name) {
      // The map knows the street but not this house (new builds, gaps in the
      // data): keep the number the owner typed.
      const name = words(place.name);
      if (typedWords.length === 0 || !name.some((word) => word.startsWith(typedWords[0]))) continue;
      const row = build(feature, number, place.name, false);
      if (row) streets.push(row);
    }
  }
  const seen = new Set<string>();
  return [...houses, ...streets]
    .filter((row) => {
      const key = `${homeKey(row.place!.address)}|${row.place!.city}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_RESULTS);
}

/** Ontario addresses matching what was typed. Throws when the service fails. */
export async function searchOntarioAddresses(typed: string): Promise<AddressSuggestion[]> {
  const { address } = splitUnit(typed);
  // A home has a number and a street; anything less is not worth a request.
  if (address.length < MIN_CHARS || !/^\d+[a-z]?\s+\S/i.test(address)) return [];
  const params = new URLSearchParams({ q: address, limit: "10", lang: "en", lat: "43.7", lon: "-79.4", bbox: ONTARIO_BOX });
  params.append("layer", "house");
  params.append("layer", "street");
  const response = await fetch(`${PHOTON_URL}?${params}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    next: { revalidate: 86_400 },
  });
  if (!response.ok) throw new Error(`Address search answered ${response.status}`);
  const data = (await response.json()) as { features?: PhotonFeature[] };
  return mapPhotonAddresses(data.features ?? [], typed);
}

/** Our own listings first (their details are on record), then homes we don't have. */
export function mergeSuggestions(
  listings: AddressSuggestion[],
  places: AddressSuggestion[],
): AddressSuggestion[] {
  const listed = listings.map((row) => ({ key: homeKey(row.label), label: row.label.toLowerCase() }));
  const fresh = places.filter((row) => {
    const key = homeKey(row.place?.address ?? row.label);
    const city = (row.place?.city ?? "").toLowerCase();
    return !listed.some((entry) => entry.key === key && entry.label.includes(city));
  });
  // Room for both: a long list of near matches must not bury the owner's home.
  return [...listings.slice(0, fresh.length > 0 ? 6 : 10), ...fresh];
}
