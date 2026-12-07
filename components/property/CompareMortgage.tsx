"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { COMPARE_FILLER, COMPARE_GRID, COMPARE_LABEL } from "@/components/property/compareGrid";
import { NumericInput } from "@/components/ui/Field";
import { cn } from "@/lib/utils/cn";
import { EMPTY, formatPrice } from "@/lib/utils/format";
import {
  AMORTIZATION_MAX,
  AMORTIZATION_MIN,
  DEFAULT_AMORTIZATION_YEARS,
  DEFAULT_MORTGAGE_RATE,
  estimateMortgage,
  type MortgageEstimate,
} from "@/lib/utils/mortgage";
import type { PropertyDetail } from "@/lib/types/domain";

type Terms = { down: string; rate: string; years: string };

const DEFAULT_DOWN_SHARE = 0.2;

function defaultTerms(price: number): Terms {
  return {
    down: String(Math.round(price * DEFAULT_DOWN_SHARE)),
    rate: String(DEFAULT_MORTGAGE_RATE),
    years: String(DEFAULT_AMORTIZATION_YEARS),
  };
}

/** Only homes for sale with a price can be mortgaged. */
function priceOf(p: PropertyDetail): number | null {
  return !p.isLease && p.price !== null && p.price > 0 ? p.price : null;
}

function yearsOf(text: string): number {
  const n = Number(text);
  if (!text.trim() || !Number.isFinite(n)) return DEFAULT_AMORTIZATION_YEARS;
  return Math.min(AMORTIZATION_MAX, Math.max(AMORTIZATION_MIN, Math.round(n)));
}

const pct = (share: number) => `${(share * 100).toFixed(share * 100 < 10 ? 1 : 0)}%`;

/**
 * One labelled row aligned to the compare matrix. Module level on purpose: a
 * component declared inside the render would remount its inputs on every
 * keystroke and drop focus.
 */
function Row({
  label,
  hint,
  properties,
  gridStyle,
  trailingSlot,
  explainMissing = false,
  children,
}: {
  label: string;
  hint?: string;
  properties: PropertyDetail[];
  gridStyle: CSSProperties;
  trailingSlot: boolean;
  /** Say why a home has no estimate (first row only, to avoid repeating it). */
  explainMissing?: boolean;
  children: (p: PropertyDetail, i: number) => ReactNode;
}) {
  return (
    <div className={cn("items-start gap-y-1.5 px-4 py-3", COMPARE_GRID)} style={gridStyle}>
      <dt className={cn(COMPARE_LABEL, "text-[11px] font-semibold uppercase tracking-wide text-ink-muted md:pt-2 md:text-caption")}>
        {label}
        {hint ? <span className="ml-1.5 font-normal normal-case tracking-normal text-ink-subtle md:ml-0 md:mt-0.5 md:block">{hint}</span> : null}
      </dt>
      {properties.map((p, i) => (
        <dd key={p.id} className="min-w-0 text-caption md:text-small">
          {priceOf(p) !== null ? (
            children(p, i)
          ) : (
            <span className="text-ink-muted">
              {explainMissing ? (p.isLease ? "For rent: no mortgage" : "No list price") : EMPTY}
            </span>
          )}
        </dd>
      ))}
      {trailingSlot && <dd aria-hidden="true" className={COMPARE_FILLER} />}
    </div>
  );
}

/**
 * Per-home mortgage estimate inside the compare matrix. Each column has its
 * own down payment, rate and amortization, and the monthly payment updates as
 * the visitor types. Rentals and unpriced homes show a dash.
 */
