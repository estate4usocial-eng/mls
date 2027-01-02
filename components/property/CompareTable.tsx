"use client";

import { ListingBrokerage } from "@/components/property/ListingBrokerage";
import { useEffect, useRef, useState } from "react";
import { SafeImage } from "@/components/ui/SafeImage";
import Link from "next/link";
import { Switch } from "@/components/ui/Switch";
import {
  COMPARE_FILLER,
  COMPARE_GRID,
  COMPARE_HEADS_TOP,
  COMPARE_LABEL,
  compareGridStyle,
} from "@/components/property/compareGrid";
import { useAuth } from "@/components/providers/AuthProvider";
import { cn } from "@/lib/utils/cn";
import { PropertyBadgePill } from "@/components/ui/Badge";
import { CompareMortgage } from "@/components/property/CompareMortgage";
import { statusLabel } from "@/lib/api/mappers";
import { canViewSold, isSoldDataLocked } from "@/lib/sold/gate";
import {
  EMPTY,
  formatLeasePrice,
  formatNumber,
  formatPrice,
} from "@/lib/utils/format";
import type { PropertyDetail } from "@/lib/types/domain";
import { propertyPath } from "@/lib/seo/urls";

/**
 * Rows rendered in the comparison matrix, in display order (the order the
 * team specified, Municipality through MLS®).
 *
 * `numeric` marks rows where a "best" value is meaningful, so the cheapest
 * price or the largest floor area can be called out.
 */
/** Row whose value is hidden until sign-in (sold data gate). */
const LAST_SOLD_LABEL = "Last Sold Price";

export type CompareSection =
  | "Location"
  | "Property"
  | "Price"
  | "Size & rooms"
  | "Parking & storage"
  | "Fees"
  | "Features"
  | "Taxes & listing";

