/**
 * Market data.
 *
 * Two DIFFERENT populations live in this file — do not mix them in one chart:
 *
 * 1. `trends/` and `catalog-stats/` are derived from ACTIVE listings in this
 *    catalogue — asking prices, not sales. The backend returns its own
 *    disclaimer saying so and we render it verbatim. Both REQUIRE a `city` or
 *    3-letter `fsa`.
 * 2. `market/sold-trends/` (added for API_GAPS G3) is real CLOSED transactions
 *    from the AMPRE/TRREB feed, and is the only source here for sold price,
 *    days-on-market and sale-to-list ratio.
 *
 * `catalog-stats/bulk/` (G4) covers many cities in one call, and
 * `stats/platform/` (G13) carries the only sourced platform-wide figures.
 */

import { brokerageName } from "@/lib/utils/brokerageName";
import { cache } from "react";
import { apiFetch, type RequestOptions } from "@/lib/api/client";
import type { BackendCatalogStats } from "@/lib/types/backend";
import type { CityCatalogStat, PlatformStats } from "@/lib/types/domain";

const MLS = "/api/mls";

/**
 * Residential slices for the Market Insights pie — mirrors the property-type
 * filter (freehold vs condo townhouse split, condo apartment separate).
 * `homeType` / `commonInterest` map to `/properties/filter/` query params.
 */
export const HOME_TYPE_DISTRIBUTION = [
  { name: "Detached", homeType: "detached" },
  { name: "Semi-detached", homeType: "semi" },
  { name: "Freehold townhouse", homeType: "townhouse", commonInterest: "Freehold" },
  { name: "Condo townhouse", homeType: "townhouse", commonInterest: "Condo/Strata" },
  { name: "Condo apartment", homeType: "condo" },
] as const;

/**
 * Fallback cities when `/market/cities/` is unreachable. Prefer
 * `getMarketCities()` on Market Insights so the dropdown tracks live inventory.
 */
export const MARKET_CITIES = [
  "Toronto",
  "Mississauga",
  "Vaughan",
  "Markham",
  "Brampton",
  "Oakville",
  "Burlington",
  "Hamilton",
] as const;

export interface MarketCity {
  name: string;
  activeCount: number;
  listingCount: number;
}

/**
 * GTA cities for the market heatmap, in a fixed order. The city picker lists
 * every Ontario city with inventory; the "GTA" heatmap must not.
 */
export const GTA_HEATMAP_CITIES = [
  "Toronto",
  "Mississauga",
  "Brampton",
  "Vaughan",
  "Markham",
  "Richmond Hill",
  "Oakville",
  "Burlington",
  "Milton",
  "Pickering",
  "Whitby",
  "Oshawa",
] as const;

const DISTRICT_CODE = /^(.+?)\s+[A-Za-z]{1,2}\d{1,2}$/;
const PART_OF_TOWN = /^(london)\s+(east|west|north|south|central)$/i;

/**
 * The city a board spelling belongs to: "Toronto C01" → "Toronto",
 * "London East" → "London", "Toronto (Annex)" → "Toronto". Mirrors
 * mls-backend `city_base_name`.
 */
export function marketCityName(raw: string): string {
  let value = raw.trim();
  if (value.includes(" (")) value = value.split(" (")[0]!.trim();
  const district = DISTRICT_CODE.exec(value);
  if (district) return district[1]!.trim();
  const part = PART_OF_TOWN.exec(value);
  if (part) return part[1]!.charAt(0).toUpperCase() + part[1]!.slice(1).toLowerCase();
  return value;
}

/**
 * A community as people say it: board codes dropped, "4101 - Ottawa Centre"
 * → "Ottawa Centre". Mirrors mls-backend `clean_community`, which also lets a
 * cleaned name match every code it stands for (4101, 4102, 4103).
 */
export function cleanCommunityName(raw: string): string {
  const value = raw.trim();
  return value.replace(/^\d{2,5}\s*-\s*/, "").trim() || value;
}

/**
 * Every Ontario city with active listings, busiest first (the same list the
 * Communities page uses). Falls back to `/market/cities/` (top 40) on an
 * older backend, then to the fixed list.
 */
export const getMarketCities = cache(async function getMarketCities(
  limit = 40,
): Promise<string[]> {
  try {
    const all = await getAllCityStats();
    if (all.length > 0) return all.map((row) => row.city);
  } catch {
    // Older backend without scope=all: use the top-cities endpoint below.
  }
  try {
    const data = await apiFetch<{
      cities?: Array<{ name?: string; active_count?: number; listing_count?: number }>;
    }>(`${MLS}/market/cities/`, {
      revalidate: 1800,
      params: { limit },
    });
    // The backend folds district spellings into their city; doing it here
    // too keeps "Toronto C01" out of the picker against an older backend.
    const seen = new Set<string>();
    const names: string[] = [];
    for (const row of data.cities ?? []) {
      const name = marketCityName(typeof row.name === "string" ? row.name : "");
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        names.push(name);
      }
    }
    return names.length > 0 ? names : [...MARKET_CITIES];
  } catch {
    return [...MARKET_CITIES];
  }
});

