"use client";

import { useQuery } from "@tanstack/react-query";
import {
  getCatalogStats,
  getHomeTypeDistribution,
  getMarketTrends,
  getSoldTrends,
  HOME_TYPE_DISTRIBUTION,
  type CatalogStats,
  type MarketTrends,
  type SoldTrends,
} from "@/lib/api/market";
import {
  getCensusProfile,
  getNearbyAmenities,
  type AmenitiesByCategory,
  type CensusProfile,
} from "@/lib/api/neighbourhood";
import { getWpCommunityProfile } from "@/lib/api/wpCommunity";
import {
  NeighbourhoodInsightsCard,
  type InsightCategory,
  type InsightDistribution,
  type InsightMetric,
} from "@/components/property/NeighbourhoodInsightsCard";
import { AmenitiesSection } from "@/components/property/Neighbourhood";
import { TrendChart, TypeSplit } from "@/components/property/CommunityCharts";
import { SalesListingsChart } from "@/components/market/InsightCharts";
import {
  REFERENCE_DISTRIBUTIONS,
  REFERENCE_INSIGHT_METRICS,
} from "@/lib/demo/neighbourhoodInsights";
import { SoldLockedEmptyState } from "@/components/sold/SoldLockedOverlay";
import { useSoldLock } from "@/components/sold/useSoldLock";
import { Skeleton } from "@/components/ui/States";
import { formatPrice } from "@/lib/utils/format";

/**
 * Community tab. Neighbourhood Insights matches HomeAtlasUI: 9 demographic
 * tiles + household income (and related) distribution chart. Census FSA data
 * is preferred; the reference demo profile fills gaps only after fetch settles.
 * Fetches are split so sections paint independently with skeletons while loading.
 */

const STALE_MS = 5 * 60_000;

type CommunityArgs = {
  city: string | null;
  neighbourhood?: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
};

function fsaOf(postalCode: string | null): string {
  return postalCode?.replace(/\s/g, "").slice(0, 3) ?? "";
}

function emptyAmenities(): AmenitiesByCategory {
  return { groceries: [], cafes: [], parks: [], transit: [] };
}

function emptySoldTrends(city: string | null, neighbourhood?: string | null): SoldTrends {
  return {
    city: city ?? "",
    windowMonths: 12,
    months: [],
    communities: [],
    community: neighbourhood ?? null,
    soldLocked: false,
    unavailable: true,
    generatedAt: null,
    stale: false,
  };
}

function isQueryLoading(query: { isPending: boolean; isFetching: boolean; data: unknown }) {
  return query.isPending || (query.isFetching && query.data === undefined);
}

function useCommunityStats(city: string | null) {
  return useQuery({
    queryKey: ["property", "community", "stats", city ?? ""] as const,
    queryFn: () =>
      city ? getCatalogStats({ city }).catch(() => null) : Promise.resolve(null),
    staleTime: STALE_MS,
  });
}

function useCommunityTrends(city: string | null) {
  return useQuery({
    queryKey: ["property", "community", "trends", city ?? ""] as const,
    queryFn: () =>
      city ? getMarketTrends({ city }, 12).catch(() => null) : Promise.resolve(null),
    staleTime: STALE_MS,
  });
}

function useCommunityCensus(fsa: string) {
  return useQuery({
    queryKey: ["property", "community", "census", fsa] as const,
    queryFn: () => (fsa ? getCensusProfile(fsa).catch(() => null) : Promise.resolve(null)),
    staleTime: STALE_MS,
  });
}

function useCommunityWp(city: string | null, neighbourhood?: string | null) {
  return useQuery({
    queryKey: ["property", "community", "wp", city ?? "", neighbourhood ?? ""] as const,
    queryFn: () => getWpCommunityProfile(city, neighbourhood).catch(() => null),
    staleTime: STALE_MS,
  });
}

