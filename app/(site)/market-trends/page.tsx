import type { Metadata } from "next";
import { Suspense } from "react";
import { BoardSkeleton, MarketBoard, type MarketFilters } from "@/components/market/MarketTrendsBoard";
import { PendingNavigationProvider } from "@/components/navigation/PendingNavigation";
import {
  getMarketCities,
  marketCityName,
  MARKET_CITIES,
  cleanCommunityName,
  MARKET_RANGES,
  SOLD_PROPERTY_TYPES,
} from "@/lib/api/market";

export const metadata: Metadata = {
  title: "Market trends",
  description:
    "GTA housing market trends: median sold prices, days on market, sales and new listings, buyer's or seller's market, and city comparisons from TRREB data.",
  alternates: { canonical: "/market-trends" },
};

export const revalidate = 1800;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Market Trends shell: the city list loads on the server for the picker; the
 * board (hero figures, charts, comparisons) loads in the browser through
 * `/api/mls/…`, one query per section.
 */
export default async function MarketTrendsPage({ searchParams }: PageProps<"/market-trends">) {
  const params = await searchParams;
  const marketCities = await getMarketCities();
  // Old links may carry a district spelling ("Toronto C01"); show its city.
  const requested = marketCityName(first(params.city) ?? "");
  const city =
    marketCities.find((name) => name.toLowerCase() === requested.toLowerCase()) ??
    (requested.length >= 2 && requested.length <= 60 ? requested : null) ??
    marketCities[0] ??
    MARKET_CITIES[0];
  const filters: MarketFilters = {
    city,
    range: MARKET_RANGES.find((r) => r.key === first(params.range)) ?? MARKET_RANGES[0],
    type: SOLD_PROPERTY_TYPES.find((t) => t.key === first(params.type))?.key ?? null,
    // Old links may carry the board code ("4101 - Ottawa Centre").
    community: cleanCommunityName(first(params.community) ?? "").slice(0, 120) || null,
  };

  return (
    <PendingNavigationProvider>
      <Suspense fallback={<BoardSkeleton />}>
        <MarketBoard filters={filters} cities={marketCities} />
      </Suspense>
    </PendingNavigationProvider>
  );
}