export interface TrendPoint {
  month: string;
  medianListPrice: number | null;
  meanListPrice: number | null;
  medianPricePerSqft: number | null;
  newListings: number;
}

export interface SegmentSlice {
  name: string;
  count: number;
}

export interface MarketTrends {
  city: string | null;
  windowMonths: number;
  series: TrendPoint[];
  byBedrooms: SegmentSlice[];
  bySubtype: SegmentSlice[];
  sampleSize: number;
  activeCurrent: number | null;
  /** Percentage of rows carrying an interior area, i.e. how solid $/sqft is. */
  pctWithLivingArea: number | null;
  disclaimer: string;
}

interface RawTrends {
  scope?: { city?: string | null; fsa?: string | null };
  window_months?: number;
  series?: Array<Record<string, unknown>>;
  segmentation?: {
    by_bedrooms?: SegmentSlice[];
    by_subtype?: SegmentSlice[];
  };
  subtype_distribution?: SegmentSlice[];
  sample_size?: number;
  velocity?: { active_current?: number };
  confidence?: { pct_with_living_area?: number };
  disclaimer?: string;
}

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export async function getMarketTrends(
  scope: { city?: string; fsa?: string },
  windowMonths = 12,
  options: RequestOptions = {},
): Promise<MarketTrends> {
  const data = await apiFetch<RawTrends>(`${MLS}/trends/`, {
    revalidate: 1800,
    ...options,
    params: {
      city: scope.city,
      fsa: scope.fsa,
      window: `${windowMonths}m`,
    },
  });

  return {
    city: data.scope?.city ?? scope.city ?? null,
    windowMonths: data.window_months ?? windowMonths,
    series: (data.series ?? []).map((point) => ({
      month: String(point.month ?? ""),
      medianListPrice: num(point.median_list_price),
      meanListPrice: num(point.mean_list_price),
      medianPricePerSqft: num(point.median_price_per_sqft),
      newListings: num(point.new_listings) ?? 0,
    })),
    byBedrooms: data.segmentation?.by_bedrooms ?? [],
    bySubtype: data.segmentation?.by_subtype ?? data.subtype_distribution ?? [],
    sampleSize: data.sample_size ?? 0,
    activeCurrent: num(data.velocity?.active_current),
    pctWithLivingArea: num(data.confidence?.pct_with_living_area),
    disclaimer:
      data.disclaimer ??
      "Based on active listings in this catalogue only; not sold-market statistics.",
  };
}

export interface CatalogStats {
  city: string | null;
  sampleSize: number;
  medianListPrice: number | null;
  meanListPrice: number | null;
  minListPrice: number | null;
  maxListPrice: number | null;
  medianPricePerSqft: number | null;
  disclaimer: string;
}

export async function getCatalogStats(
  scope: { city?: string; fsa?: string },
  options: RequestOptions = {},
): Promise<CatalogStats> {
  const data = await apiFetch<BackendCatalogStats>(`${MLS}/catalog-stats/`, {
    revalidate: 1800,
    ...options,
    params: { city: scope.city, fsa: scope.fsa },
  });

  return {
    city: data.scope?.city ?? scope.city ?? null,
    sampleSize: data.sample_size ?? 0,
    medianListPrice: data.median_list_price,
    meanListPrice: data.mean_list_price,
    minListPrice: data.min_list_price,
    maxListPrice: data.max_list_price,
    medianPricePerSqft: data.median_price_per_sqft,
    disclaimer: data.disclaimer,
  };
}

/* -------------------------------------------------------------------------- */
/* Sold market (API_GAPS G3)                                                   */
/* -------------------------------------------------------------------------- */

/**
 * `market/sold-trends/` — the first real SOLD data in the app. Unlike `trends/`
 * above, these are closed transactions (median close price, days on market,
 * sale-to-list ratio), pulled by the backend from the AMPRE/TRREB OData feed.
 *
 * Every metric is nullable per month: a month with too few closings yields null
 * rather than a misleading figure, and the UI renders "—" for it.
 */
export interface SoldTrendPoint {
  month: string;
  medianSoldPrice: number | null;
  avgDaysOnMarket: number | null;
  /** Cumulative / property DOM; null until the sold feed exposes it. */
  avgPropertyDaysOnMarket: number | null;
  /** Ratio, e.g. 1.024 = sold 2.4% over asking. Not a percentage. */
  saleToListRatio: number | null;
  unitsSold: number;
}

/** Sold-market property types (backend SOLD_PROPERTY_TYPES keys → TRREB subtypes). */
export const SOLD_PROPERTY_TYPES = [
  { key: "detached", label: "Detached" },
  { key: "semi", label: "Semi-detached" },
  { key: "townhouse", label: "Freehold townhouse" },
  { key: "condo_townhouse", label: "Condo townhouse" },
  { key: "condo_apartment", label: "Condo apartment" },
] as const;
export type SoldPropertyType = (typeof SOLD_PROPERTY_TYPES)[number]["key"];