function useCommunityAmenities(latitude: number | null, longitude: number | null) {
  const hasCoords = latitude !== null && longitude !== null;
  return useQuery({
    queryKey: ["property", "community", "amenities", latitude, longitude] as const,
    queryFn: () =>
      hasCoords
        ? getNearbyAmenities(latitude!, longitude!).catch(() => emptyAmenities())
        : Promise.resolve(null),
    staleTime: STALE_MS,
  });
}

function useCommunitySoldTrends(city: string | null, neighbourhood?: string | null) {
  return useQuery({
    queryKey: ["property", "community", "sold-trends", city ?? "", neighbourhood ?? ""] as const,
    queryFn: () =>
      city
        ? getSoldTrends(city, 12, {}, { community: neighbourhood ?? undefined }).catch(() =>
            emptySoldTrends(city, neighbourhood),
          )
        : Promise.resolve(emptySoldTrends(city, neighbourhood)),
    staleTime: STALE_MS,
  });
}

function useCommunityHomeTypes(city: string | null, neighbourhood?: string | null) {
  return useQuery({
    queryKey: ["property", "community", "home-types", city ?? "", neighbourhood ?? ""] as const,
    queryFn: () =>
      city
        ? getHomeTypeDistribution(city, { community: neighbourhood }).catch(
            () => [] as Array<{ name: string; count: number }>,
          )
        : Promise.resolve([] as Array<{ name: string; count: number }>),
    staleTime: STALE_MS,
  });
}

/** Warm community caches as soon as the listing page mounts. */
export function PrefetchPropertyCommunity(args: CommunityArgs) {
  const fsa = fsaOf(args.postalCode);
  useCommunityStats(args.city);
  useCommunityTrends(args.city);
  useCommunityCensus(fsa);
  useCommunityWp(args.city, args.neighbourhood);
  useCommunityAmenities(args.latitude, args.longitude);
  useCommunitySoldTrends(args.city, args.neighbourhood);
  useCommunityHomeTypes(args.city, args.neighbourhood);
  return null;
}

