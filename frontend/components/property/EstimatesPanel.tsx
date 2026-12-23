"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { searchProperties } from "@/lib/api/properties";
import { estimateValue } from "@/lib/api/valuation";
import type { PropertyDetail, PropertySummary } from "@/lib/types/domain";
import { formatPrice } from "@/lib/utils/format";
import { Skeleton } from "@/components/ui/States";

/**
 * Estimates tab — valuation + rent comps fetched in the browser so Network
 * shows `/api/mls/…` JSON.
 *
 * Prefetch via `PrefetchPropertyEstimates` on the property page so the AVM
 * starts before the buyer opens this tab. Queries are split so rent comps can
 * paint while the slower estimate is still running; skeletons replace dashes
 * until each request settles.
 */

const ESTIMATE_STALE_MS = 5 * 60_000;

function estimateQueryKey(listingKey: string) {
  return ["property", "estimates", "avm", listingKey] as const;
}

function rentsQueryKey(listingKey: string, city: string | null) {
  return ["property", "estimates", "rents", listingKey, city ?? ""] as const;
}

function estimateInput(property: PropertyDetail) {
  return {
    listingKey: property.id,
    latitude: property.latitude,
    longitude: property.longitude,
    postalCode: property.postalCode ?? undefined,
    city: property.community ?? undefined,
    propertySubType: property.propertySubType ?? property.type ?? undefined,
    bedroomsTotal: property.beds,
    bathroomsTotal: property.baths,
    livingArea: property.sqft,
    parkingTotal: property.parkingTotal,
    lotFrontage: property.lotFrontage,
  };
}

function usePropertyEstimate(property: PropertyDetail) {
  return useQuery({
    queryKey: estimateQueryKey(property.id),
    queryFn: () => estimateValue(estimateInput(property)).catch(() => null),
    staleTime: ESTIMATE_STALE_MS,
  });
}

function usePropertyRentComps(property: PropertyDetail) {
  const city = property.community;
  return useQuery({
    queryKey: rentsQueryKey(property.id, city),
    queryFn: async () => {
      if (!city) return emptyList();
      return searchProperties({
        city,
        transaction: "rent",
        status: "Active",
        limit: 12,
      }).catch(() => emptyList());
    },
    staleTime: ESTIMATE_STALE_MS,
  });
}

/** Warm the estimate + rent caches as soon as the listing page mounts. */
export function PrefetchPropertyEstimates({ property }: { property: PropertyDetail }) {
  usePropertyEstimate(property);
  usePropertyRentComps(property);
  return null;
}

