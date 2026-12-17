import { SEARCH_AREAS } from "@/lib/constants/areas";
import { SITE_COMMUNITIES } from "@/lib/constants/communities";

/**
 * Cities the site browses by, in the product owner's order (the first eight
 * are the reference design's). Shared by /communities and the HTML sitemap so
 * the two never list different cities. The bulk stats endpoint caps a request
 * at 20 cities.
 */
export const COMMUNITY_CITIES = [
  "Toronto",
  "Mississauga",
  "Vaughan",
  "Oakville",
  "Markham",
  "Milton",
  "Brampton",
  "Pickering",
  "Burlington",
  "Hamilton",
  "Richmond Hill",
  "Ajax",
] as const;

/** Extra GTA names the search bar should treat as a city filter, not free text. */
const EXTRA_SEARCH_CITIES = [
  "Whitby",
  "Oshawa",
  "Newmarket",
  "Aurora",
  "King City",
  "Caledon",
  "Halton Hills",
  "Georgina",
] as const;

/**
 * Region towns that are also everyday words or surnames ("York", "Warren"):
 * typed alone they are more likely a street, a name or York Region than the
 * small township, so they stay free text.
 */
const AMBIGUOUS_TOWNS = new Set([
  "york",
  "hilton",
  "perry",
  "strong",
  "warren",
  "calvin",
  "dawson",
  "armstrong",
  "joly",
  "spanish",
  "machar",
  "coleman",
  "horton",
  "hagar",
  "comber",
  "walford",
  "merlin",
  "scotland",
  "unorganized townships",
]);

// Every city the site covers: the client's 86 and every town mapped to a
// region (lib/constants/areas.ts), so "Belleville" or "Sault Ste. Marie"
// typed in a search box becomes a city filter just like "Brampton" does.
const KNOWN_SEARCH_CITIES: readonly string[] = [
  ...new Set<string>([
    ...COMMUNITY_CITIES,
    ...EXTRA_SEARCH_CITIES,
    ...SITE_COMMUNITIES,
    ...SEARCH_AREAS.flatMap((area) => area.more ?? []).filter((town) => !AMBIGUOUS_TOWNS.has(town.toLowerCase())),
  ]),
];

/** Other ways people type a covered city. Keys are normalized (see below). */
const CITY_ALIASES: Readonly<Record<string, string>> = {
  stouffville: "Whitchurch-Stouffville",
  "whitchurch stouffville": "Whitchurch-Stouffville",
  "st catharines": "St. Catharines",
  "saint catharines": "St. Catharines",
  "niagara on the lake": "Niagara-on-the-Lake",
  notl: "Niagara-on-the-Lake",
  "chatham kent": "Chatham-Kent",
  chatham: "Chatham-Kent",
  bradford: "Bradford West Gwillimbury",
  "adjala tosorontio": "Adjala-Tosorontio",
  "kawartha lakes": "Kawartha Lakes",
  lindsay: "Kawartha Lakes",
  kanata: "Ottawa",
  "richmond hill": "Richmond Hill",
};

/** Lower case, ".", "-" and "/" read as spaces, apostrophes dropped, one space between words. */
function normalizeCityTerm(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[.\-/]/g, " ")
    .replace(/,?\s*(on|ontario|canada)$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

// When the feeds spell a town two ways ("Sault Ste. Marie" / "Sault Ste Marie"),
// the first listed, the more common one, wins; aliases win over both.
const CITY_BY_TERM: ReadonlyMap<string, string> = new Map([
  ...[...KNOWN_SEARCH_CITIES].reverse().map((city) => [normalizeCityTerm(city), city] as const),
  ...Object.entries(CITY_ALIASES),
]);

/**
 * City match for the search boxes ("brampton" → "Brampton", "ottawa, on" →
 * "Ottawa", "st catharines" → "St. Catharines"). Returns null when the term
 * is not a city the site covers, so addresses and keywords stay free text.
 */
export function matchKnownCity(term: string): string | null {
  const normalized = normalizeCityTerm(term);
  if (!normalized) return null;
  return CITY_BY_TERM.get(normalized) ?? null;
}

/**
 * The covered city in a geocoder label: "Ottawa, ON, Canada" → "Ottawa";
 * "12 Main St, Kingston, ON" → "Kingston". Each comma part is tried, so a
 * street name that happens to contain a city ("Brampton Rd") does not count.
 */
export function cityFromPlaceLabel(label: string | null | undefined): string | null {
  for (const part of (label ?? "").split(",")) {
    const city = matchKnownCity(part);
    if (city) return city;
  }
  return null;
}
