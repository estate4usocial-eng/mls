"use client";

import { SoldDataNotice } from "@/components/legal/ListingNotice";
import { canViewSold } from "@/lib/sold/gate";
import Link from "next/link";
import { ArrowLeft, ChevronDown, Info } from "lucide-react";
import { DaysOnMarketTrend, PriceVolumeChart, SoldNewChart } from "@/components/market/MarketCharts";
import { MarketFilterBar } from "@/components/market/MarketFilterBar";
import {
  BalanceGauge,
  CityCompare,
  InsightPanel,
  MarketSection,
  Panel,
  PanelTitle,
  PropertyMix,
  PulseTiles,
  SoldGate,
  type CompareCity,
} from "@/components/market/MarketSections";
import { WatchAreaButton } from "@/components/market/WatchAreaButton";
import { PendingContent, PendingLink } from "@/components/navigation/PendingNavigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/utils/cn";
import {
  getBulkCatalogStats,
  getHomeTypeDistribution,
  getListingActivity,
  getMarketCommunities,
  getSoldTrends,
  GTA_HEATMAP_CITIES,
  cleanCommunityName,
  MARKET_RANGES,
  SOLD_PROPERTY_TYPES,
  type ListingActivity,
  type SoldPropertyType,
  type SoldTrends,
} from "@/lib/api/market";
import { activityRows, isCompleteMonth } from "@/lib/market/activity";
import { monthName, readMarket } from "@/lib/market/insights";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import type { CityCatalogStat } from "@/lib/types/domain";
import {
  EMPTY,
  formatDate,
  formatMonthLabel,
  formatNumber,
  formatPrice,
  formatPriceCompact,
} from "@/lib/utils/format";

export type MarketFilters = {
  city: string;
  range: (typeof MARKET_RANGES)[number];
  type: SoldPropertyType | null;
  community: string | null;
};

/** One URL builder for every control, so filters carry over consistently. */
export function trendsHref(
  current: MarketFilters,
  next: Partial<{ city: string; range: string; type: string | null; community: string | null }>,
) {
  const query = new URLSearchParams();
  const city = next.city ?? current.city;
  query.set("city", city);
  const range = next.range ?? current.range.key;
  if (range !== MARKET_RANGES[0].key) query.set("range", range);
  const type = next.type === undefined ? current.type : next.type;
  if (type) query.set("type", type);
  const community =
    next.city && next.city !== current.city
      ? null
      : next.community === undefined
        ? current.community
        : next.community;
  if (community) query.set("community", community);
  return `/market-trends?${query}`;
}

const emptySold = (city: string, community: string | null, soldLocked = false): SoldTrends => ({
  city,
  windowMonths: 12,
  months: [],
  communities: [],
  community,
  soldLocked,
  unavailable: !soldLocked,
  generatedAt: null,
  stale: false,
});

/**
 * Market Trends: hero with the headline figures, sticky controls, then
 * Overview → Prices → Sales & listings → Homes for sale → Compare cities →
 * Communities. Each block has its own query, so the fast public figures show
 * while the slower sold feed (up to ~12s on a cold cache) is still loading.
 */