export const COMPARE_ROWS: Array<{
  label: string;
  /** Heading the row sits under. Rows stay in the order the team set. */
  section: CompareSection;
  value: (p: PropertyDetail) => string;
  numeric?: (p: PropertyDetail) => number | null;
  lowerIsBetter?: boolean;
}> = [
  { label: "Municipality", section: "Location", value: (p) => p.community ?? EMPTY },
  { label: "Community", section: "Location", value: (p) => p.neighbourhood ?? EMPTY },
  { label: "Address", section: "Location", value: (p) => p.address || EMPTY },
  { label: "Ownership / Title", section: "Property", value: (p) => p.ownership ?? EMPTY },
  { label: "Property Type", section: "Property", value: (p) => p.type ?? EMPTY },
  { label: "Style", section: "Property", value: (p) => p.style ?? EMPTY },
  { label: "Level", section: "Property", value: (p) => p.level ?? EMPTY },
  { label: "Unit #", section: "Property", value: (p) => p.unitNumber ?? EMPTY },
  {
    label: "Lot Frontage", section: "Property",
    // The feed sends 0 for "unknown" on condos; show a dash, not "0 ft".
    value: (p) => (p.lotFrontage === null || p.lotFrontage <= 0 ? EMPTY : `${formatNumber(p.lotFrontage)} ft`),
    numeric: (p) => (p.lotFrontage !== null && p.lotFrontage > 0 ? p.lotFrontage : null),
  },
  { label: "Lot Depth", section: "Property", value: (p) => p.lotDepth ?? EMPTY },
  {
    label: "List Price", section: "Price",
    value: (p) =>
      p.price === null ? EMPTY : p.isLease ? formatLeasePrice(p.price) : formatPrice(p.price),
    numeric: (p) => p.price,
    lowerIsBetter: true,
  },
  {
    label: LAST_SOLD_LABEL, section: "Price",
    value: (p) =>
      p.closePrice === null
        ? EMPTY
        : p.isLease
          ? formatLeasePrice(p.closePrice)
          : formatPrice(p.closePrice),
    numeric: (p) => p.closePrice,
    lowerIsBetter: true,
  },
  {
    label: "Days on Market", section: "Price",
    value: (p) =>
      p.daysOnMarket === null
        ? EMPTY
        : `${p.daysOnMarket} day${p.daysOnMarket === 1 ? "" : "s"}`,
    numeric: (p) => p.daysOnMarket,
    lowerIsBetter: true,
  },
  {
    label: "Square Feet Above Ground", section: "Size & rooms",
    value: (p) =>
      p.sqftAboveGrade === null ? EMPTY : `${formatNumber(p.sqftAboveGrade)} sq ft`,
    numeric: (p) => p.sqftAboveGrade,
  },
  {
    label: "Number of Bedrooms", section: "Size & rooms",
    value: (p) => p.bedsLabel ?? (p.beds === null ? EMPTY : formatNumber(p.beds)),
    numeric: (p) => p.beds,
  },
  {
    label: "Number of Washrooms", section: "Size & rooms",
    value: (p) => p.bathsLabel ?? (p.baths === null ? EMPTY : formatNumber(p.baths)),
    numeric: (p) => p.baths,
  },
  {
    label: "Number of Kitchens", section: "Size & rooms",
    value: (p) => (p.kitchens === null ? EMPTY : formatNumber(p.kitchens)),
    numeric: (p) => p.kitchens,
  },
  {
    label: "Family Room", section: "Size & rooms",
    value: (p) => (p.familyRoom === null ? EMPTY : p.familyRoom ? "Yes" : "No"),
  },
  { label: "Year Built", section: "Size & rooms", value: (p) => (p.yearBuilt === null ? EMPTY : String(p.yearBuilt)) },
  {
    label: "Property Age", section: "Size & rooms",
    value: (p) =>
      p.propertyAge === null
        ? EMPTY
        : `${p.propertyAge} year${p.propertyAge === 1 ? "" : "s"}`,
    numeric: (p) => p.propertyAge,
    lowerIsBetter: true,
  },
  { label: "Basement (Finished/Unfinished)", section: "Size & rooms", value: (p) => p.basement ?? EMPTY },
  {
    label: "Garage Parking Spaces", section: "Parking & storage",
    value: (p) => (p.garageSpaces === null ? EMPTY : formatNumber(p.garageSpaces)),
    numeric: (p) => p.garageSpaces,
  },
  {
    label: "Total Parking Spaces", section: "Parking & storage",
    value: (p) => (p.parkingTotal === null ? EMPTY : formatNumber(p.parkingTotal)),
    numeric: (p) => p.parkingTotal,
  },
  {
    label: "Locker", section: "Parking & storage",
    value: (p) => (p.locker === null ? EMPTY : p.locker ? "Yes" : "No"),
  },
  {
    label: "POTL Monthly Fees", section: "Fees",
    value: (p) => (p.potlMonthlyFees === null ? EMPTY : formatPrice(p.potlMonthlyFees)),
    numeric: (p) => p.potlMonthlyFees,
    lowerIsBetter: true,
  },
  {
    label: "Maintenance", section: "Fees",
    value: (p) =>
      p.associationFee === null
        ? EMPTY
        : `${formatPrice(p.associationFee)}${p.associationFeeFrequency ? ` / ${p.associationFeeFrequency.toLowerCase()}` : ""}`,
    numeric: (p) => p.associationFee,
    lowerIsBetter: true,
  },
  { label: "Included in Maintenance Costs", section: "Fees", value: (p) => p.associationFeeIncludes ?? EMPTY },
  { label: "Rental Items Under Contract", section: "Fees", value: (p) => p.rentalItems ?? EMPTY },
  { label: "Fronting On", section: "Features", value: (p) => p.frontingOn ?? EMPTY },
  { label: "Exterior", section: "Features", value: (p) => p.exterior ?? EMPTY },
  { label: "Laundry Level", section: "Features", value: (p) => p.laundryLevel ?? EMPTY },
  { label: "Fire Place", section: "Features", value: (p) => p.fireplace ?? EMPTY },
  { label: "Pool", section: "Features", value: (p) => p.pool ?? EMPTY },
  {
    label: "Property Taxes", section: "Taxes & listing",
    value: (p) => (p.taxAnnualAmount === null ? EMPTY : formatPrice(p.taxAnnualAmount)),
    numeric: (p) => p.taxAnnualAmount,
    lowerIsBetter: true,
  },
  { label: "Status", section: "Taxes & listing", value: (p) => statusLabel(p.status, p.isLease, p.boardStatus) },
  { label: "MLS®", section: "Taxes & listing", value: (p) => p.mls },
];

/**
 * Side-by-side comparison.
 *
 * Home cards on top, then the matrix grouped under headings. Every part shares
 * one grid (see compareGrid.ts): on phones each label sits above its values so
 * three homes fit without sideways scrolling; from md a label column leads.
 *
 * Once the cards scroll away a compact column header pins under the page bar,
 * so it is always clear which column is which home. Rows whose values match
 * are dimmed, "Only differences" hides them, and the best value in a numeric
 * row is flagged.
 */
