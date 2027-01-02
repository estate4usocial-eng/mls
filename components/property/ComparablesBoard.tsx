"use client";

import { SoldDataNotice } from "@/components/legal/ListingNotice";
import { ListingBrokerage } from "@/components/property/ListingBrokerage";
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { SafeImage } from "@/components/ui/SafeImage";
import { MortgageCalculator } from "@/components/property/MortgageCalculator";
import { SoldLockedOverlay } from "@/components/sold/SoldLockedOverlay";
import { useSoldLock } from "@/components/sold/useSoldLock";
import type { ListingEngagement } from "@/lib/api/neighbourhood";
import type { PropertyDetail, PropertySummary } from "@/lib/types/domain";
import { propertyPath } from "@/lib/seo/urls";
import {
  EMPTY,
  daysSince,
  formatLeasePrice,
  formatMonthLabel,
  formatNumber,
  formatPrice,
} from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

const TABS = [
  { id: "sold", label: "Sold Comparables" },
  { id: "sale", label: "Similar for Sale" },
  { id: "rent", label: "Rent Comparables" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const INITIAL_VISIBLE = 4;

export type ComparableSubject = Pick<
  PropertyDetail,
  | "address"
  | "beds"
  | "baths"
  | "garageSpaces"
  | "sqft"
  | "latitude"
  | "longitude"
  | "community"
>;

/**
 * Comparables tab: sold / for-sale / rent sub-tabs with HouseSigma-style
 * comparison cards, popularity, then the mortgage calculator.
 */
export function ComparablesBoard({
  sold,
  sale,
  rent,
  engagement,
  price,
  annualTax,
  lockSoldComps = false,
  subject,
}: {
  sold: PropertySummary[];
  sale: PropertySummary[];
  rent: PropertySummary[];
  engagement: ListingEngagement | null;
  price: number | null;
  annualTax?: number | null;
  /** Parent listing is locked sold — sold-comp dollars stay hidden. */
  lockSoldComps?: boolean;
  subject: ComparableSubject;
}) {
  const { locked: soldTabLocked } = useSoldLock({
    soldLocked: lockSoldComps,
    status: lockSoldComps ? "sold" : undefined,
  });
  const [tab, setTab] = useState<TabId>(
    sold.length > 0 && !soldTabLocked
      ? "sold"
      : sale.length > 0
        ? "sale"
        : rent.length > 0
          ? "rent"
          : "sold",
  );
  const [expanded, setExpanded] = useState(false);
  const items = tab === "sold" ? sold : tab === "rent" ? rent : sale;
  const visible = expanded ? items : items.slice(0, INITIAL_VISIBLE);
  const heat = engagement
    ? Math.min(100, Math.round((engagement.views7d / 15) * 100))
    : null;

  const nearLabel = useMemo(() => {
    const place = subject.address?.trim() || subject.community?.trim();
    return place ? `Homes near ${place}` : "Nearby homes";
  }, [subject.address, subject.community]);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="mb-5 text-[20px] font-semibold text-ink">Comparables</h2>
        <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setExpanded(false);
              }}
              className={cn(
                "shrink-0 border-b-2 px-3 pb-3 text-[13px] font-medium transition-colors sm:px-4",
                tab === item.id
                  ? "border-navy text-navy"
                  : "border-transparent text-ink-muted hover:text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Locked sold comps still show, as cards with their prices hidden. */}
        {items.length === 0 ? (
          <p className="text-[13px] text-ink-muted">No listings in this group right now.</p>
        ) : (
          <>
            <p className="mb-4 text-[13px] text-ink-muted">{nearLabel}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {visible.map((item) => (
                <ComparableCard
                  key={item.id}
                  property={item}
                  subject={subject}
                  forceLockSold={soldTabLocked}
                  mode={tab}
                />
              ))}
            </div>
            {items.length > INITIAL_VISIBLE ? (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="mt-4 flex w-full items-center justify-center rounded-control border-2 border-navy px-4 py-2.5 text-[13px] font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
              >
                {expanded ? "Show less" : "Show more"}
              </button>
            ) : null}
          </>
        )}
      </div>

      {sold.length > 0 ? <SoldDataNotice /> : null}

      {heat !== null && (
        <div className="rounded-2xl border border-line p-4 sm:p-6">
          <h3 className="mb-2 text-[16px] font-semibold text-ink">Listing Popularity</h3>
          <p className="mb-3 text-[13px] text-ink-muted">
            Popularity: {heat}/100 · {engagement?.views30d ?? 0} views in 30 days
          </p>
          <div className="relative mb-2 h-3 rounded-full bg-gradient-to-r from-sky-400 via-yellow-400 to-red-500">
            <div
              className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-ink bg-white shadow"
              style={{ left: `${heat}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-ink-muted">
            <span>Cold</span>
            <span>Medium</span>
            <span>Hot</span>
          </div>
        </div>
      )}

      <MortgageCalculator price={price} annualTax={annualTax ?? null} suggestedRent={rentMedian(rent)} />
    </div>
  );
}

function rentMedian(items: PropertySummary[]): number | null {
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

function ComparableCard({
  property,
  subject,
  forceLockSold = false,
  mode,
}: {
  property: PropertySummary;
  subject: ComparableSubject;
  forceLockSold?: boolean;
  mode: TabId;
}) {
  const { locked, closePrice } = useSoldLock({
    soldLocked: property.soldLocked || forceLockSold,
    status: property.status,
    closePrice: property.closePrice,
  });
  const hideSold = locked && (property.status === "sold" || mode === "sold");
  const soldPrice =
    !hideSold && (property.status === "sold" || mode === "sold") && closePrice !== null
      ? closePrice
      : null;
  const listPrice = hideSold ? null : property.price;
  const displayPrice = soldPrice ?? listPrice;

  const priceLabel = hideSold
    ? "Sold"
    : mode === "rent" || property.isLease
      ? `For Rent: ${formatLeasePrice(displayPrice)}`
      : mode === "sold" || property.status === "sold"
        ? `Sold: ${formatPrice(displayPrice)}`
        : `For Sale: ${formatPrice(displayPrice)}`;

  const timingBadge = timingLabel(property, mode);
  const soldDateLabel =
    (mode === "sold" || property.status === "sold") && !hideSold
      ? formatMonthLabel(property.closeDate ?? property.statusChangedAt)
      : null;

  const garage = property.garageSpaces ?? null;
  const distance = distanceKm(
    subject.latitude,
    subject.longitude,
    property.latitude,
    property.longitude,
  );

  const cityLine = [property.address, property.community].filter(Boolean).join(" , ");

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-sm transition-shadow hover:shadow-card">
      <Link
        href={propertyPath(property.id, property.address, property.community)}
        aria-label={cityLine}
        className="absolute inset-0 z-[1] rounded-xl"
      />
      <div className="relative aspect-[16/11] overflow-hidden bg-surface-alt">
        <SafeImage
          src={property.image}
          alt=""
          fill
          sizes="(max-width: 640px) 100vw, 420px"
          className={cn(
            "object-cover transition-transform duration-300 group-hover:scale-[1.02]",
            hideSold && "scale-105 blur-[2px]",
          )}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/70" />

        {hideSold ? <SoldLockedOverlay dense message="Sign in for sold $" /> : null}

        {timingBadge ? (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-navy px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
            {timingBadge}
          </span>
        ) : null}

        {!hideSold ? (
          <div className="absolute right-2.5 top-2.5 text-right text-white drop-shadow">
            <p className="text-[13px] font-bold sm:text-[14px]">{priceLabel}</p>
            {soldDateLabel && soldDateLabel !== EMPTY ? (
              <p className="text-[11px] font-medium opacity-95">Sold date: {soldDateLabel}</p>
            ) : null}
          </div>
        ) : null}

        <div className="absolute inset-x-0 bottom-0 grid grid-cols-3 gap-1 px-2.5 pb-2.5 pt-8">
          <SpecOverlay
            icon={<BedIcon />}
            label={property.beds != null ? `${formatNumber(property.beds)} Bedroom` : "Bedroom"}
            delta={delta(property.beds, subject.beds)}
          />
          <SpecOverlay
            icon={<BathIcon />}
            label={property.baths != null ? `${formatNumber(property.baths)} Bathroom` : "Bathroom"}
            delta={delta(property.baths, subject.baths)}
          />
          <SpecOverlay
            icon={<GarageIcon />}
            label={garage == null ? "Garage" : garage === 0 ? "No garage" : `${formatNumber(garage)} Garage`}
            delta={delta(garage, subject.garageSpaces)}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-3 text-[12px]">
          <p className="min-w-0 text-ink">
            <span className="text-ink-muted">Size: </span>
            {property.sqftLabel ? (
              <>
                <SizeDelta delta={delta(property.sqft, subject.sqft)} />
                <span className="font-medium">{property.sqftLabel}</span>
              </>
            ) : (
              <span className="text-ink-muted">{EMPTY}</span>
            )}
          </p>
          {distance != null ? (
            <p className="shrink-0 font-medium text-ink-muted">{distance.toFixed(2)}KM</p>
          ) : null}
        </div>

        {property.lotSizeLabel ? (
          <p className="text-[12px] text-ink">
            <span className="text-ink-muted">Lot size: </span>
            <span className="font-medium">{property.lotSizeLabel}</span>
          </p>
        ) : null}
        {property.neighbourhood && property.neighbourhood !== property.community ? (
          <p className="text-[12px] text-ink">
            <span className="text-ink-muted">Community: </span>
            <span className="font-medium">{property.neighbourhood}</span>
          </p>
        ) : null}

        {property.type ? (
          <p className="text-right text-[12px] font-medium text-navy">{property.type}</p>
        ) : null}

        <p className="text-[14px] font-semibold leading-snug text-ink">{cityLine}</p>

        <ListingBrokerage
          variant="panel"
          name={property.listingBrokerage}
          mls={property.mls}
          realtorUrl={property.realtorUrl}
          className="mt-auto"
        />
      </div>
    </article>
  );
}

function SpecOverlay({
  icon,
  label,
  delta: diff,
}: {
  icon: ReactNode;
  label: string;
  delta: number | null;
}) {
  return (
    <div className="flex flex-col items-center text-center text-white">
      <div className="relative mb-0.5">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm">
          {icon}
        </span>
        <DeltaBadge delta={diff} className="absolute -right-1 -top-1" />
      </div>
      <span className="text-[10px] font-semibold leading-tight drop-shadow sm:text-[11px]">
        {label}
      </span>
      {diff != null && diff !== 0 ? (
        <span
          className={cn(
            "text-[10px] font-semibold drop-shadow",
            diff > 0 ? "text-emerald-300" : "text-rose-300",
          )}
        >
          ({diff > 0 ? `+${diff}` : diff})
        </span>
      ) : null}
    </div>
  );
}

function DeltaBadge({ delta: diff, className }: { delta: number | null; className?: string }) {
  if (diff == null) return null;
  if (diff === 0) {
    return (
      <span
        className={cn(
          "inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-sky-500 text-[8px] text-white",
          className,
        )}
        aria-hidden
      >
        ✓
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold text-white",
        diff > 0 ? "bg-emerald-500" : "bg-rose-500",
        className,
      )}
      aria-hidden
    >
      {diff > 0 ? "↑" : "↓"}
    </span>
  );
}

function SizeDelta({ delta: diff }: { delta: number | null }) {
  if (diff == null || diff === 0) return null;
  return (
    <span
      className={cn(
        "mr-1 inline-flex align-middle text-[11px] font-bold",
        diff > 0 ? "text-emerald-600" : "text-rose-600",
      )}
      aria-hidden
    >
      {diff > 0 ? "↑" : "↓"}
    </span>
  );
}

function timingLabel(property: PropertySummary, mode: TabId): string | null {
  if (mode === "sold" || property.status === "sold") {
    const days = daysSince(property.closeDate ?? property.statusChangedAt);
    // A future date is a closing date, not the sale: no "Sold today".
    if (days == null || days < 0) return "Sold";
    if (days === 0) return "Sold today";
    return `Sold ${days} day${days === 1 ? "" : "s"} ago`;
  }
  const days = daysSince(property.listedAt);
  if (days == null) {
    const month = formatMonthLabel(property.listedAt);
    return month !== EMPTY ? `Listed in ${month}` : mode === "rent" ? "For rent" : "For sale";
  }
  if (days > 45) {
    const month = formatMonthLabel(property.listedAt);
    return month !== EMPTY ? `Listed in ${month}` : `Listed ${days} days ago`;
  }
  if (days <= 0) return "Listed today";
  return `Listed ${days} day${days === 1 ? "" : "s"} ago`;
}

function delta(comp: number | null | undefined, subject: number | null | undefined): number | null {
  if (comp == null || subject == null || !Number.isFinite(comp) || !Number.isFinite(subject)) {
    return null;
  }
  return Math.round(comp) - Math.round(subject);
}

function distanceKm(
  lat1: number | null | undefined,
  lng1: number | null | undefined,
  lat2: number | null | undefined,
  lng2: number | null | undefined,
): number | null {
  if (
    lat1 == null ||
    lng1 == null ||
    lat2 == null ||
    lng2 == null ||
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return null;
  }
  const r = 6371;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dphi = ((lat2 - lat1) * Math.PI) / 180;
  const dlmb = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dphi / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dlmb / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}

function BedIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 18v-5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5M3 18h18M5 10V7a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BathIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 12h16v2a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-2Zm3-6V4m10 14v2M7 12V9a2 2 0 0 1 2-2h1"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GarageIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M7 21v-6h10v6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
