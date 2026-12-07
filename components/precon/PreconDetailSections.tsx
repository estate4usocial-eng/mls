import Link from "next/link";
import type { ReactNode } from "react";
import { SectionCard } from "@/components/ui/SectionCard";
import type { PreconProjectDetail } from "@/lib/api/preconstruction";
import type { DepositPlan, HomeCollection, NearbyPlace } from "@/lib/precon/parse";
import { cn } from "@/lib/utils/cn";
import { formatNumber, formatPrice } from "@/lib/utils/format";

/*
 * Sections of the pre-con detail page, laid out like the project sheet the
 * team sends buyers: stats strip, home-type comparison table, deposit
 * schedule, check-lists, amenity cards and calls to action. Every value comes
 * from the project record (the Studio pre-con form or the importer's meta);
 * a row or section with nothing to show is dropped, never filled with "—".
 */

const TH = "px-4 py-3 text-left text-caption font-semibold text-ink";
const TD = "px-4 py-3 text-small text-ink-soft";

/* -------------------------------------------------------------------------- */
/* Project details: home-type comparison table                                 */
/* -------------------------------------------------------------------------- */

interface Column {
  heading: string;
  values: Record<string, string | null>;
}

/**
 * One column per home collection (when the project has them), else a single
 * column for the project. Project-wide facts (signing amount, ownership…)
 * repeat in every column, as on the developer's sheet.
 */
/** "779990" → "$779,990"; text such as "$1.2M" or "Contact us" is kept as typed. */
export function money(value: string): string {
  const plain = value.replace(/[$,\s]/g, "");
  return /^\d+(?:\.\d+)?$/.test(plain) ? formatPrice(Number(plain)) : value;
}

