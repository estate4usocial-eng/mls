"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { HighReturnCard } from "@/components/home/HighReturnCard";
import { ProfitableInvestmentCard } from "@/components/home/ProfitableInvestmentCard";
import { PropertyCard } from "@/components/property/PropertyCard";
import { useAuth } from "@/components/providers/AuthProvider";
import { SoldLockedEmptyState, SoldLockedOverlay } from "@/components/sold/SoldLockedOverlay";
import { Badge, Eyebrow } from "@/components/ui/Badge";
import { SafeImage } from "@/components/ui/SafeImage";
import { EmptyState, ErrorState, PropertyGridSkeleton } from "@/components/ui/States";
import { getProfitableInvestments } from "@/lib/api/home";
import { getSoldBelowPurchase } from "@/lib/api/home";
import type {
  InvestorPick,
  InvestorPicksFeed,
  ProfitableInvestmentsFeed,
  SoldBelowFeed,
  SoldBelowRow,
} from "@/lib/api/homeMappers";
import {
  HOME_RAIL_LIMIT,
  RAIL_PAGE_LIMIT,
  loadFeaturedListingsPage,
  loadHighReturnPage,
  loadTodaysNewRail,
} from "@/lib/home/rails";
import { readClientVisitor } from "@/lib/personalize/clientVisitor";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";
import type { PropertySummary } from "@/lib/types/domain";
import { formatPrice } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

const DAY_MS = 24 * 60 * 60 * 1000;
type HighReturnSort = "yield_desc" | "price_asc" | "price_desc";
type FeaturedSort = "featured" | "price_asc" | "price_desc" | "newest";
type ProfitableSort = "gain_desc" | "gain_asc" | "close_desc" | "close_asc";

function RailPageShell({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">{title}</h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-small text-ink-muted">{description}</p>
          ) : null}
          <p className="mt-4">
            <Link href="/" className="text-small font-medium text-navy hover:text-gold">
              ← Back to home
            </Link>
          </p>
        </div>
      </header>
      <div className="container-page py-10 sm:py-12">{children}</div>
    </>
  );
}

