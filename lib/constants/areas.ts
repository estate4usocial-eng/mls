/**
 * Search areas: groups of the site's 86 communities (lib/constants/communities.ts)
 * by region, so one choice searches several communities at once. Every
 * community is in exactly one area (areas.test.ts checks that).
 *
 * `?area=peel` searches its cities; the API receives them as `city=A,B,C`,
 * which the backend ORs together (the same match each city gets on its own).
 */
export interface SearchArea {
  key: string;
  label: string;
  cities: readonly string[];
}

export const SEARCH_AREAS: readonly SearchArea[] = [
  { key: "toronto", label: "Toronto", cities: ["Toronto"] },
  { key: "peel", label: "Peel Region", cities: ["Mississauga", "Brampton", "Caledon", "Bolton"] },
  {
    key: "york",
    label: "York Region",
    cities: [
      "Vaughan",
      "Markham",
      "Richmond Hill",
      "Newmarket",
      "Aurora",
      "King",
      "Whitchurch-Stouffville",
      "East Gwillimbury",
      "Georgina",
    ],
  },
  {
    key: "durham",
    label: "Durham Region",
    cities: ["Pickering", "Ajax", "Whitby", "Oshawa", "Clarington", "Uxbridge", "Scugog", "Brock"],
  },
  { key: "halton", label: "Halton Region", cities: ["Oakville", "Burlington", "Milton", "Halton Hills"] },
  {
    key: "hamilton",
    label: "Hamilton",
    cities: ["Hamilton", "Stoney Creek", "Ancaster", "Dundas", "Flamborough", "Waterdown", "Binbrook", "Mount Hope"],
  },
  {
    key: "niagara",
    label: "Niagara",
    cities: [
      "St. Catharines",
      "Niagara Falls",
      "Welland",
      "Grimsby",
      "Beamsville",
      "Niagara-on-the-Lake",
      "Thorold",
      "Pelham",
      "Fort Erie",
      "Port Colborne",
    ],
  },
  {
    key: "simcoe",
    label: "Simcoe County",
    cities: [
      "Barrie",
      "Innisfil",
      "Bradford West Gwillimbury",
      "New Tecumseth",
      "Essa",
      "Adjala-Tosorontio",
      "Orillia",
      "Wasaga Beach",
      "Collingwood",
    ],
  },
  {
    key: "dufferin-wellington",
    label: "Dufferin & Wellington",
    cities: ["Orangeville", "Shelburne", "Mono", "Amaranth", "Guelph", "Centre Wellington", "Erin", "Puslinch"],
  },
  { key: "waterloo", label: "Waterloo Region", cities: ["Kitchener", "Waterloo", "Cambridge", "Woolwich"] },
  {
    key: "brant-haldimand",
    label: "Brant & Haldimand",
    cities: ["Brantford", "Brant", "Paris", "Haldimand", "Caledonia"],
  },
  {
    key: "southwest",
    label: "Southwestern Ontario",
    cities: ["London", "Woodstock", "Tillsonburg", "Stratford", "Chatham-Kent", "Windsor"],
  },
  {
    key: "cottage-country",
    label: "Muskoka, Grey & Kawarthas",
    cities: ["Huntsville", "Bracebridge", "Owen Sound", "Kawartha Lakes", "Peterborough", "Port Hope"],
  },
  { key: "eastern", label: "Eastern Ontario", cities: ["Ottawa", "Kingston", "Brockville", "Cornwall"] },
];

const BY_KEY = new Map(SEARCH_AREAS.map((area) => [area.key, area]));
const AREA_OF_CITY = new Map(
  SEARCH_AREAS.flatMap((area) => area.cities.map((city) => [city.toLowerCase(), area] as const)),
);

export function areaByKey(key: string | null | undefined): SearchArea | null {
  return (key && BY_KEY.get(key.trim().toLowerCase())) || null;
}

/** The area a community belongs to (case-insensitive), if it is one of the 86. */
export function areaOfCity(city: string | null | undefined): SearchArea | null {
  return (city && AREA_OF_CITY.get(city.trim().toLowerCase())) || null;
}

/**
 * The `city` filter holds one city or several, comma-separated
 * ("Mississauga,Brampton"). Trimmed, blanks dropped, case-insensitive dupes
 * removed, first spelling kept.
 */
export function splitCities(value: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of (value ?? "").split(",")) {
    const name = part.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}

/** The `city` filter value for a list of cities ("" for none). */
export function joinCities(cities: readonly string[]): string {
  return splitCities(cities.join(",")).join(",");
}

/** "Mississauga", "Mississauga and Brampton", "Mississauga, Brampton +2". */
export function citiesLabel(cities: readonly string[], max = 2): string {
  if (cities.length <= 1) return cities[0] ?? "";
  if (cities.length === 2) return `${cities[0]} and ${cities[1]}`;
  return `${cities.slice(0, max).join(", ")} +${cities.length - max}`;
}

/**
 * The cities a search covers: the chosen cities, else the region's cities.
 * Chosen cities narrow the region (the panel only offers the region's own).
 */
export function citiesForSearch(query: { city?: string; area?: string }): string[] {
  const chosen = splitCities(query.city);
  if (chosen.length) return chosen;
  return [...(areaByKey(query.area)?.cities ?? [])];
}

/** The `city` API param for a query: the chosen or region's cities, comma-joined. */
export function cityParamFor(query: { city?: string; area?: string }): string | undefined {
  const cities = citiesForSearch(query);
  return cities.length ? cities.join(",") : undefined;
}

/** Boundary file slug, as scripts/build-boundaries.py names them. */
export function boundarySlug(city: string): string {
  return city
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}


/**
 * Towns the backend counts inside a parent city (mls/services/query_helpers.py
 * TOWNS_WITHIN_CITIES): Bolton's homes are also Caledon's. An area total skips
 * them when the parent is in the same area, so nothing is counted twice.
 */
export const TOWN_PARENT: Readonly<Record<string, string>> = {
  bolton: "Caledon",
  "stoney creek": "Hamilton",
  ancaster: "Hamilton",
  dundas: "Hamilton",
  flamborough: "Hamilton",
  waterdown: "Hamilton",
  binbrook: "Hamilton",
  "mount hope": "Hamilton",
  caledonia: "Haldimand",
  paris: "Brant",
};

/** The area's cities to add up for a total: towns whose parent is also listed drop out. */
export function citiesToTotal(cities: readonly string[]): string[] {
  const listed = new Set(cities.map((city) => city.toLowerCase()));
  return cities.filter((city) => {
    const parent = TOWN_PARENT[city.toLowerCase()];
    return !parent || !listed.has(parent.toLowerCase());
  });
}