export function MarketBoard({ filters, cities: cityOptions }: { filters: MarketFilters; cities: string[] }) {
  const { city, range, type, community } = filters;
  const filtered = Boolean(type || community);
  const { user } = useAuth();
  const viewer = user?.id ?? "anon";
  const propertyType = (type || undefined) as SoldPropertyType | undefined;
  const place = community ?? city;
  const typeLabel = SOLD_PROPERTY_TYPES.find((option) => option.key === type)?.label ?? null;
  const scopeTitle = [place, typeLabel].filter(Boolean).join(" · ");

  const activityQuery = useMlsQuery<ListingActivity | null>(
    ["market", "activity", city, range.months, community, type],
    () => getListingActivity(city, range.months, { community: community || undefined, propertyType }),
    null,
  );
  const soldQuery = useMlsQuery<SoldTrends>(
    ["market", "sold", city, range.months, community, type, viewer],
    () =>
      user
        ? getSoldTrends(city, range.months, {}, { community: community || undefined, propertyType })
        : Promise.resolve(emptySold(city, community, true)),
    emptySold(city, community),
  );
  // The community picker lists every community with sales in the city, so it
  // needs the unfiltered city series when a community or type is chosen.
  const citySoldQuery = useMlsQuery<SoldTrends | null>(
    ["market", "sold-city", city, range.months, viewer, filtered],
    () => (user && filtered ? getSoldTrends(city, range.months, {}, {}) : Promise.resolve(null)),
    null,
  );
  // Every community with active listings (public), so the picker is complete
  // for everyone; sold communities are added on top when the viewer has them.
  const activeCommunitiesQuery = useMlsQuery<string[]>(
    ["market", "communities", city],
    () => getMarketCommunities(city),
    [],
  );
  const compareNames = Array.from(new Set([...GTA_HEATMAP_CITIES, city]));
  const citiesQuery = useMlsQuery<CityCatalogStat[]>(
    ["market", "cities", compareNames.join(","), viewer],
    () => getBulkCatalogStats({ cities: compareNames, includeSold: canViewSold(user) }),
    [],
  );
  const homeTypesQuery = useMlsQuery<Array<{ name: string; count: number }>>(
    ["market", "home-types", city, community],
    () => getHomeTypeDistribution(city, { community }),
    [],
  );

  const activity = activityQuery.data ?? null;
  const sold = soldQuery.data ?? emptySold(city, community);
  const soldLoading = soldQuery.isPending;
  const soldLocked = !canViewSold(user) || sold.soldLocked;
  const soldUnavailable = !soldLocked && !soldLoading && sold.unavailable;
  const soldMonths = soldLocked || sold.unavailable ? [] : completeMonths(sold.months, range.months);
  const reading = readMarket({
    place,
    activity: activity?.months ?? null,
    activeNow: activity?.activeNow ?? null,
    sold: soldLocked || sold.unavailable ? null : soldMonths,
  });
  const latest = reading.latestSold;

  const soldCommunities = (filtered ? citySoldQuery.data : sold)?.communities ?? [];
  const communities = mergeCommunities(
    [...soldCommunities.map((row) => row.name), ...(activeCommunitiesQuery.data ?? []), ...(community ? [community] : [])],
  );

  const hrefFor: Record<string, string> = {};
  for (const option of cityOptions) hrefFor[`city:${option}`] = trendsHref(filters, { city: option });
  hrefFor[`city:${city}`] ??= trendsHref(filters, { city });
  hrefFor["community:"] = trendsHref(filters, { community: null });
  for (const option of communities) hrefFor[`community:${option.name}`] = trendsHref(filters, { community: option.name });
  hrefFor["type:"] = trendsHref(filters, { type: null });
  for (const option of SOLD_PROPERTY_TYPES) hrefFor[`type:${option.key}`] = trendsHref(filters, { type: option.key });
  for (const option of MARKET_RANGES) hrefFor[`range:${option.key}`] = trendsHref(filters, { range: option.key });

  const cityStats = citiesQuery.data ?? [];
  const compareRows: CompareCity[] = compareNames.map((name) => {
    const row = cityStats.find((stat) => stat.city.toLowerCase() === name.toLowerCase());
    const soldPrice = soldLocked ? null : (row?.medianSoldPrice90d ?? null);
    return {
      city: name,
      href: trendsHref(filters, { city: name }),
      activeCount: row?.activeCount ?? 0,
      medianPrice: soldPrice ?? row?.medianListPrice ?? null,
      priceKind: soldPrice !== null ? "sold" : "list",
      sold90d: soldLocked ? null : (row?.soldCount90d ?? null),
    };
  });
  const selectedStats = cityStats.find((stat) => stat.city.toLowerCase() === city.toLowerCase()) ?? null;

  const chartRows = activityRows(activity?.months ?? null, soldLocked || sold.unavailable ? null : soldMonths, range.months);
  const domRows = soldMonths
    .filter((month): month is typeof month & { avgDaysOnMarket: number } => month.avgDaysOnMarket !== null)
    .map((month) => ({ month: month.month, days: month.avgDaysOnMarket }));
  const reports = [...soldCommunities].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 9);
  const reportMax = Math.max(...reports.map((row) => row.unitsSold), 1);
  const asOf = sold.generatedAt ?? activity?.generatedAt ?? null;
  const periodLabel = `last ${range.months} months`;
  // While the board feeds are out, the summary still has the asking figures.
  const insights =
    reading.insights.length > 0 || !selectedStats?.medianListPrice || community || type
      ? reading.insights
      : [
          {
            tone: "neutral" as const,
            text: `The median asking price in ${city} is ${formatPrice(selectedStats.medianListPrice)} across ${formatNumber(selectedStats.activeCount)} homes for sale on this site.`,
          },
          ...(selectedStats.meanListPrice
            ? [
                {
                  tone: "neutral" as const,
                  text: `The average asking price is ${formatPrice(selectedStats.meanListPrice)}; a few high-end listings pull it above the median.`,
                },
              ]
            : []),
        ];

  const tiles = [
    {
      label: latest ? `Median sold · ${monthName(latest.month, true)}` : "Median sold price",
      value: latest?.medianSoldPrice ? formatPriceCompact(latest.medianSoldPrice) : null,
      detail:
        reading.priceChangePct !== null && reading.firstSold
          ? `${Math.abs(reading.priceChangePct).toFixed(1)}% since ${formatMonthLabel(reading.firstSold.month)}`
          : null,
      tone: reading.priceChangePct === null ? "neutral" : reading.priceChangePct >= 0 ? "up" : "down",
      locked: soldLocked,
      loading: !soldLocked && soldLoading,
    },
    {
      label: "For sale now",
      value: activity?.activeNow != null ? formatNumber(activity.activeNow) : null,
      detail: activity ? "homes listed on the board" : activityQuery.isPending ? null : "temporarily unavailable",
      loading: activityQuery.isPending,
    },
    {
      label: reading.lastNew ? `New listings · ${monthName(reading.lastNew.month, true)}` : "New listings",
      value: reading.lastNew ? formatNumber(reading.lastNew.newListings) : null,
      detail:
        reading.newChangePct !== null
          ? `${Math.abs(reading.newChangePct).toFixed(0)}% ${reading.newChangePct >= 0 ? "more" : "fewer"} than the month before`
          : null,
      loading: activityQuery.isPending,
    },
    {
      label: "Days on market",
      value: latest?.avgDaysOnMarket != null ? `${Math.round(latest.avgDaysOnMarket)} days` : null,
      detail: latest?.saleToListRatio != null ? `sold at ${Math.round(latest.saleToListRatio * 100)}% of asking` : null,
      locked: soldLocked,
      loading: !soldLocked && soldLoading,
    },
  ] as const;

  return (
    <>
      <header className="relative overflow-hidden bg-ink">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_85%_-10%,rgba(201,169,106,0.22),transparent_60%),radial-gradient(40rem_24rem_at_0%_110%,rgba(91,143,185,0.18),transparent_60%)]"
        />
        <div className="container-page relative pb-10 pt-8 sm:pb-12 sm:pt-10">
          <Link
            href="/"
            className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-white/60 transition-colors hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Home
          </Link>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">GTA market trends</p>
          <h1 className="mt-2 text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] text-white sm:text-[48px]">
            {place} housing market
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] text-white/65">
            {[typeLabel ?? "All home types", community ? city : null, periodLabel].filter(Boolean).join(" · ")}
            {asOf ? ` · updated ${formatDate(asOf)}` : ""} · TRREB data
          </p>
          <div className="mt-8">
            <PulseTiles tiles={tiles.map((tile) => ({ ...tile }))} />
          </div>
        </div>
      </header>

      <div className="container-page space-y-12 pb-16 pt-6">
        <MarketFilterBar
          city={city}
          cities={cityOptions}
          community={community}
          type={type}
          rangeKey={range.key}
          communities={communities}
          hrefFor={hrefFor}
          showCommunities={reports.length > 0}
        />

        <PendingContent fallback={<BoardBodySkeleton />}>
          <div className="space-y-14">
            <MarketSection id="market-overview" eyebrow="Overview" title={`How ${scopeTitle} is doing`}>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                <InsightPanel
                  place={place}
                  insights={insights}
                  loading={activityQuery.isPending || citiesQuery.isPending || (!soldLocked && soldLoading)}
                  locked={soldLocked}
                />
                <BalanceGauge
                  balance={reading.balance}
                  monthLabel={reading.balance ? monthName(reading.balance.month, true) : null}
                  locked={soldLocked}
                  loading={!soldLocked && (soldLoading || activityQuery.isPending)}
                />
              </div>
            </MarketSection>

            <MarketSection
              id="market-prices"
              eyebrow="Prices"
              title="What homes sold for"
              description={`Median sold price each month with days on market, for ${scopeTitle}.`}
            >
              {soldLocked ? (
                <SoldGate place={place} />
              ) : soldLoading ? (
                <Skeleton className="h-80 rounded-2xl" />
              ) : soldUnavailable ? (
                <Panel>
                  <p className="text-small text-ink-muted">
                    Sold prices are temporarily unavailable. They&apos;ll appear here once the board&apos;s feed is back.
                  </p>
                </Panel>
              ) : soldMonths.length === 0 ? (
                <Panel>
                  <p className="text-small text-ink-muted">
                    No closed sales were recorded for {scopeTitle} in the {periodLabel}.
                  </p>
                </Panel>
              ) : (
                <Panel>
                  <PriceVolumeChart key={`price-${range.key}-${soldMonths.length}`} months={soldMonths} />
                  <details className="group mt-5 rounded-xl border border-line">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-small font-semibold text-ink [&::-webkit-details-marker]:hidden">
                      Month-by-month figures
                      <ChevronDown className="size-4 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <div className="border-t border-line px-4 pb-2">
                      <MonthlyTable title={scopeTitle} rows={[...soldMonths].reverse()} />
                    </div>
                  </details>
                  {sold.stale ? (
                    <p className="mt-3 text-[12px] text-ink-muted">These figures may be a few hours old.</p>
                  ) : null}
                </Panel>
              )}
            </MarketSection>

            <MarketSection
              id="market-activity"
              eyebrow="Sales & listings"
              title="Supply and demand"
              description="How many homes sold and how many came up for sale each month."
            >
              <div className={cn("grid gap-5", !soldLocked && "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]")}>
                <Panel>
                  <PanelTitle
                    title="Sold and new listings"
                    description={`${scopeTitle} · ${periodLabel}`}
                    aside={
                      activity?.activeNow != null ? (
                        <div className="rounded-xl bg-surface-alt px-3 py-2 text-right">
                          <p className="text-[18px] font-semibold tabular-nums text-ink">{formatNumber(activity.activeNow)}</p>
                          <p className="text-[11px] text-ink-muted">for sale now</p>
                        </div>
                      ) : null
                    }
                  />
                  {activityQuery.isPending && (soldLocked || soldLoading) ? (
                    <Skeleton className="h-56 rounded-xl" />
                  ) : (
                    <SoldNewChart
                      key={`sales-${range.key}-${chartRows.length}`}
                      rows={chartRows}
                      note={
                        [
                          soldLocked ? "Sign in to add monthly sales." : soldUnavailable ? "Monthly sales are temporarily unavailable." : null,
                          activity ? null : "New-listing counts are temporarily unavailable.",
                        ]
                          .filter(Boolean)
                          .join(" ") || null
                      }
                    />
                  )}
                </Panel>
                {!soldLocked ? (
                  <Panel>
                    <PanelTitle title="Days on market" description="Average days from listing to sale." />
                    {soldLoading ? (
                      <Skeleton className="h-56 rounded-xl" />
                    ) : soldUnavailable ? (
                      <p className="text-small text-ink-muted">Days on market are temporarily unavailable.</p>
                    ) : (
                      <DaysOnMarketTrend key={`dom-${range.key}-${domRows.length}`} rows={domRows} />
                    )}
                  </Panel>
                ) : null}
              </div>
            </MarketSection>

            <MarketSection
              id="market-homes"
              eyebrow="Homes for sale"
              title={`What's for sale in ${place}`}
              description="Homes listed for sale on this site today. Commercial, land and parking listings are left out."
            >
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <Panel>
                  <PanelTitle title="By home type" />
                  <PropertyMix rows={homeTypesQuery.data ?? []} loading={homeTypesQuery.isPending} />
                </Panel>
                <Panel>
                  <PanelTitle title={`Asking prices in ${city}`} description="All home types, homes for sale now." />
                  {citiesQuery.isPending ? (
                    <Skeleton className="h-40 rounded-xl" />
                  ) : (
                    <dl className="divide-y divide-line">
                      <AskingStat label="Median asking price" value={selectedStats?.medianListPrice ? formatPrice(selectedStats.medianListPrice) : EMPTY} />
                      <AskingStat label="Average asking price" value={selectedStats?.meanListPrice ? formatPrice(selectedStats.meanListPrice) : EMPTY} />
                      <AskingStat label="Listings on this site" value={selectedStats ? formatNumber(selectedStats.activeCount) : EMPTY} />
                    </dl>
                  )}
                  <PendingLink
                    href={`/listings?city=${encodeURIComponent(city)}`}
                    className="mt-5 inline-flex w-full items-center justify-center rounded-control bg-ink px-4 py-2.5 text-small font-semibold text-white transition hover:bg-ink/85"
                  >
                    Browse homes for sale in {city}
                  </PendingLink>
                </Panel>
              </div>
            </MarketSection>

            <MarketSection
              id="market-compare"
              eyebrow="Compare cities"
              title="How the GTA compares"
              description="Pick a city to open its market. Click a column to sort."
            >
              <CityCompare cities={compareRows} selected={city} loading={citiesQuery.isPending} />
            </MarketSection>

            {reports.length > 0 ? (
              <MarketSection
                id="market-communities"
                eyebrow="Communities"
                title={`Busiest communities in ${city}`}
                description={`Communities with the most sales in the ${periodLabel}. Pick one to see its market.`}
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {reports.map((row) => (
                    <PendingLink
                      key={row.name}
                      href={trendsHref(filters, { community: row.name })}
                      scroll={false}
                      className={cn(
                        "group rounded-2xl border bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:border-ink/40 hover:shadow-card-hover",
                        row.name === community ? "border-ink" : "border-line",
                      )}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[15px] font-semibold text-ink">{row.name}</span>
                        <span className="shrink-0 text-[13px] font-semibold tabular-nums text-ink">
                          {formatNumber(row.unitsSold)} <span className="font-normal text-ink-muted">sold</span>
                        </span>
                      </div>
                      <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-surface-alt">
                        <span className="block h-full rounded-full bg-gold" style={{ width: `${(row.unitsSold / reportMax) * 100}%` }} />
                      </span>
                      <span className="mt-3 block text-[12px] font-medium text-navy group-hover:underline">See this market →</span>
                    </PendingLink>
                  ))}
                </div>
              </MarketSection>
            ) : null}

            <WatchAreaButton label={community ? `${community}, ${city}` : city} />

            <details className="group rounded-2xl border border-line bg-surface-alt/60 px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-small font-semibold text-ink [&::-webkit-details-marker]:hidden">
                <Info className="size-4 text-ink-muted" aria-hidden />
                About this data
                <ChevronDown className="ml-auto size-4 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-small text-ink-soft">
                <li>
                  Sold prices, days on market, sale-to-list, monthly sales, new listings and homes for sale now come from
                  the Toronto Regional Real Estate Board (TRREB). They cover for-sale homes, refresh every few hours and
                  may be revised by the board.
                </li>
                <li>
                  Market balance is sales divided by new listings in the same month: under 40% favours buyers, over 60%
                  favours sellers. Months of supply is homes for sale now divided by average monthly sales over the last
                  three months.
                </li>
                <li>Asking prices and the home-type split come from the homes for sale on this site today.</li>
                <li>Monthly figures include whole months only; the current month is added once it ends.</li>
              </ul>
            </details>
            <SoldDataNotice />
          </div>
        </PendingContent>
      </div>
    </>
  );
}

function AskingStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3 first:pt-0">
      <dt className="text-[13px] text-ink-muted">{label}</dt>
      <dd className="text-[16px] font-semibold tabular-nums text-ink">{value}</dd>
    </div>
  );
}

/** Whole months with sales, oldest first, limited to the period. */
function completeMonths(months: SoldTrends["months"], rangeMonths: number): SoldTrends["months"] {
  return [...months]
    .filter((month) => isCompleteMonth(month.month) && month.unitsSold > 0)
    .sort((a, b) => a.month.slice(0, 7).localeCompare(b.month.slice(0, 7)))
    .slice(-rangeMonths);
}

function MonthlyTable({ title, rows }: { title: string; rows: SoldTrends["months"] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] border-collapse text-small">
        <caption className="sr-only">Monthly closed-sale statistics for {title}</caption>
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-ink-muted">
            <th scope="col" className="py-2 pr-4 font-medium">Month</th>
            <th scope="col" className="py-2 pr-4 font-medium">Median sold</th>
            <th scope="col" className="py-2 pr-4 font-medium">Days on market</th>
            <th scope="col" className="py-2 pr-4 font-medium">PDOM</th>
            <th scope="col" className="py-2 pr-4 font-medium">Sale-to-list</th>
            <th scope="col" className="py-2 font-medium">Homes sold</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const pdom = row.avgPropertyDaysOnMarket ?? row.avgDaysOnMarket;
            return (
              <tr key={row.month} className="border-b border-line/60 last:border-0">
                <th scope="row" className="py-2 pr-4 font-normal text-ink">{formatMonthLabel(row.month)}</th>
                <td className="py-2 pr-4 font-medium tabular-nums text-ink">
                  {row.medianSoldPrice ? formatPrice(row.medianSoldPrice) : EMPTY}
                </td>
                <td className="py-2 pr-4 tabular-nums text-ink-soft">
                  {row.avgDaysOnMarket === null ? EMPTY : Math.round(row.avgDaysOnMarket)}
                </td>
                <td className="py-2 pr-4 tabular-nums text-ink-soft">{pdom === null ? EMPTY : Math.round(pdom)}</td>
                <td className="py-2 pr-4 tabular-nums text-ink-soft">
                  {row.saleToListRatio === null ? EMPTY : `${(row.saleToListRatio * 100).toFixed(1)}%`}
                </td>
                <td className="py-2 tabular-nums text-ink-soft">{formatNumber(row.unitsSold)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function BoardSkeleton() {
  return (
    <div role="status" aria-label="Loading market data">
      <div className="bg-ink">
        <div className="container-page pb-12 pt-10">
          <Skeleton className="h-4 w-24 bg-white/10" />
          <Skeleton className="mt-6 h-12 w-2/3 bg-white/10" />
          <Skeleton className="mt-4 h-4 w-1/2 bg-white/10" />
          <div className="mt-8 grid grid-cols-2 gap-px lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-[7.25rem] rounded-none bg-white/10" />
            ))}
          </div>
        </div>
      </div>
      <div className="container-page space-y-8 pt-6">
        <Skeleton className="h-[5.5rem] rounded-2xl" />
        <BoardBodySkeleton />
      </div>
    </div>
  );
}

function BoardBodySkeleton() {
  return (
    <div className="space-y-8" role="status" aria-label="Loading market data">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
      <Skeleton className="h-80 rounded-2xl" />
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

/** Unique community names (first spelling wins), A to Z, for the picker. */
function mergeCommunities(names: string[]): Array<{ name: string; unitsSold: number }> {
  const byKey = new Map<string, string>();
  for (const raw of names) {
    const name = cleanCommunityName(raw);
    if (name && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name);
  }
  return [...byKey.values()]
    .sort((a, b) => a.localeCompare(b, "en-CA", { sensitivity: "base" }))
    .map((name) => ({ name, unitsSold: 0 }));
}