export function ProjectDetailsTable({ project, price, sizeLabel }: { project: PreconProjectDetail; price: string | null; sizeLabel: string | null }) {
  const shared: Record<string, string | null> = {
    signing: project.signingAmount,
    lot: project.lotSize !== null ? formatNumber(project.lotSize) : null,
    garage: project.garageCount,
    ownership: project.ownershipType,
    floors: project.stories,
    basement: project.basement,
    style: project.propertyStyle,
    maintenance: project.maintenanceFees,
  };

  const columns: Column[] = project.homeCollections.length
    ? project.homeCollections.map((collection) => ({
        heading: collection.name,
        values: {
          ...shared,
          type: collection.homeType,
          size: collection.area ? `${collection.area}${/[a-z]/i.test(collection.area) ? "" : ` ${project.areaUnit}`}` : null,
          beds: collection.bedrooms,
          baths: collection.bathrooms,
          price: collection.startingPrice
            ? [money(collection.startingPrice), collection.priceNotes].filter(Boolean).join(" · ")
            : "Contact for price",
          closing: collection.closing ?? project.occupancy,
          // A home type's own values win; project-wide ones fill the gaps.
          signing: collection.signingAmount ? money(collection.signingAmount) : shared.signing,
          lot: collection.lotSize ?? shared.lot,
          garage: [collection.garage, collection.parking && `${collection.parking} parking`].filter(Boolean).join(" · ") || shared.garage,
          ownership: collection.ownership ?? shared.ownership,
          floors: collection.stories ?? shared.floors,
          basement: collection.basement ?? shared.basement,
          locker: collection.locker,
          maintenance: collection.maintenanceFee ?? shared.maintenance,
        },
      }))
    : [
        {
          heading: project.propertyTypes.join(" · ") || project.title,
          values: {
            type: project.propertyTypes.join(", ") || null,
            size: sizeLabel,
            beds: project.bedroomRange,
            baths: project.bathroomRange,
            price: price ?? "Contact for price",
            ...shared,
          },
        },
      ];

  const rows = [
    { key: "type", label: "Home type" },
    { key: "size", label: `Size (${project.areaUnit})` },
    { key: "beds", label: "Bedrooms" },
    { key: "baths", label: "Bathrooms" },
    { key: "price", label: "Starting price" },
    { key: "closing", label: "Closing" },
    { key: "signing", label: "Signing amount" },
    { key: "lot", label: "Lot size" },
    { key: "garage", label: "Garage / parking" },
    { key: "ownership", label: "Ownership" },
    { key: "floors", label: "Floors" },
    { key: "basement", label: "Basement" },
    { key: "locker", label: "Locker" },
    { key: "style", label: "Style" },
    { key: "maintenance", label: "Maintenance fee" },
  ].filter((row) => columns.some((column) => column.values[row.key]));

  // Only a price row means there is nothing to compare.
  if (rows.length <= 1) return null;

  return (
    <SectionCard id="details" title="Project details" description="Compare the home types, sizes and starting prices available in this community." bodyClassName="p-0 sm:p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem] border-collapse">
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className="px-5 py-3 text-left text-caption font-semibold uppercase tracking-wide text-ink-muted sm:px-6">
                Property details
              </th>
              {columns.map((column) => (
                <th key={column.heading} scope="col" className="px-4 py-3 text-left text-small font-semibold text-ink">
                  {column.heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className={cn(TH, "whitespace-nowrap pl-5 font-medium text-ink-muted sm:pl-6")}>
                  {row.label}
                </th>
                {columns.map((column) => (
                  <td key={column.heading} className={cn(TD, row.key === "price" && "font-semibold text-ink")}>
                    {column.values[row.key] ?? <span className="text-ink-subtle">To be confirmed</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Deposit / payment schedule                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Plans with amounts become one table: rows are milestones (in order of first
 * appearance), columns are plans — "With offer · 30 days · 60 days…" across
 * "30' / 38' / 45' detached". Text-only steps (the `deposit_structure`
 * fallback) are listed as numbered steps instead.
 */
export function DepositSchedule({ plans, total }: { plans: DepositPlan[]; total: string | null }) {
  if (plans.length === 0) return null;
  const structured = plans.some((plan) => plan.installments.some((step) => step.amount || step.percentage));

  // A row per milestone (with its timing, e.g. "Balance to 5% · 30 days").
  const rowOf = (step: DepositPlan["installments"][number]) =>
    step.timing ? `${step.milestone} · ${step.timing}` : step.milestone;
  const milestones: string[] = [];
  for (const plan of plans) {
    for (const step of plan.installments) {
      const label = rowOf(step);
      if (!milestones.some((m) => m.toLowerCase() === label.toLowerCase())) milestones.push(label);
    }
  }
  const cell = (plan: DepositPlan, milestone: string) => {
    const step = plan.installments.find((s) => rowOf(s).toLowerCase() === milestone.toLowerCase());
    if (!step) return null;
    return [step.amount && money(step.amount), step.percentage].filter(Boolean).join(" · ") || null;
  };

  return (
    <SectionCard
      id="deposit"
      bodyClassName={structured ? "p-0 sm:p-0" : undefined}
      title="Deposit / payment schedule"
      description={total ? `${total} total deposit` : "Prices and deposit structures are subject to change without prior notice."}
    >
      {structured ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[24rem] border-collapse">
            <thead className="border-b border-line">
              <tr>
                <th scope="col" className="px-5 py-3 text-left text-caption font-semibold uppercase tracking-wide text-ink-muted sm:px-6">
                  When
                </th>
                {plans.map((plan, index) => (
                  <th key={`${plan.title}-${index}`} scope="col" className="px-4 py-3 text-right text-small font-semibold text-ink sm:px-6">
                    {plan.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {milestones.map((milestone) => (
                <tr key={milestone}>
                  <th scope="row" className={cn(TH, "pl-5 font-medium text-ink-muted sm:pl-6")}>
                    {milestone}
                  </th>
                  {plans.map((plan, p) => {
                    const value = cell(plan, milestone);
                    return (
                      <td key={p} className={cn(TD, "text-right tabular-nums", value ? "font-semibold text-ink" : "text-ink-subtle")}>
                        {value ?? "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ol className="space-y-2">
          {plans.flatMap((plan) => plan.installments).map((step, index) => (
            <li key={`${step.milestone}-${index}`} className="flex items-start gap-3 rounded-control border border-line px-4 py-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy text-caption font-semibold text-white">{index + 1}</span>
              <span className="text-small text-ink">{rowOf(step)}</span>
            </li>
          ))}
        </ol>
      )}
      {total ? <p className={cn("text-caption text-ink-muted", structured ? "border-t border-line px-5 py-3 sm:px-6" : "mt-3")}>Prices and deposit structures are subject to change without prior notice.</p> : null}
    </SectionCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Check-lists: incentives, key features                                       */
/* -------------------------------------------------------------------------- */

export function CheckSection({
  id,
  title,
  description,
  groups,
  tone = "default",
}: {
  id: string;
  title: string;
  description?: string;
  groups: Array<{ heading?: string; items: string[] }>;
  tone?: "default" | "gold";
}) {
  const shown = groups.filter((group) => group.items.length > 0);
  if (shown.length === 0) return null;
  return (
    <SectionCard id={id} title={title} description={description}>
      <div className="space-y-5">
        {shown.map((group, index) => (
          <div key={group.heading ?? index}>
            {group.heading && shown.length > 1 ? <h3 className="mb-2.5 text-small font-semibold text-ink">{group.heading}</h3> : null}
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {group.items.map((item) => (
                <li
                  key={item}
                  className={cn(
                    "flex items-start gap-3 rounded-control px-3.5 py-3 text-small text-ink",
                    tone === "gold" ? "bg-gold-soft" : "border border-line bg-surface",
                  )}
                >
                  <Tick />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Amenities                                                                   */
/* -------------------------------------------------------------------------- */

export function AmenityCards({ amenities, highlights, nearby }: { amenities: string[]; highlights: string[]; nearby: NearbyPlace[] }) {
  const cards: Array<{ title: string; description: string | null }> = [
    ...amenities.map((title) => ({ title, description: null })),
    ...highlights.filter((h) => !amenities.includes(h)).map((title) => ({ title, description: null })),
    ...nearby.map((place) => ({
      title: place.name,
      description: [place.category, place.travelTime].filter(Boolean).join(" · ") || null,
    })),
  ];
  if (cards.length === 0) return null;
  return (
    <SectionCard id="amenities" title="Amenities" description="What's in and around the community.">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card, index) => (
          <li key={`${card.title}-${index}`} className="flex items-start gap-3 rounded-control border border-line bg-surface p-4">
            <Tick />
            <div className="min-w-0">
              <p className="text-small font-semibold text-ink">{card.title}</p>
              {card.description ? <p className="mt-0.5 text-caption text-ink-muted">{card.description}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Calls to action                                                             */
/* -------------------------------------------------------------------------- */

export interface SiteContact {
  email?: string;
  phones?: Array<{ label: string; display: string }>;
}

const telHref = (display: string) => `tel:${display.replace(/[^\d+]/g, "")}`;

export function EnquiryBand({ contact, title }: { contact: SiteContact | null; title: string }) {
  const phone = contact?.phones?.[0];
  const email = contact?.email;
  return (
    <section aria-labelledby="enquiry-heading" className="rounded-surface bg-navy px-5 py-6 text-white sm:px-7">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <h2 id="enquiry-heading" className="text-h3 text-white">
            Interested in this property?
          </h2>
          <p className="mt-1 text-small text-white/75">Get current availability, floor plans, pricing and project details from our team.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CtaLink href="#documents" variant="gold">
            Get floor plans &amp; pricing
          </CtaLink>
          {phone ? (
            <CtaLink href={telHref(phone.display)} variant="outline">
              Call {phone.display}
            </CtaLink>
          ) : null}
          {email ? (
            <CtaLink href={`mailto:${email}?subject=${encodeURIComponent(`Project enquiry: ${title}`)}`} variant="outline">
              Email us
            </CtaLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function ClosingCta({ contact }: { contact: SiteContact | null }) {
  const phone = contact?.phones?.[0];
  return (
    <section aria-labelledby="closing-cta-heading" className="mt-12 rounded-surface border border-line bg-surface-alt px-5 py-8 text-center sm:px-8">
      <h2 id="closing-cta-heading" className="text-h2 text-ink">
        Interested in another location?
      </h2>
      <p className="mx-auto mt-1 max-w-lg text-small text-ink-muted">Browse every pre-construction project we represent, or talk to our team about what&rsquo;s coming next.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <CtaLink href="/listings?transaction_type=precon" variant="navy">
          Browse pre-construction
        </CtaLink>
        {phone ? (
          <CtaLink href={telHref(phone.display)} variant="plain">
            Call us now · {phone.display}
          </CtaLink>
        ) : null}
      </div>
    </section>
  );
}

function CtaLink({ href, variant, children }: { href: string; variant: "gold" | "outline" | "navy" | "plain"; children: ReactNode }) {
  const className = cn(
    "inline-flex h-11 items-center justify-center rounded-control px-4 text-small font-semibold transition-colors",
    variant === "gold" && "bg-gold text-ink hover:bg-gold-deep",
    variant === "outline" && "border border-white/40 text-white hover:bg-white/10",
    variant === "navy" && "bg-navy text-white hover:bg-navy-deep",
    variant === "plain" && "border border-line bg-surface text-ink hover:border-navy",
  );
  return href.startsWith("/") ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

function Tick() {
  return (
    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-positive text-white" aria-hidden="true">
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
        <path d="M2.5 6.2 4.9 8.5 9.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Overview: one card per home type                                            */
/* -------------------------------------------------------------------------- */

/**
 * "Choose your home": each home type at a glance (price, size, closing), with
 * a link into the pricing tab for the full comparison and deposits.
 */
export function HomeTypeCards({ types }: { types: HomeCollection[] }) {
  if (types.length === 0) return null;
  return (
    <section aria-labelledby="home-types-heading">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="home-types-heading" className="text-[18px] font-semibold text-ink">
          {types.length === 1 ? "The home" : `${types.length} home types`}
        </h2>
        <a href="#pricing" className="text-[13px] font-medium text-navy underline-offset-4 hover:underline">
          Compare pricing &amp; deposits
        </a>
      </div>
      <ul className={cn("grid gap-3", types.length > 1 && "sm:grid-cols-2", types.length > 2 && "xl:grid-cols-3")}>
        {types.map((type) => {
          const specs = [
            type.bedrooms ? `${type.bedrooms} bd` : null,
            type.bathrooms ? `${type.bathrooms} ba` : null,
            type.area,
          ].filter(Boolean);
          return (
            <li key={type.name} className="flex flex-col rounded-2xl border border-line bg-surface p-4">
              {type.homeType && type.homeType !== type.name ? (
                <p className="text-[11px] font-semibold uppercase tracking-[1.5px] text-ink-subtle">{type.homeType}</p>
              ) : null}
              <h3 className="mt-0.5 text-[15px] font-semibold leading-snug text-ink">{type.name}</h3>
              <p className="mt-2 text-[12px] text-ink-muted">Starting from</p>
              <p className="text-[20px] font-semibold leading-tight text-ink">
                {type.startingPrice ? money(type.startingPrice) : "Price TBA"}
              </p>
              {specs.length ? <p className="mt-2 text-[13px] text-ink-soft">{specs.join(" · ")}</p> : null}
              <dl className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
                {[
                  ["Closing", type.closing],
                  ["Lot", type.lotSize],
                  ["Garage", type.garage],
                ]
                  .filter((pair): pair is [string, string] => Boolean(pair[1]))
                  .map(([label, value]) => (
                    <div key={label} className="inline-flex gap-1 rounded-lg bg-surface-alt px-2 py-1">
                      <dt className="text-ink-muted">{label}</dt>
                      <dd className="font-medium text-ink">{value}</dd>
                    </div>
                  ))}
              </dl>
              {type.incentives.length ? (
                <p className="mt-3 flex items-start gap-1.5 text-[12px] font-medium text-ink">
                  <span aria-hidden="true" className="mt-0.5 text-gold-deep">★</span>
                  <span>
                    {type.incentives[0]}
                    {type.incentives.length > 1 ? <span className="text-ink-muted"> +{type.incentives.length - 1} more</span> : null}
                  </span>
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Header: incentives highlight                                                */
/* -------------------------------------------------------------------------- */

/** Gold strip under the price: the lead incentive, linking to the full list. */
export function IncentiveHighlight({ items }: { items: string[] }) {
  const unique = [...new Set(items.map((item) => item.trim()).filter(Boolean))];
  if (unique.length === 0) return null;
  return (
    <a
      href="#pricing"
      className="mt-4 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-[13px] text-ink transition-colors hover:border-gold"
    >
      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold text-navy">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7Zm0 0h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Limited-time incentives</span>
        <span className="block truncate text-ink-muted">
          {unique[0]}
          {unique.length > 1 ? ` · +${unique.length - 1} more` : ""}
        </span>
      </span>
      <span className="shrink-0 font-medium text-navy">View all</span>
    </a>
  );
}