/** Market Trends ranges. 36 months is the most the sold feed covers. */
export const MARKET_RANGES = [
  { key: "1y", label: "1 year", months: 12 },
  { key: "2y", label: "2 years", months: 24 },
  { key: "3y", label: "3 years", months: 36 },
] as const;

export interface SoldCommunity {
  name: string;
  unitsSold: number;
}

export interface SoldTrends {
  city: string;
  windowMonths: number;
  months: SoldTrendPoint[];
  /** Communities with sales in the window (city-wide requests only). */
  communities: SoldCommunity[];
  community: string | null;
  /** Anonymous sold gate — metrics redacted. */
  soldLocked: boolean;
  /**
   * Set when the upstream sold feed could not be reached. The page renders a
   * plain unavailable state instead of an empty chart that reads as "no sales".
   */
  unavailable: boolean;
  /** When the backend built these figures (ISO). Null on older backends. */
  generatedAt: string | null;
  /** True when the backend served its last good copy because AMPRE failed. */
  stale: boolean;
}

/**
 * Returns `unavailable: true` rather than throwing when the AMPRE upstream
 * fails (the backend surfaces that as a 502). Sold data is a supplementary
 * panel on a page whose list-price charts still work, so an upstream outage
 * must degrade that panel, not the page.
 */
export async function getSoldTrends(
  city: string,
  windowMonths = 12,
  options: RequestOptions = {},
  filters: { community?: string; propertyType?: SoldPropertyType } = {},
): Promise<SoldTrends> {
  const empty: SoldTrends = {
    city,
    windowMonths,
    months: [],
    communities: [],
    community: filters.community ?? null,
    soldLocked: false,
    unavailable: true,
    generatedAt: null,
    stale: false,
  };
  if (!city.trim()) return empty;

  try {
    const data = await apiFetch<{
      city?: string;
      window_months?: number;
      months?: Array<Record<string, unknown>>;
      generated_at?: string;
      stale?: boolean;
      community?: string | null;
      communities?: Array<{ name?: string; units_sold?: number }>;
      sold_locked?: boolean;
      sold_login_required?: boolean;
    }>(`${MLS}/market/sold-trends/`, {
      revalidate: 1800,
      // A city missing from the backend's warm cache is fetched live from
      // AMPRE (~12s for Toronto), which the 15s default cuts too close.
      timeoutMs: 25_000,
      ...options,
      params: {
        city,
        window: `${windowMonths}m`,
        community: filters.community,
        property_type: filters.propertyType,
      },
    });

    const soldLocked =
      data.sold_locked === true || data.sold_login_required === true;

    return {
      city: data.city ?? city,
      windowMonths: data.window_months ?? windowMonths,
      communities: (data.communities ?? [])
        .filter((row): row is { name: string; units_sold?: number } => typeof row.name === "string" && row.name !== "")
        .map((row) => ({ name: row.name, unitsSold: row.units_sold ?? 0 })),
      community: data.community ?? filters.community ?? null,
      soldLocked,
      months: (data.months ?? []).map((row) => ({
        month: String(row.month ?? ""),
        medianSoldPrice: soldLocked ? null : num(row.median_sold_price),
        avgDaysOnMarket: num(row.avg_days_on_market),
        avgPropertyDaysOnMarket:
          num(row.avg_property_days_on_market) ?? num(row.avg_pdom),
        saleToListRatio: soldLocked ? null : num(row.sale_to_list_ratio),
        unitsSold: num(row.units_sold) ?? 0,
      })),
      unavailable: false,
      generatedAt: data.generated_at ?? null,
      stale: data.stale === true,
    };
  } catch {
    return empty;
  }
}

/* -------------------------------------------------------------------------- */
/* Bulk city stats (API_GAPS G4)                                               */
/* -------------------------------------------------------------------------- */

/**
 * `catalog-stats/bulk/` — replaces the N-parallel-requests fan-out the
 * communities grid used to do. One request covers every city.
 */
export async function getBulkCatalogStats(
  scope: { cities?: string[]; gta?: boolean; includeSold?: boolean },
  options: RequestOptions = {},
): Promise<CityCatalogStat[]> {
  const params = {
    ...(scope.gta ? { scope: "gta" } : { cities: (scope.cities ?? []).join(",") }),
    // The sold summary is a separate AMPRE query; callers that don't show it skip it.
    include_sold: scope.includeSold === false ? "false" : undefined,
  };
  if (!scope.gta && !(scope.cities ?? []).length) return [];

  const data = await apiFetch<{
    results?: Array<{
      city?: string;
      active_count?: number;
      median_list_price?: number | null;
      mean_list_price?: number | null;
      sold_count_90d?: number | null;
      avg_sold_price_90d?: number | null;
      median_sold_price_90d?: number | null;
    }>;
  }>(`${MLS}/catalog-stats/bulk/`, { revalidate: 900, ...options, params });

  return (data.results ?? []).map((row) => ({
    city: row.city ?? "",
    activeCount: row.active_count ?? 0,
    medianListPrice: num(row.median_list_price),
    meanListPrice: num(row.mean_list_price),
    soldCount90d: num(row.sold_count_90d),
    avgSoldPrice90d: num(row.avg_sold_price_90d),
    medianSoldPrice90d: num(row.median_sold_price_90d),
  }));
}