export function EstimatesPanel({ property }: { property: PropertyDetail }) {
  const estimateQuery = usePropertyEstimate(property);
  const rentsQuery = usePropertyRentComps(property);

  const estimatePending =
    estimateQuery.isPending || (estimateQuery.isFetching && estimateQuery.data === undefined);
  const rentsPending =
    rentsQuery.isPending || (rentsQuery.isFetching && rentsQuery.data === undefined);
  const estimateSettled = estimateQuery.isFetched;

  const estimate = estimateQuery.data ?? null;
  const rents = rentsQuery.data ?? emptyList();
  const usable = estimate && !estimate.sparse && estimate.market > 0 ? estimate : null;

  const rentReady = property.isLease
    ? property.price
    : rentsPending
      ? null
      : medianPrice(rents.items);
  const rentLoading = !property.isLease && rentsPending;

  const value = usable?.market ?? (property.isLease ? null : property.price);
  const yieldPct =
    rentReady && value && value > 0 ? ((rentReady * 12) / value) * 100 : null;
  const yieldLoading = rentLoading || (estimatePending && !property.isLease && !property.price);
  const listedDays = property.daysOnMarket;

  const headline = estimatePending
    ? "Calculating a modelled value from recent sales…"
    : usable
      ? "Current valuation based on market comparables. This is a beta estimate, not an appraisal."
      : "A modelled value is not available for this listing yet.";

  return (
    <div className="rounded-2xl bg-surface-alt p-4 sm:p-6" aria-busy={estimatePending || rentsPending}>
      <h2 className="mb-1 text-[20px] font-semibold text-ink">Home Value Estimate</h2>
      <p className="mb-4 text-[13px] text-ink-muted">{headline}</p>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile
          label="Estimated Value"
          value={usable ? formatPrice(usable.market) : null}
          loading={estimatePending}
        />
        <Tile
          label="Estimated Rent"
          value={rentReady ? `${formatPrice(rentReady)}/mo` : null}
          loading={rentLoading}
        />
        <Tile
          label="Rental Yield"
          value={yieldPct !== null ? `${yieldPct.toFixed(1)}%` : null}
          loading={Boolean(yieldLoading)}
        />
        <Tile
          label="Days on market"
          value={listedDays !== null ? `${listedDays} day(s)` : null}
        />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3 sm:gap-4">
        <RatingCard label="School" filled={0} tone="text-line" note="No rating on file" />
        <RatingCard
          label="Growth"
          filled={usable ? trendStars(usable.trendPct30d) : 0}
          tone="text-navy"
          loading={estimatePending}
          note={
            estimatePending
              ? "Checking recent price trend…"
              : usable && Number.isFinite(usable.trendPct30d)
                ? `${usable.trendPct30d > 0 ? "+" : ""}${usable.trendPct30d.toFixed(1)}% in 30 days`
                : "No trend yet"
          }
        />
        <RatingCard
          label="Rental"
          filled={yieldPct !== null ? yieldStars(yieldPct) : 0}
          tone="text-purple-500"
          loading={Boolean(yieldLoading)}
          note={
            yieldLoading
              ? "Gathering local rent comps…"
              : yieldPct !== null
                ? `${yieldPct.toFixed(1)}% gross yield`
                : "No rent comps"
          }
        />
      </div>
      {estimateSettled && !usable ? (
        <Link
          href="/home-evaluation"
          className="mt-4 inline-flex rounded-xl bg-navy px-4 py-2.5 text-[13px] font-medium text-white hover:bg-navy-deep"
        >
          Get a free evaluation
        </Link>
      ) : null}
    </div>
  );
}

function Tile({
  label,
  value,
  loading = false,
}: {
  label: string;
  value: string | null;
  loading?: boolean;
}) {
  return (
    <div className="rounded-xl bg-white p-4">
      <div className="mb-1 text-[11px] text-ink-muted">{label}</div>
      {loading ? (
        <Skeleton className="mt-1 h-7 w-24" />
      ) : (
        <div className="text-[18px] font-semibold text-ink sm:text-[20px]">
          {value ?? "—"}
        </div>
      )}
    </div>
  );
}

function RatingCard({
  label,
  filled,
  tone,
  note,
  loading = false,
}: {
  label: string;
  filled: number;
  tone: string;
  note: string;
  loading?: boolean;
}) {
  return (
    <div className="rounded-xl bg-white p-4">
      <div className="mb-1.5 text-[12px] text-ink-muted">{label}</div>
      {loading ? (
        <>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-2 h-3 w-36" />
        </>
      ) : (
        <>
          <div className="flex gap-0.5" aria-label={`${filled} of 5`}>
            {[1, 2, 3, 4, 5].map((star) => (
              <span key={star} className={`text-[16px] ${star <= filled ? tone : "text-line"}`}>
                ★
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-ink-muted">{note}</p>
        </>
      )}
    </div>
  );
}

function emptyList() {
  return {
    items: [] as PropertySummary[],
    total: 0,
    nextOffset: null,
    previousOffset: null,
    approximate: false,
    truncated: false,
    soldLocked: false,
  };
}

function medianPrice(items: PropertySummary[]): number | null {
  const prices = items
    .map((item) => item.price)
    .filter((price): price is number => price !== null && price > 0)
    .sort((a, b) => a - b);
  if (prices.length === 0) return null;
  const mid = Math.floor(prices.length / 2);
  return prices.length % 2 === 0
    ? Math.round((prices[mid - 1] + prices[mid]) / 2)
    : prices[mid];
}

function trendStars(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  if (pct <= -5) return 1;
  if (pct <= 0) return 2;
  if (pct < 2) return 3;
  if (pct < 5) return 4;
  return 5;
}

function yieldStars(pct: number): number {
  if (pct < 2) return 1;
  if (pct < 3) return 2;
  if (pct < 4) return 3;
  if (pct < 5) return 4;
  return 5;
}
