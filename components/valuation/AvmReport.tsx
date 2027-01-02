"use client";

import { SoldDataNotice } from "@/components/legal/ListingNotice";
import { ListingBrokerage } from "@/components/property/ListingBrokerage";
import { canViewSold } from "@/lib/sold/gate";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/components/providers/AuthProvider";
import { SoldLockedEmptyState } from "@/components/sold/SoldLockedOverlay";
import { SafeImage } from "@/components/ui/SafeImage";
import { ValuationMethod } from "@/components/valuation/ValuationMethod";
import type {
  AvmDetails,
  ValuationComp,
  ValuationResult,
} from "@/lib/api/valuation";
import { cn } from "@/lib/utils/cn";
import { EMPTY, formatNumber, formatPrice } from "@/lib/utils/format";
import { propertyPath } from "@/lib/seo/urls";

/** WOWA targets at least five sold comps beside the subject. */
export const AVM_COMP_COLUMNS = 5;

type Column =
  | { kind: "subject"; details: AvmDetails; listingKey: string | null }
  | { kind: "comp"; comp: ValuationComp; details: AvmDetails };

const propertyHref = (
  listingKey: string | null | undefined,
  address: string | null | undefined,
  city: string | null | undefined,
) => (listingKey ? propertyPath(listingKey, address, city) : null);

/** Address cell: links to the property page when the column has a listing. */
function AddressCell({ column }: { column: Column }) {
  const address =
    (column.kind === "comp" ? column.comp.address || null : null) ??
    column.details.address;
  if (!address) return <>{EMPTY}</>;
  const href = propertyHref(
    column.kind === "comp" ? column.comp.listingKey : column.listingKey,
    address,
    column.kind === "comp" ? column.comp.city : column.details.city,
  );
  if (!href) return <>{address}</>;
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-navy underline decoration-navy/30 underline-offset-2 transition-colors hover:decoration-navy"
    >
      {address}
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="ml-1 inline-block size-3 align-[-1px] opacity-70"
      >
        <path d="M9 3h4v4M13 3 7.5 8.5M12 9.5V13H3V4h3.5" />
      </svg>
      <span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}
type Row = { label: string; value: (column: Column) => ReactNode };

const dash = (value: ReactNode | null | undefined) =>
  value === null || value === undefined || value === "" ? EMPTY : value;
const yesNo = (value: boolean | null) =>
  value === null ? EMPTY : value ? "Y" : "N";
const num = (value: number | null, digits = 0) =>
  value === null
    ? null
    : value.toLocaleString("en-CA", { maximumFractionDigits: digits });
const money = (value: number | null) =>
  value === null ? EMPTY : formatPrice(value);

/** Status for a comparable: the feed's own status, else what its source implies. */
function statusOf(c: Column): string | null {
  if (c.kind === "subject") return null;
  if (c.details.status) return c.details.status;
  if (c.comp.source === "sold") return "Sold";
  if (c.comp.source === "sold_proxy") return "Off market";
  if (c.comp.source === "active_listing") return "Active";
  return null;
}

/**
 * Comparison rows in the order the team set (the same 36 fields as Compare
 * homes, minus Last Sold Price): Municipality through Pool, then the AVM fields
 * (garage, heating, air, site and floor areas, list price, sold price and date,
 * distance), the valuation model's working for each sale (similarity, $/sq ft,
 * today's-market price, adjustments, adjusted value), province, postal code,
 * then Property Taxes, Status and MLS®. The home being valued shows no status
 * or MLS® number there (only the comparables do).
 * Missing values render as a dash.
 */
