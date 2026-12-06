"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import {
  CommunityCard,
  CommunityCardSkeleton,
  communityImage,
  type SoldState,
} from "@/components/communities/CommunityCard";
import { useAuth } from "@/components/providers/AuthProvider";
import { getCommunityImages } from "@/lib/api/home";
import { getBulkCatalogStats, getBulkSoldSummary } from "@/lib/api/market";
import { COMMUNITY_CITIES } from "@/lib/constants/cities";
import type { CityCatalogStat } from "@/lib/types/domain";

const CITIES = [...COMMUNITY_CITIES];
/** After this long without an answer, say so instead of shimmering forever. */
const SLOW_AFTER_MS = 6_000;

/**
 * Loads in two steps so a slow AMPRE sold query never holds the grid back:
 *
 * 1. Active stats + curated photos (local DB, fast): skeleton until they land,
 *    then real cards. If it fails, the cards keep their shape with dashes and a
 *    Retry bar appears.
 * 2. The 90-day sold summary (AMPRE, slow): each card's sold row shimmers until
 *    it answers, then shows the figures, "Sign in to view" for anonymous
 *    visitors, or "Unavailable" if AMPRE failed. Keyed on the signed-in user, so
 *    signing in fetches it again.
 */
export function CommunityGrid() {
  const { user } = useAuth();

  const active = useQuery({
    queryKey: ["communities", "active-stats"],
    queryFn: async () => {
      const [rows, curatedImages] = await Promise.all([
        getBulkCatalogStats({ cities: CITIES, includeSold: false }),
        getCommunityImages().catch(() => null),
      ]);
      return { rows, curatedImages };
    },
    staleTime: 5 * 60_000,
    retry: 2,
  });

  const sold = useQuery({
    queryKey: ["communities", "sold-summary", user?.id ?? "anon"],
    queryFn: () => getBulkSoldSummary(CITIES),
    staleTime: 5 * 60_000,
    retry: 1,
    placeholderData: keepPreviousData,
  });

  const slow = useSlowFlag(active.isPending);

  if (active.isPending) {
    return (
      <div>
        {slow ? (
          <p className="mb-4 text-small text-ink-muted" role="status">
            Still loading the latest market numbers…
          </p>
        ) : null}
        <CommunitiesSkeleton />
      </div>
    );
  }

  const activeByCity = new Map((active.data?.rows ?? []).map((row) => [row.city.toLowerCase(), row]));
  const soldByCity = new Map((sold.data?.rows ?? []).map((row) => [row.city.toLowerCase(), row]));
  const curatedImages = active.data?.curatedImages ?? null;

  const soldState: SoldState =
    sold.isPending || (sold.isFetching && sold.isPlaceholderData)
      ? "loading"
      : sold.isError || sold.data?.failed
        ? "failed"
        : sold.data?.locked
          ? "locked"
          : "ready";

  return (
    <div>
      {active.isError ? (
        <RetryBar
          message="We couldn't load community stats right now."
          busy={active.isFetching}
          onRetry={() => void active.refetch()}
        />
      ) : soldState === "failed" ? (
        <RetryBar
          message="Recent sales data is temporarily unavailable."
          busy={sold.isFetching}
          onRetry={() => void sold.refetch()}
        />
      ) : null}

      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {CITIES.map((city) => {
          const key = city.toLowerCase();
          const base = activeByCity.get(key) ?? null;
          const soldRow = soldByCity.get(key);
          const stats: CityCatalogStat | null = base
            ? {
                ...base,
                soldCount90d: soldRow?.soldCount90d ?? null,
                avgSoldPrice90d: soldRow?.avgSoldPrice90d ?? null,
                medianSoldPrice90d: soldRow?.medianSoldPrice90d ?? null,
              }
            : (soldRow ?? null);
          return (
            <li key={city}>
              <CommunityCard
                city={city}
                image={communityImage(city, curatedImages)}
                stats={stats}
                soldState={soldState}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function useSlowFlag(waiting: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [waiting]);
  return waiting && slow;
}

function RetryBar({ message, busy, onRetry }: { message: string; busy: boolean; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surface-alt px-4 py-3 text-small text-ink-soft"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onRetry}
        disabled={busy}
        className="inline-flex items-center gap-1.5 font-semibold text-navy hover:underline disabled:opacity-60"
      >
        <RefreshCw className={busy ? "size-4 animate-spin" : "size-4"} aria-hidden />
        {busy ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}

export function CommunitiesSkeleton() {
  return (
    <div
      className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      role="status"
      aria-label="Loading communities"
    >
      {Array.from({ length: 8 }).map((_, index) => (
        <CommunityCardSkeleton key={index} />
      ))}
    </div>
  );
}