export function CompareTable({
  properties,
  onRemove,
  onAdd,
  canAdd = false,
}: {
  properties: PropertyDetail[];
  /** Renders a per-card remove control when provided. */
  onRemove?: (listingKey: string) => void;
  /** Renders a trailing "add another" slot when there is room. */
  onAdd?: () => void;
  canAdd?: boolean;
}) {
  const { user } = useAuth();
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const cardsRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const [cardsVisible, setCardsVisible] = useState(true);
  const [tableVisible, setTableVisible] = useState(true);

  useEffect(() => {
    const cards = cardsRef.current;
    const table = tableRef.current;
    if (!cards || !table) return;
    // Count the cards as gone once they slide under the sticky bars.
    const cardsObserver = new IntersectionObserver(([entry]) => setCardsVisible(entry.isIntersecting), {
      rootMargin: "-140px 0px 0px 0px",
    });
    // And the comparison as over once its last rows pass under the pinned
    // strip, so the strip does not ride on over the page footer.
    const tableObserver = new IntersectionObserver(([entry]) => setTableVisible(entry.isIntersecting), {
      rootMargin: "-220px 0px 0px 0px",
    });
    cardsObserver.observe(cards);
    tableObserver.observe(table);
    return () => {
      cardsObserver.disconnect();
      tableObserver.disconnect();
    };
  }, []);
  // The pinned strip shows only while the comparison itself is on screen.
  const showStrip = !cardsVisible && tableVisible;

  const rows = COMPARE_ROWS.map((row) => {
    if (row.label !== LAST_SOLD_LABEL) return row;
    const locked = (p: PropertyDetail) =>
      isSoldDataLocked({ isAuthenticated: canViewSold(user), soldLocked: p.soldLocked, status: p.status });
    return {
      ...row,
      value: (p: PropertyDetail) => {
        if (locked(p) || p.closePrice === null) return EMPTY;
        return p.isLease ? formatLeasePrice(p.closePrice) : formatPrice(p.closePrice);
      },
      numeric: (p: PropertyDetail) => (locked(p) ? null : p.closePrice),
    };
  });

  const showAdd = canAdd && Boolean(onAdd);
  const gridStyle = compareGridStyle(properties.length, showAdd);

  const computed = rows.map((row) => {
    const values = properties.map(row.value);
    const allSame = values.every((value) => value === values[0]);
    // Flag a winner only where it means something: a numeric row, more than
    // one home, and values that genuinely differ.
    let bestIndex = -1;
    if (!allSame && row.numeric && properties.length > 1) {
      const nums = properties.map(row.numeric);
      const valid = nums.filter((n): n is number => n !== null);
      if (valid.length > 1) {
        const target = row.lowerIsBetter ? Math.min(...valid) : Math.max(...valid);
        bestIndex = nums.findIndex((n) => n === target);
      }
    }
    return { row, values, allSame, bestIndex };
  });
  const hiddenCount = onlyDifferences ? computed.filter((r) => r.allSame).length : 0;
  const visible = computed.filter((r) => !onlyDifferences || !r.allSame);
  const sections = visible.reduce<Array<{ name: CompareSection; items: typeof visible }>>((acc, item) => {
    const last = acc[acc.length - 1];
    if (last && last.name === item.row.section) last.items.push(item);
    else acc.push({ name: item.row.section, items: [item] });
    return acc;
  }, []);

  return (
    <div ref={tableRef}>
      {/* Home cards */}
      <div ref={cardsRef} className={COMPARE_GRID} style={gridStyle}>
        <div aria-hidden="true" className="hidden md:block" />
        {properties.map((property) => (
          <HomeCard key={property.id} property={property} onRemove={onRemove} />
        ))}
        {showAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="hidden min-h-[220px] flex-col items-center justify-center gap-2 rounded-surface border border-dashed border-line text-ink-muted transition-colors hover:border-navy hover:text-navy md:flex"
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-current text-h3 leading-none"
            >
              +
            </span>
            <span className="text-caption font-medium">Add a home</span>
          </button>
        )}
      </div>

      {/* Compact column header, pinned once the cards have scrolled away. */}
      <div
        aria-hidden={!showStrip}
        className={cn(
          "fixed inset-x-0 z-20 border-b border-line bg-surface/95 shadow-card backdrop-blur transition-[opacity,transform] duration-200",
          COMPARE_HEADS_TOP,
          showStrip ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0",
        )}
      >
        {/* px matches the matrix card's 1px border + px-4, so columns line up. */}
        <div className="container-page">
        <div className={cn("px-[17px] py-2", COMPARE_GRID)} style={gridStyle}>
          <p className="hidden self-center text-caption font-semibold uppercase tracking-wide text-ink-muted md:block">
            Comparing
          </p>
          {properties.map((property) => (
            <div key={property.id} className="flex min-w-0 items-center gap-2">
              <div className="relative hidden h-9 w-12 shrink-0 overflow-hidden rounded-md bg-surface-alt sm:block">
                <SafeImage src={property.image} alt="" fill sizes="48px" className="object-cover" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-caption font-semibold text-ink">{priceLabel(property)}</p>
                <p className="truncate text-[11px] text-ink-muted">{property.address}</p>
              </div>
            </div>
          ))}
          {showAdd && <div aria-hidden="true" className={COMPARE_FILLER} />}
        </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2.5 text-small text-ink">
          <Switch
            checked={onlyDifferences}
            onCheckedChange={setOnlyDifferences}
            aria-label="Only show rows where the homes differ"
          />
          Only show differences
        </label>
        <p className="text-caption text-ink-muted" aria-live="polite">
          {onlyDifferences
            ? `${hiddenCount} matching ${hiddenCount === 1 ? "row" : "rows"} hidden`
            : properties.length > 1
              ? "Best value in each row is tagged"
              : ""}
        </p>
      </div>

      {/* Matrix */}
      <div className="mt-3 rounded-surface border border-line bg-surface shadow-card">
        {sections.length === 0 ? (
          <p className="px-4 py-10 text-center text-small text-ink-muted">These homes match on every detail we have.</p>
        ) : (
          sections.map((section, sectionIndex) => (
            <section key={section.name} aria-labelledby={`compare-sec-${sectionIndex}`}>
              <h2
                id={`compare-sec-${sectionIndex}`}
                className={cn(
                  "bg-surface-alt/70 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-gold-deep",
                  sectionIndex === 0 ? "rounded-t-surface" : "border-t border-line",
                )}
              >
                {section.name}
              </h2>
              <dl className="divide-y divide-line-soft">
                {section.items.map(({ row, values, allSame, bestIndex }) => (
                  <div key={row.label} className={cn("px-4 py-3", COMPARE_GRID, "gap-y-1.5")} style={gridStyle}>
                    <dt className={cn(COMPARE_LABEL, "text-[11px] font-semibold uppercase tracking-wide text-ink-muted md:self-center md:text-caption")}>
                      {row.label}
                    </dt>
                    {properties.map((property, index) => (
                      <dd
                        key={property.id}
                        className={cn(
                          "flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 break-words text-caption md:text-small",
                          // Identical values are context, not signal: dim them
                          // so the differing rows carry the eye.
                          allSame ? "text-ink-muted" : "font-medium text-ink",
                        )}
                      >
                        <span className="min-w-0">{values[index]}</span>
                        {index === bestIndex && (
                          <span className="shrink-0 rounded-full bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink">
                            Best
                          </span>
                        )}
                      </dd>
                    ))}
                    {showAdd && <dd aria-hidden="true" className={COMPARE_FILLER} />}
                  </div>
                ))}
              </dl>
            </section>
          ))
        )}
      </div>

      <CompareMortgage properties={properties} gridStyle={gridStyle} trailingSlot={showAdd} />
    </div>
  );
}

