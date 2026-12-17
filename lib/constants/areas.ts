/**
 * Search areas: Ontario regions, so one choice searches several cities at once.
 * Each region lists its site communities (lib/constants/communities.ts; every
 * one of the 86 is in exactly one area, areas.test.ts checks that) and then
 * the other municipalities the listing feeds use (`more`).
 *
 * `?area=peel` searches its cities; the API receives them as `city=A,B,C`,
 * which the backend ORs together (the same match each city gets on its own).
 */
export interface SearchArea {
  key: string;
  label: string;
  /** The region's site communities (each of the 86 is in exactly one area). */
  cities: readonly string[];
  /**
   * Other municipalities in the region, as the listing feeds spell them. They
   * have no community page or boundary, but a region search covers them and
   * the city picker groups them under the region.
   */
  more?: readonly string[];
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
    more: ["Georgina Islands"],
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
    more: ["Freelton"],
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
    more: ["Lincoln", "West Lincoln", "Wainfleet", "Smithville"],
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
    more: ["Tiny", "Oro-Medonte", "Clearview", "Midland", "Severn", "Springwater", "Ramara", "Tay", "Penetanguishene"],
  },
  {
    key: "dufferin-wellington",
    label: "Dufferin & Wellington",
    cities: ["Orangeville", "Shelburne", "Mono", "Amaranth", "Guelph", "Centre Wellington", "Erin", "Puslinch"],
    more: [
      "Wellington North",
      "Minto",
      "Guelph/Eramosa",
      "Mulmur",
      "Melancthon",
      "East Luther Grand Valley",
      "East Garafraxa",
      "Mapleton",
      "Drayton",
      "Fergus",
      "Arthur",
      "Palmerston",
    ],
  },
  {
    key: "waterloo",
    label: "Waterloo Region",
    cities: ["Kitchener", "Waterloo", "Cambridge", "Woolwich"],
    more: ["Wilmot", "Wellesley", "North Dumfries", "Ayr", "Elmira", "New Hamburg", "Baden"],
  },
  {
    key: "brant-haldimand",
    label: "Brant, Haldimand & Norfolk",
    cities: ["Brantford", "Brant", "Paris", "Haldimand", "Caledonia"],
    more: [
      "Norfolk",
      "Simcoe",
      "Port Dover",
      "Delhi",
      "Dunnville",
      "Waterford",
      "Port Rowan",
      "Jarvis",
      "Hagersville",
      "Turkey Point",
      "St. Williams",
      "Burford",
      "Scotland",
      "Cayuga",
      "Selkirk",
      "Long Point",
      "Nanticoke",
      "York",
      "Stromness",
    ],
  },
  {
    key: "southwest",
    label: "London, Oxford & Perth",
    cities: ["London", "Woodstock", "Tillsonburg", "Stratford"],
    more: [
      "St. Thomas",
      "Strathroy-Caradoc",
      "Middlesex Centre",
      "Thames Centre",
      "Central Elgin",
      "Ingersoll",
      "North Middlesex",
      "Norwich",
      "Southwold",
      "Lucan Biddulph",
      "Southwest Middlesex",
      "St. Marys",
      "Aylmer",
      "Zorra",
      "Bayham",
      "West Elgin",
      "East Zorra-Tavistock",
      "Malahide",
      "Dutton/Dunwich",
      "South-West Oxford",
      "Blandford-Blenheim",
      "Plattsville",
      "Adelaide Metcalfe",
      "Princeton",
      "Rodney",
      "North Perth",
      "West Perth",
      "Perth East",
      "Perth South",
      "Listowel",
      "Milverton",
      "Mitchell",
    ],
  },
  {
    key: "windsor-sarnia",
    label: "Windsor, Chatham & Sarnia",
    cities: ["Windsor", "Chatham-Kent"],
    more: [
      "LaSalle",
      "Chatham",
      "Sarnia",
      "Amherstburg",
      "Lakeshore",
      "Kingsville",
      "Leamington",
      "Tecumseh",
      "Lambton Shores",
      "Plympton-Wyoming",
      "Essex",
      "Harrow",
      "St Clair",
      "St. Clair",
      "Blenheim",
      "McGregor",
      "Belle River",
      "Wallaceburg",
      "Petrolia",
      "Tilbury",
      "Ridgetown",
      "Dresden",
      "Brooke-Alvinston",
      "Wheatley",
      "Newbury",
      "Point Edward",
      "Dawn-Euphemia",
      "Warwick",
      "Cottam",
      "Merlin",
      "Pelee Island",
      "Bothwell",
      "Colchester",
      "Lighthouse Cove",
      "Thamesville",
      "Erieau",
      "Cedar Springs",
      "Stoney Point",
      "Comber",
      "Morpeth",
      "Port Lambton",
      "Ruthven",
    ],
  },
  {
    key: "grey-bruce-huron",
    label: "Grey, Bruce & Huron",
    cities: ["Owen Sound"],
    more: [
      "Blue Mountains",
      "Meaford",
      "Northern Bruce Peninsula",
      "Saugeen Shores",
      "South Bruce Peninsula",
      "Grey Highlands",
      "Georgian Bluffs",
      "West Grey",
      "Kincardine",
      "Southgate",
      "Brockton",
      "Huron-Kinloss",
      "Chatsworth",
      "Hanover",
      "Arran-Elderslie",
      "South Bruce",
      "Mildmay",
      "Bluewater",
      "South Huron",
      "Central Huron",
      "Ashfield-Colborne-Wawanosh",
      "Goderich",
      "Huron East",
      "North Huron",
      "Howick",
      "Morris Turnberry",
    ],
  },
  {
    key: "cottage-country",
    label: "Muskoka, Kawarthas & Northumberland",
    cities: ["Huntsville", "Bracebridge", "Kawartha Lakes", "Peterborough", "Port Hope"],
    more: [
      "Gravenhurst",
      "Lake of Bays",
      "Muskoka Lakes",
      "Georgian Bay",
      "Dysart et al",
      "Minden Hills",
      "Highlands East",
      "Algonquin Highlands",
      "Trent Lakes",
      "Selwyn",
      "Cavan Monaghan",
      "Otonabee-South Monaghan",
      "North Kawartha",
      "Douro-Dummer",
      "Asphodel-Norwood",
      "Curve Lake First Nation 35",
      "Cobourg",
      "Trent Hills",
      "Brighton",
      "Cramahe",
      "Alnwick/Haldimand",
      "Hamilton Township",
      "Seguin",
      "Parry Sound",
      "Parry Sound Remote Area",
      "McDougall",
      "McKellar",
      "Magnetawan",
      "Whitestone",
      "Carling",
      "The Archipelago",
      "Armour",
      "Perry",
      "Burk's Falls",
      "Kearney",
      "Ryerson",
      "South River",
      "Sundridge",
      "Strong",
      "Machar",
      "Joly",
      "South Algonquin",
    ],
  },
  {
    key: "quinte",
    label: "Quinte & Prince Edward",
    cities: [],
    more: [
      "Prince Edward County",
      "Quinte West",
      "Belleville",
      "Greater Napanee",
      "Loyalist",
      "Stone Mills",
      "Tweed",
      "Marmora and Lake",
      "Havelock-Belmont-Methuen",
      "Addington Highlands",
      "Hastings Highlands",
      "Bancroft",
      "Centre Hastings",
      "Stirling-Rawdon",
      "Madoc",
      "Tyendinaga",
      "Deseronto",
      "Wollaston",
      "Tudor and Cashel",
      "Faraday",
      "Limerick",
      "Carlow/Mayo",
    ],
  },
  {
    key: "eastern",
    label: "Ottawa & Eastern Ontario",
    cities: ["Ottawa", "Kingston", "Brockville", "Cornwall"],
    more: [
      "Ottawa Centre",
      "Clarence-Rockland",
      "Russell",
      "The Nation",
      "Casselman",
      "Alfred and Plantagenet",
      "Hawkesbury",
      "East Hawkesbury",
      "Champlain",
      "North Glengarry",
      "South Glengarry",
      "North Stormont",
      "South Stormont",
      "North Dundas",
      "South Dundas",
      "North Grenville",
      "Augusta",
      "Edwardsburgh/Cardinal",
      "Prescott",
      "Merrickville-Wolford",
      "Elizabethtown-Kitley",
      "Front of Yonge",
      "Athens",
      "Leeds and the Thousand Islands",
      "Front of Leeds & Seeleys Bay",
      "Gananoque",
      "Westport",
      "Rideau Lakes",
      "Lansdowne Village",
      "Frontenac",
      "Frontenac Islands",
      "South Frontenac",
      "Central Frontenac",
      "North Frontenac",
      "Carleton Place",
      "Mississippi Mills",
      "Beckwith",
      "Lanark Highlands",
      "Drummond/North Elmsley",
      "Montague",
      "Smiths Falls",
      "Perth",
      "Tay Valley",
      "Arnprior",
      "McNab/Braeside",
      "Renfrew",
      "Horton",
      "Admaston/Bromley",
      "Bonnechere Valley",
      "Greater Madawaska",
      "Whitewater Region",
      "Laurentian Valley",
      "Pembroke",
      "Petawawa",
      "Laurentian Hills",
      "Deep River",
      "North Algona Wilberforce",
      "Killaloe, Hagarty and Richards",
      "Brudenell, Lyndoch and Raglan",
      "Madawaska Valley",
      "Head, Clara and Maria",
    ],
  },
  {
    key: "northern",
    label: "Northern Ontario",
    cities: [],
    more: [
      "Greater Sudbury",
      "Sudbury",
      "Sudbury Remote Area",
      "Chelmsford",
      "Hanmer",
      "Val Caron",
      "Garson",
      "Lively",
      "Azilda",
      "Capreol",
      "Coniston",
      "Wahnapitae",
      "Levack",
      "Onaping",
      "Skead",
      "Walford",
      "Hagar",
      "Markstay-Warren",
      "Markstay",
      "Warren",
      "St. Charles",
      "Noelville",
      "French River",
      "Killarney",
      "Whitefish",
      "Espanola",
      "Massey",
      "Webbwood",
      "Nairn Centre",
      "Spanish",
      "Sables-Spanish Rivers",
      "Gogama",
      "North Bay",
      "West Nipissing",
      "Sturgeon Falls",
      "Verner",
      "Callander",
      "Bonfield",
      "East Ferris",
      "Nipissing",
      "Powassan",
      "Chisholm",
      "Mattawa",
      "Mattawan",
      "Papineau-Cameron",
      "Calvin",
      "Temagami",
      "Sault Ste. Marie",
      "Sault Ste Marie",
      "Goulais River",
      "Batchawana",
      "Prince Township",
      "Echo Bay",
      "St. Joseph Island",
      "Hilton Beach",
      "Hilton",
      "Desbarats",
      "Bruce Mines",
      "Plummer Additional",
      "Thessalon",
      "Iron Bridge",
      "Blind River",
      "Algoma Mills",
      "Elliot Lake",
      "Huron Shores",
      "Wawa",
      "White River",
      "Chapleau",
      "Missanabie",
      "Dowling",
      "Little Current",
      "Gore Bay",
      "Gore Bay, Manitoulin Island",
      "Mindemoya",
      "Mindemoya, Manitoulin Island",
      "Kagawong",
      "Kagawong, Manitoulin Island",
      "Assiginack",
      "Assiginack, Manitoulin Island",
      "Manitowaning",
      "Sheguiandah",
      "Tehkummah",
      "South Bay Mouth",
      "Evansville",
      "Timmins",
      "Kapuskasing",
      "Cochrane",
      "Hearst",
      "Iroquois Falls",
      "Smooth Rock Falls",
      "Black River-Matheson",
      "Mattice-Val Cote",
      "Temiskaming Shores",
      "Timiskaming",
      "Kirkland Lake",
      "Englehart",
      "Larder Lake",
      "Cobalt",
      "Coleman",
      "McMurrich/Monteith",
      "Thunder Bay",
      "Thunder Bay North",
      "Thunder Bay South",
      "Thunder Bay Remote Area",
      "Shuniah",
      "Neebing",
      "Dorion",
      "Red Rock",
      "Nipigon",
      "Greenstone",
      "Terrace Bay",
      "Schreiber",
      "Marathon",
      "Manitouwadge",
      "Armstrong",
      "Kenora",
      "Kenora Remote Area",
      "Dryden",
      "Sioux Lookout",
      "Red Lake",
      "Ear Falls",
      "Machin",
      "Sioux Narrows-Nestor Falls",
      "Lake of the Woods",
      "Fort Frances",
      "Emo",
      "Rainy River",
      "Rainy River Remote Area",
      "Atikokan",
      "Alban",
      "Unorganized Townships",
    ],
  },
];

/** Every city a region search covers: its communities, then the rest. */
export function regionCities(area: SearchArea): string[] {
  return [...area.cities, ...(area.more ?? [])];
}

const BY_KEY = new Map(SEARCH_AREAS.map((area) => [area.key, area]));
const AREA_OF_CITY = new Map(
  SEARCH_AREAS.flatMap((area) => regionCities(area).map((city) => [city.toLowerCase(), area] as const)),
);

export function areaByKey(key: string | null | undefined): SearchArea | null {
  return (key && BY_KEY.get(key.trim().toLowerCase())) || null;
}

/** The region a city belongs to (case-insensitive), if it is mapped to one. */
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
  const area = areaByKey(query.area);
  return area ? regionCities(area) : [];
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
