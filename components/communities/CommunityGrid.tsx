"use client";

import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { RefreshCw, Search, X } from "lucide-react";
import {
  CommunityCard,
  CommunityCardSkeleton,
  communityImage,
  type SoldState,
} from "@/components/communities/CommunityCard";
import { useAuth } from "@/components/providers/AuthProvider";
import { getCommunityImages } from "@/lib/api/home";
import { getAllCityStats, getBulkSoldSummary } from "@/lib/api/market";
import { COMMUNITY_CITIES } from "@/lib/constants/cities";
import type { CityCatalogStat } from "@/lib/types/domain";
import { formatNumber } from "@/lib/utils/format";

/** Shown if the catalogue list cannot be loaded, so the page is never empty. */
const FALLBACK_CITIES = [...COMMUNITY_CITIES];
/** Cards per "Show more"; also the most cities the sold summary takes at once. */
const PAGE = 20;
/** After this long without an answer, say so instead of shimmering forever. */
const SLOW_AFTER_MS = 6_000;

/**
 * Every city we have active listings in, busiest first (the same catalogue
 * list Studio and the homepage use; no fixed city list). Loads in two steps so
 * a slow AMPRE sold query never holds the grid back:
 *
 * 1. Active stats + curated photos (local DB, fast): skeleton until they land,
 *    then real cards. If it fails, the featured cities show with dashes and a
 *    Retry bar appears.
 * 2. The 90-day sold summary (AMPRE, slow), only for the cards on screen, 20
 *    cities per request: each card's sold row shimmers until it answers, then
 *    shows the figures, "Sign in to view" for anonymous visitors, or
 *    "Unavailable" if AMPRE failed. Keyed on the signed-in user, so signing in
 *    fetches it again.
 */
export function CommunityGrid() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const active = useQuery({
    queryKey: ["communities", "active-stats", "all"],
    queryFn: async () => {
      const [rows, curatedImages] = await Promise.all([
        getAllCityStats(),
        getCommunityImages().catch(() => null),
      ]);
      return { rows, curatedImages };
    },
    staleTime: 5 * 60_000,
    retry: 2,
  });

  const rows = useMemo(() => active.data?.rows ?? [], [active.data]);
  const allCities = rows.length ? rows.map((row) => row.city) : FALLBACK_CITIES;
  const term = search.trim().toLowerCase();
  const matching = term ? allCities.filter((city) => city.toLowerCase().includes(term)) : allCities;
  const shown = matching.slice(0, limit);

  const chunks: string[][] = [];
  for (let index = 0; index < shown.length; index += PAGE) chunks.push(shown.slice(index, index + PAGE));
  const soldQueries = useQueries({
    queries: chunks.map((cities) => ({
      queryKey: ["communities", "sold-summary", user?.id ?? "anon", cities],
      queryFn: () => getBulkSoldSummary(cities),
      staleTime: 5 * 60_000,
      retry: 1,
      placeholderData: keepPreviousData,
      enabled: !active.isPending,
    })),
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

  const activeByCity = new Map(rows.map((row) => [row.city.toLowerCase(), row]));
  const soldByCity = new Map<string, CityCatalogStat>();
  for (const query of soldQueries) {
    for (const row of query.data?.rows ?? []) soldByCity.set(row.city.toLowerCase(), row);
  }
  const curatedImages = active.data?.curatedImages ?? null;

  const soldPending = soldQueries.some((q) => q.isPending || (q.isFetching && q.isPlaceholderData));
  const soldFailed = soldQueries.some((q) => q.isError || q.data?.failed);
  const soldState: SoldState = soldPending
    ? "loading"
    : soldFailed
      ? "failed"
      : soldQueries.some((q) => q.data?.locked)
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
          busy={soldQueries.some((q) => q.isFetching)}
          onRetry={() => soldQueries.forEach((q) => (q.isError || q.data?.failed ? void q.refetch() : undefined))}
        />
      ) : null}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-small text-ink-muted" aria-live="polite">
          {term
            ? `${formatNumber(matching.length)} of ${formatNumber(allCities.length)} communities`
            : `${formatNumber(allCities.length)} communities with active listings`}
        </p>
        <div role="search" className="relative flex items-center sm:w-72">
          <Search className="pointer-events-none absolute left-3 size-4 text-ink-subtle" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search communities"
            aria-label="Search communities"
            autoComplete="off"
            className="h-11 w-full rounded-control border border-line bg-surface pl-9 pr-9 text-small text-ink outline-none placeholder:text-ink-subtle focus:border-navy [&::-webkit-search-cancel-button]:hidden"
          />
          {search ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch("")}
              className="absolute right-2 grid size-7 place-items-center rounded-full text-ink-muted hover:bg-surface-alt hover:text-ink"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-control border border-dashed border-line px-4 py-10 text-center text-small text-ink-muted">
          No communities match &ldquo;{search.trim()}&rdquo;.
        </p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((city) => {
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
                <CommunityCard city={city} image={communityImage(city, curatedImages)} stats={stats} soldState={soldState} />
              </li>
            );
          })}
        </ul>
      )}

      {matching.length > shown.length ? (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setLimit((current) => current + PAGE)}
            className="inline-flex h-11 items-center rounded-control border border-line bg-surface px-5 text-small font-semibold text-ink transition-colors hover:border-navy hover:text-navy"
          >
            Show more communities ({formatNumber(matching.length - shown.length)} more)
          </button>
        </div>
      ) : null}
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