function priceLabel(property: PropertyDetail): string {
  if (property.price === null) return EMPTY;
  return property.isLease ? formatLeasePrice(property.price) : formatPrice(property.price);
}

/** One home at the top of its column. Compact on phones, where three share the width. */
function HomeCard({
  property,
  onRemove,
}: {
  property: PropertyDetail;
  onRemove?: (listingKey: string) => void;
}) {
  const href = propertyPath(property.id, property.address, property.community);
  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-surface border border-line bg-surface shadow-card">
      <div className="relative aspect-[4/3] w-full bg-surface-alt">
        <SafeImage
          src={property.image}
          alt={`Photo of ${property.address}`}
          fill
          sizes="(max-width: 768px) 33vw, 280px"
          className="object-cover"
        />
        {property.badge && (
          <PropertyBadgePill badge={property.badge} className="absolute left-2 top-2 hidden sm:inline-flex" />
        )}
        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(property.id)}
            aria-label={`Remove ${property.address} from comparison`}
            className="absolute right-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-subtle shadow-card transition-colors hover:text-ink sm:right-2 sm:top-2"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-4">
        <p className="text-small font-semibold text-ink sm:text-h3">{priceLabel(property)}</p>
        <p className="mt-0.5 line-clamp-2 text-caption font-medium text-ink sm:mt-1 sm:text-small">
          <Link
            href={href}
            className="outline-none before:absolute before:inset-0 before:rounded-surface hover:text-navy focus-visible:before:outline-2 focus-visible:before:outline-navy/40"
          >
            {property.address}
          </Link>
        </p>
        <p className="mt-0.5 hidden truncate text-caption text-ink-muted sm:block">
          {[property.neighbourhood, property.community].filter(Boolean).join(", ") || EMPTY}
        </p>
        <ListingBrokerage name={property.listingBrokerage} realtorUrl={property.realtorUrl} className="mt-2" />
        <span
          aria-hidden="true"
          className="mt-auto hidden pt-3 text-caption font-medium text-navy group-hover:underline sm:block"
        >
          View listing →
        </span>
      </div>
    </article>
  );
}
