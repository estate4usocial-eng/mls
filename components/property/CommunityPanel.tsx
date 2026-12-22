"use client";

import { useQuery } from "@tanstack/react-query";
import {
  getAskingPrices,
  getHomeTypeDistribution,
  getListingActivity,
  getSoldTrends,
  HOME_TYPE_DISTRIBUTION,
  type AskingPrices,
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
import { SoldLockedEmptyState } from "@/components/sold/SoldLockedOverlay";
import { useSoldLock } from "@/components/sold/useSoldLock";
import { Skeleton } from "@/components/ui/States";
import { activityRows as buildActivityRows } from "@/lib/market/activity";
import { resolveListingPostal } from "@/lib/precon/geocode";
import { formatNumber, formatPrice } from "@/lib/utils/format";
import { extractPostalFromText, normalizePostal } from "@/lib/utils/postal";

/**
 * Community tab for every listing type (sale, rent, assignment, precon).
 *
 * Every figure comes from a public source the backend keeps in sync:
 * - Neighbourhood Insights: StatCan 2021 Census Profile by FSA (imported).
 * - Asking prices, new listings, for-sale count: the whole TRREB board via
 *   AMPRE (for sale only), never this site's catalogue alone.
 * - Sold activity: AMPRE closed sales, after sign-in.
 * - What's nearby: OpenStreetMap places stored per map cell.
 * Fetches are split so sections paint independently with skeletons while loading.
 */

const STALE_MS = 5 * 60_000;

type CommunityArgs = {
  city: string | null;
  neighbourhood?: string | null;
  postalCode: string | null;
  /** Street address — used to resolve FSA when postal code is missing. */
  address?: string | null;
  latitude: number | null;
  longitude: number | null;
};

function fsaOf(postalCode: string | null | undefined): string {
  if (!postalCode?.trim()) return "";
  const normalized = normalizePostal(postalCode.trim()) ?? extractPostalFromText(postalCode);
  return normalized ? normalized.slice(0, 3) : "";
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

/** Fewer active listings than this and a neighbourhood median is noise. */
const MIN_COMMUNITY_ACTIVE = 10;

type ScopedAskingPrices = AskingPrices & { scope: "community" | "city" };

/**
 * Board-wide asking prices for the listing's neighbourhood, or for the whole
 * city when the neighbourhood is too small (or unknown to TRREB) for a
 * median to mean anything. `scope` says which, so the copy can name it.
 */
function useCommunityAskingPrices(city: string | null, neighbourhood?: string | null) {
  return useQuery({
    queryKey: ["property", "community", "asking-prices", city ?? "", neighbourhood ?? ""] as const,
    queryFn: async (): Promise<ScopedAskingPrices | null> => {
      if (!city) return null;
      if (neighbourhood?.trim()) {
        const local = await getAskingPrices(city, 12, { community: neighbourhood });
        if (local && (local.activeCount ?? 0) >= MIN_COMMUNITY_ACTIVE && local.months.length > 1) {
          return { ...local, scope: "community" };
        }
      }
      const wide = await getAskingPrices(city, 12);
      return wide ? { ...wide, scope: "city" } : null;
    },
    staleTime: STALE_MS,
  });
}

function useCommunityCensus(fsa: string, enabled = true) {
  return useQuery({
    queryKey: ["property", "community", "census", fsa] as const,
    queryFn: () => (fsa ? getCensusProfile(fsa).catch(() => null) : Promise.resolve(null)),
    enabled: enabled && Boolean(fsa),
    staleTime: STALE_MS,
  });
}

/** Prefer the listing postal; otherwise geocode address/city to an FSA. */
function useResolvedFsa(
  postalCode: string | null,
  address: string | null | undefined,
  city: string | null,
) {
  const direct = fsaOf(postalCode);
  const needsLookup = !direct && Boolean((address ?? "").trim() || (city ?? "").trim());
  const lookup = useQuery({
    queryKey: ["property", "community", "resolve-fsa", postalCode ?? "", address ?? "", city ?? ""] as const,
    queryFn: async () => fsaOf(await resolveListingPostal({ postalCode, address, city })),
    enabled: needsLookup,
    staleTime: STALE_MS,
  });
  if (direct) return { fsa: direct, loading: false };
  if (!needsLookup) return { fsa: "", loading: false };
  return {
    fsa: lookup.data ?? "",
    loading: isQueryLoading(lookup),
  };
}

function useCommunityWp(city: string | null, neighbourhood?: string | null) {
  return useQuery({
    queryKey: ["property", "community", "wp", city ?? "", neighbourhood ?? ""] as const,
    queryFn: () => getWpCommunityProfile(city, neighbourhood).catch(() => null),
    staleTime: STALE_MS,
  });
}

function useCommunityAmenities(latitude: number | null, longitude: number | null) {
  return useQuery({
    queryKey: ["property", "community", "amenities", latitude, longitude] as const,
    queryFn: () =>
      latitude !== null && longitude !== null
        ? getNearbyAmenities(latitude, longitude).catch(() => emptyAmenities())
        : Promise.resolve(null),
    staleTime: STALE_MS,
    // An area the backend is still collecting fills in on its own.
    refetchInterval: (query) => (query.state.data?.pending ? 60_000 : false),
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

/** Board-wide new listings per month and for-sale count (TRREB, public). */
function useCommunityActivity(city: string | null, neighbourhood?: string | null) {
  return useQuery({
    queryKey: ["property", "community", "activity", city ?? "", neighbourhood ?? ""] as const,
    queryFn: () =>
      city ? getListingActivity(city, 12, { community: neighbourhood ?? undefined }) : Promise.resolve(null),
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
  useCommunityAskingPrices(args.city, args.neighbourhood);
  useCommunityCensus(fsa);
  useCommunityWp(args.city, args.neighbourhood);
  useCommunityAmenities(args.latitude, args.longitude);
  useCommunitySoldTrends(args.city, args.neighbourhood);
  useCommunityActivity(args.city, args.neighbourhood);
  useCommunityHomeTypes(args.city, args.neighbourhood);
  return null;
}

export function CommunityPanel({
  city,
  neighbourhood,
  postalCode,
  address,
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
  const { fsa, loading: fsaLoading } = useResolvedFsa(postalCode, address, city);

  const askingQuery = useCommunityAskingPrices(city, neighbourhood);
  const censusQuery = useCommunityCensus(fsa, !fsaLoading);
  const wpQuery = useCommunityWp(city, neighbourhood);
  const amenitiesQuery = useCommunityAmenities(latitude, longitude);
  const soldTrendsQuery = useCommunitySoldTrends(city, neighbourhood);
  const activityQuery = useCommunityActivity(city, neighbourhood);
  const homeTypesQuery = useCommunityHomeTypes(city, neighbourhood);

  const askingLoading = isQueryLoading(askingQuery);
  const censusLoading = fsaLoading || isQueryLoading(censusQuery);
  const wpLoading = isQueryLoading(wpQuery);
  const amenitiesLoading = isQueryLoading(amenitiesQuery);
  const soldTrendsLoading = isQueryLoading(soldTrendsQuery);
  const activityQueryLoading = isQueryLoading(activityQuery);
  const homeTypesLoading = isQueryLoading(homeTypesQuery);

  const asking = askingQuery.data ?? null;
  const census = (censusQuery.data ?? null) as CensusProfile | null;
  const wpCommunity = wpQuery.data ?? null;
  const amenities = amenitiesQuery.data ?? null;
  const soldTrends =
    soldTrendsQuery.data ?? emptySoldTrends(city, neighbourhood);
  const homeTypes = homeTypesQuery.data ?? [];

  const activity = activityQuery.data ?? null;
  const soldHidden = soldTrendsLocked || soldTrends.soldLocked || soldTrends.unavailable;
  const activityRows = buildActivityRows(
    activity?.months ?? null,
    soldHidden ? null : soldTrends.months,
    12,
  );
  const activityLoading = activityQueryLoading || soldTrendsLoading;
  const activityNote = [
    soldTrendsLocked || soldTrends.soldLocked
      ? "Sign in to add closed sales."
      : soldTrends.unavailable
        ? "Closed sales are temporarily unavailable."
        : null,
    activity ? null : "New-listing counts are temporarily unavailable.",
  ]
    .filter(Boolean)
    .join(" ");

  const series = asking?.months ?? [];
  const countsByName = new Map(homeTypes.map((row) => [row.name, row.count]));
  const typeSlices = [
    ...HOME_TYPE_DISTRIBUTION.map((slice) => ({
      name: slice.name,
      count: countsByName.get(slice.name) ?? 0,
    })),
    ...(["Multi-family", "Other homes"] as const).flatMap((name) =>
      countsByName.get(name) ? [{ name, count: countsByName.get(name)! }] : [],
    ),
  ];
  // Last whole month on the board; the catalogue only holds live listings, so
  // its per-month count was far too low.
  const latestNew = activity?.months.at(-1)?.newListings ?? null;
  const forSaleNow = activity?.activeNow ?? asking?.activeCount ?? null;
  const placeLabel =
    [neighbourhood, city].filter((part): part is string => Boolean(part?.trim())).join(", ") ||
    city ||
    neighbourhood ||
    "this area";

  const censusSettled = !fsaLoading && (!fsa || censusQuery.isFetched);
  const { metrics, distributions, source } = censusLoading
    ? { metrics: [] as InsightMetric[], distributions: {}, source: "" }
    : insightsFromCensus(census, censusSettled);

  const askingPlace = asking?.scope === "community" ? placeLabel : city;

  const anyLoading =
    askingLoading ||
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
          {askingLoading
            ? "Loading figures for this area…"
            : city
              ? `For-sale homes on the TRREB board in ${askingPlace}. Prices are asking prices, not sold prices.`
              : "This listing has no city, so community figures are unavailable."}
        </p>
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <Stat
            label="Median asking price"
            value={asking?.activeMedian ? formatPrice(asking.activeMedian) : null}
            loading={askingLoading}
          />
          <Stat
            label="New listings last month"
            value={latestNew != null ? formatNumber(latestNew) : null}
            loading={activityQueryLoading}
          />
          <Stat
            label="For sale now"
            value={forSaleNow != null ? formatNumber(forSaleNow) : null}
            loading={activityQueryLoading && askingLoading}
          />
        </div>
        {!askingLoading && yearChange(series) ? (
          <p className="mb-2 text-[12px] font-medium text-ink">
            Median asking price of new listings, {series[0].month} to {series[series.length - 1].month}:{" "}
            {yearChange(series)}
          </p>
        ) : null}
        {!askingLoading && asking ? (
          <p className="mt-3 text-[11px] text-ink-subtle">
            Source: TRREB via AMPRE, for-sale listings priced $10,000 and up.
            {asking.stale ? " Showing the last available figures." : ""}
          </p>
        ) : null}
      </div>

      {askingLoading ? (
        <ChartSkeleton title="Median asking price" subtitle="Loading asking-price trend…" />
      ) : series.length > 1 ? (
        <TrendChart
          points={series.map((point) => ({
            month: point.month,
            median: point.medianListPrice,
            mean: null,
          }))}
          city={askingPlace}
          title="Median asking price"
          note="Homes newly listed for sale each month, across the TRREB board."
        />
      ) : null}

      {city ? (
        <div className="rounded-2xl border border-line p-4 sm:p-5">
          <h3 className="mb-1 text-[15px] font-semibold text-ink">Sold and new listings</h3>
          <p className="mb-4 text-[12px] text-ink-muted">
            {activityLoading
              ? "Loading monthly sales and new listings…"
              : `Homes sold and newly listed for sale each month${
                  placeLabel !== "this area" ? ` in ${placeLabel}` : city ? ` in ${city}` : ""
                }, from TRREB.`}
          </p>
          {activityLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : (soldTrendsLocked || soldTrends.soldLocked) && !activity ? (
            <SoldLockedEmptyState
              title="Sign in to view sold market activity"
              description="Closed-sale figures for this community are available after you sign in."
            />
          ) : (
            <SalesListingsChart rows={activityRows} note={activityNote || null} />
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
  // Never invent a shared demo profile — that made every listing's Community
  // tab look identical when the FSA census call was skipped or empty.
  if (!census) {
    return { metrics: [], distributions: {}, source: settled ? "" : "" };
  }

  const metrics: InsightMetric[] = [
    census.population > 0
      ? { label: "Population", value: census.population.toLocaleString("en-CA") }
      : null,
    census.medianAge > 0 ? { label: "Median Age", value: String(census.medianAge) } : null,
    census.averageHouseholdIncome
      ? { label: "Avg. HH Income", value: census.averageHouseholdIncome }
      : null,
    census.rentersPct ? { label: "Renters", value: census.rentersPct } : null,
    census.immigrantsPct ? { label: "Immigrants", value: census.immigrantsPct } : null,
    census.avgHomeValue ? { label: "Avg. Home Value", value: census.avgHomeValue } : null,
    census.condosPct ? { label: "Condos", value: census.condosPct } : null,
    census.householdsWithChildrenPct
      ? { label: "Families w/ Children", value: census.householdsWithChildrenPct }
      : null,
    census.notInLabourForcePct
      ? { label: "Not in Labour Force", value: census.notInLabourForcePct }
      : null,
  ].filter((row): row is InsightMetric => row !== null);

  const distributions: Partial<Record<InsightCategory, InsightDistribution[]>> = {};
  if (census.incomeDistribution.length > 0) distributions["Household Income"] = census.incomeDistribution;
  if (census.ageDistribution.length > 0) distributions.Age = census.ageDistribution;
  if (census.educationDistribution.length > 0) distributions.Education = census.educationDistribution;
  if (census.ethnicityDistribution.length > 0) distributions.Ethnicity = census.ethnicityDistribution;
  if (census.languageDistribution.length > 0) distributions.Language = census.languageDistribution;
  if (census.constructionDistribution.length > 0) distributions.Construction = census.constructionDistribution;
  if (census.occupationDistribution.length > 0) distributions.Occupation = census.occupationDistribution;

  return {
    metrics,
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

function yearChange(points: Array<{ medianListPrice: number }>): string | null {
  const values = points
    .map((point) => point.medianListPrice)
    .filter((value): value is number => value !== null);
  if (values.length < 2 || values[0] === 0) return null;
  const pct = ((values[values.length - 1] - values[0]) / values[0]) * 100;
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

