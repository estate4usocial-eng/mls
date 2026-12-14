"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Search, X } from "lucide-react";
import {
  CommunityCard,
  CommunityCardSkeleton,
  communityImage,
  type SoldState,
} from "@/components/communities/CommunityCard";
import { useAuth } from "@/components/providers/AuthProvider";
import { getCommunityPhotos } from "@/lib/api/home";
import { getSiteCommunityReport } from "@/lib/api/market";
import { SITE_COMMUNITIES } from "@/lib/constants/communities";
import { formatNumber } from "@/lib/utils/format";

const SORTS = [
  { value: "most", label: "Most listings" },
  { value: "fewest", label: "Fewest listings" },
  { value: "az", label: "Name (A–Z)" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

const byName = (a: string, b: string) => a.localeCompare(b, "en-CA");
/** Cards per "Show more". */
const PAGE = 20;
/** After this long without an answer, say so instead of shimmering forever. */
const SLOW_AFTER_MS = 6_000;

/**
 * The client's 86 communities (`SITE_COMMUNITIES`), busiest first by default,
 * or fewest first, or A–Z.
 *
 * One request brings every figure on the cards: active count and asking
 * prices from the city's "For sale" tab, and the 90-day sold count and price
 * from its "Sold" tab, counted by the listings search itself, so a card always
 * agrees with the page its buttons open. Sold figures show "Sign in to view"
 * for anonymous visitors; the query is keyed on the user, so signing in loads
 * them. If the request fails, the same 86 show with dashes and a Retry bar.
 */
export function CommunityGrid() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [sort, setSort] = useState<Sort>("most");

  const active = useQuery({
    queryKey: ["communities", "site-stats", user?.id ?? "anon"],
    queryFn: async () => {
      const [report, photos] = await Promise.all([
        getSiteCommunityReport(),
        getCommunityPhotos().catch(() => null),
      ]);
      return {
        rows: report.rows,
        soldLocked: report.soldLocked,
        curatedImages: photos?.images ?? null,
        credits: photos?.credits ?? {},
      };
    },
    staleTime: 5 * 60_000,
    retry: 2,
  });

  const rows = useMemo(() => active.data?.rows ?? [], [active.data]);
  const activeByCity = useMemo(
    () => new Map(rows.map((row) => [row.city.toLowerCase(), row])),
    [rows],
  );
  const allCities = useMemo(() => {
    const count = (city: string) =>
      activeByCity.get(city.toLowerCase())?.activeCount ?? 0;
    const cities: string[] = [...SITE_COMMUNITIES];
    if (sort === "az") return cities.sort(byName);
    const direction = sort === "most" ? -1 : 1;
    return cities.sort(
      (a, b) => direction * (count(a) - count(b)) || byName(a, b),
    );
  }, [activeByCity, sort]);
  const term = search.trim().toLowerCase();
  const matching = term
    ? allCities.filter((city) => city.toLowerCase().includes(term))
    : allCities;
  const shown = matching.slice(0, limit);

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

  const curatedImages = active.data?.curatedImages ?? null;
  const credits = active.data?.credits ?? {};

  const soldState: SoldState = active.isError
    ? "failed"
    : active.data?.soldLocked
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
      ) : null}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-small text-ink-muted" aria-live="polite">
          {term
            ? `${formatNumber(matching.length)} of ${formatNumber(allCities.length)} communities`
            : `${formatNumber(allCities.length)} communities`}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex items-center gap-2 text-small text-ink-muted">
            <span className="shrink-0">Sort by</span>
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as Sort);
                setLimit(PAGE);
              }}
              className="h-11 w-full rounded-control border border-line bg-surface px-3 text-small text-ink outline-none focus:border-navy sm:w-auto"
            >
              {SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div role="search" className="relative flex items-center sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 size-4 text-ink-subtle"
              aria-hidden
            />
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
      </div>

      {shown.length === 0 ? (
        <p className="rounded-control border border-dashed border-line px-4 py-10 text-center text-small text-ink-muted">
          No communities match &ldquo;{search.trim()}&rdquo;.
        </p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((city) => {
            const key = city.toLowerCase();
            const stats = activeByCity.get(key) ?? null;
            return (
              <li key={city}>
                <CommunityCard
                  city={city}
                  image={communityImage(city, curatedImages)}
                  stats={stats}
                  soldState={soldState}
                  credit={credits[key]}
                />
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
            Show more communities (
            {formatNumber(matching.length - shown.length)} more)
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

function RetryBar({
  message,
  busy,
  onRetry,
}: {
  message: string;
  busy: boolean;
  onRetry: () => void;
}) {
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
        <RefreshCw
          className={busy ? "size-4 animate-spin" : "size-4"}
          aria-hidden
        />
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
