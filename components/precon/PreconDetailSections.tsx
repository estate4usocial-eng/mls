import Link from "next/link";
import type { ReactNode } from "react";
import { SectionCard } from "@/components/ui/SectionCard";
import { splitHighlight, type DepositPlan, type HomeCollection, type NearbyPlace } from "@/lib/precon/parse";
import { cn } from "@/lib/utils/cn";
import { formatPrice } from "@/lib/utils/format";

/*
 * Sections of the pre-con detail page, laid out like the project sheet the
 * team sends buyers: home-type cards, deposit schedule, check-lists,
 * amenity cards and a call to action. Every value comes
 * from the project record (the Studio pre-con form or the importer's meta);
 * a row or section with nothing to show is dropped, never filled with "—".
 */

const TH = "px-4 py-3 text-left text-caption font-semibold text-ink";
const TD = "px-4 py-3 text-small text-ink-soft";

/** "779990" → "$779,990"; text such as "$1.2M" or "Contact us" is kept as typed. */
export function money(value: string): string {
  const plain = value.replace(/[$,\s]/g, "");
  return /^\d+(?:\.\d+)?$/.test(plain) ? formatPrice(Number(plain)) : value;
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
    // "Parks & Trails — Nearby green spaces": a tile with a title and description.
    ...amenities.map(splitHighlight),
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

export function EnquiryBand({ contact, title, hasDocuments }: { contact: SiteContact | null; title: string; hasDocuments: boolean }) {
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
          {hasDocuments ? (
            <CtaLink href="#documents" variant="gold">
              Get floor plans &amp; pricing
            </CtaLink>
          ) : null}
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
/* Home types: one column per type, one row per field the form has            */
/* -------------------------------------------------------------------------- */

/** Imports sometimes carry a label (e.g. "2 Storey") in the lot field, not a size. */
function lotSize(value: string | null) {
  return value && /\d/.test(value) && !/storey/i.test(value) ? value : null;
}

export function HomeTypesTable({ types, areaUnit }: { types: HomeCollection[]; areaUnit: string }) {
  if (types.length === 0) return null;
  const allRows: Array<{ label: string; value: (type: HomeCollection) => string | null; strong?: boolean }> = [
    { label: "Home type", value: (t) => (t.homeType && t.homeType !== t.name ? t.homeType : null) },
    { label: "Starting price", value: (t) => (t.startingPrice ? money(t.startingPrice) : null), strong: true },
    { label: "Price notes", value: (t) => t.priceNotes },
    { label: "Bedrooms", value: (t) => t.bedrooms },
    { label: "Bathrooms", value: (t) => t.bathrooms },
    { label: `Size (${areaUnit})`, value: (t) => (t.area ? t.area.replace(/\s*sq\.?\s*ft\.?$/i, "") : null) },
    { label: "Closing", value: (t) => t.closing },
    { label: "Ownership", value: (t) => t.ownership },
    { label: "Lot size", value: (t) => lotSize(t.lotSize) },
    { label: "Garage", value: (t) => t.garage },
    { label: "Parking", value: (t) => t.parking },
    { label: "Storeys", value: (t) => t.stories },
    { label: "Basement", value: (t) => t.basement },
    { label: "Locker", value: (t) => t.locker },
    { label: "Signing amount", value: (t) => (t.signingAmount ? money(t.signingAmount) : null) },
    { label: "Maintenance fee", value: (t) => t.maintenanceFee },
    { label: "Notes", value: (t) => t.notes },
  ];
  // Only fields filled for at least one home type.
  const rows = allRows.filter((row) => types.some((type) => row.value(type)?.trim()));

  return (
    <SectionCard id="home-types" title={types.length === 1 ? "Home type" : `${types.length} home types`} bodyClassName="p-0 sm:p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem] border-collapse">
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className="px-5 py-3 text-left text-caption font-semibold uppercase tracking-wide text-ink-muted sm:px-6">
                <span className="sr-only">Detail</span>
              </th>
              {types.map((type) => (
                <th key={type.name} scope="col" className="px-4 py-3 text-left align-bottom text-small font-semibold text-ink">
                  {type.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row" className={cn(TH, "whitespace-nowrap pl-5 align-top font-medium text-ink-muted sm:pl-6")}>
                  {row.label}
                </th>
                {types.map((type) => {
                  const value = row.value(type)?.trim();
                  return (
                    <td key={type.name} className={cn(TD, "align-top", row.strong && value && "text-[15px] font-semibold text-ink")}>
                      {value || <span className="text-ink-subtle">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Header: incentives highlight                                                */
/* -------------------------------------------------------------------------- */

/** Gold strip under the price: the lead incentive, linking to the full list. */
/** `href`: where the banner leads, e.g. the tab or section listing every incentive. */
export function IncentiveHighlight({ items, href = "#incentives" }: { items: string[]; href?: string }) {
  const unique = [...new Set(items.map((item) => item.trim()).filter(Boolean))];
  if (unique.length === 0) return null;
  return (
    <a
      href={href}
      className="mt-4 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-[13px] text-ink transition-colors hover:border-gold"
    >
      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold text-navy">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7Zm0 0h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Incentives</span>
        <span className="block truncate text-ink-muted">
          {unique[0]}
          {unique.length > 1 ? ` · +${unique.length - 1} more` : ""}
        </span>
      </span>
      <span className="shrink-0 font-medium text-navy">View all</span>
    </a>
  );
}
