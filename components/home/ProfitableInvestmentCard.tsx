"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { SafeImage } from "@/components/ui/SafeImage";
import { ListingBrokerage } from "@/components/property/ListingBrokerage";
import { SoldLockedOverlay } from "@/components/sold/SoldLockedOverlay";
import type { ProfitableInvestmentRow } from "@/lib/api/homeMappers";
import { formatPrice } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { propertyPath } from "@/lib/seo/urls";

function compactGain(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    return `$${millions >= 10 ? Math.round(millions) : millions.toFixed(1)}M`;
  }
  return `$${Math.round(abs / 1000)}K`;
}

/** Whole months between the two sales, or null when a date is missing. */
function monthsHeld(previous: string, latest: string): number | null {
  const from = new Date(previous);
  const to = new Date(latest);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
  const months =
    (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  return months > 0 ? months : null;
}

/** Sold-above card: same layout as Sold Below, with the gain instead of the loss. */
export function ProfitableInvestmentCard({
  row,
  locked = false,
}: {
  row: ProfitableInvestmentRow;
  locked?: boolean;
}) {
  const pct =
    !locked && row.previousClosePrice > 0
      ? ((row.gainAmount / row.previousClosePrice) * 100).toFixed(1)
      : null;
  const held = locked ? null : monthsHeld(row.previousCloseDate, row.closeDate);
  const facts = [
    row.city || null,
    row.bedrooms != null ? `${row.bedrooms} bed` : null,
    row.bathrooms != null ? `${row.bathrooms} bath` : null,
    held ? `Held ${held} ${held === 1 ? "month" : "months"}` : null,
  ].filter(Boolean);

  return (
    <article
      className="group relative flex h-full flex-col overflow-hidden rounded-surface border border-line bg-surface transition-shadow hover:shadow-card-hover"
    >
      <Link href={propertyPath(row.listingKey, row.address, row.city)} aria-label={row.address} className="absolute inset-0 z-[1] rounded-surface" />
      <div className="relative aspect-[16/10] overflow-hidden bg-surface-alt">
        <SafeImage
          src={row.imageUrl}
          alt={row.address}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className={cn(
            "object-cover transition-transform duration-500 group-hover:scale-105",
            locked && "scale-105 blur-sm",
          )}
        />
        {locked ? (
          <SoldLockedOverlay dense />
        ) : (
          pct && (
            <Badge tone="navy" className="absolute left-3 top-3 shadow-sm">
              +{pct}% vs last purchase
            </Badge>
          )
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-h3 tabular-nums text-ink">
              {locked ? "Sold" : formatPrice(row.closePrice)}
            </p>
            {!locked && (
              <p className="mt-0.5 text-caption text-ink-muted">
                Prev{" "}
                <span className="tabular-nums line-through">
                  {formatPrice(row.previousClosePrice)}
                </span>
              </p>
            )}
          </div>
          {!locked && (
            <span className="shrink-0 rounded-md bg-gold-soft px-2.5 py-1 text-caption font-semibold text-ink">
              Gained {compactGain(row.gainAmount)}
            </span>
          )}
        </div>

        <div className="min-w-0">
          <p className="truncate text-small font-semibold text-ink">{row.address}</p>
          <p className="mt-1 truncate text-caption text-ink-muted">
            {locked ? "Sign in to view sold data" : facts.join(" · ")}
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
