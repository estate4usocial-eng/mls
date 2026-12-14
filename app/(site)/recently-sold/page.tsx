import type { Metadata } from "next";
import { Suspense } from "react";
import { RecentSalesList, RecentSalesSkeleton } from "@/components/market/RecentSalesList";
import { RecentlySoldFilters } from "@/components/market/RecentlySoldFilters";
import { PendingContent, PendingNavigationProvider } from "@/components/navigation/PendingNavigation";
import { Eyebrow } from "@/components/ui/Badge";
import { RECENT_SALES_DAYS } from "@/lib/api/market";
import { SITE_COMMUNITIES } from "@/lib/constants/communities";

export const metadata: Metadata = {
  title: "Recently sold homes",
  description:
    "Homes that recently sold in 86 Ontario communities: sold price, asking price, days on market and sale date.",
  alternates: { canonical: "/recently-sold" },
};

/** The 86 communities, A–Z, for the city picker. */
const CITIES = [...SITE_COMMUNITIES].sort((a, b) => a.localeCompare(b, "en-CA"));
const DEFAULT_CITY = "Toronto";
const DEFAULT_DAYS = 30;

/**
 * Recently Sold Listings (scope #7, HouseSigma footer link). The shell and
 * pickers render on the server; the list itself is client-side and sign-in
 * gated (see RecentSalesList). City and period live in the URL.
 */
export default async function RecentlySoldPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawCity = Array.isArray(params.city) ? params.city[0] : params.city;
  const city = CITIES.find((c) => c.toLowerCase() === rawCity?.toLowerCase()) ?? DEFAULT_CITY;
  const rawDays = Number(Array.isArray(params.days) ? params.days[0] : params.days);
  const days = (RECENT_SALES_DAYS as readonly number[]).includes(rawDays) ? rawDays : DEFAULT_DAYS;
  const page = Math.max(1, Number(Array.isArray(params.page) ? params.page[0] : params.page) || 1);

  return (
    <PendingNavigationProvider>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>Sold data</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Recently sold homes</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            What homes actually sold for, compared with their asking price. Pick a community and a period.
          </p>
          <RecentlySoldFilters city={city} days={days} cities={CITIES} />
        </div>
      </header>

      <div className="container-page py-8 sm:py-10">
        {/* The list reads auth state, which only exists in the browser. */}
        <PendingContent fallback={<RecentSalesSkeleton />}>
          <Suspense fallback={<RecentSalesSkeleton />}>
            <RecentSalesList city={city} days={days} page={page} />
          </Suspense>
        </PendingContent>
      </div>
    </PendingNavigationProvider>
  );
}