/**
 * Every Ontario city with active listings, busiest first, from the catalogue
 * itself (no fixed city list). Active figures only; sold figures come from
 * `getBulkSoldSummary` for the cities on screen.
 */
export async function getAllCityStats(options: RequestOptions = {}): Promise<CityCatalogStat[]> {
  const data = await apiFetch<{
    results?: Array<{
      city?: string;
      active_count?: number;
      median_list_price?: number | null;
      mean_list_price?: number | null;
    }>;
  }>(`${MLS}/catalog-stats/bulk/`, { revalidate: 900, ...options, params: { scope: "all" } });

  return (data.results ?? [])
    .map((row) => ({
      city: row.city ?? "",
      activeCount: row.active_count ?? 0,
      medianListPrice: num(row.median_list_price),
      meanListPrice: num(row.mean_list_price),
      soldCount90d: null,
      avgSoldPrice90d: null,
      medianSoldPrice90d: null,
    }))
    .filter((row) => row.city && row.activeCount > 0);
}

/** One city's listing counts per search tab. `sold` is null when the viewer may not see sold data. */
export interface CityTabCounts {
  city: string;
  sale: number;
  rent: number;
  sold: number | null;
}

/**
 * For sale, for rent and 90-day sold counts for every Ontario city with
 * listings, from the listings search's own rules (one grouped pass per tab).
 * Feeds the search panel's city picker. Called from the browser so the
 * viewer's sign-in decides whether sold counts come back.
 */
export async function getAllCityCounts(options: RequestOptions = {}): Promise<CityTabCounts[]> {
  const data = await apiFetch<{
    results?: Array<{
      city?: string;
      sale_count?: number;
      rent_count?: number;
      sold_count_90d?: number | null;
    }>;
  }>(`${MLS}/catalog-stats/bulk/`, { ...options, params: { scope: "city-counts" } });
  return (data.results ?? [])
    .map((row) => ({
      city: row.city ?? "",
      sale: row.sale_count ?? 0,
      rent: row.rent_count ?? 0,
      sold: num(row.sold_count_90d),
    }))
    .filter((row) => row.city && (row.sale > 0 || row.rent > 0 || (row.sold ?? 0) > 0));
}

/** Days the communities' sold figures cover; the cards' Sold Data links use it too. */
export const COMMUNITY_SOLD_DAYS = 90;

export interface SiteCommunityReport {
  rows: CityCatalogStat[];
  /** Sold figures need a signed-in viewer, like the Sold tab. */
  soldLocked: boolean;
}

/**
 * Figures for the client's 86 communities (`SITE_COMMUNITIES`), in the
 * client's order, zero counts included. The backend counts them with the
 * listings search itself: active = the city's "For sale" tab, sold = its
 * "Sold" tab over the last `COMMUNITY_SOLD_DAYS` days, so each card matches
 * the page its links open. Called from the browser so the viewer's sign-in
 * decides whether sold figures come back.
 */
export async function getSiteCommunityReport(
  options: RequestOptions = {},
): Promise<SiteCommunityReport> {
  const data = await apiFetch<{
    sold_locked?: boolean;
    results?: Array<{
      city?: string;
      active_count?: number;
      median_list_price?: number | null;
      mean_list_price?: number | null;
      rent_count?: number | null;
      avg_rent?: number | null;
      sold_count_90d?: number | null;
      avg_sold_price_90d?: number | null;
      median_sold_price_90d?: number | null;
    }>;
  }>(`${MLS}/catalog-stats/bulk/`, {
    ...options,
    params: { scope: "communities" },
  });

  return {
    soldLocked: Boolean(data.sold_locked),
    rows: (data.results ?? [])
      .map((row) => ({
        city: row.city ?? "",
        activeCount: row.active_count ?? 0,
        medianListPrice: num(row.median_list_price),
        meanListPrice: num(row.mean_list_price),
        rentCount: num(row.rent_count),
        avgRent: num(row.avg_rent),
        soldCount90d: num(row.sold_count_90d),
        avgSoldPrice90d: num(row.avg_sold_price_90d),
        medianSoldPrice90d: num(row.median_sold_price_90d),
      }))
      .filter((row) => row.city),
  };
}

/** Just the rows of `getSiteCommunityReport`, for lists that show active figures only. */
export async function getSiteCommunityStats(
  options: RequestOptions = {},
): Promise<CityCatalogStat[]> {
  return (await getSiteCommunityReport(options)).rows;
}

/**
 * Every community (TRREB CityRegion) with active listings in a city, busiest
 * first. Public, from the catalogue, so the Market Trends picker lists
 * communities even for visitors who cannot see sold data.
 */