const ROWS: Row[] = [
  {
    label: "Municipality",
    value: (c) =>
      dash(c.details.city ?? (c.kind === "comp" ? c.comp.city || null : null)),
  },
  { label: "Community", value: (c) => dash(c.details.community) },
  { label: "Address", value: (c) => <AddressCell column={c} /> },
  {
    label: "Listed by",
    value: (c) => (c.kind === "comp" ? dash(c.comp.listingBrokerage) : EMPTY),
  },
  { label: "Ownership / Title", value: (c) => dash(c.details.ownership) },
  { label: "Property Type", value: (c) => dash(c.details.propertyType) },
  { label: "Style", value: (c) => dash(c.details.propertyStyle) },
  { label: "Level", value: (c) => dash(c.details.level) },
  { label: "Unit #", value: (c) => dash(c.details.unitNumber) },
  {
    label: "Lot Frontage",
    value: (c) =>
      dash(c.details.frontageFt ? `${num(c.details.frontageFt, 2)} ft` : null),
  },
  {
    label: "Lot Depth",
    value: (c) =>
      dash(c.details.depthFt ? `${num(c.details.depthFt, 2)} ft` : null),
  },
  {
    label: "Days on Market",
    value: (c) => {
      const days =
        c.details.daysOnMarket ??
        (c.kind === "comp" ? c.comp.daysOnMarket : null);
      return dash(days === null ? null : String(days));
    },
  },
  {
    label: "Square Feet Above Ground",
    value: (c) =>
      dash(
        num(
          c.details.aboveGradeSqft ??
            c.details.floorAreaSqft ??
            (c.kind === "comp" ? c.comp.livingArea : null),
        ),
      ),
  },
  {
    label: "Number of Bedrooms",
    value: (c) => {
      const bedrooms =
        c.details.bedrooms ?? (c.kind === "comp" ? c.comp.beds : null);
      const { bedroomsBelowGrade } = c.details;
      if (bedrooms === null) return EMPTY;
      return bedroomsBelowGrade
        ? `${bedrooms} + ${bedroomsBelowGrade}`
        : String(bedrooms);
    },
  },
  {
    label: "Number of Washrooms",
    value: (c) => {
      // One total ("4"), not full/half: x+y is for bedrooms and kitchens only.
      if (
        c.details.bathroomsFull !== null ||
        c.details.bathroomsHalf !== null
      ) {
        return String(
          (c.details.bathroomsFull ?? 0) + (c.details.bathroomsHalf ?? 0),
        );
      }
      return dash(c.kind === "comp" ? num(c.comp.baths) : null);
    },
  },
  { label: "Number of Kitchens", value: (c) => dash(num(c.details.kitchens)) },
  { label: "Family Room", value: (c) => yesNo(c.details.familyRoom) },
  {
    label: "Year Built",
    value: (c) =>
      dash(c.details.yearBuilt === null ? null : String(c.details.yearBuilt)),
  },
  {
    label: "Property Age",
    value: (c) => {
      const built = c.details.yearBuilt;
      if (built === null || built < 1800) return EMPTY;
      const age = new Date().getFullYear() - built;
      return age < 0 ? EMPTY : `${age} year${age === 1 ? "" : "s"}`;
    },
  },
  {
    label: "Basement (Finished/Unfinished)",
    value: (c) => dash(c.details.basement),
  },
  {
    label: "Garage Parking Spaces",
    value: (c) => dash(num(c.details.garageSpaces)),
  },
  {
    label: "Total Parking Spaces",
    value: (c) => dash(num(c.details.parkingTotal)),
  },
  { label: "Locker", value: (c) => yesNo(c.details.locker) },
  {
    label: "POTL Monthly Fees",
    value: (c) =>
      c.details.potlMonthlyFees === null
        ? EMPTY
        : money(c.details.potlMonthlyFees),
  },
  {
    label: "Maintenance",
    value: (c) =>
      c.details.maintenance === null ? EMPTY : money(c.details.maintenance),
  },
  {
    label: "Included in Maintenance Costs",
    value: (c) => dash(c.details.maintenanceIncludes),
  },
  {
    label: "Rental Items Under Contract",
    value: (c) => dash(c.details.rentalItems),
  },
  { label: "Fronting On", value: (c) => dash(c.details.frontingOn) },
  { label: "Exterior", value: (c) => dash(c.details.exterior) },
  { label: "Laundry Level", value: (c) => dash(c.details.laundryLevel) },
  {
    label: "Fire Place",
    value: (c) =>
      yesNo(
        c.details.fireplace ??
          (c.details.fireplaces === null ? null : c.details.fireplaces > 0),
      ),
  },
  { label: "Pool", value: (c) => yesNo(c.details.pool) },

  // AVM fields, in the order of the team's reference sheet.
  {
    label: "Garage Type",
    value: (c) => dash(c.details.garageType ?? c.details.parkingFeatures),
  },
  { label: "Heating Type", value: (c) => dash(c.details.heating) },
  { label: "Air Conditioning", value: (c) => yesNo(c.details.airConditioning) },
  {
    label: "Site Area (A)",
    value: (c) => {
      if (c.details.lotArea === null) return EMPTY;
      const units = c.details.lotAreaUnits ? ` ${c.details.lotAreaUnits}` : "";
      return `${num(c.details.lotArea, 2)}${units}`;
    },
  },
  {
    // The feed carries finished below-grade area only.
    label: "Total Finished Basement Area (sqft)",
    value: (c) => dash(num(c.details.basementFinishedSqft)),
  },
  {
    label: "Total Floor Area (sqft)",
    value: (c) => dash(num(c.details.floorAreaSqft)),
  },
  // Asking price sits right above what it sold for, so the two read together.
  {
    label: "List Price",
    value: (c) =>
      money(
        c.details.listPrice ?? (c.kind === "comp" ? c.comp.listPrice : null),
      ),
  },
  {
    label: "Sold Price",
    value: (c) =>
      c.kind === "subject" ? (
        "Subject"
      ) : (
        <>
          {formatPrice(
            c.comp.closePrice ?? c.comp.price ?? c.comp.details.lastSoldPrice,
          )}
          <span className="block text-caption text-ink-muted">
            {c.comp.source === "sold_proxy"
              ? "Last asking (off market)"
              : "Sold (close price)"}
          </span>
        </>
      ),
  },
  {
    label: "Sold Date",
    value: (c) =>
      c.kind === "subject" ? (
        EMPTY
      ) : (
        <>
          {dash(c.comp.eventDate)}
          {c.comp.eventDate && (
            <span className="block text-caption text-ink-muted">
              {c.comp.source === "sold_proxy" ? "Left market" : "Closed"}
            </span>
          )}
        </>
      ),
  },
  {
    label: "Distance (km)",
    value: (c) =>
      c.kind === "subject"
        ? EMPTY
        : dash(c.comp.distanceKm === null ? null : num(c.comp.distanceKm, 2)),
  },
  // The valuation model's working for each sale (absent on older payloads).
  {
    label: "Similarity to Your Home",
    value: (c) =>
      c.kind === "comp" && c.comp.analysis
        ? `${Math.round(c.comp.analysis.similarity * 100)}%`
        : EMPTY,
  },
  {
    label: "Sold Price per sq ft",
    value: (c) =>
      c.kind === "comp" && c.comp.analysis?.pricePerSqft
        ? money(c.comp.analysis.pricePerSqft)
        : EMPTY,
  },
  {
    label: "Price at Today's Market",
    value: (c) =>
      c.kind === "comp" && c.comp.analysis
        ? money(c.comp.analysis.marketAdjustedPrice)
        : EMPTY,
  },
  {
    label: "Feature Adjustments",
    value: (c) => {
      const analysis = c.kind === "comp" ? c.comp.analysis : null;
      if (!analysis) return EMPTY;
      return (
        <>
          {signedPrice(analysis.netAdjustment)}
          {analysis.adjustmentCapped && (
            <span className="block text-caption text-ink-muted">
              Capped at 25%
            </span>
          )}
        </>
      );
    },
  },
  {
    label: "Adjusted Value for Your Home",
    value: (c) =>
      c.kind === "comp" && c.comp.analysis ? (
        <span className="font-semibold text-ink">
          {money(c.comp.analysis.adjustedValue)}
        </span>
      ) : (
        EMPTY
      ),
  },
  { label: "Province", value: (c) => dash(c.details.province) },
  { label: "Postal Code", value: (c) => dash(c.details.postalCode) },

  { label: "Property Taxes", value: (c) => money(c.details.taxAnnualAmount) },
  { label: "Status", value: (c) => dash(statusOf(c)) },
  {
    label: "MLS®",
    value: (c) => (c.kind === "subject" ? EMPTY : dash(c.details.mlsNumber)),
  },
];