export function CompareMortgage({
  properties,
  gridStyle,
  trailingSlot,
}: {
  properties: PropertyDetail[];
  /** The matrix's grid variables, so these rows line up with it. */
  gridStyle: CSSProperties;
  /** True when the matrix has an empty "add a home" column to pad. */
  trailingSlot: boolean;
}) {
  const [terms, setTerms] = useState<Record<string, Terms>>({});

  const mortgageable = properties.filter((p) => priceOf(p) !== null);
  if (mortgageable.length === 0) return null;

  const termsFor = (p: PropertyDetail): Terms => terms[p.id] ?? defaultTerms(priceOf(p) ?? 0);
  const update = (p: PropertyDetail, key: keyof Terms, value: string) =>
    setTerms((current) => ({ ...current, [p.id]: { ...termsFor(p), [key]: value } }));

  const estimates: Array<MortgageEstimate | null> = properties.map((p) => {
    const price = priceOf(p);
    if (price === null) return null;
    const t = termsFor(p);
    return estimateMortgage(price, Number(t.down) || 0, Number(t.rate) || 0, yearsOf(t.years));
  });

  /** Copy the first home's rate, amortization and down payment share to the rest. */
  function applyFirstToAll() {
    const first = mortgageable[0];
    const base = termsFor(first);
    const share = (Number(base.down) || 0) / (priceOf(first) ?? 1);
    setTerms((current) => {
      const next = { ...current };
      for (const p of mortgageable) {
        const price = priceOf(p) ?? 0;
        next[p.id] = { down: String(Math.round(price * share)), rate: base.rate, years: base.years };
      }
      return next;
    });
  }

  const payments = estimates.map((e) => (e && !e.belowMinimum ? e.monthly : null));
  const valid = payments.filter((n): n is number => n !== null && n > 0);
  const lowest = valid.length > 1 && new Set(valid.map(Math.round)).size > 1 ? Math.min(...valid) : null;

  const grid = { properties, gridStyle, trailingSlot };

  return (
    <section aria-labelledby="compare-mortgage" className="mt-6 rounded-surface border border-line bg-surface shadow-card">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-4">
        <div>
          <h2 id="compare-mortgage" className="text-h3 text-ink">
            Mortgage estimate
          </h2>
          <p className="mt-0.5 text-caption text-ink-muted">
            Enter a down payment and interest rate for each home. Payments update as you type.
          </p>
        </div>
        {mortgageable.length > 1 ? (
          <button
            type="button"
            onClick={applyFirstToAll}
            className="h-9 rounded-control border border-line px-3 text-caption font-medium text-ink transition-colors hover:border-navy hover:text-navy"
          >
            Use the first home&apos;s terms for all
          </button>
        ) : null}
      </header>

      <dl className="divide-y divide-line-soft">
        <Row {...grid} label="Down payment" explainMissing>
          {(p, i) => {
            const t = termsFor(p);
            const e = estimates[i]!;
            return (
              <>
                <label className="sr-only" htmlFor={`mc-down-${p.id}`}>
                  Down payment for {p.address}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-caption text-ink-muted sm:left-3">$</span>
                  <NumericInput
                    id={`mc-down-${p.id}`}
                    size="sm"
                    value={t.down}
                    max={priceOf(p) ?? undefined}
                    onChange={(event) => update(p, "down", event.target.value)}
                    className="pl-5 sm:pl-6"
                    aria-invalid={e.belowMinimum || undefined}
                    aria-describedby={`mc-down-${p.id}-note`}
                  />
                </div>
                <p
                  id={`mc-down-${p.id}-note`}
                  className={cn("mt-1 text-caption", e.belowMinimum ? "text-negative" : "text-ink-muted")}
                >
                  {e.belowMinimum
                    ? `Minimum is ${formatPrice(Math.ceil(e.minimumDown))}`
                    : `${pct(e.downShare)} of the price`}
                </p>
              </>
            );
          }}
        </Row>

        <Row {...grid} label="Interest rate">
          {(p) => (
            <>
              <label className="sr-only" htmlFor={`mc-rate-${p.id}`}>
                Interest rate for {p.address}
              </label>
              <div className="relative">
                <NumericInput
                  id={`mc-rate-${p.id}`}
                  size="sm"
                  decimals={2}
                  max={25}
                  value={termsFor(p).rate}
                  onChange={(event) => update(p, "rate", event.target.value)}
                  className="pr-6 sm:pr-7"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-caption text-ink-muted sm:right-3">%</span>
              </div>
            </>
          )}
        </Row>

        <Row {...grid} label="Amortization" hint="years">
          {(p) => (
            <>
              <label className="sr-only" htmlFor={`mc-years-${p.id}`}>
                Amortization in years for {p.address}
              </label>
              <div className="relative">
                <NumericInput
                  id={`mc-years-${p.id}`}
                  size="sm"
                  min={AMORTIZATION_MIN}
                  max={AMORTIZATION_MAX}
                  value={termsFor(p).years}
                  onChange={(event) => update(p, "years", event.target.value)}
                />
              </div>
            </>
          )}
        </Row>

        <Row {...grid} label="Mortgage insurance" hint="Required under 20% down">
          {(_, i) => {
            const e = estimates[i]!;
            return <span className="text-ink">{e.belowMinimum ? EMPTY : e.insurance > 0 ? formatPrice(Math.round(e.insurance)) : "Not required"}</span>;
          }}
        </Row>

        <Row {...grid} label="Mortgage amount">
          {(_, i) => {
            const e = estimates[i]!;
            return <span className="font-medium text-ink">{e.belowMinimum ? EMPTY : formatPrice(Math.round(e.loan))}</span>;
          }}
        </Row>

        <Row {...grid} label="Monthly payment">
          {(_, i) => {
            const monthly = payments[i];
            return (
              <span className="flex items-center gap-2" aria-live="polite">
                <span className="text-small font-semibold text-ink sm:text-h3">{monthly === null ? EMPTY : formatPrice(Math.round(monthly))}</span>
                {lowest !== null && monthly === lowest ? (
                  <span className="shrink-0 rounded-full bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink">
                    Lowest
                  </span>
                ) : null}
              </span>
            );
          }}
        </Row>
      </dl>

      <p className="border-t border-line px-4 py-3 text-caption text-ink-subtle">
        Estimates only, using Canadian semi-annual compounding. They exclude property tax, condo fees and closing
        costs, and aren&apos;t a lender quote.
      </p>
    </section>
  );
}
