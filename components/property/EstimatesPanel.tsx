"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SoldDataNotice } from "@/components/legal/ListingNotice";
import { useAuth } from "@/components/providers/AuthProvider";
import { SoldLockedEmptyState } from "@/components/sold/SoldLockedOverlay";
import { canViewSold } from "@/lib/sold/gate";
import { estimateValue } from "@/lib/api/valuation";
import type { PropertyDetail } from "@/lib/types/domain";
import { formatDate, formatPrice } from "@/lib/utils/format";
import { schoolsQuery, zonedSchoolsQuery } from "@/lib/queries/propertyDetail";
import { schoolScore } from "@/lib/property/schoolScore";
import { summarizeEstimates } from "@/lib/property/estimates";
import { Skeleton } from "@/components/ui/States";

/**
 * Estimates tab: value and rent come from one `/api/mls/valuation/estimate`
 * call, which reads the listing's own record. `PrefetchPropertyEstimates` on
 * the property page starts it before the buyer opens this tab.
 */

const ESTIMATE_STALE_MS = 5 * 60_000;

function usePropertyEstimate(property: PropertyDetail) {
  const { user } = useAuth();
  const allowed = canViewSold(user);
  const query = useQuery({
    queryKey: ["property", "estimates", "avm", property.id, user?.id ?? "anon"] as const,
    // Built on sold prices, so board rules keep it for people who may see those.
    enabled: allowed,
    // Only the key: the server has exact figures where the page has rounded ones.
    queryFn: () => estimateValue({ listingKey: property.id, source: "listing" }).catch(() => null),
    staleTime: ESTIMATE_STALE_MS,
  });
  return { query, allowed };
}

/** Warm the estimate as soon as the listing page mounts. */
export function PrefetchPropertyEstimates({ property }: { property: PropertyDetail }) {
  usePropertyEstimate(property);
  return null;
}

export function EstimatesPanel({ property }: { property: PropertyDetail }) {
  const { query, allowed } = usePropertyEstimate(property);
  const pending = query.isPending || (query.isFetching && query.data === undefined);
  const view = summarizeEstimates(property, query.data ?? null);

  if (!allowed || query.data?.soldLocked) {
    return (
      <SoldLockedEmptyState
        title="Sign in to see value and rent estimates"
        description="Our estimates use sold and leased prices, which MLS® rules keep for people with a free account."
      />
    );
  }

  const headline = pending
    ? "Calculating from recent sales and leases nearby…"
    : view.value
      ? `Based on ${view.value.sales} completed sales of similar homes nearby. A computer estimate, not an appraisal.`
      : property.isLease
        ? "Rental figures for this listing."
        : query.data?.message || "Too few similar homes sold nearby to estimate this home's value reliably.";

  return (
    <div className="rounded-2xl bg-surface-alt p-4 sm:p-6" aria-busy={pending}>
      <h2 className="mb-1 text-[20px] font-semibold text-ink">Home Value Estimate</h2>
      <p className="mb-4 text-[13px] text-ink-muted">{headline}</p>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile
          label="Estimated Value"
          value={view.value ? formatPrice(view.value.amount) : null}
          note={
            view.value
              ? `${formatPrice(view.value.low)} – ${formatPrice(view.value.high)} · ${view.value.confidence} confidence${
                  view.sold ? `. Sold for ${formatPrice(view.sold.amount)} on ${formatDate(view.sold.date)}` : ""
                }`
              : view.sold
                ? `Sold for ${formatPrice(view.sold.amount)} on ${formatDate(view.sold.date)}`
                : null
          }
          loading={pending}
        />
        <Tile
          label={property.isLease ? "Asking Rent" : "Estimated Rent"}
          value={view.rent ? `${formatPrice(view.rent.amount)}/mo` : null}
          note={
            view.rent?.leases
              ? `${formatPrice(view.rent.low)} – ${formatPrice(view.rent.high)} · ${view.rent.leases} similar leases`
              : view.rent
                ? null
                : "Too few similar leases nearby"
          }
          loading={pending && !property.isLease}
        />
        <Tile
          label="Rental Yield"
          value={view.yieldPct !== null ? `${view.yieldPct.toFixed(1)}%` : null}
          note={
            view.yieldPct !== null
              ? `${view.yieldNet ? "After property tax and condo fees" : "Before tax and fees"}, on the ${view.yieldBasis}`
              : null
          }
          loading={pending}
        />
        <Tile
          label="Rental Days on Market"
          value={view.daysToLease !== null ? `${view.daysToLease} day${view.daysToLease === 1 ? "" : "s"}` : null}
          note={view.daysToLease !== null ? "Typical for similar homes leased nearby" : "Too few similar leases nearby"}
          loading={pending}
        />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3 sm:gap-4">
        <SchoolCard
          point={
            property.latitude !== null && property.longitude !== null
              ? { latitude: property.latitude, longitude: property.longitude }
              : (query.data?.searchPoint ?? null)
          }
          loading={pending}
        />
        <RatingCard
          label="Price growth"
          filled={view.growthPct !== null ? trendStars(view.growthPct) : 0}
          tone="text-navy"
          loading={pending}
          note={
            view.growthPct !== null
              ? `${view.growthPct > 0 ? "+" : ""}${view.growthPct.toFixed(1)}% in 12 months, similar homes in the city`
              : "Too few sales to measure"
          }
        />
        <RatingCard
          label="Rental"
          filled={view.yieldPct !== null ? yieldStars(view.yieldPct, view.yieldNet) : 0}
          tone="text-purple-500"
          loading={pending}
          note={view.yieldPct !== null ? `${view.yieldPct.toFixed(1)}% a year ${view.yieldNet ? "after" : "before"} tax and fees` : "Not enough data"}
        />
      </div>
      {query.isFetched && !view.value && !property.isLease ? (
        <Link
          href="/home-evaluation"
          className="mt-4 inline-flex rounded-xl bg-navy px-4 py-2.5 text-[13px] font-medium text-white hover:bg-navy-deep"
        >
          Get a free evaluation
        </Link>
      ) : null}
      <SoldDataNotice className="mt-4" />
    </div>
  );
}