export async function getMarketCommunities(city: string, options: RequestOptions = {}): Promise<string[]> {
  const data = await apiFetch<{ communities?: Array<{ name?: string }> }>(`${MLS}/market/communities/`, {
    revalidate: 1800,
    ...options,
    params: { city },
  });
  return (data.communities ?? [])
    .map((row) => (typeof row.name === "string" ? cleanCommunityName(row.name) : ""))
    .filter(Boolean);
}

/** 90-day sold summary per city, fetched apart from the fast active stats. */
export interface BulkSoldSummary {
  rows: CityCatalogStat[];
  /** The viewer must sign in to see sold figures (VOW rules). */
  locked: boolean;
  /** AMPRE's sold query failed; the figures are unknown, not zero. */
  failed: boolean;
}

/**
 * The sold half of `catalog-stats/bulk/`. The sold figures come from a slower
 * AMPRE query, so pages load active stats first (`includeSold: false`) and
 * call this next, showing the sold row as "loading" until it answers.
 */
export async function getBulkSoldSummary(
  cities: string[],
  options: RequestOptions = {},
): Promise<BulkSoldSummary> {
  if (!cities.length) return { rows: [], locked: false, failed: false };
  const data = await apiFetch<{
    results?: Array<{
      city?: string;
      active_count?: number;
      median_list_price?: number | null;
      mean_list_price?: number | null;
      sold_count_90d?: number | null;
      avg_sold_price_90d?: number | null;
      median_sold_price_90d?: number | null;
    }>;
    sold_locked?: boolean;
    sold_error?: string;
  }>(`${MLS}/catalog-stats/bulk/`, { ...options, params: { cities: cities.join(",") } });

  return {
    locked: Boolean(data.sold_locked),
    failed: Boolean(data.sold_error),
    rows: (data.results ?? []).map((row) => ({
      city: row.city ?? "",
      activeCount: row.active_count ?? 0,
      medianListPrice: num(row.median_list_price),
      meanListPrice: num(row.mean_list_price),
      soldCount90d: num(row.sold_count_90d),
      avgSoldPrice90d: num(row.avg_sold_price_90d),
      medianSoldPrice90d: num(row.median_sold_price_90d),
    })),
  };
}

/**
 * Active listing counts per residential home type for a city (and optional
 * community). Always returns Detached / Semi-detached / Freehold townhouse /
 * Condo townhouse / Condo apartment plus an Other bucket. Community is matched
 * via `search` (the filter API has no dedicated neighbourhood param).
 */
export interface ListingActivity {
  /** Whole months only, oldest first. */
  months: Array<{ month: string; newListings: number }>;
  /** For-sale listings active on the board right now. */
  activeNow: number | null;
  generatedAt: string | null;
  stale: boolean;
}

/**
 * `market/listing-activity/` — new for-sale listings per month and today's
 * active count across the whole TRREB board. Public (counts only). Returns
 * null when the backend cannot answer (older backend or AMPRE outage), so
 * the chart can say so instead of drawing catalogue-only figures.
 */
export async function getListingActivity(
  city: string,
  windowMonths = 12,
  filters: { community?: string; propertyType?: SoldPropertyType } = {},
  options: RequestOptions = {},
): Promise<ListingActivity | null> {
  if (!city.trim()) return null;
  try {
    const data = await apiFetch<{
      months?: Array<{ month?: string; new_listings?: number }>;
      active_now?: number;
      generated_at?: string;
      stale?: boolean;
    }>(`${MLS}/market/listing-activity/`, {
      revalidate: 3600,
      // A cold build makes one count request per month (~6s for Toronto).
      timeoutMs: 25_000,
      ...options,
      params: {
        city,
        window: `${windowMonths}m`,
        community: filters.community,
        property_type: filters.propertyType,
      },
    });
    const months = (data.months ?? [])
      .filter((row): row is { month: string; new_listings?: number } => typeof row.month === "string")
      .map((row) => ({ month: row.month, newListings: num(row.new_listings) ?? 0 }));
    if (months.length === 0 && num(data.active_now) === null) return null;
    return {
      months,
      activeNow: num(data.active_now),
      generatedAt: data.generated_at ?? null,
      stale: data.stale === true,
    };
  } catch {
    return null;
  }
}

export interface AskingPrices {
  /** Median asking price of each whole month's new for-sale listings. */
  months: Array<{ month: string; medianListPrice: number; newListings: number }>;
  /** Median asking price of for-sale listings active on the board today. */
  activeMedian: number | null;
  activeCount: number | null;
  generatedAt: string | null;
  stale: boolean;
}

/**
 * `market/asking-prices/` — exact median asking prices across the whole TRREB
 * board (for sale only, placeholder prices excluded). Public. Returns null
 * when the backend cannot answer, so the panel hides the figures rather than
 * fall back to catalogue-only medians.
 */