function PropertyGrid({
  listings,
  showNewToday = false,
}: {
  listings: PropertySummary[];
  showNewToday?: boolean;
}) {
  const now = Date.now();
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {listings.map((property) => {
        const listedAt = property.listedAt ? new Date(property.listedAt).getTime() : NaN;
        const isToday =
          showNewToday &&
          !Number.isNaN(listedAt) &&
          now - listedAt >= 0 &&
          now - listedAt <= DAY_MS;
        return (
          <li key={property.id} className="relative h-full">
            <PropertyCard property={property} className="h-full" />
            {isToday ? (
              <span
                className={cn(
                  "pointer-events-none absolute left-3 z-10",
                  property.badge ? "top-12" : "top-3",
                )}
              >
                <span className="flex items-center gap-1 rounded-full bg-navy px-2 py-1 text-[10px] font-bold uppercase text-white">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold"
                  />
                  New today
                </span>
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Dedicated /featured-listings — `featured-properties/?limit=48` only.
 * No Buy/Rent tabs, listing filters, or exclusive/new catalogue fallbacks.
 */
export function FeaturedListingsBrowse() {
  const { data, isPending } = useMlsQuery(
    ["rail", "featured", RAIL_PAGE_LIMIT],
    () => loadFeaturedListingsPage(RAIL_PAGE_LIMIT),
    { listings: [], description: "Hand-picked homes from the HomeAtlas team." },
  );
  const listings = data?.listings ?? [];
  const [sort, setSort] = useState<FeaturedSort>("featured");
  const sortedListings = useMemo(() => {
    const list = [...listings];
    if (sort === "price_asc") {
      return list.sort((a, b) => {
        if (a.price === null && b.price === null) return 0;
        if (a.price === null) return 1;
        if (b.price === null) return -1;
        return a.price - b.price;
      });
    }
    if (sort === "price_desc") {
      return list.sort((a, b) => {
        if (a.price === null && b.price === null) return 0;
        if (a.price === null) return 1;
        if (b.price === null) return -1;
        return b.price - a.price;
      });
    }
    if (sort === "newest") {
      return list.sort((a, b) => {
        const aTime = a.listedAt ? new Date(a.listedAt).getTime() : Number.NEGATIVE_INFINITY;
        const bTime = b.listedAt ? new Date(b.listedAt).getTime() : Number.NEGATIVE_INFINITY;
        return bTime - aTime;
      });
    }
    return list;
  }, [listings, sort]);

  return (
    <RailPageShell
      eyebrow="Curated for you"
      title="Featured MLS® Listings"
      description={data?.description}
    >
      {isPending && listings.length === 0 ? (
        <PropertyGridSkeleton count={HOME_RAIL_LIMIT} />
      ) : listings.length === 0 ? (
        <EmptyState
          title="No featured listings right now"
          description="Check back soon, or browse the full catalogue."
          action={{ label: "Browse listings", href: "/listings" }}
        />
      ) : (
        <>
          <div className="mb-5 flex items-center justify-end">
            <label htmlFor="featured-sort" className="text-small text-ink-muted">
              Sort by
            </label>
            <select
              id="featured-sort"
              className="ml-2 rounded-lg border border-line bg-surface px-3 py-2 text-small text-ink outline-none transition focus:border-navy"
              value={sort}
              onChange={(event) => setSort(event.target.value as FeaturedSort)}
            >
              <option value="featured">Featured order</option>
              <option value="newest">Newest first</option>
              <option value="price_asc">List price (low to high)</option>
              <option value="price_desc">List price (high to low)</option>
            </select>
          </div>
          <PropertyGrid listings={sortedListings} />
        </>
      )}
    </RailPageShell>
  );
}

/** Dedicated /todays-new page — last 24 hours (same API as the homepage rail). */
export function TodaysNewBrowse() {
  const { data: listings = [], isPending } = useMlsQuery(
    ["rail", "todays-new", RAIL_PAGE_LIMIT],
    () => loadTodaysNewRail(RAIL_PAGE_LIMIT),
    [],
  );

  return (
    <RailPageShell
      eyebrow="Live"
      title="Today's New Listings"
      description="Homes first listed in the last 24 hours, newest first."
    >
      {isPending && listings.length === 0 ? (
        <PropertyGridSkeleton count={HOME_RAIL_LIMIT} />
      ) : listings.length === 0 ? (
        <EmptyState
          title="No new listings in the last 24 hours"
          description="Fresh homes will show up here as they hit the market."
          action={{ label: "Browse listings", href: "/listings" }}
        />
      ) : (
        <PropertyGrid listings={listings} showNewToday />
      )}
    </RailPageShell>
  );
}

/**
 * Dedicated /high-return — `investor-picks/?limit=48` only.
 * Same HighReturnCard as the homepage rail; no Buy/Rent listing filters.
 */
export function HighReturnBrowse() {
  const emptyFeed: InvestorPicksFeed = {
    picks: [],
    pinnedCount: 0,
    basisNote: null,
    generatedAt: null,
  };
  const { data: feed, isPending } = useMlsQuery(
    ["rail", "investor-picks", RAIL_PAGE_LIMIT],
    () => loadHighReturnPage(RAIL_PAGE_LIMIT),
    emptyFeed,
  );
  const picks: InvestorPick[] = (feed?.picks ?? []).slice(0, RAIL_PAGE_LIMIT);
  const [sort, setSort] = useState<HighReturnSort>("yield_desc");
  const sortedPicks = useMemo(() => {
    const list = [...picks];
    if (sort === "price_asc") {
      return list.sort((a, b) => a.listPrice - b.listPrice);
    }
    if (sort === "price_desc") {
      return list.sort((a, b) => b.listPrice - a.listPrice);
    }
    return list.sort((a, b) => {
      const ay = a.grossYieldPct;
      const by = b.grossYieldPct;
      if (ay === null && by === null) return 0;
      if (ay === null) return 1;
      if (by === null) return -1;
      return by - ay;
    });
  }, [picks, sort]);

  return (
    <RailPageShell
      eyebrow="For investors"
      title="High Return Properties"
      description={
        feed?.basisNote ??
        "Top rental yield opportunities in the GTA — strong cash flow potential"
      }
    >
      {isPending && picks.length === 0 ? (
        <PropertyGridSkeleton count={HOME_RAIL_LIMIT} />
      ) : picks.length === 0 ? (
        <EmptyState
          title="No high return properties right now"
          description="Yield estimates will appear here when comparable rents are available."
          action={{ label: "Browse listings", href: "/listings" }}
        />
      ) : (
        <>
          <div className="mb-5 flex items-center justify-end">
            <label htmlFor="high-return-sort" className="text-small text-ink-muted">
              Sort by
            </label>
            <select
              id="high-return-sort"
              className="ml-2 rounded-lg border border-line bg-surface px-3 py-2 text-small text-ink outline-none transition focus:border-navy"
              value={sort}
              onChange={(event) => setSort(event.target.value as HighReturnSort)}
            >
              <option value="yield_desc">Gross yield (high to low)</option>
              <option value="price_asc">List price (low to high)</option>
              <option value="price_desc">List price (high to low)</option>
            </select>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {sortedPicks.map((pick) => (
              <li key={pick.listingKey} className="h-full min-w-0">
                <HighReturnCard pick={pick} tone="light" />
              </li>
            ))}
          </ul>
        </>
      )}
    </RailPageShell>
  );
}

/** Dedicated /profitable-investments page — sold-above re-sales, no filter chrome. */
export function ProfitableInvestmentsBrowse() {
  const { user } = useAuth();
  const { data: feed, isPending, refetch } = useMlsQuery<ProfitableInvestmentsFeed | null>(
    ["rail", "profitable-investments", RAIL_PAGE_LIMIT, user?.id ?? "anon"],
    () => getProfitableInvestments(RAIL_PAGE_LIMIT, { cache: "no-store" }),
    null,
  );
  const locked = Boolean(!user || feed?.soldLocked);
  const displayRows = (feed?.rows ?? []).filter((row) => Boolean(row.imageUrl));
  const [sort, setSort] = useState<ProfitableSort>("gain_desc");
  const sortedRows = useMemo(() => {
    const list = [...displayRows];
    if (sort === "gain_asc") return list.sort((a, b) => a.gainAmount - b.gainAmount);
    if (sort === "close_desc") return list.sort((a, b) => b.closePrice - a.closePrice);
    if (sort === "close_asc") return list.sort((a, b) => a.closePrice - b.closePrice);
    return list.sort((a, b) => b.gainAmount - a.gainAmount);
  }, [displayRows, sort]);

  return (
    <RailPageShell
      eyebrow="For investors"
      title="Profitable Investments"
      description="Homes that sold again for more than their previous sale price in the last 12 months."
    >
      {isPending && !feed ? (
        <PropertyGridSkeleton count={HOME_RAIL_LIMIT} />
      ) : locked && displayRows.length === 0 ? (
        <SoldLockedEmptyState onUnlocked={() => void refetch()} />
      ) : displayRows.length === 0 ? (
        <EmptyState
          title="No profitable re-sales available"
          description="We don't have recent homes that sold above their previous purchase right now."
          action={{ label: "Back to home", href: "/" }}
        />
      ) : (
        <>
          <div className="mb-5 flex items-center justify-end">
            <label htmlFor="profitable-sort" className="text-small text-ink-muted">
              Sort by
            </label>
            <select
              id="profitable-sort"
              className="ml-2 rounded-lg border border-line bg-surface px-3 py-2 text-small text-ink outline-none transition focus:border-navy"
              value={sort}
              onChange={(event) => setSort(event.target.value as ProfitableSort)}
            >
              <option value="gain_desc">Gain amount (high to low)</option>
              <option value="gain_asc">Gain amount (low to high)</option>
              <option value="close_desc">Sold price (high to low)</option>
              <option value="close_asc">Sold price (low to high)</option>
            </select>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {sortedRows.map((row) => (
              <li key={row.listingKey}>
                <ProfitableInvestmentCard
                  row={row}
                  locked={locked || row.soldLocked}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </RailPageShell>
  );
}

function compactLoss(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    return `$${millions >= 10 ? Math.round(millions) : millions.toFixed(1)}M`;
  }
  return `$${Math.round(abs / 1000)}K`;
}

function SoldBelowCard({ row, locked }: { row: SoldBelowRow; locked: boolean }) {
  const pct =
    !locked && row.previousClosePrice > 0
      ? ((row.lossAmount / row.previousClosePrice) * 100).toFixed(1)
      : null;
  const href = `/property/${encodeURIComponent(row.listingKey)}`;
  const bottomLine = locked
    ? "Sign in to view sold data"
    : `Sold ${compactLoss(row.lossAmount)} below previous purchase`;

  return (
    <Link
      href={href}
      className="group overflow-hidden rounded-surface border border-line bg-surface transition-shadow hover:shadow-card-hover"
    >
      <div className="relative h-[180px] overflow-hidden bg-surface-alt">
        <SafeImage
          src={row.imageUrl}
          alt={row.address}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className={cn(
            "object-cover transition-transform duration-500 group-hover:scale-105",
            locked && "blur-sm scale-105",
          )}
        />
        {locked ? (
          <SoldLockedOverlay dense />
        ) : (
          <Badge tone="navy" className="absolute left-3 top-3 font-bold">
            {pct}% below last purchase
          </Badge>
        )}
      </div>
      <div className="p-4">
        <div className="mb-1 flex items-start justify-between gap-2">
          <div>
            <p className="text-h3 text-ink">{locked ? "Sold" : formatPrice(row.closePrice)}</p>
            {!locked ? (
              <p className="text-caption text-ink-muted line-through">
                Prev: {formatPrice(row.previousClosePrice)}
              </p>
            ) : null}
          </div>
          {!locked ? (
            <Badge tone="warm" className="shrink-0 px-2 py-0.5 font-bold">
              Saved {formatPrice(row.lossAmount)}
            </Badge>
          ) : null}
        </div>
        <p className="truncate text-small font-medium text-ink">{row.address}</p>
        <p className="mt-0.5 text-caption text-ink-muted">
          {row.city ? `${row.city} · ` : ""}
          {bottomLine}
        </p>
      </div>
    </Link>
  );
}

/** Dedicated /sold-below-last-purchase page — sold below previous purchase rows. */
export function SoldBelowLastPurchaseBrowse({ content }: { content?: Record<string, unknown> } = {}) {
  const { user } = useAuth();
  const { data: feed, isPending, refetch } = useMlsQuery<SoldBelowFeed | null>(
    ["rail", "sold-below", RAIL_PAGE_LIMIT, user?.id ?? "anon"],
    () => {
      const visitor = readClientVisitor();
      return getSoldBelowPurchase(RAIL_PAGE_LIMIT, {
        cities: visitor.cities,
        cache: "no-store",
      });
    },
    null,
  );

  const eyebrow = textOf(content, "eyebrow", "Buyer's opportunity");
  const title = textOf(content, "title", "Sold Below Last Purchase");
  const description = textOf(
    content,
    "description",
    "Properties that recently sold below their previous purchase price — potential value opportunities",
  );
  const displayRows = (feed?.rows ?? []).filter((row) => Boolean(row.imageUrl));
  const locked = Boolean(!user || feed?.soldLocked);

  return (
    <RailPageShell eyebrow={eyebrow} title={title} description={description}>
      {isPending && !feed ? (
        <PropertyGridSkeleton count={HOME_RAIL_LIMIT} />
      ) : feed === null ? (
        <ErrorState
          title="Could not load sold-below listings"
          description="Please try again in a moment."
          onRetry={() => void refetch()}
        />
      ) : locked && displayRows.length === 0 ? (
        <SoldLockedEmptyState onUnlocked={() => void refetch()} />
      ) : displayRows.length === 0 ? (
        <EmptyState
          title="No sold-below listings available"
          description="We don't have recent homes that sold below their previous purchase right now."
          action={{ label: "Back to home", href: "/" }}
        />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {displayRows.map((row) => (
            <li key={row.listingKey}>
              <SoldBelowCard row={row} locked={locked || row.soldLocked} />
            </li>
          ))}
        </ul>
      )}
    </RailPageShell>
  );
}