/**
 * Phones and tablets: one sale at a time beside the subject, two value columns
 * per field, so nothing scrolls sideways. Desktop uses the full table instead.
 */
function ComparisonList({ columns }: { columns: Column[] }) {
  const [selected, setSelected] = useState(1);
  const subject = columns[0]!;
  const sale = columns[Math.min(selected, columns.length - 1)]!;
  const saleIndex = columns.indexOf(sale);

  return (
    <div className="lg:hidden">
      <p
        id="comp-picker-label"
        className="text-caption font-medium text-ink-soft"
      >
        Compare your home with
      </p>
      <div
        role="tablist"
        aria-labelledby="comp-picker-label"
        className="mt-2 flex flex-wrap gap-2"
      >
        {columns.slice(1).map((column, i) => {
          const index = i + 1;
          const active = index === saleIndex;
          return (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="comp-compare-panel"
              onClick={() => setSelected(index)}
              className={cn(
                "min-h-10 rounded-full border px-4 text-small font-medium transition-colors",
                active
                  ? "border-navy bg-navy text-white"
                  : "border-line-strong bg-surface text-ink-soft hover:border-navy/40",
              )}
            >
              Sale {index}
            </button>
          );
        })}
      </div>

      <div
        id="comp-compare-panel"
        role="tabpanel"
        className="-mx-5 mt-4 border-y border-line sm:mx-0 sm:overflow-hidden sm:rounded-control sm:border"
      >
        <div className="grid grid-cols-2 gap-3 bg-surface-alt px-5 py-2.5 text-caption font-semibold uppercase tracking-wide sm:px-4">
          <span className="text-navy">Your home</span>
          <span className="text-ink-soft">Sale {saleIndex}</span>
        </div>
        <dl className="divide-y divide-line">
          {ROWS.map((row) => (
            <div key={row.label} className="px-5 py-2.5 sm:px-4">
              <dt className="text-caption text-ink-muted">{row.label}</dt>
              <dd className="mt-0.5 grid grid-cols-2 gap-3 text-small">
                <span className="min-w-0 break-words font-medium text-ink">
                  {row.value(subject)}
                </span>
                <span className="min-w-0 break-words text-ink-soft">
                  {row.value(sale)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/**
 * The lower half of the evaluation report: value adjustments, the subject
 * beside its closest sold comparables row by row (a one-sale picker on narrow
 * screens), then similar homes for sale.
 */
export function AvmReport({
  result,
  subjectListingKey = null,
}: {
  result: ValuationResult;
  /** MLS listing the evaluated home matched, if any; links its address. */
  subjectListingKey?: string | null;
}) {
  const { user } = useAuth();
  const soldLocked = !canViewSold(user) || result.soldLocked;
  // Sold table from estimate comps only (sold + sold_proxy). Never use active_comps.
  // Keep rows without photos / with null source — comps[] is the sold feed.
  const soldComps = soldLocked
    ? []
    : [
        ...result.comps.filter((c) => c.source === "sold"),
        ...result.comps.filter((c) => c.source === "sold_proxy"),
        ...result.comps.filter(
          (c) =>
            c.source !== "sold" &&
            c.source !== "sold_proxy" &&
            c.source !== "active_listing",
        ),
      ].slice(0, AVM_COMP_COLUMNS);
  const columns: Column[] = [
    {
      kind: "subject",
      details: result.subjectDetails,
      listingKey: subjectListingKey,
    },
    ...soldComps.map((comp) => ({
      kind: "comp" as const,
      comp,
      details: comp.details,
    })),
  ];
  const anyProxy = soldComps.some((comp) => comp.source === "sold_proxy");
  // For-sale suggestion cards only — never mixed into the sold table.
  const active = result.activeComps
    .filter((c) => c.source !== "sold" && c.source !== "sold_proxy")
    .slice(0, 5);
  const adjustments = result.breakdown
    .filter((b) => b.source !== "ai" && b.delta !== 0)
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {result.valuation && (
        <ReportSection
          title="How this estimate was calculated"
          description="Recent completed sales nearby, adjusted to today's market and to your home's features, then weighted by how similar each one is."
        >
          <ValuationMethod model={result.valuation} />
        </ReportSection>
      )}

      {adjustments.length > 0 && (
        <ReportSection
          title="Value adjustments"
          description="Average adjustment applied to the comparable sales, weighted by similarity. Positive means the sales were brought up to match your home."
        >
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {adjustments.map((item) => (
              <li
                key={`${item.source}-${item.feature}`}
                className="flex items-start justify-between gap-4 border-b border-line-soft py-3 text-small last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0"
              >
                <div>
                  <p className="font-medium text-ink">
                    {featureLabel(item.feature)}
                  </p>
                  {item.note && (
                    <p className="text-caption text-ink-muted">{item.note}</p>
                  )}
                </div>
                <p
                  className={cn(
                    "shrink-0 font-semibold tabular-nums",
                    item.delta >= 0 ? "text-positive" : "text-negative",
                  )}
                >
                  {signedPrice(item.delta)}
                </p>
              </li>
            ))}
          </ul>
        </ReportSection>
      )}

      <ReportSection
        title="Comparable sales"
        description={
          !soldLocked && soldComps.length > 0
            ? `Your home beside the ${soldComps.length} closest sales used in this estimate.`
            : undefined
        }
      >
        {soldLocked ? (
          <SoldLockedEmptyState
            className="!border-0 !px-0 !py-6 !shadow-none"
            title="Sign in to view sold comparables"
            description="MLS® rules require a free account before sold comparables and close prices can be shown."
          />
        ) : soldComps.length === 0 ? (
          <p className="text-small text-ink-muted">
            No nearby sold comparables found.
          </p>
        ) : (
          <>
            <ComparisonList columns={columns} />
            <div className="hidden overflow-x-auto rounded-control border border-line lg:block">
              {/* Fixed layout: the label column is set, every home column gets the same width. */}
              <table className="w-full min-w-[760px] table-fixed text-left text-small">
                <colgroup>
                  <col className="w-40 sm:w-56" />
                  {columns.map((_, index) => (
                    <col key={index} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="bg-surface-alt">
                    <th
                      scope="col"
                      className="sticky left-0 z-10 w-40 bg-surface-alt px-3 py-2.5 text-caption font-semibold uppercase tracking-wide text-ink-soft sm:w-56"
                    >
                      <span className="sr-only">Feature</span>
                    </th>
                    {columns.map((column, index) => (
                      <th
                        key={index}
                        scope="col"
                        className={cn(
                          "px-3 py-2.5 text-caption font-semibold uppercase tracking-wide",
                          column.kind === "subject"
                            ? "bg-navy text-white"
                            : "text-ink-muted",
                        )}
                      >
                        {column.kind === "subject"
                          ? "Your home"
                          : `Sale ${index}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {ROWS.map((row) => (
                    <tr key={row.label}>
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-surface-alt px-3 py-2 align-top text-caption font-medium text-ink-soft"
                      >
                        {row.label}
                      </th>
                      {columns.map((column, index) => (
                        <td
                          key={index}
                          className={cn(
                            "break-words px-3 py-2 align-top text-ink-soft",
                            column.kind === "subject" &&
                              "bg-navy/5 font-medium text-ink",
                          )}
                        >
                          {row.value(column)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-caption text-ink-muted">
              {anyProxy
                ? "“Last asking (off market)” is the final list price before a home left the market, not a confirmed sale price. "
                : ""}
              Dashes mark details the listing does not include.
            </p>
            <div className="mt-5 flex flex-col gap-3 rounded-control border border-line bg-surface-alt p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-body font-semibold text-ink">
                  Want to discuss your estimated home price with Realtor?
                </p>
                <p className="mt-0.5 text-small text-ink-muted">
                  Get a free consultation on your home&apos;s price, with no
                  obligation.
                </p>
              </div>
              <Link
                href="/contact"
                className="inline-flex h-11 shrink-0 items-center justify-center rounded-control bg-navy px-5 text-small font-semibold text-white transition-colors hover:bg-navy-deep"
              >
                Get free consultation
              </Link>
            </div>
          </>
        )}
      </ReportSection>

      {active.length > 0 && (
        <ReportSection
          title="Homes for sale nearby"
          description="Similar homes on the market now. These are asking prices, not sales."
        >
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {active.map((comp) => (
              <li key={comp.listingKey ?? `${comp.address}-${comp.price}`}>
                <ActiveListingCard comp={comp} />
              </li>
            ))}
          </ul>
        </ReportSection>
      )}
      <SoldDataNotice />
    </div>
  );
}

/** One titled panel of the evaluation report. Shared so every section reads the same. */
export function ReportSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-surface border border-line-strong bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-body font-semibold text-ink">{title}</h2>
          {description ? (
            <p className="mt-0.5 text-caption text-ink-muted">{description}</p>
          ) : null}
        </div>
        {action}
      </header>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

function ActiveListingCard({ comp }: { comp: ValuationComp }) {
  const href = propertyHref(comp.listingKey, comp.address, comp.city);
  const facts = [
    comp.beds != null ? `${comp.beds} bed` : null,
    comp.baths != null ? `${comp.baths} bath` : null,
    comp.livingArea != null ? `${formatNumber(comp.livingArea)} sqft` : null,
  ].filter(Boolean);
  const body = (
    <>
      {comp.imageUrl ? (
        <div className="relative h-[140px] w-full shrink-0 bg-surface-alt">
          <SafeImage
            src={comp.imageUrl}
            alt={comp.address ? `Photo of ${comp.address}` : "Listing photo"}
            fill
            sizes="(max-width: 640px) 100vw, 20vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </div>
      ) : null}
      <div className="flex flex-1 flex-col p-4">
        <p className="line-clamp-2 text-small font-medium text-ink">
          {comp.address || "Nearby listing"}
        </p>
        {comp.city ? (
          <p className="mt-0.5 text-caption text-ink-muted">{comp.city}</p>
        ) : null}
        {facts.length > 0 ? (
          <p className="mt-1 text-caption text-ink-muted">
            {facts.join(" · ")}
          </p>
        ) : null}
        <p className="mt-3 text-small font-semibold text-ink">
          {formatPrice(comp.listPrice ?? comp.price)}
        </p>
        <p className="mt-0.5 text-caption text-ink-muted">
          {comp.daysOnMarket != null
            ? `${comp.daysOnMarket} days on market`
            : "Active"}
        </p>
        <ListingBrokerage name={comp.listingBrokerage} realtorUrl={comp.realtorUrl} className="mt-2" />
      </div>
    </>
  );

  const className =
    "group relative flex h-full flex-col overflow-hidden rounded-control border border-line-strong bg-surface transition-colors hover:border-navy/30";

  return (
    <article className={className}>
      {body}
      {href ? (
        <Link
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${comp.address || "Nearby listing"} (opens in a new tab)`}
          className="absolute inset-0 z-[1] rounded-control"
        />
      ) : null}
    </article>
  );
}

const CONFIDENCE_LABELS: Record<string, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
  insufficient: "Insufficient data",
};

export function confidenceLabel(result: ValuationResult): string {
  const band = result.confidence?.toLowerCase() ?? "";
  if (band === "insufficient") return CONFIDENCE_LABELS.insufficient;
  if (result.sparse) return "Low";
  if (result.confidence) return CONFIDENCE_LABELS[band] ?? result.confidence;
  if (result.confidenceStars >= 4) return "High";
  if (result.confidenceStars >= 3) return "Medium";
  if (result.confidenceStars >= 1) return "Low";
  return "Limited";
}

export function confidenceHint(result: ValuationResult): string {
  if (result.confidence?.toLowerCase() === "insufficient") {
    return "Too few reliable nearby sales to value this home with confidence. Ask a Realtor for a full review.";
  }
  if (result.sparse) {
    return "Fewer than five nearby solds matched, so treat the number as indicative only.";
  }
  if (result.confidenceStars >= 4) {
    return "Strong local sold evidence. Still confirm with an agent before pricing.";
  }
  if (result.confidenceStars >= 3) {
    return "Decent sold coverage nearby. Useful as a guide, not a final list price.";
  }
  return "Thin sold evidence nearby. Ask an advisor for a firmer review.";
}

export function Stars({ count }: { count: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(count)));
  return (
    <span
      role="img"
      aria-label={`${filled} out of 5 stars`}
      className="tracking-wider text-gold"
    >
      {"★".repeat(filled)}
      <span className="text-line">{"★".repeat(5 - filled)}</span>
    </span>
  );
}

const FEATURE_LABELS: Record<string, string> = {
  bedrooms_total: "Bedrooms",
  bedrooms: "Bedrooms",
  bathrooms_total: "Bathrooms",
  bathrooms: "Bathrooms",
  living_area: "Interior area",
  parking_total: "Parking",
  garage_spaces: "Garage spaces",
  lot_area: "Lot size",
  lot_size: "Lot size",
  market_movement: "Market movement since sale",
  year_built: "Year built",
  property_age: "Property age",
  basement: "Basement",
  pool: "Pool",
};

/** Readable label for a model feature key such as "bedrooms_total". */
export function featureLabel(feature: string): string {
  const key = feature.trim().toLowerCase();
  if (FEATURE_LABELS[key]) return FEATURE_LABELS[key];
  const words = key.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : feature;
}

/** "+$12,000" / "−$16,894" (true minus sign, sign before the dollar). */
export function signedPrice(delta: number): string {
  return `${delta < 0 ? "−" : "+"}${formatPrice(Math.abs(Math.round(delta)))}`;
}
