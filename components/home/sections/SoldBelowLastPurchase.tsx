"use client";

import { canViewSold } from "@/lib/sold/gate";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/Badge";
import { SafeImage } from "@/components/ui/SafeImage";
import { ListingBrokerage } from "@/components/property/ListingBrokerage";
import { Section } from "@/components/ui/Section";
import { EmptyState, PropertyGridSkeleton } from "@/components/ui/States";
import { SoldLockedEmptyState, SoldLockedOverlay } from "@/components/sold/SoldLockedOverlay";
import { useAuth } from "@/components/providers/AuthProvider";
import { getSoldBelowPurchase } from "@/lib/api/home";
import type { SoldBelowFeed, SoldBelowRow } from "@/lib/api/homeMappers";
import { readClientVisitor } from "@/lib/personalize/clientVisitor";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";
import { formatPrice } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { propertyPath } from "@/lib/seo/urls";

/**
 * Sold-below rail from mls-backend `/api/home/sold-below-purchase/`.
 * Client fetch so Network shows the home-feed JSON. Keeps the section visible
 * with EmptyState when the feed has no displayable rows (same pattern as Featured).
 */
export function SoldBelowLastPurchase({ content }: { content?: Record<string, unknown> }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: feed, isPending } = useMlsQuery<SoldBelowFeed | null>(
    ["home", "sold-below", user?.id ?? "anon"],
    async () => {
      const visitor = readClientVisitor();
      return getSoldBelowPurchase(3, {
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
  const action = {
    label: textOf(content, "actionLabel", "View All Sold Data"),
    href: textOf(content, "actionHref", "/sold-below-last-purchase"),
  };

  const refetch = () => {
    void queryClient.invalidateQueries({ queryKey: ["home", "sold-below"] });
  };

  if (isPending && !feed) {
    return (
      <Section eyebrow={eyebrow} title={title}>
        <PropertyGridSkeleton count={3} />
      </Section>
    );
  }

  const locked = Boolean(!canViewSold(user) || feed?.soldLocked);
  const displayRows = (feed?.rows ?? []).filter((row) => Boolean(row.imageUrl));

  return (
    <Section eyebrow={eyebrow} title={title} description={description} action={action}>
      {locked && displayRows.length === 0 ? (
        <SoldLockedEmptyState onUnlocked={refetch} />
      ) : displayRows.length === 0 ? (
        <EmptyState
          title="No sold-below listings available"
          description="We don't have recent homes that sold below their previous purchase right now."
          action={action}
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {displayRows.map((row) => (
            <SoldCard key={row.listingKey} row={row} locked={locked || row.soldLocked} />
          ))}
        </div>
      )}
    </Section>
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

function SoldCard({ row, locked }: { row: SoldBelowRow; locked: boolean }) {
  const pct =
    !locked && row.previousClosePrice > 0
      ? ((row.lossAmount / row.previousClosePrice) * 100).toFixed(1)
      : null;
  const href = propertyPath(row.listingKey, row.address, row.city);
  const facts = [
    row.city || null,
    row.bedrooms != null ? `${row.bedrooms} bed` : null,
    row.bathrooms != null ? `${row.bathrooms} bath` : null,
    row.propertySubType || null,
  ].filter(Boolean);

  return (
    <article
      className="group relative flex h-full flex-col overflow-hidden rounded-surface border border-line bg-surface transition-shadow hover:shadow-card-hover"
    >
      <Link href={href} aria-label={row.address} className="absolute inset-0 z-[1] rounded-surface" />
      <div className="relative aspect-[16/10] overflow-hidden bg-surface-alt">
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
          <Badge tone="navy" className="absolute left-3 top-3 shadow-sm">
            {pct}% below
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-h3 tabular-nums text-ink">
              {locked ? "Sold" : formatPrice(row.closePrice)}
            </p>
            {!locked ? (
              <p className="mt-0.5 text-caption text-ink-muted">
                Prev{" "}
                <span className="line-through tabular-nums">
                  {formatPrice(row.previousClosePrice)}
                </span>
              </p>
            ) : null}
          </div>
          {!locked ? (
            <span className="shrink-0 rounded-md bg-gold-soft px-2.5 py-1 text-caption font-semibold text-ink">
              Saved {compactLoss(row.lossAmount)}
            </span>
          ) : null}
        </div>
        <div className="min-w-0">
          <p className="truncate text-small font-semibold text-ink">{row.address}</p>
          <p className="mt-1 text-caption leading-relaxed text-ink-muted">
            {locked
              ? "Sign in to view sold data"
              : facts.length > 0
                ? facts.join(" · ")
                : `Sold ${compactLoss(row.lossAmount)} below previous purchase`}
          </p>
        </div>
        <ListingBrokerage
          variant="panel"
          name={row.listingBrokerage}
          realtorUrl={row.realtorUrl}
          mls={locked ? null : row.listingKey}
          reserveSpace
          className="mt-auto"
        />
      </div>
    </article>
  );
}
