import type { ReactNode } from "react";
import type { ValuationModel } from "@/lib/api/valuation";
import { formatPrice } from "@/lib/utils/format";

const pct = (fraction: number, digits = 0) =>
  `${(fraction * 100).toLocaleString("en-CA", { maximumFractionDigits: digits })}%`;
const signedPct = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toLocaleString("en-CA", {
    maximumFractionDigits: 1,
  })}%`;
const price = (value: number | null) => (value === null ? null : formatPrice(Math.round(value)));

/** One labelled figure; skipped entirely when there is nothing to show. */
function Fact({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line-soft py-2.5 text-small last:border-b-0">
      <div className="min-w-0">
        <p className="text-ink-soft">{label}</p>
        {note ? <p className="text-caption text-ink-muted">{note}</p> : null}
      </div>
      <p className="shrink-0 text-right font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-1 text-caption font-semibold uppercase tracking-wide text-ink-muted">{title}</h3>
      <div>{children}</div>
    </div>
  );
}

const HISTORY_METHOD: Record<string, string> = {
  price_index: "Last sale brought forward with the local price index",
  compound_growth: "Last sale grown at the long-run local rate",
};

/**
 * The comparable-sales model's working, step by step: the comparables found,
 * the market and feature adjustments, the 70/30 comparable value, the 80/20
 * blend with the home's own sale history, and the range around it.
 */
export function ValuationMethod({ model }: { model: ValuationModel }) {
  const { search, summary, historical, rates } = model;
  const searchNote =
    search.radiusKm !== null && search.months !== null
      ? `Sales within ${search.radiusKm} km over the last ${search.months} months${
          search.mixedTypes
            ? ", including other home types because too few matched"
            : search.relaxed
              ? ", after widening the search"
              : ""
        }.`
      : "No sales matched the search.";
  const insufficient = model.confidence === "insufficient";

  return (
    <div className="space-y-6">
      {insufficient && (
        <p className="rounded-control border border-line bg-surface-alt p-3 text-small text-ink-soft">
          There aren&apos;t enough reliable nearby sales to value this home with confidence. Treat the
          figure as a rough guide and ask a Realtor for a full review.
        </p>
      )}

      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
        <Group title="1. Comparable sales">
          <Fact label="Completed sales used" value={String(summary.count)} note={searchNote} />
          <Fact
            label="Average similarity to your home"
            value={summary.averageSimilarity === null ? null : pct(summary.averageSimilarity)}
            note="Distance, type, size, bedrooms, bathrooms, lot and how recent the sale was."
          />
          <Fact
            label="Average distance"
            value={summary.averageDistanceKm === null ? null : `${summary.averageDistanceKm.toFixed(1)} km`}
          />
          <Fact
            label="Average time since sale"
            value={summary.averageDaysSinceSale === null ? null : `${Math.round(summary.averageDaysSinceSale)} days`}
          />
        </Group>

        <Group title="2. Market and feature adjustments">
          <Fact
            label="Local price movement, last 12 months"
            value={model.marketMovementPct === null ? null : signedPct(model.marketMovementPct)}
            note={
              model.indexAvailable
                ? "Sold prices of this kind of home in the city, against the same months last year. Each sale is brought to today's market with it."
                : "Too few sales to measure it, so sale prices are not market-adjusted."
            }
          />
          {rates && (
            <>
              <Fact label="Value per extra sq ft" value={price(rates.sqft)} />
              <Fact label="Value per bedroom" value={price(rates.bedrooms)} />
              <Fact label="Value per bathroom" value={price(rates.bathrooms)} />
              {rates.lot > 0 && <Fact label="Value per sq ft of lot" value={price(rates.lot)} />}
              <Fact
                label="Value per parking space"
                value={price(rates.parking)}
                note={
                  rates.basis === "local_regression"
                    ? `Rates measured from ${rates.sampleSize} recent local sales.`
                    : "Standard rates; too few local sales to measure them."
                }
              />
            </>
          )}
        </Group>

        <Group title="3. Comparable value">
          <Fact
            label="Weighted adjusted sale price"
            value={price(model.adjustedValue)}
            note={`${pct(model.comparableWeights.adjusted)} of the comparable value`}
          />
          {model.comparableWeights.ppsf > 0 && (
            <Fact
              label="Weighted price per sq ft × your size"
              value={price(model.ppsfValue)}
              note={`${pct(model.comparableWeights.ppsf)} of the comparable value${
                summary.weightedAdjustedPricePerSqft !== null
                  ? ` (${price(summary.weightedAdjustedPricePerSqft)}/sq ft)`
                  : ""
              }`}
            />
          )}
          {model.comparableWeights.tax > 0 && (
            <Fact
              label="Value from your property tax"
              value={price(model.taxValue)}
              note={`${pct(model.comparableWeights.tax)} of the comparable value: what similar local homes sold for per dollar of tax`}
            />
          )}
          <Fact label="Comparable value" value={price(model.comparableValue)} />
        </Group>

        <Group title="4. Final estimate">
          <Fact
            label="Value from your home's last sale"
            value={historical.used ? price(historical.value) : "Not used"}
            note={
              historical.used
                ? HISTORY_METHOD[historical.method ?? ""] ?? null
                : historical.excludedReason ?? "No usable previous sale of this home."
            }
          />
          <Fact
            label="Blend"
            value={`${pct(model.finalWeights.comparables)} / ${pct(model.finalWeights.historical)}`}
            note="Comparable value / value from last sale"
          />
          <Fact label="Estimated value" value={price(model.finalValue)} />
          <Fact
            label="Range"
            value={
              model.low !== null && model.high !== null
                ? `${price(model.low)} – ${price(model.high)}`
                : null
            }
            note={`± ${pct(model.uncertaintyMargin, 1)}, wider when the sales disagree or are few.`}
          />
        </Group>
      </div>

      {summary.averageSoldPrice !== null && (
        <Group title="Sold comparables summary">
          <div className="grid gap-x-10 md:grid-cols-2">
            <div>
              <Fact label="Average sold price" value={price(summary.averageSoldPrice)} />
              <Fact label="Median sold price" value={price(summary.medianSoldPrice)} />
              <Fact label="Similarity-weighted average" value={price(summary.weightedAverageSoldPrice)} />
            </div>
            <div>
              <Fact label="Lowest sold price" value={price(summary.lowestSoldPrice)} />
              <Fact label="Highest sold price" value={price(summary.highestSoldPrice)} />
              <Fact
                label="Average price per sq ft"
                value={summary.averagePricePerSqft === null ? null : price(summary.averagePricePerSqft)}
              />
            </div>
          </div>
        </Group>
      )}

      <p className="text-caption text-ink-muted">
        Only completed sales are used, never asking prices. Unreliable or duplicate records are
        removed before any adjustment.
      </p>
    </div>
  );
}