export function CommunityPanel({
  city,
  neighbourhood,
  postalCode,
  latitude,
  longitude,
  gateSoldTrends = false,
}: CommunityArgs & {
  /** When viewing a locked sold listing — hide sold-price trend dollars. */
  gateSoldTrends?: boolean;
}) {
  const { locked: soldTrendsLocked } = useSoldLock({
    soldLocked: gateSoldTrends,
    status: gateSoldTrends ? "sold" : undefined,
  });
  const fsa = fsaOf(postalCode);

  const statsQuery = useCommunityStats(city);
  const trendsQuery = useCommunityTrends(city);
  const censusQuery = useCommunityCensus(fsa);
  const wpQuery = useCommunityWp(city, neighbourhood);
  const amenitiesQuery = useCommunityAmenities(latitude, longitude);
  const soldTrendsQuery = useCommunitySoldTrends(city, neighbourhood);
  const homeTypesQuery = useCommunityHomeTypes(city, neighbourhood);

  const statsLoading = isQueryLoading(statsQuery);
  const trendsLoading = isQueryLoading(trendsQuery);
  const censusLoading = isQueryLoading(censusQuery);
  const wpLoading = isQueryLoading(wpQuery);
  const amenitiesLoading = isQueryLoading(amenitiesQuery);
  const soldTrendsLoading = isQueryLoading(soldTrendsQuery);
  const homeTypesLoading = isQueryLoading(homeTypesQuery);

  const stats = (statsQuery.data ?? null) as CatalogStats | null;
  const trends = (trendsQuery.data ?? null) as MarketTrends | null;
  const census = (censusQuery.data ?? null) as CensusProfile | null;
  const wpCommunity = wpQuery.data ?? null;
  const amenities = amenitiesQuery.data ?? null;
  const soldTrends =
    soldTrendsQuery.data ?? emptySoldTrends(city, neighbourhood);
  const homeTypes = homeTypesQuery.data ?? [];

  const activityRows = comparisonRows(
    trends?.series ?? [],
    soldTrends.unavailable ? [] : soldTrends.months.slice(-12),
    trends?.activeCurrent ?? null,
  );
  const activityLoading = trendsLoading || soldTrendsLoading;

  const series = (trends?.series ?? []).filter((point) => point.medianListPrice !== null);
  const countsByName = new Map(homeTypes.map((row) => [row.name, row.count]));
  const typeSlices = [
    ...HOME_TYPE_DISTRIBUTION.map((slice) => ({
      name: slice.name,
      count: countsByName.get(slice.name) ?? 0,
    })),
    ...(countsByName.get("Other") ? [{ name: "Other", count: countsByName.get("Other")! }] : []),
  ];
  const latestNew = trends?.series.at(-1)?.newListings;
  const placeLabel =
    [neighbourhood, city].filter((part): part is string => Boolean(part?.trim())).join(", ") ||
    city ||
    neighbourhood ||
    "this area";

  const censusSettled = censusQuery.isFetched;
  const { metrics, distributions, source } = censusLoading
    ? { metrics: [] as InsightMetric[], distributions: {}, source: "" }
    : insightsFromCensus(census, censusSettled);

  const anyLoading =
    statsLoading ||
    trendsLoading ||
    censusLoading ||
    amenitiesLoading ||
    soldTrendsLoading ||
    homeTypesLoading;

  return (
    <div className="space-y-8" aria-busy={anyLoading}>
      {censusLoading ? (
        <InsightsSkeleton placeLabel={placeLabel} />
      ) : (
        <NeighbourhoodInsightsCard
          placeLabel={placeLabel}
          metrics={metrics}
          distributions={distributions}
          source={source}
        />
      )}

      {wpLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : wpCommunity?.whyFamiliesLove ? (
        <p className="text-[14px] leading-relaxed text-ink-soft">{wpCommunity.whyFamiliesLove}</p>
      ) : null}

      <div>
        <h2 className="mb-1 text-[20px] font-semibold text-ink">Community Statistics</h2>
        <p className="mb-5 text-[13px] text-ink-muted">
          {statsLoading || trendsLoading
            ? "Loading active listing figures for this area…"
            : city
              ? `Active listings in ${city}. These are asking prices, not sold prices.`
              : "This listing has no city, so community figures are unavailable."}
        </p>
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <Stat
            label="Median Price"
            value={stats?.medianListPrice ? formatPrice(stats.medianListPrice) : null}
            loading={statsLoading}
          />
          <Stat
            label="New Listings"
            value={latestNew != null ? String(latestNew) : null}
            loading={trendsLoading}
          />
          <Stat
            label="Active Listings"
            value={trends?.activeCurrent != null ? String(trends.activeCurrent) : null}
            loading={trendsLoading}
          />
        </div>
        {!trendsLoading && yearChange(series) ? (
          <p className="mb-2 text-[12px] font-medium text-ink">12 months: {yearChange(series)}</p>
        ) : null}
        {!statsLoading && stats?.disclaimer ? (
          <p className="mt-3 text-[11px] text-ink-subtle">{stats.disclaimer}</p>
        ) : null}
      </div>

      {trendsLoading ? (
        <ChartSkeleton
          title="Community Median Price"
          subtitle="Loading asking-price trend…"
        />
      ) : series.length > 1 ? (
        <TrendChart
          points={series.map((point) => ({
            month: point.month,
            median: point.medianListPrice!,
            mean: point.meanListPrice,
          }))}
          city={city}
        />
      ) : null}

      {city ? (
        <div className="rounded-2xl border border-line p-4 sm:p-5">
          <h3 className="mb-1 text-[15px] font-semibold text-ink">Sold, Active and New Listing</h3>
          <p className="mb-4 text-[12px] text-ink-muted">
            {activityLoading
              ? "Loading sold, active and new listing activity…"
              : `Closed sales, active inventory and new listings${
                  placeLabel !== "this area" ? ` in ${placeLabel}` : city ? ` in ${city}` : ""
                }.`}
          </p>
          {activityLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : soldTrendsLocked || soldTrends.soldLocked ? (
            <SoldLockedEmptyState
              title="Sign in to view sold market activity"
              description="Closed-sale figures for this community are available after you sign in."
            />
          ) : soldTrends.unavailable && activityRows.every((row) => row.sold === 0) ? (
            <p className="rounded-control bg-surface-alt px-4 py-8 text-center text-small text-ink-muted">
              Sold, active and new listing figures are temporarily unavailable for this area.
            </p>
          ) : (
            <SalesListingsChart rows={activityRows} />
          )}
        </div>
      ) : null}

      {city ? (
        homeTypesLoading ? (
          <ChartSkeleton
            title={`Property Type Distribution — ${placeLabel !== "this area" ? placeLabel : city}`}
            subtitle="Loading home-type mix…"
          />
        ) : (
          <TypeSplit slices={typeSlices} city={placeLabel !== "this area" ? placeLabel : city} />
        )
      ) : null}

      {latitude !== null && longitude !== null ? (
        amenitiesLoading ? (
          <AmenitiesSkeleton />
        ) : amenities ? (
          <AmenitiesSection amenities={amenities} />
        ) : null
      ) : null}
    </div>
  );
}