function Tile({
  label,
  value,
  note = null,
  loading = false,
}: {
  label: string;
  value: string | null;
  note?: string | null;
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
      {note && !loading ? <p className="mt-1 text-[11px] text-ink-muted">{note}</p> : null}
    </div>
  );
}

/** EQAO results of the home's schools. Shares its requests with the Schools tab. */
function SchoolCard({
  point,
  loading,
}: {
  point: { latitude: number; longitude: number } | null;
  loading: boolean;
}) {
  const { latitude, longitude } = point ?? { latitude: 0, longitude: 0 };
  const nearby = useQuery({ ...schoolsQuery(latitude, longitude), enabled: point !== null });
  const zoned = useQuery({ ...zonedSchoolsQuery(latitude, longitude), enabled: point !== null });
  const score = nearby.data && !zoned.isPending ? schoolScore(nearby.data, zoned.data ?? null) : null;
  return (
    <RatingCard
      label="School"
      filled={score?.stars ?? 0}
      tone="text-gold"
      loading={point ? nearby.isPending || zoned.isPending : loading}
      note={
        score
          ? `${score.percent}% average EQAO result, ${
              score.basis === "assigned"
                ? `${score.schools} assigned school${score.schools === 1 ? "" : "s"}`
                : `${score.schools} nearest school${score.schools === 1 ? "" : "s"}`
            }`
          : point
            ? "No published results for schools nearby"
            : "Exact location not available, so its schools cannot be matched"
      }
    />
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

function trendStars(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  if (pct <= -5) return 1;
  if (pct <= 0) return 2;
  if (pct < 2) return 3;
  if (pct < 5) return 4;
  return 5;
}

/** Tax and fees take about a point off a typical home's yield, so the net scale sits lower. */
function yieldStars(pct: number, net: boolean): number {
  const steps = net ? [3, 3.75, 4.5, 5.5] : [4, 4.75, 5.5, 6.5];
  return 1 + steps.filter((step) => pct >= step).length;
}