export async function getAskingPrices(
  city: string,
  windowMonths = 12,
  filters: { community?: string } = {},
  options: RequestOptions = {},
): Promise<AskingPrices | null> {
  if (!city.trim()) return null;
  try {
    const data = await apiFetch<{
      months?: Array<{ month?: string; median_list_price?: number | null; new_listings?: number }>;
      active?: { count?: number; median_list_price?: number | null };
      generated_at?: string;
      stale?: boolean;
    }>(`${MLS}/market/asking-prices/`, {
      revalidate: 3600,
      // A cold build makes two small requests per month (~8s for Toronto).
      timeoutMs: 25_000,
      ...options,
      params: { city, window: `${windowMonths}m`, community: filters.community },
    });
    const months = (data.months ?? []).flatMap((row) => {
      const median = num(row.median_list_price);
      return typeof row.month === "string" && median !== null
        ? [{ month: row.month, medianListPrice: median, newListings: num(row.new_listings) ?? 0 }]
        : [];
    });
    const activeMedian = num(data.active?.median_list_price);
    if (months.length === 0 && activeMedian === null) return null;
    return {
      months,
      activeMedian,
      activeCount: num(data.active?.count),
      generatedAt: data.generated_at ?? null,
      stale: data.stale === true,
    };
  } catch {
    return null;
  }
}

const NON_RESIDENTIAL_SUBTYPE =
  /business|retail|office|industrial|institutional|commercial|parking|vacant land|land|farm|hotel|store|warehouse/i;

export async function getHomeTypeDistribution(
  city: string,
  scope: { community?: string | null } = {},
  options: RequestOptions = {},
): Promise<Array<{ name: string; count: number }>> {
  if (!city.trim()) return [];
  const community = scope.community?.trim() || undefined;

  async function countFor(filters: {
    homeType?: string;
    commonInterest?: string;
  } = {}): Promise<number> {
    try {
      const data = await apiFetch<{ count?: number }>(`${MLS}/properties/filter/`, {
        revalidate: 900,
        ...options,
        params: {
          city,
          status_group: "active",
          transaction_type: "sale",
          home_type: filters.homeType,
          common_interest: filters.commonInterest,
          search: community,
          limit: 1,
          allow_fallback: "false",
        },
      });
      return data.count ?? 0;
    } catch {
      return 0;
    }
  }

  // Sub-types that are not homes. They were landing in "Other" (about one in
  // six Toronto listings: business, retail, office, land, parking).
  async function nonHomeCounts(): Promise<{ multiFamily: number; nonResidential: number }> {
    try {
      const data = await apiFetch<{ property_sub_type?: Record<string, number> }>(
        `${MLS}/properties/facets/`,
        {
          revalidate: 900,
          ...options,
          params: { city, status: "Active", transaction_type: "sale", search: community },
        },
      );
      let multiFamily = 0;
      let nonResidential = 0;
      for (const [name, count] of Object.entries(data.property_sub_type ?? {})) {
        if (typeof count !== "number") continue;
        if (/^multi[- ]?family/i.test(name)) multiFamily += count;
        else if (NON_RESIDENTIAL_SUBTYPE.test(name)) nonResidential += count;
      }
      return { multiFamily, nonResidential };
    } catch {
      return { multiFamily: 0, nonResidential: 0 };
    }
  }

  const [nonHome, total, ...typed] = await Promise.all([
    nonHomeCounts(),
    countFor(),
    ...HOME_TYPE_DISTRIBUTION.map(async (slice) => ({
      name: slice.name,
      count: await countFor({
        homeType: slice.homeType,
        commonInterest: "commonInterest" in slice ? slice.commonInterest : undefined,
      }),
    })),
  ]);

  const typedSum = typed.reduce((sum, row) => sum + row.count, 0);
  const homes = Math.max(0, total - nonHome.nonResidential);
  const multiFamily = Math.min(nonHome.multiFamily, Math.max(0, homes - typedSum));
  const other = Math.max(0, homes - typedSum - multiFamily);
  return [
    ...typed,
    { name: "Multi-family", count: multiFamily },
    { name: "Other homes", count: other },
  ];
}

/* -------------------------------------------------------------------------- */
/* Platform stats (API_GAPS G13)                                               */
/* -------------------------------------------------------------------------- */

/**
 * `stats/platform/` — the ONLY sourced platform figures. The reference's
 * "Trusted by 12,000+ homeowners" was invented; these are counted from the
 * database, so they may be quoted. Returns null on failure so callers omit the
 * claim entirely rather than falling back to a guess.
 *
 * `registeredUsers` is a raw account count on a young install (13 at the time
 * of writing) — quote `activeListings` in marketing copy, not this.
 */