function InsightsSkeleton({ placeLabel }: { placeLabel: string }) {
  return (
    <div className="rounded-2xl border border-line p-5" aria-busy="true">
      <h2 className="mb-2 text-[18px] font-semibold text-ink">Neighbourhood Insights</h2>
      <p className="mb-5 text-[13px] text-ink-muted">
        Loading demographics, income, and lifestyle data for {placeLabel}…
      </p>
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="rounded-xl bg-surface-alt p-3.5">
            <Skeleton className="mb-2 h-3 w-20" />
            <Skeleton className="h-5 w-16" />
          </div>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-24 rounded-full" />
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-4 w-full" />
        ))}
      </div>
    </div>
  );
}

function ChartSkeleton({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="rounded-2xl border border-line p-4 sm:p-5" aria-busy="true">
      <h3 className="mb-1 text-[15px] font-semibold text-ink">{title}</h3>
      <p className="mb-4 text-[12px] text-ink-muted">{subtitle}</p>
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

function AmenitiesSkeleton() {
  return (
    <section aria-busy="true">
      <h2 className="text-h2 text-ink">What&rsquo;s nearby</h2>
      <p className="mt-1 text-caption text-ink-muted">Finding places within 1.5 km…</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-surface border border-line p-4 sm:p-5">
            <Skeleton className="mb-3 h-4 w-28" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function insightsFromCensus(
  census: CensusProfile | null,
  settled: boolean,
): {
  metrics: InsightMetric[];
  distributions: Partial<Record<InsightCategory, InsightDistribution[]>>;
  source: string;
} {
  if (!census) {
    // Only fall back to the demo profile after the census request settles.
    if (!settled) {
      return { metrics: [], distributions: {}, source: "" };
    }
    return {
      metrics: REFERENCE_INSIGHT_METRICS,
      distributions: REFERENCE_DISTRIBUTIONS,
      source: "Source: Statistics Canada — 2021 Census",
    };
  }

  const metrics: InsightMetric[] = [
    census.population > 0
      ? { label: "Population", value: census.population.toLocaleString("en-CA") }
      : null,
    census.medianAge > 0 ? { label: "Avg. Age", value: String(census.medianAge) } : null,
    census.averageHouseholdIncome
      ? { label: "Avg. HH Income", value: census.averageHouseholdIncome }
      : null,
    census.rentersPct ? { label: "Renters", value: census.rentersPct } : null,
    census.immigrantsPct ? { label: "Immigrants", value: census.immigrantsPct } : null,
    census.avgHomeValue ? { label: "Avg. Home Value", value: census.avgHomeValue } : null,
    census.condosPct ? { label: "Condos", value: census.condosPct } : null,
    census.householdsWithChildrenPct
      ? { label: "Households w/ Children", value: census.householdsWithChildrenPct }
      : null,
    census.notInLabourForcePct
      ? { label: "Not in Labour Force", value: census.notInLabourForcePct }
      : null,
  ].filter((row): row is InsightMetric => row !== null);

  const distributions: Partial<Record<InsightCategory, InsightDistribution[]>> = {
    "Household Income":
      census.incomeDistribution.length > 0
        ? census.incomeDistribution
        : REFERENCE_DISTRIBUTIONS["Household Income"],
    Age:
      census.ageDistribution.length > 0
        ? census.ageDistribution
        : REFERENCE_DISTRIBUTIONS.Age,
    Education:
      census.educationDistribution.length > 0
        ? census.educationDistribution
        : REFERENCE_DISTRIBUTIONS.Education,
    Ethnicity:
      census.ethnicityDistribution.length > 0
        ? census.ethnicityDistribution
        : REFERENCE_DISTRIBUTIONS.Ethnicity,
    Language:
      census.languageDistribution.length > 0
        ? census.languageDistribution
        : REFERENCE_DISTRIBUTIONS.Language,
    Construction:
      census.constructionDistribution.length > 0
        ? census.constructionDistribution
        : REFERENCE_DISTRIBUTIONS.Construction,
    Occupation:
      census.occupationDistribution.length > 0
        ? census.occupationDistribution
        : REFERENCE_DISTRIBUTIONS.Occupation,
  };

  return {
    metrics: metrics.length >= 6 ? metrics : REFERENCE_INSIGHT_METRICS,
    distributions,
    source: census.disclaimer?.startsWith("Source:")
      ? census.disclaimer
      : census.disclaimer || "Source: Statistics Canada — 2021 Census",
  };
}

function Stat({
  label,
  value,
  loading = false,
}: {
  label: string;
  value: string | null;
  loading?: boolean;
}) {
  return (
    <div className="rounded-xl bg-surface-alt p-4">
      <div className="mb-1 text-[11px] text-ink-muted">{label}</div>
      {loading ? (
        <Skeleton className="mt-1 h-7 w-24" />
      ) : (
        <div className="text-[18px] font-semibold text-ink sm:text-[20px]">{value ?? "—"}</div>
      )}
    </div>
  );
}

function yearChange(points: Array<{ medianListPrice: number | null }>): string | null {
  const values = points
    .map((point) => point.medianListPrice)
    .filter((value): value is number => value !== null);
  if (values.length < 2 || values[0] === 0) return null;
  const pct = ((values[values.length - 1] - values[0]) / values[0]) * 100;
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

/** Merge catalogue new-listings with sold units, then back-fill active inventory. */
function comparisonRows(
  series: Array<{ month: string; newListings: number }>,
  sold: SoldTrends["months"],
  activeCurrent: number | null,
) {
  const rows = new Map<
    string,
    { month: string; sold: number; active: number; newListings: number }
  >();
  for (const point of series) {
    rows.set(point.month.slice(0, 7), {
      month: point.month,
      sold: 0,
      active: 0,
      newListings: point.newListings,
    });
  }
  for (const month of sold) {
    const key = month.month.slice(0, 7);
    const current = rows.get(key) ?? {
      month: month.month,
      sold: 0,
      active: 0,
      newListings: 0,
    };
    current.sold = month.unitsSold;
    rows.set(key, current);
  }
  const ordered = [...rows.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, row]) => row);
  if (ordered.length === 0) return ordered;

  if (activeCurrent != null && activeCurrent > 0) {
    ordered[ordered.length - 1]!.active = Math.round(activeCurrent);
    for (let i = ordered.length - 1; i >= 1; i--) {
      const newer = ordered[i]!;
      const older = ordered[i - 1]!;
      older.active = Math.max(0, Math.round(newer.active - newer.newListings + newer.sold));
    }
  }
  return ordered;
}
