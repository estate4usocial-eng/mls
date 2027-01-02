/**
 * The home-evaluation model's working (backend `client_cma`): how each sold
 * comparable was adjusted and weighted, and how the final value, range and
 * confidence were reached. Mapped from the estimate payload's `valuation`
 * block and each comparable's `analysis`.
 */

export interface CompAnalysis {
  similarity: number;
  soldPrice: number | null;
  soldDate: string | null;
  daysSinceSale: number | null;
  distanceKm: number | null;
  distanceMeasured: boolean;
  propertyType: string | null;
  pricePerSqft: number | null;
  indexFactor: number | null;
  marketAdjustedPrice: number | null;
  adjustedPricePerSqft: number | null;
  adjustments: { size: number; bedrooms: number; bathrooms: number; lot: number; other: number };
  netAdjustment: number;
  adjustmentCapped: boolean;
  adjustedValue: number | null;
  source: string | null;
}

export interface ValuationSummary {
  count: number;
  averageSoldPrice: number | null;
  medianSoldPrice: number | null;
  lowestSoldPrice: number | null;
  highestSoldPrice: number | null;
  weightedAverageSoldPrice: number | null;
  averagePricePerSqft: number | null;
  weightedAdjustedPricePerSqft: number | null;
  averageDistanceKm: number | null;
  averageDaysSinceSale: number | null;
  averageSimilarity: number | null;
}

export interface ValuationModel {
  method: string;
  finalValue: number | null;
  low: number | null;
  high: number | null;
  /** Fraction, e.g. 0.06 for ±6%. */
  uncertaintyMargin: number;
  confidence: string;
  comparableValue: number | null;
  adjustedValue: number | null;
  ppsfValue: number | null;
  /** From local sales' price-to-property-tax ratio; null when it could not be used. */
  taxValue: number | null;
  comparableWeights: { adjusted: number; ppsf: number; tax: number };
  finalWeights: { comparables: number; historical: number };
  historical: {
    value: number | null;
    method: string | null;
    purchasePrice: number | null;
    purchaseDate: string | null;
    used: boolean;
    excludedReason: string | null;
  };
  /** Percent, e.g. -2.4. */
  marketMovementPct: number | null;
  indexAvailable: boolean;
  rates: {
    sqft: number;
    bedrooms: number;
    bathrooms: number;
    lot: number;
    parking: number;
    basis: string;
    sampleSize: number;
  } | null;
  search: { radiusKm: number | null; months: number | null; relaxed: boolean; mixedTypes: boolean };
  subjectType: string | null;
  summary: ValuationSummary;
}

type Raw = Record<string, unknown>;

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);
const rec = (value: unknown): Raw => (value && typeof value === "object" ? (value as Raw) : {});

export function mapCompAnalysis(raw: unknown): CompAnalysis | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Raw;
  const adj = rec(row.adjustments);
  return {
    similarity: num(row.similarity) ?? 0,
    soldPrice: num(row.sold_price),
    soldDate: text(row.sold_date),
    daysSinceSale: num(row.days_since_sale),
    distanceKm: num(row.distance_km),
    distanceMeasured: row.distance_measured === true,
    propertyType: text(row.property_type),
    pricePerSqft: num(row.price_per_sqft),
    indexFactor: num(row.index_factor),
    marketAdjustedPrice: num(row.market_adjusted_price),
    adjustedPricePerSqft: num(row.adjusted_price_per_sqft),
    adjustments: {
      size: num(adj.size) ?? 0,
      bedrooms: num(adj.bedrooms) ?? 0,
      bathrooms: num(adj.bathrooms) ?? 0,
      lot: num(adj.lot) ?? 0,
      other: num(adj.other) ?? 0,
    },
    netAdjustment: num(row.net_adjustment) ?? 0,
    adjustmentCapped: row.adjustment_capped === true,
    adjustedValue: num(row.adjusted_value),
    source: text(row.source),
  };
}

export function mapValuationModel(raw: unknown): ValuationModel | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Raw;
  const summary = rec(data.summary);
  const history = rec(data.historical);
  const market = rec(data.market);
  const search = rec(data.search);
  const calibration = rec(data.rates);
  const rates = rec(calibration.rates);
  const cw = rec(data.comparable_weights);
  const fw = rec(data.final_weights);
  return {
    method: text(data.method) ?? "",
    finalValue: num(data.final_value),
    low: num(data.low),
    high: num(data.high),
    uncertaintyMargin: num(data.uncertainty_margin) ?? 0,
    confidence: text(data.confidence) ?? "",
    comparableValue: num(data.comparable_value),
    adjustedValue: num(data.adjusted_value),
    ppsfValue: num(data.ppsf_value),
    taxValue: num(data.tax_value),
    comparableWeights: { adjusted: num(cw.adjusted) ?? 1, ppsf: num(cw.ppsf) ?? 0, tax: num(cw.tax) ?? 0 },
    finalWeights: { comparables: num(fw.comparables) ?? 1, historical: num(fw.historical) ?? 0 },
    historical: {
      value: num(history.value),
      method: text(history.method),
      purchasePrice: num(history.purchase_price),
      purchaseDate: text(history.purchase_date),
      used: history.used === true,
      excludedReason: text(history.excluded_reason),
    },
    marketMovementPct: num(market.movement_pct),
    indexAvailable: market.index_available === true,
    rates: Object.keys(rates).length
      ? {
          sqft: num(rates.sqft) ?? 0,
          bedrooms: num(rates.bedrooms) ?? 0,
          bathrooms: num(rates.bathrooms) ?? 0,
          lot: num(rates.lot) ?? 0,
          parking: num(rates.parking) ?? 0,
          basis: text(calibration.basis) ?? "default",
          sampleSize: num(calibration.sample_size) ?? 0,
        }
      : null,
    search: {
      radiusKm: num(search.radius_km),
      months: num(search.months),
      relaxed: search.relaxed === true,
      mixedTypes: search.mixed_types === true,
    },
    subjectType: text(data.subject_type),
    summary: {
      count: num(summary.count) ?? 0,
      averageSoldPrice: num(summary.average_sold_price),
      medianSoldPrice: num(summary.median_sold_price),
      lowestSoldPrice: num(summary.lowest_sold_price),
      highestSoldPrice: num(summary.highest_sold_price),
      weightedAverageSoldPrice: num(summary.weighted_average_sold_price),
      averagePricePerSqft: num(summary.average_price_per_sqft),
      weightedAdjustedPricePerSqft: num(summary.weighted_adjusted_price_per_sqft),
      averageDistanceKm: num(summary.average_distance_km),
      averageDaysSinceSale: num(summary.average_days_since_sale),
      averageSimilarity: num(summary.average_similarity),
    },
  };
}