export async function getPlatformStats(
  options: RequestOptions = {},
): Promise<PlatformStats | null> {
  try {
    const data = await apiFetch<{
      registered_users?: number;
      active_listings?: number;
      inquiries_last_30d?: number;
      generated_at?: string;
    }>(`${MLS}/stats/platform/`, { revalidate: 600, ...options });
    return {
      registeredUsers: data.registered_users ?? 0,
      activeListings: data.active_listings ?? 0,
      inquiriesLast30d: data.inquiries_last_30d ?? 0,
      generatedAt: data.generated_at ?? null,
    };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Listing sync status                                                        */
/* -------------------------------------------------------------------------- */

export interface ListingSyncStatus {
  /** ISO time the last DDF listing sync finished. */
  lastSuccessfulAt: string;
  /** Active listings in the catalogue now (not the last run's download count). */
  activeListingCount: number | null;
}

/**
 * `listing-sync-status/` — when the MLS® listing feed last synced. Null when
 * the backend has no successful sync on record or the call fails; callers fall
 * back to evergreen copy rather than inventing a date.
 */
export async function getListingSyncStatus(
  options: RequestOptions = {},
): Promise<ListingSyncStatus | null> {
  try {
    const data = await apiFetch<{
      last_successful_at?: string | null;
      active_listing_count?: number | null;
    }>(
      `${MLS}/listing-sync-status/`,
      { revalidate: 60, timeoutMs: 5_000, ...options },
    );
    if (!data.last_successful_at) return null;
    return {
      lastSuccessfulAt: data.last_successful_at,
      activeListingCount: num(data.active_listing_count),
    };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Recently sold (scope #7)                                                   */
/* -------------------------------------------------------------------------- */

export const RECENT_SALES_DAYS = [7, 14, 30, 60, 90] as const;
export type RecentSalesDays = (typeof RECENT_SALES_DAYS)[number];

/**
 * Sell-page / recently-sold UI labels → mls-backend `property_type` aliases
 * (`RECENT_SALES_TYPE_ALIASES` in views_market.py).
 */
export const RECENT_SALES_PROPERTY_TYPES = [
  { label: "Detached", value: "detached" },
  { label: "Semi-Detached", value: "semi-detached" },
  { label: "Townhome", value: "townhome" },
  { label: "Condo", value: "condo" },
  { label: "Luxury", value: "luxury" },
] as const;

/** TRREB PropertySubType prefixes keyed like mls-backend SOLD_PROPERTY_TYPES. */
const RECENT_SALES_TYPE_PREFIXES: Record<string, string[]> = {
  detached: ["Detached"],
  semi: ["Semi-Detached"],
  townhouse: ["Att/Row/Townhouse"],
  condo_townhouse: ["Condo Townhouse"],
  condo_apartment: ["Condo Apartment"],
};

const RECENT_SALES_TYPE_ALIASES: Record<string, string> = {
  detached: "detached",
  semi: "semi",
  "semi-detached": "semi",
  semi_detached: "semi",
  "semi detached": "semi",
  townhome: "townhouse",
  townhouse: "townhouse",
  condo: "condo_apartment",
  condo_apartment: "condo_apartment",
  condo_townhouse: "condo_townhouse",
  luxury: "luxury",
};

const LUXURY_CLOSE_PRICE_MIN = 1_500_000;

/** Normalize a UI / URL property type to a mls-backend `property_type` alias. */
export function normalizeRecentSalesPropertyType(
  raw: string | null | undefined,
): string | undefined {
  const key = (raw ?? "").trim().toLowerCase().replace(/_/g, "-").replace(/\s+/g, "-");
  if (!key) return undefined;
  return key in RECENT_SALES_TYPE_ALIASES ? key : undefined;
}

export interface RecentSalesFilters {
  propertyType?: string;
  bedsMin?: number;
  bathsMin?: number;
  /** Inclusive minimum garage/parking spaces (1-car → 1). */
  garagesMin?: number;
  /** Inclusive maximum; sell-form “None” sends 0. */
  garagesMax?: number;
  /** Minimum lot frontage / width in feet. */
  lotWidthMin?: number;
}

/**
 * Client-side mirror of mls-backend `filter_recent_sales` so sell-page comps
 * still react when an older API ignores filter query params.
 */
export function filterRecentSalesClient(
  rows: RecentSale[],
  filters: RecentSalesFilters,
): RecentSale[] {
  const typeRaw = normalizeRecentSalesPropertyType(filters.propertyType);
  const typeKey = typeRaw ? RECENT_SALES_TYPE_ALIASES[typeRaw] : undefined;
  const prefixes =
    typeKey && typeKey !== "luxury" ? RECENT_SALES_TYPE_PREFIXES[typeKey] : null;

  return rows.filter((row) => {
    if (typeKey === "luxury") {
      if (row.closePrice < LUXURY_CLOSE_PRICE_MIN) return false;
    } else if (prefixes) {
      const sub = (row.propertyType ?? "").trim();
      if (!prefixes.some((prefix) => sub.startsWith(prefix))) return false;
    }
    if (filters.bedsMin != null && (row.beds == null || row.beds < filters.bedsMin)) {
      return false;
    }
    if (filters.bathsMin != null && (row.baths == null || row.baths < filters.bathsMin)) {
      return false;
    }
    const garage = row.garageSpaces;
    if (filters.garagesMin != null && (garage == null || garage < filters.garagesMin)) {
      return false;
    }
    if (filters.garagesMax != null) {
      const spaces = garage == null ? 0 : garage;
      if (spaces > filters.garagesMax) return false;
    }
    if (
      filters.lotWidthMin != null &&
      (row.lotFrontage == null || row.lotFrontage < filters.lotWidthMin)
    ) {
      return false;
    }
    return true;
  });
}

export interface RecentSale {
  listingKey: string;
  address: string;
  city: string;
  propertyType: string | null;
  beds: number | null;
  baths: number | null;
  garageSpaces: number | null;
  /** Lot frontage / width in feet when the feed provides it. */
  lotFrontage: number | null;
  closePrice: number;
  listPrice: number | null;
  closeDate: string;
  listingBrokerage: string | null;
  daysOnMarket: number | null;
  /** Signed percent: 4.8 = sold 4.8% over asking, -3 = under. */
  overUnderAskingPct: number | null;
  /** Signed out: the row is shown, but its price, date and days on market are withheld. */
  soldLocked?: boolean;
}

export interface RecentSalesPage {
  city: string;
  days: number;
  count: number;
  /** Sales found; more than `count` when the 100-per-search limit applies. */
  matches: number;
  page: number;
  pageSize: number;
  /** The backend hit its row cap, so `count` is a floor, not the total. */
  truncated: boolean;
  /** Headline figures for the whole list (all pages); null on older backends. */
  summary: RecentSalesSummary | null;
  results: RecentSale[];
  /** Signed out: every row is locked and the summary is withheld. */
  soldLocked?: boolean;
}

export interface RecentSalesSummary {
  count: number;
  medianClosePrice: number | null;
  /** Mean of sold-vs-asking percentages; positive means over asking. */
  avgOverUnderAskingPct: number | null;
  /** Share of sales (0–100) that closed over asking. */
  overAskingShare: number | null;
  medianDaysOnMarket: number | null;
}

/**
 * `market/recent-sales/` — closed sales from the TRREB feed. TRREB VOW rules
 * keep sale figures for signed-in users: signed out, the rows come back
 * locked (no price, date or days on market) and the summary is null.
 */
export interface RecentSalesQuery extends RecentSalesFilters {
  city: string;
  days: number;
  page: number;
}

export async function getRecentSales(
  token: string,
  query: RecentSalesQuery,
): Promise<RecentSalesPage> {
  const data = await apiFetch<{
    city: string;
    days: number;
    count: number;
    page: number;
    page_size: number;
    total_matches?: number;
    truncated?: boolean;
    summary?: Record<string, unknown> | null;
    results?: Array<Record<string, unknown>>;
    sold_locked?: boolean;
  }>(`${MLS}/market/recent-sales/`, {
    token,
    timeoutMs: 25_000,
    params: {
      city: query.city,
      days: query.days,
      page: query.page,
      property_type: normalizeRecentSalesPropertyType(query.propertyType),
      beds_min: query.bedsMin ?? undefined,
      baths_min: query.bathsMin ?? undefined,
      garages_min: query.garagesMin ?? undefined,
      garages_max: query.garagesMax ?? undefined,
      lot_width_min: query.lotWidthMin ?? undefined,
    },
  });
  const results = (data.results ?? []).map((row) => ({
    listingKey: String(row.listing_key ?? row.ListingKey ?? "").trim(),
    address: String(row.address ?? row.UnparsedAddress ?? "").trim(),
    city: String(row.city ?? row.City ?? "").trim(),
    propertyType:
      (row.property_sub_type as string) ||
      (row.PropertySubType as string) ||
      null,
    beds: num(row.bedrooms ?? row.BedroomsTotal),
    baths: num(row.bathrooms ?? row.BathroomsTotalInteger),
    garageSpaces: num(row.garage_spaces ?? row.GarageSpaces ?? row.ParkingTotal),
    lotFrontage: num(row.lot_frontage ?? row.FrontageLengthNumeric),
    closePrice: num(row.close_price ?? row.ClosePrice) ?? 0,
    listPrice: num(row.list_price ?? row.ListPrice),
    closeDate: String(row.close_date ?? row.CloseDate ?? ""),
    listingBrokerage: brokerageName(typeof row.listing_brokerage === "string" ? row.listing_brokerage : null),
    daysOnMarket: num(row.days_on_market),
    overUnderAskingPct: num(row.over_under_asking_pct),
    soldLocked: row.sold_locked === true,
  }));
  // Defense in depth: older backends may ignore newer filter query params.
  const filtered = filterRecentSalesClient(results, query);
  return {
    city: data.city,
    days: data.days,
    count: filtered.length === results.length ? data.count : filtered.length,
    matches: filtered.length === results.length ? (data.total_matches ?? data.count) : filtered.length,
    page: data.page,
    pageSize: data.page_size,
    truncated: data.truncated === true,
    // The backend's summary covers its own filters; drop it if the client
    // had to filter further (older backend), rather than show other numbers.
    summary:
      data.summary && filtered.length === results.length
        ? {
            count: num(data.summary.count) ?? data.count,
            medianClosePrice: num(data.summary.median_close_price),
            avgOverUnderAskingPct: num(data.summary.avg_over_under_asking_pct),
            overAskingShare: num(data.summary.over_asking_share),
            medianDaysOnMarket: num(data.summary.median_days_on_market),
          }
        : null,
    results: filtered,
    soldLocked: data.sold_locked === true,
  };
}
